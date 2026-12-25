import { describe, expect, it } from 'vitest';
import type { OrgRole } from '@prisma/client';
import { GRANTS, can } from '@/lib/authz/policy';
import { sealStep, sealStepTexts, type SealStepState } from '@/lib/review/sealStep';
import { REVIEW_COPY } from '@/lib/review/copy';
import type { SealView, StageReviewView } from '@/types/api';
import * as TERMS from '@/lib/vocabulary/terms';
import { ROLE_IDS, termPattern } from '@/lib/vocabulary/firstUse';
import type { VocabularyEntry } from '@/lib/vocabulary/types';

/**
 * SRS FR-DOC-09 clause 10: what the seal step of a stage shows each role, as a pure function of the role,
 * the stage's reviews and whether the project is archived. The key review is the newest with no seal, else the newest.
 */

const ROLES = Object.keys(GRANTS) as OrgRole[];

const SEAL: SealView = {
  id: 's1', reviewId: 'r1', sealNumber: 1, fingerprint: 'a'.repeat(64), sealedBy: { userId: 'u1', name: 'Grace A.', formerMember: false },
  sealedByRole: 'reviewer', sealedAt: '2026-11-02T07:42:00.000Z', contentSemver: '0.0.1-fixture', bytesMatch: true,
};
const review = (n: number, over: Partial<StageReviewView> = {}): StageReviewView => ({
  id: `r${n}`, projectId: 'p1', stage: 'pre-processing', numberInStage: n, name: `Pre-processing review ${n}`, preparedFor: null,
  openedBy: { userId: 'u2', name: 'Amina N.', formerMember: false }, openedAt: '2026-10-30T08:00:00.000Z',
  latestSeal: null, changedSinceLatestSeal: false, changed: null, preparedForErased: null, latestSealUnreadable: false, ...over,
});
const sealed = (n: number) => review(n, { latestSeal: { ...SEAL, id: `s${n}`, reviewId: `r${n}` } });
const sealedChanged = (n: number) => review(n, {
  latestSeal: { ...SEAL, id: `s${n}`, reviewId: `r${n}` }, changedSinceLatestSeal: true,
  changed: { sealNumber: 1, changedQuestions: ['Q-PP-01'], changedFindings: [] },
});

/** A latest seal that no longer holds together: unreadable, or its bytes do not match. */
const damagedUnreadable = (n: number) => review(n, { latestSeal: { ...SEAL, id: `s${n}`, reviewId: `r${n}` }, latestSealUnreadable: true });
const damagedBytes = (n: number) => review(n, { latestSeal: { ...SEAL, id: `s${n}`, reviewId: `r${n}`, bytesMatch: false } });

/**
 * The columns of TABLE: an archived project shows no seal step at all, whatever its reviews, so every archived column
 * is hidden throughout.
 */
const COLUMNS: Record<string, { reviews: StageReviewView[]; archived: boolean }> = {
  none: { reviews: [], archived: false },
  open: { reviews: [review(1)], archived: false },
  sealedUnchanged: { reviews: [sealed(1)], archived: false },
  sealedChanged: { reviews: [sealedChanged(1)], archived: false },
  archivedNone: { reviews: [], archived: true },
  archivedOpen: { reviews: [review(1)], archived: true },
  archivedSealed: { reviews: [sealed(1)], archived: true },
  archivedSealedChanged: { reviews: [sealedChanged(1)], archived: true },
  damaged: { reviews: [damagedUnreadable(1)], archived: false },
  damagedBytes: { reviews: [damagedBytes(1)], archived: false },
  archivedDamaged: { reviews: [damagedUnreadable(1)], archived: true },
};

