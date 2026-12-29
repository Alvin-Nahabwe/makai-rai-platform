import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import type { QuestionPanelData } from '@/lib/question/panel';
import type { LoadedQuestion } from '@/types/content';
import type { DecisionVersionView } from '@/types/api';
import type { DecisionDraft } from '@/lib/question/draft';
import type { Heard } from '@/lib/decision/form/departedDecider';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { WHO_WHEN_COPY } from '@/lib/decision/copy';
import { decode, textOf } from '@/__tests__/helpers/markup';

/**
 * A decider who has left the organisation is on no member list, so the form can name them only from a version that
 * names them: the current version it knows, or the version its answer was opened from (which stays the person's own
 * answer's decider after a newer version replaces it). `departedDeciders` is that rule; the Decided by field and the
 * who and when line read it. The cases prove the function, and, in a static render, what the field and the line are
 * given when handed that decider. They do not prove what a browser shows after a conflict, or that the form hands the
 * decider over: e2e/decision-conflict-saved-claims.spec.ts ("a decider who has left") runs that.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {}, push() {} }), usePathname: () => '/x' }));

const { departedDeciders, departedLabel, hear, heardNames, memberDecider, panelWithLatestNames, withLatestNames } = await import('@/lib/decision/form/departedDecider');
const { panelWithNewest } = await import('@/lib/decision/form/newestVersion');
const { DecisionFields } = await import('@/components/decision/DecisionFields');
const { draftFromCurrent } = await import('@/lib/question/draft');

const F = DECISION_FORM_COPY;
const RUNNING = {
  id: 'Q-PP-01', type: 'likert-5', text: 'Have you checked whether AI is the best approach?', principle: 'Proportionality',
  gaps: [], expectedPractice: 'Good practice.', whyAsked: 'y', reasonPrompt: 'Name the alternatives you compared.',
  evidenceExamples: [], stage: 'pre-processing', moduleId: 'M1', moduleTitle: 'Problem Formulation', order: 0,
} as LoadedQuestion;
const ME = { userId: 'u-me', name: 'Amina N.', role: 'assessor' as const };
/** Left the organisation: on no member list. */
const GONE = { userId: 'u-gone', name: 'Grace A.', formerMember: true };
const ALSO_GONE = { userId: 'u-gone-2', name: 'Peter O.', formerMember: true };
const JOSEPH = { userId: 'u-j', name: 'Joseph K.', formerMember: false };
/** Version 1: entered by the viewer, decided by a person who has since left. */
const V1: DecisionVersionView = {
  id: 'dv1', projectId: 'p1', stage: 'pre-processing', questionId: 'Q-PP-01', versionNumber: 1, baseVersionNumber: null,
  content: { contentVersionId: 'c1', semver: '0.0.1-fixture', contentHash: 'h1' }, status: 'done', scopeAnswer: null,
  optionsInPlace: [], reasonCode: null, reason: 'Mine, version 1', reasonErased: null, parts: null, partTextsErased: null,
  decidedBy: { kind: 'member', user: GONE }, declaredDate: '2026-10-12', declaredPrecision: 'day',
  withdrawalCode: null, enteredBy: { userId: ME.userId, name: ME.name, formerMember: false }, enteredByRole: 'assessor',
  receivedAt: '2026-10-12T07:42:00.000Z', evidence: [],
};
/** Version 2, saved by someone else: decided by an outside role. */
const V2: DecisionVersionView = {
  ...V1, id: 'dv2', versionNumber: 2, baseVersionNumber: 1, status: 'partly', reason: 'Theirs, version 2',
  decidedBy: { kind: 'outside_role', role: 'supervisor' }, declaredDate: '2026-11-03', enteredBy: JOSEPH, receivedAt: '2026-11-03T09:00:00.000Z',
};
const WITHDRAWN: DecisionVersionView = { ...V2, status: 'withdrawn', withdrawalCode: 'entered_in_error', reason: 'Entered in error.', decidedBy: null, declaredDate: null, declaredPrecision: null };
const PAGE: QuestionPanelData = {
  orgSlug: 'acme', projectId: 'p1', projectArchived: false, stage: 'pre-processing', question: RUNNING, runningQuestion: RUNNING,
  position: { index: 1, total: 24, previousId: 'Q-PP-00', nextId: 'Q-PP-02' }, current: V1, historyCount: 1, seals: [], reasonCodes: [],
  members: [{ userId: JOSEPH.userId, name: JOSEPH.name }], viewer: ME, canWrite: true, canRaiseFinding: true, lastOwnSaveDate: null,
  openFinding: null, consequence: { kind: 'none' }, gateAnswer: null, contentSemver: '0.0.1-fixture', orgId: 'o1',
};
/** The person's own answer, as the form opened it from version 1: decided by the person who has left, on a typed date. */
const MINE: DecisionDraft = { ...draftFromCurrent(PAGE, null), date: { day: '26', month: '11', year: '2026' } };

