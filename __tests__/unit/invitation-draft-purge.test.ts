import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * NFR-PRIV-06, UX-26: S-04 signs a person in once their account is created. The account is new, so every draft this browser
 * holds is another account's, and the sign-in removes them all. The page's own code runs here, with next-auth's answer and
 * the browser's storage simulated; e2e/invitation-draft-purge.spec.ts drives the page.
 */
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
const signIn = vi.fn<() => Promise<unknown>>();
vi.mock('next-auth/react', () => ({ signIn, signOut: vi.fn() }));
const { signInAfterCreated } = await import('@/app/(public)/invitations/[token]/AcceptInvitationClient');

const OK = { ok: true, error: undefined, code: undefined, status: 200, url: 'http://localhost/' };
const KEPT = ['theme', 'makrai:last-project:u-1:o'];
const DRAFTS = ['makrai.draft.v1:u-1:o:p:q:Q-PP-01', 'makrai.draft.v1:u-1:o:p:m:f:new', 'makrai.draft.v1:u-2:o:p:q:Q-IP-01', 'makrai.draft.v1:not-a-draft'];
let keys: string[];
let refused: string | null;
const attempt = () => signInAfterCreated('a@x.test', 'pw-typed');

beforeEach(() => {
  keys = [...DRAFTS, ...KEPT];
  refused = null;
  signIn.mockReset();
  vi.stubGlobal('localStorage', {
    get length() { return keys.length; },
    key: (i: number) => keys[i] ?? null,
    removeItem: (k: string) => { if (k === refused) throw new Error('refused'); keys = keys.filter((x) => x !== k); },
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('S-04: the sign-in after an account is created and the drafts of other accounts (NFR-PRIV-06, UX-26)', () => {
  it('removes every draft in this browser once the sign-in has worked, and nothing else', async () => {
    let before: string[] = [];
    signIn.mockImplementation(async () => { before = [...keys]; return OK; });
    expect(await attempt()).toBe(true);
    expect(before, 'nothing goes before the sign-in has worked').toEqual([...DRAFTS, ...KEPT]);
    expect(keys).toEqual(KEPT);
  });

  it.each([
    ['refused', async () => ({ ...OK, error: 'CredentialsSignin' })],
    ['limited', async () => ({ ...OK, ok: false, status: 429 })],
    ['unanswered', async () => undefined],
    ['rejected', async () => { throw new TypeError('x'); }],
  ])('a sign-in that is %s removes nothing: nobody else is signed in', async (_how, reply) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    signIn.mockImplementation(reply);
    expect(await attempt()).toBe(false);
    expect(keys).toEqual([...DRAFTS, ...KEPT]);
  });

  it('a draft the browser refuses to remove keeps neither the others nor the person: the sign-in still counts, and the log names no key', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    signIn.mockResolvedValue(OK);
    refused = DRAFTS[0];
    expect(await attempt()).toBe(true);
    expect(keys).toEqual([DRAFTS[0], ...KEPT]);
    expect(warn.mock.calls).toEqual([['A draft or last-project key could not be removed.']]);
  });

  it('a browser that refuses its storage signs in all the same', async () => {
    vi.stubGlobal('localStorage', { get length() { throw new Error('SecurityError'); } });
    signIn.mockResolvedValue(OK);
    expect(await attempt()).toBe(true);
  });
});
