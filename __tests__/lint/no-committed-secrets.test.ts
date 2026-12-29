import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, repoFiles } from './helpers/repo-files';

/**
 * No file of this public repository holds a password, key or token that opens something. The secret this project is most
 * likely to leak is a database address with its password, which common scanners do not look for, so that comes first: any
 * address that holds a user, a password and a host fails unless the password is a placeholder or one of the words below. The rest are the forms
 * of the keys the platform uses (the mail provider, GitHub, the uptime checks, the signing secret) and of three common ones.
 *
 * A failure names the file, the line and the kind, never the value: this output is public too. A real secret found here has
 * to be changed where it is used. Taking it out of the file does not take it out of the history.
 */

/** Passwords of the local development database, which only a machine's own container accepts. */
const LOCAL = new Set(['makrai_dev_password', 'app_dev_password', 'identity_dev_password']);
/** Words that stand for a password in an instruction or a comment. */
const PLACEHOLDER = /^(?:PASSWORD|YOUR_PASSWORD|STRONG_[A-Z_]*PASSWORD(?:_HERE)?|pass)$/;
/** Made-up passwords in tests, whose hosts do not exist or are the test's own; `3000` is a port in an address made to mislead. */
const IN_TESTS = new Set(['p', 'pw', 'x', 'unused', 'changed', 'hunter2', 's3cret', 's3cr3tpw', 'secret_word', '3000']);
/** A value put in when the code runs, or a pattern: `${VAR}`, `$p`, `%s`, `<...>`, a character class or a wildcard. */
const NOT_A_VALUE = /[$%<>[\]{}()*\\?]/;

/** Long made-up keys, by value: two used in tests, and two that say what to put there. */
const MADE_UP = new Set(['re_invented_0123456789abcdef', 'a-different-secret-for-the-known-device-test-0123', 'generate-with-openssl-rand-base64-32', 'GENERATE_WITH_openssl_rand_-base64_32']);

const isTest = (file: string) => /^(__tests__|e2e)\//.test(file);

const KINDS: ReadonlyArray<{ kind: string; pattern: RegExp; ok?: (value: string, file: string) => boolean }> = [
  {
    kind: 'an address with a password',
    pattern: /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@"'`]*:([^\s/@"'`]+)@/gi,
    ok: (v, file) => NOT_A_VALUE.test(v) || LOCAL.has(v) || PLACEHOLDER.test(v) || (isTest(file) && IN_TESTS.has(v)),
  },
  { kind: 'a private key', pattern: /(-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----\s*[A-Za-z0-9+/=]{20,})/g },
  { kind: 'a mail provider key', pattern: /\b(re_[A-Za-z0-9]{6,}_[A-Za-z0-9]{14,})\b/g, ok: (v) => MADE_UP.has(v) },
  { kind: 'a GitHub token', pattern: /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/g },
  { kind: 'an uptime check address', pattern: /\bhc-ping\.com\/([0-9a-f]{8}-[0-9a-f-]{27}|[A-Za-z0-9_-]{22}\/)/g },
  { kind: 'an AWS key', pattern: /\b(A(?:KIA|SIA)[0-9A-Z]{16})\b/g },
  { kind: 'a Slack token', pattern: /\b(xox[abeprs]-[A-Za-z0-9-]{10,})/g },
  { kind: 'an API key', pattern: /\b(sk-[A-Za-z0-9_-]{20,}|AIza[A-Za-z0-9_-]{35})/g },
  {
    // A generated value: 24 characters or more of hex or base64 that hold a digit. Words joined by hyphens hold none.
    kind: 'a secret setting with a value',
    pattern: /\b[A-Z][A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|API_KEY|_KEY)[ \t]*[=:][ \t]*["']?((?=[A-Za-z_+/=-]*\d)[A-Za-z0-9_+/=-]{24,})(?![\w.(])/g,
    ok: (v) => MADE_UP.has(v),
  },
];

export function secretsIn(text: string, file: string): string[] {
  const found: string[] = [];
  for (const { kind, pattern, ok } of KINDS)
    for (const m of text.matchAll(pattern))
      if (!ok?.(m[1], file)) found.push(`${file}:${text.slice(0, m.index).split('\n').length}: ${kind}`);
  return found;
}

/** Joined here so that this file holds none of the forms it looks for. */
const plant = (...parts: string[]) => parts.join('');

describe('no secret in the repository', () => {
  it.each([
    ['an address with a password', plant('DATABASE_URL="postgresql://', 'u:p', '@h/db"'), 'docs/a.md'],
    ['an address with a password', plant('postgresql://makrai:', 'kT9wQz4rLm', '@localhost:5432/makrai'), '__tests__/a.test.ts'],
    ['an address with a password', plant('redis://', ':kT9wQz4rLm', '@cache:6379'), 'lib/a.ts'],
    ['a private key', plant('-----BEGIN ', 'OPENSSH PRIVATE KEY-----\n', 'b3BlbnNzaC1rZXktdjEAAAAABG5vbmU'), 'ops/id'],
    ['a mail provider key', plant('re_', 'Ab12Cd34_', 'Ef56Gh78Ij90Kl12Mn34Op56'), '.env.example'],
    ['a GitHub token', plant('gh', 'p_', 'a1B2c3D4e5F6a1B2c3D4e5F6a1B2c3D4e5F6'), 'ops/a.sh'],
    ['an uptime check address', plant('https://hc-ping', '.com/', '3f2b8c1a-0d4e-4f6a-9b7c-1a2b3c4d5e6f'), 'ops/a.sh'],
    ['a secret setting with a value', plant('NEXTAUTH_', 'SECRET=', 'q3Jt8vXo2mPz6Kc1Rb7Yw4Nd9Hf5Ls0Ga+E='), 'docs/a.md'],
    ['a secret setting with a value', plant('REMINDER_JOB_', 'TOKEN=', '0123456789abcdef0123456789abcdef'), 'docs/a.md'],
  ])('finds %s and does not print it', (kind, text, file) => {
    expect(secretsIn(`line one\n${text}\n`, file)).toEqual([`${file}:2: ${kind}`]);
  });

  it.each([
    'postgresql://makrai:${POSTGRES_PASSWORD}@postgres:5432/makrai',
    'postgresql://makrai:YOUR_PASSWORD@postgres:5432/makrai',
    'https://example.org:3000/orgs/a@b',
    'NEXTAUTH_SECRET=$(openssl rand -base64 32)',
    "const RESEND_API_KEY = process.env.RESEND_API_KEY_FOR_STAGING_2",
  ])('leaves %s', (text) => {
    expect(secretsIn(text, 'docs/a.md')).toEqual([]);
  });

  it('finds none in any file', () => {
    const files = repoFiles();
    expect(files.length).toBeGreaterThan(1500);
    const found: string[] = [];
    for (const f of files) {
      if (!lstatSync(join(ROOT, f)).isFile()) continue; // a link holds no text of its own
      const bytes = readFileSync(join(ROOT, f));
      if (bytes.subarray(0, 8000).includes(0)) continue; // an image, a font or an archive
      found.push(...secretsIn(bytes.toString('utf8'), f));
    }
    expect(found).toEqual([]);
  }, 30_000);
});