const markup = (data: QuestionPanelData, value: DecisionDraft, open: boolean, openedDecider?: { userId: string; name: string } | null): string => renderToStaticMarkup(
  <DecisionFields data={data} value={value} errors={[]} disabled={false} onChange={() => {}} whoWhenOpen={open} onOpenWhoWhen={() => {}} ownVersion openedDecider={openedDecider} />,
);
/** The Decided by field's options as [value, text, selected], read from the markup. */
const deciderOptions = (html: string): Array<[string, string, boolean]> => {
  const select = /<select[^>]*id="decision-decided-by"[\s\S]*?<\/select>/.exec(html)?.[0] ?? '';
  return [...select.matchAll(/<option([^>]*)>([^<]*)<\/option>/g)].map((m) => [/value="([^"]*)"/.exec(m[1])?.[1] ?? '', decode(m[2]), /\sselected/.test(m[1])]);
};

describe('the member a version names as its decider', () => {
  it('is that member for a decision a member decided, and nobody for an outside role, a withdrawal or no version', () => {
    expect(memberDecider(V1)).toBe(GONE);
    expect(memberDecider(V2)).toBeNull();
    expect(memberDecider(WITHDRAWN)).toBeNull();
    expect(memberDecider(null)).toBeNull();
  });
});

describe('the deciders the form can name who are on no member list', () => {
  it('the current version\'s decider when they have left, as before', () => {
    expect(departedDeciders(PAGE, null)).toEqual([GONE]);
    expect(departedDeciders(PAGE, GONE)).toEqual([GONE]);
  });

  it('nobody when the current version was decided by the viewer, a listed member, an outside role, or is a withdrawal or absent', () => {
    expect(departedDeciders({ ...PAGE, current: { ...V1, decidedBy: { kind: 'member', user: { ...ME, formerMember: false } } } }, null)).toEqual([]);
    expect(departedDeciders({ ...PAGE, current: { ...V1, decidedBy: { kind: 'member', user: JOSEPH } } }, null)).toEqual([]);
    expect(departedDeciders({ ...PAGE, current: V2 }, null)).toEqual([]);
    expect(departedDeciders({ ...PAGE, current: WITHDRAWN }, null)).toEqual([]);
    expect(departedDeciders({ ...PAGE, current: null }, null)).toEqual([]);
  });

  it('the decider of the version the answer was opened from, once a newer version by someone else is the current one', () => {
    expect(departedDeciders(panelWithNewest(PAGE, V2), GONE)).toEqual([GONE]);
    expect(departedDeciders(panelWithNewest(PAGE, WITHDRAWN), GONE)).toEqual([GONE]);
    // and after the page has caught up, when no version it holds names that person
    expect(departedDeciders({ ...PAGE, current: V2 }, GONE)).toEqual([GONE]);
  });

  it('both, the current version\'s first, when two different people who have left decided the two versions', () => {
    const newer = { ...V2, decidedBy: { kind: 'member' as const, user: ALSO_GONE } };
    expect(departedDeciders({ ...PAGE, current: newer }, GONE)).toEqual([ALSO_GONE, GONE]);
  });

  it('not the opened version\'s decider when they are the viewer or still a listed member', () => {
    expect(departedDeciders({ ...PAGE, current: V2 }, { userId: ME.userId, name: ME.name })).toEqual([]);
    expect(departedDeciders({ ...PAGE, current: V2 }, JOSEPH)).toEqual([]);
  });
});

