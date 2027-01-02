#!/usr/bin/env node

/**
 * HTTP probes of a running application: what a person with no account, and a member of one organisation, must not be able to do.
 *
 *   npm run test:security                          http://localhost:3000
 *   TEST_URL=http://localhost:3105 npm run test:security
 *
 * Seven cases need no account. The other six need accounts, which only an invitation can create, so they are skipped, with
 * the reason, until these are set. Use accounts of a test database: the lockout case locks its account for 15 minutes, and
 * the upload cases create a project in each organisation.
 *
 *   PENTEST_EMAIL, PENTEST_PASSWORD                an owner of one organisation
 *   PENTEST_OTHER_EMAIL, PENTEST_OTHER_PASSWORD    an owner of another organisation
 *   PENTEST_LOCKOUT_EMAIL, PENTEST_LOCKOUT_PASSWORD    an account that may be locked
 *
 * Never point it at a live site; it refuses the platform's own address. It uses Node's built-in fetch and no package.
 */
import { isLiveSite } from './pen-test-target.mjs';

const BASE_URL = (process.env.TEST_URL || 'http://localhost:3000').replace(/\/+$/, '');
const { hostname, origin: ORIGIN } = new URL(BASE_URL);
if (isLiveSite(hostname)) {
  console.error(`${hostname} is the live site. These probes lock accounts and write records. Point TEST_URL at a test copy.`);
  process.exit(2);
}

const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024; // lib/evidence/inspect.ts, MAX_BYTES
const LOCK_THRESHOLD = 5; // lib/auth/credentials.ts
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

let passed = 0;
let failed = 0;
const skipped = [];

