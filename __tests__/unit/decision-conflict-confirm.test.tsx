import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { DecisionVersionView } from '@/types/api';
import type { DecisionDraft } from '@/lib/question/draft';
import { DECISION_OUTCOME_COPY } from '@/lib/decision/outcome/copy';
import { conflictText } from '@/lib/question/saveOutcome';
import { DECISION_FORM_COPY, discardConsequence, discardedLine } from '@/lib/decision/form/copy';

/**
 * The conflict view: Discard confirms in place (Cancel first, then the destructive
 * "Discard my version"), saying what goes, any upload that stops, that it cannot be undone and that the saved version stays; the lead
 * says the newer version stays in the history whichever button is selected; an empty reason prints "None" on both sides. The press
 * through the confirm is driven in the browser (e2e/decision-conflict.spec.ts): this repository's unit tests have no DOM.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {} }), usePathname: () => '/x', useParams: () => ({ slug: 'acme' }) }));
const { ConflictView } = await import('@/components/decision/ConflictView');

const C = DECISION_FORM_COPY.conflict;
const V2: DecisionVersionView = {
  id: 'dv2', projectId: 'p1', stage: 'pre-processing', questionId: 'Q-PP-01', versionNumber: 2, baseVersionNumber: 1,
  content: { contentVersionId: 'c1', semver: '0.0.1-fixture', contentHash: 'h' }, status: 'partly', scopeAnswer: null,
  optionsInPlace: [], reasonCode: null, reason: null, reasonErased: null, parts: null, partTextsErased: null,
  decidedBy: { kind: 'outside_role', role: 'principal_investigator' }, declaredDate: '2026-10-12', declaredPrecision: 'day',
  withdrawalCode: null, enteredBy: { userId: 'u-j', name: 'Joseph K.', formerMember: false }, enteredByRole: 'assessor',
  receivedAt: '2026-10-12T07:42:00.000Z', evidence: [],
};
const MINE = { status: 'done', scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: '', decidedBy: null, date: { day: '', month: '', year: '' }, whoWhenChanged: false } as unknown as DecisionDraft;
const props = (over: Record<string, unknown> = {}) => ({
  current: V2, mine: MINE, viewerId: 'u-me', question: {}, onSaveMine: () => {}, onEditMine: () => {}, onDiscard: () => {}, ...over,
});

describe('the lead sentence', () => {
  it('says the newer version stays in the history whichever button is selected, for another person and for the same account', () => {
    expect(DECISION_OUTCOME_COPY.conflict.other('Joseph K.', '10:42 EAT')).toBe('Joseph K. saved a newer version at 10:42 EAT. It stays in the history whichever button you select. Compare the two, then choose what happens to your version.');
    expect(DECISION_OUTCOME_COPY.conflict.own('10:42 EAT')).toBe('You saved a newer version at 10:42 EAT. It stays in the history whichever button you select. Compare the two, then choose what happens to your version.');
  });

  it('P76: a named former member reads "<name> (former member)"; "Deleted user" stays bare', () => {
    const t = (name: string) => conflictText({ ...V2, enteredBy: { userId: 'u-x', name, formerMember: true } }, 'u-me', () => '10:42');
    expect(t('Joseph K.').startsWith('Joseph K. (former member) saved a newer version at 10:42.')).toBe(true);
    expect(t('Deleted user').startsWith('Deleted user saved a newer version at 10:42.')).toBe(true);
  });
});

describe('the rows', () => {
  it('an empty reason prints "None" on both sides', () => {
    const h = renderToStaticMarkup(<ConflictView {...props()} />);
    const reasons = [...h.matchAll(/<dt>Reason: <\/dt><dd><bdi>([^<]*)<\/bdi><\/dd>/g)].map((m) => m[1]);
    expect(reasons).toEqual([C.none, C.none]);
  });
});

describe('the neutral line after "Edit my version" (owner, 27 Nov 2026, "Version {n} is the current…")', () => {
  it('names the current version and who saved it, in ink words: another member, a named former member, a deleted account, the viewer', async () => {
    const { neutralSavedLine } = await import('@/components/decision/DecisionForm');
    const at = (enteredBy: DecisionVersionView['enteredBy']) => neutralSavedLine({ ...V2, enteredBy }, 'u-me');
    expect(at({ userId: 'u-j', name: 'Joseph Kamau', formerMember: false })).toBe('Version 2 is the current decision, saved by Joseph Kamau. Your version is not saved yet.');
    expect(at({ userId: 'u-j', name: 'Joseph K.', formerMember: true })).toBe('Version 2 is the current decision, saved by Joseph K. (former member). Your version is not saved yet.');
    expect(at({ userId: 'u-x', name: 'Deleted user', formerMember: true })).toBe('Version 2 is the current decision, saved by Deleted user. Your version is not saved yet.');
    expect(at({ userId: 'u-me', name: 'Amina N.', formerMember: false })).toBe('Version 2 is the current decision, saved by you. Your version is not saved yet.');
    // A name ending in a period gives one period, not two.
    expect(at({ userId: 'u-j', name: 'Joseph K.', formerMember: false })).toBe('Version 2 is the current decision, saved by Joseph K. Your version is not saved yet.');
    // Only for an answer: a withdrawal has no saved line to replace.
    expect(neutralSavedLine({ ...V2, status: 'withdrawn' }, 'u-me')).toBeNull();
  });
});

describe('Discard asks first, in place', () => {
  it('the view opens with the three buttons and no confirm; the confirm\'s object line and button are the owner\'s words', () => {
    const h = renderToStaticMarkup(<ConflictView {...props()} />);
    expect([...h.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1])).toEqual([C.saveMine, C.editMine, C.discardMine]);
    expect(h).not.toContain('ui-confirm');
    expect(C.discardObject).toBe('Discard your version?');
  });

  it('says first what changed about the question since the person wrote their version: "Save my version" sends it as an answer to today\'s', () => {
    const h = renderToStaticMarkup(<ConflictView {...props({ sinceTyped: <p>Changed after you wrote this.</p> })} />);
    const at = (x: string) => { const i = h.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };
    expect(at(C.heading)).toBeLessThan(at('Changed after you wrote this.'));
    expect(at('Changed after you wrote this.')).toBeLessThan(at(C.saveMine));
  });

  it.each([
    [{ storageUnavailable: false, uploading: 0 }, 'Your version is deleted from this browser. This cannot be undone. The saved version stays as it is.'],
    [{ storageUnavailable: true, uploading: 0 }, 'Your version is deleted from this page. This cannot be undone. The saved version stays as it is.'],
    [{ storageUnavailable: false, uploading: 1 }, 'Your version is deleted from this browser. The file still uploading stops. This cannot be undone. The saved version stays as it is.'],
    [{ storageUnavailable: false, uploading: 3 }, 'Your version is deleted from this browser. The files still uploading stop. This cannot be undone. The saved version stays as it is.'],
  ])('the consequence for %o', (state, sentence) => expect(discardConsequence(state)).toBe(sentence));

  it('the discard line has no icon: the clock is for saving or slow (spec 9.7), and a finished discard is neither (re-review m-1)', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('components/decision/DecisionForm.css', 'utf8')).toMatch(/\.save-status \[role="status"\]\[data-message-id="DISCARDED"\]::before\s*\{[^}]*content:\s*none/);
  });

  it('P80 (owner, 27 Nov 2026, "Announce your approved line"): the announced line is the confirm\'s own first sentence, character for character', () => {
    expect(discardedLine(false)).toBe('Your version is deleted from this browser.');
    expect(discardedLine(true)).toBe('Your version is deleted from this page.');
    for (const s of [false, true]) expect(discardConsequence({ storageUnavailable: s, uploading: 0 }).startsWith(discardedLine(s))).toBe(true);
  });
});