describe('what the Decided by field and the who and when line are given', () => {
  it('the person\'s own decider stays the chosen option, labelled a former member, over a newer version decided by someone else', () => {
    const options = deciderOptions(markup(panelWithNewest(PAGE, V2), MINE, true, GONE));
    // Inside the "Former members" group the name stands bare; elsewhere it keeps "(former member)".
    expect(options.filter(([, , selected]) => selected)).toEqual([[`member:${GONE.userId}`, GONE.name, true]]);
    expect(options.filter(([value]) => value === `member:${GONE.userId}`)).toHaveLength(1);
  });

  it('the who and when line names them, with the label, when the newer version is a withdrawal and the fields are closed', () => {
    const text = decode(textOf(markup(panelWithNewest(PAGE, WITHDRAWN), MINE, false, GONE)));
    expect(text).toContain(`Decided by ${F.formerMember(GONE.name)}, 26 Nov 2026`);
  });
});

/**
 * After a page load that restores a draft, no version the form knows may
 * name the decider the answer holds. The page sends the names of the members who decided an earlier version of the question and have since
 * left (`formerDeciders`); the form names the decider it holds from them, and calls one nothing names "a former member". The page's
 * names add no other option: only the decider the answer holds is named from them.
 */
describe('the decider the answer holds, named from the page', () => {
  const ON_PAGE = { userId: GONE.userId, name: GONE.name };
  /** A page loaded after the newer version, which someone else decided: no version it holds names the person who left. */
  const AFTER: QuestionPanelData = { ...PAGE, current: V2, historyCount: 2, formerDeciders: [ON_PAGE] };
  const holds = (userId: string) => ({ kind: 'member' as const, userId });

  it('is named from the page when no version the form knows names them', () => {
    expect(departedDeciders(AFTER, null, holds(GONE.userId))).toEqual([ON_PAGE]);
  });

  it('DEP-LIST (owner, 27 Nov 2026): everyone who decided an earlier version and has left is offered, from the names the server sends, whatever the answer holds', () => {
    // After a reload whose draft names someone else, after a save that named someone else, and with nothing chosen: one rule.
    expect(departedDeciders(AFTER, null, null)).toEqual([ON_PAGE]);
    expect(departedDeciders(AFTER, null, { kind: 'outside_role', role: 'supervisor' })).toEqual([ON_PAGE]);
    expect(departedDeciders(AFTER, null, holds(JOSEPH.userId))).toEqual([ON_PAGE]);
    expect(departedDeciders(AFTER, null, holds(ME.userId))).toEqual([ON_PAGE]);
    // Each once, the current version's decider first; a former decider who is the viewer or a listed member again is not offered as one.
    expect(departedDeciders({ ...AFTER, current: { ...V2, decidedBy: { kind: 'member', user: ALSO_GONE } } }, null, null)).toEqual([ALSO_GONE, ON_PAGE]);
    expect(departedDeciders({ ...AFTER, formerDeciders: [ON_PAGE, ON_PAGE] }, null, null)).toEqual([ON_PAGE]);
    expect(departedDeciders({ ...AFTER, formerDeciders: [{ userId: JOSEPH.userId, name: JOSEPH.name }, { userId: ME.userId, name: ME.name }] }, null, null)).toEqual([]);
  });

  it('DEP-LIST: the Decided by field offers a departed earlier decider after a reload whose answer names someone else', () => {
    const other = { ...MINE, decidedBy: { kind: 'outside_role' as const, role: 'supervisor' as const } };
    const options = deciderOptions(markup(AFTER, other, true, null));
    expect(options.filter(([value]) => value === `member:${GONE.userId}`)).toEqual([[`member:${GONE.userId}`, GONE.name, false]]);
  });

  it('the page\'s name wins over the name the opened version gave, which may be from before the account was deleted', () => {
    const deleted = { ...AFTER, formerDeciders: [{ userId: GONE.userId, name: 'Deleted user' }] };
    expect(departedDeciders(deleted, GONE, holds(GONE.userId))).toEqual([{ userId: GONE.userId, name: 'Deleted user' }]);
  });

  it('is named by a version the form has shown as the current one when the page has no name for them (a third version replaced it)', () => {
    const third = { ...V2, versionNumber: 3 };
    expect(departedDeciders({ ...PAGE, current: third }, null, holds(ALSO_GONE.userId), [ALSO_GONE])).toEqual([ALSO_GONE]);
    // A version shown earlier adds nobody the answer does not hold.
    expect(departedDeciders({ ...PAGE, current: third }, null, null, [ALSO_GONE])).toEqual([]);
  });

  /**
   * FR-EXP-03 (SRS 2026-10-28): a deleted account reads "Deleted user". `names` holds the latest name the server sent for each account
   * in this tab (DecisionForm `heardNames`), so once "Deleted user" has been shown, no name sent earlier comes back from any cell.
   */
  it('the latest name the server sent wins over the name the opened version carried and over an older page\'s', () => {
    const deleted = [{ userId: GONE.userId, name: 'Deleted user' }];
    // The sequence: the opened version named them "Grace A."; a later version named them "Deleted user"; now a
    // version by someone else is current and the page has no name for them.
    expect(departedDeciders({ ...PAGE, current: V2 }, GONE, holds(GONE.userId), deleted)).toEqual(deleted);
    expect(departedLabel(departedDeciders({ ...PAGE, current: V2 }, GONE, holds(GONE.userId), deleted)[0])).toBe(F.formerMember('Deleted user'));
    // The page loaded before the deletion still says "Grace A.": the name heard later wins.
    expect(departedDeciders(AFTER, GONE, holds(GONE.userId), deleted)).toEqual(deleted);
    // The opened version's decider is renamed even when the answer now holds someone else.
    expect(departedDeciders({ ...PAGE, current: V2 }, GONE, null, deleted)).toEqual(deleted);
  });

  it('the names the form has heard take the latest name for an account, add new accounts, and stay the same array when nothing is new', () => {
    const before = [{ userId: GONE.userId, name: GONE.name }];
    expect(heardNames(before, [{ userId: GONE.userId, name: 'Deleted user' }, null, ALSO_GONE])).toEqual([
      { userId: GONE.userId, name: 'Deleted user' }, { userId: ALSO_GONE.userId, name: ALSO_GONE.name },
    ]);
    expect(heardNames(before, [{ userId: GONE.userId, name: GONE.name }, null])).toBe(before);
    expect(before).toEqual([{ userId: GONE.userId, name: GONE.name }]);
  });

  /**
   * For each account, the name shown is the one the server sent last, by arrival, from the page data or a save's reply.
   * `hear` is what the form records (DecisionForm `heard`); `withLatestNames` names the conflict view's saved column by it.
   */
  describe('what the form hears, by arrival', () => {
    const EMPTY: Heard = { page: null, newest: null, names: [] };
    const named = (version: DecisionVersionView, versionNumber: number, name: string): DecisionVersionView => (
      { ...version, versionNumber, decidedBy: { kind: 'member', user: { ...GONE, name } } }
    );
    const nameOf = (h: Heard) => h.names.find((u) => u.userId === GONE.userId)?.name;

    it('a reply naming the version the page already holds is heard: its newer name wins (security re-review N1)', () => {
      const onPage = hear(EMPTY, PAGE, null);
      expect(nameOf(onPage)).toBe(GONE.name);
      const reply = named(V1, 1, 'Deleted user');
      const after = hear(onPage, PAGE, reply);
      expect(nameOf(after)).toBe('Deleted user');
      const shown = departedDeciders(panelWithNewest(PAGE, reply), null, holds(GONE.userId), after.names);
      expect(shown.map(departedLabel)).toEqual([F.formerMember('Deleted user')]);
    });

    it('page data arriving after a reply is heard last: the reply\'s earlier name is not heard again over it (main re-review M-A)', () => {
      const p1 = { ...PAGE, current: { ...V2, versionNumber: 2 } };
      const reply = named(V2, 3, GONE.name);
      const heardReply = hear(hear(EMPTY, p1, null), p1, reply);
      expect(nameOf(heardReply)).toBe(GONE.name);
      const p2 = { ...p1, formerDeciders: [{ userId: GONE.userId, name: 'Deleted user' }] };
      expect(nameOf(hear(heardReply, p2, reply))).toBe('Deleted user');
    });

    it('page data read before the account was deleted, arriving after the reply that named it "Deleted user", does not bring the name back', () => {
      const reply = named(V1, 1, 'Deleted user');
      const afterReply = hear({ page: PAGE, newest: null, names: [] }, PAGE, reply);
      expect(nameOf(afterReply)).toBe('Deleted user');
      const late = { ...PAGE, current: named(V2, 2, GONE.name), formerDeciders: [{ userId: GONE.userId, name: GONE.name }] };
      expect(nameOf(hear(afterReply, late, reply))).toBe('Deleted user');
      // Both in one round, in either order.
      const deleted = { userId: GONE.userId, name: 'Deleted user' };
      expect(heardNames([], [deleted, GONE])).toEqual([deleted]);
      expect(heardNames([], [GONE, deleted])).toEqual([deleted]);
    });

    it('a page reload after a reply that carried the earlier name brings "Deleted user", and it wins (main re-review M-B)', () => {
      const reply = named(V2, 2, GONE.name);
      const heardReply = hear(hear(EMPTY, PAGE, null), PAGE, reply);
      const reloaded = { ...PAGE, current: named(V2, 2, 'Deleted user'), historyCount: 2 };
      const after = hear(heardReply, reloaded, reply);
      expect(nameOf(after)).toBe('Deleted user');
      expect(hear(after, reloaded, reply)).toBe(after);
    });

    it('the saved column names the decider by the latest name heard, and is the same version otherwise (main re-review OOS-1)', () => {
      const deleted = [{ userId: GONE.userId, name: 'Deleted user' }];
      const renamed = withLatestNames(V1, deleted);
      expect(renamed.decidedBy).toEqual({ kind: 'member', user: { ...GONE, name: 'Deleted user' } });
      expect({ ...renamed, decidedBy: V1.decidedBy }).toEqual(V1);
      expect(withLatestNames(V1, [{ userId: GONE.userId, name: GONE.name }])).toBe(V1);
      expect(withLatestNames(V2, deleted)).toBe(V2);
    });

    /**
     * The newer version's author (who entered it) is named the same way: the conflict sentence "<name> saved a newer version at …",
     * its status message and the card line's "Entered by" read the name heard last.
     */
    const ENTERER = { userId: 'u-enterer', name: 'Ama E.', formerMember: false };
    const enteredBy = (version: DecisionVersionView, versionNumber: number, name: string): DecisionVersionView => (
      { ...version, versionNumber, enteredBy: { ...ENTERER, name } }
    );

    it('who entered the page\'s current version and a reply\'s version is heard, the later name winning', () => {
      const page = { ...PAGE, current: enteredBy(V1, 1, ENTERER.name) };
      const onPage = hear(EMPTY, page, null);
      expect(onPage.names.find((u) => u.userId === ENTERER.userId)?.name).toBe(ENTERER.name);
      const after = hear(onPage, page, enteredBy(V2, 2, 'Deleted user'));
      expect(after.names.find((u) => u.userId === ENTERER.userId)?.name).toBe('Deleted user');
    });

    it('the newer version is shown with its author named by the latest name heard, as well as its decider', () => {
      const reply = enteredBy(V1, 1, ENTERER.name);
      const renamed = withLatestNames(reply, [{ userId: ENTERER.userId, name: 'Deleted user' }, { userId: GONE.userId, name: 'Deleted user' }]);
      expect(renamed.enteredBy).toEqual({ ...ENTERER, name: 'Deleted user' });
      expect(renamed.decidedBy).toEqual({ kind: 'member', user: { ...GONE, name: 'Deleted user' } });
      expect(withLatestNames(reply, [{ userId: ENTERER.userId, name: ENTERER.name }])).toBe(reply);
    });
  });

  /**
   * A departed decider the form has shown as the chosen one stays offered until the answer is saved or discarded, so a
   * pick of someone else (one arrow key on a closed select) can be undone. `held` is their account ids (DecisionForm `heldDeciders`).
   */
  it('a departed decider the form has held stays listed after the answer moves to someone else, named as before', () => {
    expect(departedDeciders(AFTER, null, { kind: 'outside_role', role: 'supervisor' }, [], [GONE.userId])).toEqual([ON_PAGE]);
    expect(departedDeciders({ ...PAGE, current: V2 }, null, holds(JOSEPH.userId), [], ['u-chosen-then-left'])).toEqual([{ userId: 'u-chosen-then-left', name: null }]);
    // Held ids of people who are listed members, or the viewer, add nothing (a page with no earlier deciders, so the earlier-deciders rule adds none).
    expect(departedDeciders({ ...PAGE, current: V2 }, null, null, [], [JOSEPH.userId, ME.userId])).toEqual([]);
  });

  it('the field keeps offering a held departed decider after another is picked, so they can be picked again', () => {
    const other = { ...MINE, decidedBy: { kind: 'outside_role' as const, role: 'supervisor' as const } };
    const html = renderToStaticMarkup(
      <DecisionFields data={AFTER} value={other} errors={[]} disabled={false} onChange={() => {}} whoWhenOpen onOpenWhoWhen={() => {}} ownVersion heldDeciders={[GONE.userId]} />,
    );
    const options = deciderOptions(html);
    expect(options.filter(([value]) => value === `member:${GONE.userId}`)).toEqual([[`member:${GONE.userId}`, GONE.name, false]]);
    expect(options.filter(([, , selected]) => selected)).toEqual([['role:supervisor', expect.any(String), true]]);
  });

  it('a decider the answer holds whom nothing names is listed without a name, and labelled "a former member"', () => {
    const none = departedDeciders({ ...PAGE, current: V2 }, null, holds('u-chosen-then-left'));
    expect(none).toEqual([{ userId: 'u-chosen-then-left', name: null }]);
    expect(departedLabel(none[0])).toBe(WHO_WHEN_COPY.formerMember);
    expect(departedLabel(ON_PAGE)).toBe(F.formerMember(GONE.name));
  });

  it('the field\'s chosen option names them, labelled a former member, with nothing else from the page', () => {
    const options = deciderOptions(markup(AFTER, MINE, true, null));
    // Inside the "Former members" group the name stands bare; elsewhere it keeps "(former member)".
    expect(options.filter(([, , selected]) => selected)).toEqual([[`member:${GONE.userId}`, GONE.name, true]]);
    expect(options.filter(([value]) => value === `member:${GONE.userId}`)).toHaveLength(1);
  });

  it('with no name anywhere, the field\'s chosen option and the who and when line say "a former member"', () => {
    const left = { ...MINE, decidedBy: holds('u-chosen-then-left') };
    const options = deciderOptions(markup({ ...PAGE, current: V2 }, left, true, null));
    // In the list everyone who has left sits under "Former members"; one nothing names is "A former member".
    expect(options.filter(([, , selected]) => selected)).toEqual([['member:u-chosen-then-left', F.formerUnnamed, true]]);
    const text = decode(textOf(markup({ ...PAGE, current: WITHDRAWN }, left, false, null)));
    expect(text).toContain(`Decided by ${WHO_WHEN_COPY.formerMember}, 26 Nov 2026`);
  });
});