class Skip extends Error {}
const skip = (why) => { throw new Skip(why); };
function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/** The answer's text is read only for a message: a body can be read once. */
async function expectStatus(res, want, what = 'the answer') {
  if (res.status !== want) throw new Error(`${what}: expected ${want}, got ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    if (err instanceof Skip) {
      skipped.push(name);
      console.log(`  SKIP  ${name}\n        ${err.message}`);
    } else {
      failed += 1;
      console.log(`  FAIL  ${name}\n        ${err.message}`);
    }
  }
}

// --- Signing in --------------------------------------------------------------------------------------------------------

function cookieJar() {
  const cookies = new Map();
  return {
    store(res) {
      for (const line of res.headers.getSetCookie()) {
        const pair = line.split(';')[0];
        const eq = pair.indexOf('=');
        if (eq < 1) continue;
        if (pair.slice(eq + 1) === '') cookies.delete(pair.slice(0, eq));
        else cookies.set(pair.slice(0, eq), pair.slice(eq + 1));
      }
    },
    header: () => [...cookies].map(([k, v]) => `${k}=${v}`).join('; '),
    hasSession: () => [...cookies.keys()].some((k) => /session-token(\.\d+)?$/.test(k)),
  };
}

/**
 * One sign-in as a browser makes it, with the form's own token. Without the token the library answers before it looks at the
 * password, and a probe that sends none proves nothing about sign-in. `redirect: 'manual'` keeps the answer's own cookies: a
 * followed redirect drops them. Returns the status and, when signed in, the cookies.
 */
async function signIn(email, password) {
  const jar = cookieJar();
  const csrf = await fetch(`${BASE_URL}/api/auth/csrf`);
  assert(csrf.status === 200, `GET /api/auth/csrf answered ${csrf.status}`);
  jar.store(csrf);
  const { csrfToken } = await csrf.json();
  const res = await fetch(`${BASE_URL}/api/auth/callback/credentials`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: jar.header() },
    body: new URLSearchParams({ csrfToken, email, password }),
  });
  jar.store(res);
  const location = res.headers.get('location') ?? '';
  assert(!location.includes('csrf'), `the sign-in form's token was refused (${location})`);
  return { status: res.status, location, jar: jar.hasSession() ? jar : null };
}

/** The cookies and the organisation of the account whose address is in `<prefix>_EMAIL`. */
async function member(prefix) {
  const email = process.env[`${prefix}_EMAIL`];
  const password = process.env[`${prefix}_PASSWORD`];
  if (!email || !password) skip(`set ${prefix}_EMAIL and ${prefix}_PASSWORD to an owner's account`);
  const { status, jar } = await signIn(email, password);
  assert(jar !== null, `the account in ${prefix}_EMAIL could not sign in (${status})`);
  let url = `${BASE_URL}/`;
  for (let hop = 0; hop < 5; hop += 1) {
    const slug = /\/orgs\/([^/?#]+)/.exec(new URL(url).pathname)?.[1];
    if (slug) return { jar, slug };
    const res = await fetch(url, { redirect: 'manual', headers: { Cookie: jar.header() } });
    const next = res.headers.get('location');
    if (!next) {
      const link = /href="\/orgs\/([^/"?#]+)/.exec(await res.text())?.[1]; // the page to choose an organisation from
      if (link) return { jar, slug: link };
      break;
    }
    const to = new URL(next, BASE_URL);
    url = `${BASE_URL}${to.pathname}${to.search}`; // the path only: the redirect names the public address
  }
  throw new Error(`no organisation found for the account in ${prefix}_EMAIL (stopped at ${new URL(url).pathname})`);
}

const people = new Map();
/** The member with a project of their own, made once. */
async function withProject(prefix) {
  if (!people.has(prefix)) {
    const who = await member(prefix);
    const res = await fetch(`${BASE_URL}/api/v1/orgs/${who.slug}/projects`, {
      method: 'POST',
      headers: { ...JSON_HEADERS, Origin: ORIGIN, Cookie: who.jar.header() },
      body: JSON.stringify({ requestId: crypto.randomUUID(), name: `Security probe ${new Date().toISOString()}` }),
    });
    await expectStatus(res, 201, 'creating a project');
    people.set(prefix, { ...who, projectId: (await res.json()).id });
  }
  return people.get(prefix);
}

async function upload({ jar, slug }, projectId, bytes, fileName, type, origin = ORIGIN) {
  const form = new FormData();
  form.set('requestId', crypto.randomUUID());
  form.set('file', new Blob([bytes], { type }), fileName);
  return fetch(`${BASE_URL}/api/v1/orgs/${slug}/projects/${projectId}/evidence`, {
    method: 'POST', headers: { Origin: origin, Cookie: jar.header() }, body: form,
  });
}

// --- Cases with no account ---------------------------------------------------------------------------------------------

async function signUpIsGone() {
  const res = await fetch(`${BASE_URL}/api/auth/register`, { method: 'POST', headers: JSON_HEADERS, body: '{}' });
  await expectStatus(res, 404);
}

/**
 * Twenty at once for an address nobody has: each is refused or asked to wait. It does not show that a password was compared,
 * nor that the limit on comparisons at a time was reached: an answer looks the same without either.
 */
async function burstForAnUnknownAddress() {
  const answers = await Promise.all(Array.from({ length: 20 }, () => signIn('nobody@example.org', 'not-the-password')));
  for (const a of answers) {
    assert(a.jar === null, 'a sign-in for an unknown address got a session');
    assert((a.status === 302 && a.location.includes('error=')) || a.status === 429 || a.status === 503, `unexpected answer ${a.status} ${a.location}`);
  }
}

const NO_INVITATION = 'f'.repeat(64);
/**
 * The one route that creates an account looks the invitation up before it reads the body, so on an unknown invitation these two
 * prove only that the 410 comes back and that nothing of the body is in it. Its parser has its own tests
 * (`__tests__/integration/invitation-register.test.ts`).
 */
async function hostileBodyOnUnknownInvitation(text) {
  const res = await fetch(`${BASE_URL}/api/v1/invitations/${NO_INVITATION}/register`, {
    method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ name: text, password: text, acceptances: [] }),
  });
  const body = await res.text();
  assert(res.status === 410, `expected 410, got ${res.status}`);
  assert(JSON.parse(body).code === 'invitation_unusable', 'expected the code invitation_unusable');
  assert(!body.includes(text), 'the answer repeats the text that was sent');
}

/** nginx adds the headers, and the application on its own port has none, so there is nothing to look at without nginx. */
async function securityHeaders() {
  const res = await fetch(`${BASE_URL}/login`);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  if (local && !/nginx/i.test(res.headers.get('server') ?? '')) {
    skip('this address is the application without nginx, which sets the headers; they are checked by __tests__/lint/security-headers.test.ts and after each deploy');
  }
  for (const name of ['strict-transport-security', 'content-security-policy', 'x-content-type-options', 'x-frame-options']) {
    assert(res.headers.get(name) !== null, `the header ${name} is missing`);
  }
}

async function noSessionNoRecords() {
  for (const path of ['/api/v1/orgs/any/projects', '/api/users/me/export']) {
    const res = await fetch(`${BASE_URL}${path}`, { redirect: 'manual' });
    await expectStatus(res, 401, `GET ${path} with no session`);
  }
}

async function unsupportedMethod() {
  const res = await fetch(`${BASE_URL}/api/password-reset`, { method: 'DELETE' });
  await expectStatus(res, 405, 'DELETE /api/password-reset');
}

// --- Cases with accounts -----------------------------------------------------------------------------------------------

async function lockout() {
  const email = process.env.PENTEST_LOCKOUT_EMAIL;
  const password = process.env.PENTEST_LOCKOUT_PASSWORD;
  if (!email || !password) skip('set PENTEST_LOCKOUT_EMAIL and PENTEST_LOCKOUT_PASSWORD to an account that may be locked for 15 minutes');
  // The right password works before, so the refusal after is the lock and not a mistyped password.
  assert((await signIn(email, password)).jar !== null, 'the account could not sign in before the case (a wrong password, or already locked)');
  for (let i = 0; i < LOCK_THRESHOLD; i += 1) {
    const { status, jar } = await signIn(email, 'not-the-password');
    if (status === 429 || status === 503) skip(`the server asked to wait (${status}); run it again in a minute`);
    assert(jar === null, 'a wrong password got a session');
  }
  const { status, jar } = await signIn(email, password);
  if (status === 429 || status === 503) skip(`the server asked to wait (${status}); run it again in a minute`);
  assert(jar === null, `after ${LOCK_THRESHOLD} wrong passwords the right one still signed in`);
}

/** The control for the four below: with a good file the same request is accepted, so a refusal there is for the reason named. */
async function goodUpload() {
  const a = await withProject('PENTEST');
  const res = await upload(a, a.projectId, PNG, 'probe.png', 'image/png');
  await expectStatus(res, 201);
}

/** nginx answers 413 before the application sees it. The application alone cuts the body at 10 MB, finds no file in it and answers 422. */
async function oversizeUpload() {
  const a = await withProject('PENTEST');
  const res = await upload(a, a.projectId, Buffer.alloc(MAX_EVIDENCE_BYTES + 1024 * 1024, 0x41), 'large.pdf', 'application/pdf');
  assert(res.status === 413 || res.status === 422, `expected 413 or 422, got ${res.status}`);
}

async function disguisedUpload() {
  const a = await withProject('PENTEST');
  const res = await upload(a, a.projectId, Buffer.from('<html><script>alert(1)</script></html>'), 'not-really.png', 'image/png');
  assert(res.status >= 400 && res.status < 500, `expected a refusal, got ${res.status}`);
}

async function otherOrganisation() {
  const a = await withProject('PENTEST');
  const b = await withProject('PENTEST_OTHER');
  assert(a.slug !== b.slug, 'the two accounts are in the same organisation');
  const throughOwn = await upload(a, b.projectId, PNG, 'probe.png', 'image/png');
  await expectStatus(throughOwn, 404, "another organisation's project under my own");
  const direct = await upload({ jar: a.jar, slug: b.slug }, b.projectId, PNG, 'probe.png', 'image/png');
  await expectStatus(direct, 404, "another organisation's address");
  const read = await fetch(`${BASE_URL}/api/v1/orgs/${b.slug}/projects`, { headers: { Cookie: a.jar.header() } });
  await expectStatus(read, 404, "another organisation's projects");
}

async function crossOriginWrite() {
  const a = await withProject('PENTEST');
  const res = await upload(a, a.projectId, PNG, 'probe.png', 'image/png', 'https://attacker.example');
  await expectStatus(res, 403);
}

// ------------------------------------------------------------------------------------------------------------------------

console.log(`Security probes of ${BASE_URL}\n`);
await test('the open sign-up route answers 404', signUpIsGone);
await test('twenty sign-ins at once for an unknown address: none gets a session', burstForAnUnknownAddress);
await test('SQL in a registration on an unknown invitation answers 410', () => hostileBodyOnUnknownInvitation("x'; DROP TABLE users;--"));
await test('a script in a registration on an unknown invitation answers 410', () => hostileBodyOnUnknownInvitation('<script>alert(1)</script>'));
await test('the security headers are there', securityHeaders);
await test('records are refused without a session', noSessionNoRecords);
await test('a method the route does not have answers 405', unsupportedMethod);
await test('an account is locked after five wrong passwords', lockout);
await test('a good file is accepted', goodUpload);
await test('a file over 10 MB is refused', oversizeUpload);
await test('a web page named .png is refused', disguisedUpload);
await test("another organisation's records answer 404", otherOrganisation);
await test('a write sent from another site answers 403', crossOriginWrite);

console.log(`\n${passed} passed, ${failed} failed, ${skipped.length} skipped`);
process.exit(failed > 0 ? 1 : 0);