const TABLE: Record<OrgRole, Record<keyof typeof COLUMNS, SealStepState>> = {
  assessor: {
    none: { kind: 'ask' }, open: { kind: 'waiting', reviewId: 'r1' }, sealedUnchanged: { kind: 'sealed' }, sealedChanged: { kind: 'waiting', reviewId: 'r1' },
    archivedNone: { kind: 'hidden' }, archivedOpen: { kind: 'hidden' }, archivedSealed: { kind: 'hidden' }, archivedSealedChanged: { kind: 'hidden' },
    damaged: { kind: 'damaged', action: 'ask', reviewId: 'r1' }, damagedBytes: { kind: 'damaged', action: 'ask', reviewId: 'r1' }, archivedDamaged: { kind: 'hidden' },
  },
  reviewer: {
    none: { kind: 'hidden' }, open: { kind: 'seal', reviewId: 'r1' }, sealedUnchanged: { kind: 'sealed' }, sealedChanged: { kind: 'seal', reviewId: 'r1' },
    archivedNone: { kind: 'hidden' }, archivedOpen: { kind: 'hidden' }, archivedSealed: { kind: 'hidden' }, archivedSealedChanged: { kind: 'hidden' },
    damaged: { kind: 'damaged', action: 'seal', reviewId: 'r1' }, damagedBytes: { kind: 'damaged', action: 'seal', reviewId: 'r1' }, archivedDamaged: { kind: 'hidden' },
  },
  owner: {
    none: { kind: 'open_and_seal' }, open: { kind: 'seal', reviewId: 'r1' }, sealedUnchanged: { kind: 'sealed' }, sealedChanged: { kind: 'seal', reviewId: 'r1' },
    archivedNone: { kind: 'hidden' }, archivedOpen: { kind: 'hidden' }, archivedSealed: { kind: 'hidden' }, archivedSealedChanged: { kind: 'hidden' },
    damaged: { kind: 'damaged', action: 'seal', reviewId: 'r1' }, damagedBytes: { kind: 'damaged', action: 'seal', reviewId: 'r1' }, archivedDamaged: { kind: 'hidden' },
  },
  admin: {
    none: { kind: 'open_and_seal' }, open: { kind: 'seal', reviewId: 'r1' }, sealedUnchanged: { kind: 'sealed' }, sealedChanged: { kind: 'seal', reviewId: 'r1' },
    archivedNone: { kind: 'hidden' }, archivedOpen: { kind: 'hidden' }, archivedSealed: { kind: 'hidden' }, archivedSealedChanged: { kind: 'hidden' },
    damaged: { kind: 'damaged', action: 'seal', reviewId: 'r1' }, damagedBytes: { kind: 'damaged', action: 'seal', reviewId: 'r1' }, archivedDamaged: { kind: 'hidden' },
  },
  // SRS FR-DOC-09 clause 10: a Viewer sees the status line, and only the
  // line, while a review is open.
  viewer: {
    none: { kind: 'hidden' }, open: { kind: 'waiting', reviewId: 'r1' }, sealedUnchanged: { kind: 'sealed' }, sealedChanged: { kind: 'hidden' },
    archivedNone: { kind: 'hidden' }, archivedOpen: { kind: 'hidden' }, archivedSealed: { kind: 'hidden' }, archivedSealedChanged: { kind: 'hidden' },
    damaged: { kind: 'damaged', action: 'none', reviewId: 'r1' }, damagedBytes: { kind: 'damaged', action: 'none', reviewId: 'r1' }, archivedDamaged: { kind: 'hidden' },
  },
};

/** The states that put a control on the page, and the permission each control's request or link needs. */
const CONTROL_NEEDS: Partial<Record<SealStepState['kind'], Array<'review:open' | 'review:seal'>>> = {
  ask: ['review:open'], open_and_seal: ['review:open', 'review:seal'], seal: ['review:seal'],
};
/** A damaged seal's control is the seal link or the ask button, with their permissions. */
const needsOf = (s: SealStepState): Array<'review:open' | 'review:seal'> =>
  s.kind === 'damaged' ? (s.action === 'seal' ? ['review:seal'] : s.action === 'ask' ? ['review:open'] : []) : CONTROL_NEEDS[s.kind] ?? [];