/**
 * One name source: the form reads a panel whose accounts are already named by the latest name the tab has heard
 * (`panelWithLatestNames`), so the Decided by field, its options, the who and when line and "Your version" need no lookup of their
 * own. A page's listed members and its viewer are heard as its former deciders and its current version are (`hear`). These cases
 * prove the two functions and, in a static render, what the field and the line show when given that panel. That the form hands
 * that panel on, and what a browser shows, is e2e/decision-conflict-saved-claims.spec.ts ("a listed member who is the chosen decider").
 */
describe('one name source: the panel the form reads, named by the latest name heard', () => {
  const EMPTY: Heard = { page: null, newest: null, names: [] };
  const DELETED = 'Deleted user';
  const heardName = (h: Heard, userId: string) => h.names.find((u) => u.userId === userId)?.name;
  /** Joseph, a listed member as the page loaded, decided the person's own version: he is the decider the answer holds. */
  const LISTED: QuestionPanelData = { ...PAGE, current: { ...V1, decidedBy: { kind: 'member', user: JOSEPH } } };
  /** A version a save's reply names after Joseph deleted his account. */
  const afterDeletion: DecisionVersionView = { ...V2, decidedBy: { kind: 'member', user: { ...JOSEPH, name: DELETED, formerMember: true } }, enteredBy: { userId: 'u-owner', name: 'Olive O.', formerMember: false } };
  const MINE_BY_JOSEPH: DecisionDraft = { ...draftFromCurrent(LISTED, null), date: { day: '26', month: '11', year: '2026' } };

  it('a page\'s listed members and its viewer are heard as the page arrives', () => {
    const onPage = hear(EMPTY, PAGE, null);
    expect(heardName(onPage, JOSEPH.userId)).toBe(JOSEPH.name);
    expect(heardName(onPage, ME.userId)).toBe(ME.name);
  });

  it('a member list arriving after a reply is heard last: the reply\'s earlier name for a listed member does not come back over it', () => {
    const reply: DecisionVersionView = { ...V2, decidedBy: { kind: 'member', user: JOSEPH } };
    const heardReply = hear(hear(EMPTY, PAGE, null), PAGE, reply);
    const renamed = { ...PAGE, members: [{ userId: JOSEPH.userId, name: 'Joseph Kato' }] };
    const after = hear(heardReply, renamed, reply);
    expect(heardName(after, JOSEPH.userId)).toBe('Joseph Kato');
    expect(panelWithLatestNames(renamed, after.names).members).toEqual([{ userId: JOSEPH.userId, name: 'Joseph Kato' }]);
  });

  it('a listed member the tab then hears of as "Deleted user" is named so in the member list and as the current version\'s decider, and nothing else changes', () => {
    const after = hear(hear(EMPTY, LISTED, null), LISTED, afterDeletion);
    const named = panelWithLatestNames(LISTED, after.names);
    expect(named.members).toEqual([{ userId: JOSEPH.userId, name: DELETED }]);
    expect(memberDecider(named.current)).toEqual({ ...JOSEPH, name: DELETED });
    expect({ ...named, members: LISTED.members, current: LISTED.current }).toEqual(LISTED);
  });

  it('the viewer is named by the latest name heard, and keeps their role', () => {
    const reply: DecisionVersionView = { ...V2, enteredBy: { userId: ME.userId, name: 'Amina Nakato', formerMember: false } };
    const named = panelWithLatestNames(PAGE, hear(hear(EMPTY, PAGE, null), PAGE, reply).names);
    expect(named.viewer).toEqual({ ...ME, name: 'Amina Nakato' });
  });

  it('is the same panel when every name it holds is already the latest', () => {
    expect(panelWithLatestNames(PAGE, hear(EMPTY, PAGE, null).names)).toBe(PAGE);
    expect(panelWithLatestNames(PAGE, [])).toBe(PAGE);
    expect(panelWithLatestNames({ ...PAGE, current: null }, [GONE])).toEqual({ ...PAGE, current: null });
  });

  it('the Decided by field names a listed member who is the chosen decider by the latest name heard, once, and no option keeps the earlier name', () => {
    const named = panelWithLatestNames(LISTED, hear(hear(EMPTY, LISTED, null), LISTED, afterDeletion).names);
    const options = deciderOptions(markup(named, MINE_BY_JOSEPH, true, JOSEPH));
    expect(options.filter(([value]) => value === `member:${JOSEPH.userId}`)).toEqual([[`member:${JOSEPH.userId}`, DELETED, true]]);
    expect(options.map(([, text]) => text).filter((text) => text.includes(JOSEPH.name))).toEqual([]);
  });

  it('the who and when line names that listed member by the latest name heard when the fields are closed', () => {
    const withdrawal: DecisionVersionView = { ...WITHDRAWN, enteredBy: { ...JOSEPH, name: DELETED, formerMember: true } };
    const page = panelWithNewest(LISTED, withdrawal);
    const named = panelWithLatestNames(page, hear(hear(EMPTY, LISTED, null), LISTED, withdrawal).names);
    const text = decode(textOf(markup(named, MINE_BY_JOSEPH, false, JOSEPH)));
    expect(text).toContain(`Decided by ${DELETED}, 26 Nov 2026`);
    expect(text).not.toContain(JOSEPH.name);
  });

  it('the form\'s own "You (name)" option carries the viewer\'s latest name', () => {
    const named = panelWithLatestNames(PAGE, [{ userId: ME.userId, name: 'Amina Nakato' }]);
    const options = deciderOptions(markup(named, MINE, true, null));
    expect(options.filter(([value]) => value === `member:${ME.userId}`)).toEqual([[`member:${ME.userId}`, F.you('Amina Nakato'), false]]);
  });
});

/**
 * The card line "Decided by: … Entered by: … on <time>.": DecisionCard draws it on the server, its time in the
 * platform zone; the client form gives only the names before the time (CardEntryNames), by the name the tab heard last. So the
 * zone is formatted once, on the server, and a browser's own zone names cannot differ from the server's at hydration. The
 * protected decision-card.test.tsx ("one zone constant for the card and the history") guards the card's side; this, the form's.
 */
describe('the card line, drawn by the server card with its names from the client form', () => {
  it('the client form formats no zone, so the line\'s time is the server card\'s alone', () => {
    const form = readFileSync('components/decision/DecisionForm.tsx', 'utf8');
    expect(form).not.toContain('PLATFORM_ZONE');
    expect(form).not.toContain("'Africa/Kampala'");
  });
});