describe('the seal step (design G2, FR-DOC-09 clause 10)', () => {
  it('anti-goal 4: every state shown to a role is one it can act on, for every role in GRANTS × the five states', () => {
    expect(ROLES.sort()).toEqual(['admin', 'assessor', 'owner', 'reviewer', 'viewer']);
    for (const role of ROLES) {
      for (const [column, c] of Object.entries(COLUMNS)) {
        const s = sealStep(role, c.reviews, c.archived);
        const needs = needsOf(s);
        // A control only for a role holding every permission its request or link needs.
        expect({ role, column, kind: s.kind, usable: needs.every((a) => can(role, a)) }).toEqual({ role, column, kind: s.kind, usable: true });
        // "waiting" says an Owner, Admin or Reviewer will seal: a role that can seal is shown its seal action instead.
        if (s.kind === 'waiting') expect({ role, column, canSeal: can(role, 'review:seal') }).toEqual({ role, column, canSeal: false });
        // A role holding neither permission sees a status line at most.
        if (!can(role, 'review:open') && !can(role, 'review:seal')) expect(['hidden', 'waiting', 'sealed', 'damaged']).toContain(s.kind);
        // A damaged seal offers its re-seal to a role that can seal, and its re-request only to one that cannot.
        if (s.kind === 'damaged') expect({ role, column, action: s.action }).toEqual({ role, column, action: can(role, 'review:seal') ? 'seal' : can(role, 'review:open') ? 'ask' : 'none' });
      }
    }
  });

  it('the table, cell by cell', () => {
    for (const role of ROLES) {
      for (const [column, c] of Object.entries(COLUMNS)) {
        expect({ role, column, state: sealStep(role, c.reviews, c.archived) }).toEqual({ role, column, state: TABLE[role][column] });
      }
    }
  });

  it('conflict 16: the key review is the newest with no seal, else the newest; an unsealed review 1 beside a sealed review 2 is the open one', () => {
    expect(sealStep('assessor', [review(1), sealed(2)], false)).toEqual({ kind: 'waiting', reviewId: 'r1' });
    expect(sealStep('reviewer', [sealed(2), review(1)], false)).toEqual({ kind: 'seal', reviewId: 'r1' });
    expect(sealStep('reviewer', [review(1), review(3), sealed(2)], false)).toEqual({ kind: 'seal', reviewId: 'r3' });
    expect(sealStep('owner', [sealed(1), sealedChanged(2)], false)).toEqual({ kind: 'seal', reviewId: 'r2' });
    expect(sealStep('owner', [sealedChanged(1), sealed(2)], false)).toEqual({ kind: 'sealed' });
  });

  it('fix round 1, Important 3: a damaged latest seal says the damage first, for every role; then a role that can seal re-seals, an Assessor asks again, a Viewer reads the line only', () => {
    for (const d of [damagedUnreadable(1), damagedBytes(1)]) {
      expect(sealStep('reviewer', [d], false)).toEqual({ kind: 'damaged', action: 'seal', reviewId: 'r1' });
      expect(sealStep('owner', [d], false)).toEqual({ kind: 'damaged', action: 'seal', reviewId: 'r1' });
      expect(sealStep('admin', [d], false)).toEqual({ kind: 'damaged', action: 'seal', reviewId: 'r1' });
      expect(sealStep('assessor', [d], false)).toEqual({ kind: 'damaged', action: 'ask', reviewId: 'r1' });
      expect(sealStep('viewer', [d], false)).toEqual({ kind: 'damaged', action: 'none', reviewId: 'r1' });
    }
    // Changed since as well as damaged: the damage is still said first.
    expect(sealStep('assessor', [review(1, { latestSeal: { ...SEAL, bytesMatch: false }, changedSinceLatestSeal: true })], false)).toEqual({ kind: 'damaged', action: 'ask', reviewId: 'r1' });
    // Never the waiting line: it would say a review was opened.
    for (const role of ROLES) expect(sealStep(role, [damagedUnreadable(1)], false).kind).not.toBe('waiting');
    // An open review beside the damaged one is the key review: the step is about it.
    expect(sealStep('assessor', [damagedUnreadable(1), review(2)], false)).toEqual({ kind: 'waiting', reviewId: 'r2' });
  });

  it('fix round 1: "seal" and "stage review" are the only terms the step\'s words use that the vocabulary defines at first use (roles aside), so listing them in routeTermTips suppresses no row\'s (i) the step does not itself define', () => {
    const checked = (Object.values(TERMS) as VocabularyEntry[]).filter((t) => t.defineOnFirstUse && !(ROLE_IDS as readonly string[]).includes(t.id));
    const states: SealStepState[] = [{ kind: 'hidden' }, { kind: 'ask' }, { kind: 'waiting', reviewId: 'r1' }, { kind: 'open_and_seal' }, { kind: 'seal', reviewId: 'r1' }, { kind: 'sealed' },
      { kind: 'damaged', action: 'seal', reviewId: 'r1' }, { kind: 'damaged', action: 'ask', reviewId: 'r1' }, { kind: 'damaged', action: 'none', reviewId: 'r1' }];
    for (const state of states) {
      const used = checked.filter((t) => sealStepTexts(state).some((text) => termPattern(t.term).test(text))).map((t) => t.id);
      const terms = state.kind === 'hidden' || state.kind === 'sealed' ? [] : state.kind === 'ask' ? ['stage-review']
        : state.kind === 'waiting' || (state.kind === 'damaged' && state.action === 'ask') ? ['seal', 'stage-review'] : ['seal'];
      expect({ state, used: used.sort() }).toEqual({ state, used: terms });
    }
  });

  it('G2: each state reads its words, verbatim; hidden reads nothing', () => {
    const C = REVIEW_COPY.sealStep;
    expect(C.ask).toBe('Open a stage review');
    expect(C.waiting).toBe('This stage has a stage review to seal. The platform does not tell anyone, so ask an Owner, an Admin or a Reviewer to seal it.');
    expect(C.seal).toBe('Seal this stage');
    expect(C.openAndSeal).toBe('Open a review to seal this stage');
    expect(sealStepTexts({ kind: 'hidden' })).toEqual([]);
    expect(sealStepTexts({ kind: 'ask' })).toEqual([C.ask]);
    expect(sealStepTexts({ kind: 'waiting', reviewId: 'r1' })).toEqual([C.waiting]);
    expect(sealStepTexts({ kind: 'seal', reviewId: 'r1' })).toEqual([C.seal]);
    expect(sealStepTexts({ kind: 'open_and_seal' })).toEqual([C.openAndSeal]);
    expect(sealStepTexts({ kind: 'sealed' })).toEqual([C.sealed]);
    // The damage line is the existing one (REVIEW_COPY.state.damaged, as reviewStateLine says it), then the control.
    expect(sealStepTexts({ kind: 'damaged', action: 'seal', reviewId: 'r1' })).toEqual([REVIEW_COPY.state.damaged, C.seal]);
    expect(sealStepTexts({ kind: 'damaged', action: 'ask', reviewId: 'r1' })).toEqual([REVIEW_COPY.state.damaged, C.ask]);
    expect(sealStepTexts({ kind: 'damaged', action: 'none', reviewId: 'r1' })).toEqual([REVIEW_COPY.state.damaged]);
  });
});
