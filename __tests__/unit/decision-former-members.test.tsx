import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { QuestionPanelData } from '@/lib/question/panel';
import type { LoadedQuestion } from '@/types/content';
import type { DecisionVersionView } from '@/types/api';
import { DELETED_USER_NAME } from '@/lib/data/identity';
import { DELETED_USER, deciderLabel, formerMemberName } from '@/lib/decision/copy';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { QUESTION_COPY } from '@/lib/question/copy';
import { departedLabel } from '@/lib/decision/form/departedDecider';

/**
 * How someone who has left is named (owner, 27 Nov 2026, boxes 2 and 5 of Task 5): "Deleted user" carries no suffix; a named former
 * member keeps "(former member)" everywhere outside the Decided by list; inside the list everyone who has left sits under the heading
 * "Former members", beside "Someone without a platform account", by name alone, and an unnamed one is "A former member".
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh() {} }), usePathname: () => '/x', useParams: () => ({ slug: 'acme' }) }));
const { DecisionFields } = await import('@/components/decision/DecisionFields');
const { draftFromCurrent } = await import('@/lib/question/draft');

describe('a former member\'s name', () => {
  it('the copy\'s "Deleted user" is the name the server writes to a deleted account', () => expect(DELETED_USER).toBe(DELETED_USER_NAME));

  it('"Deleted user" takes no suffix; a named former member keeps it, in every helper the question page uses', () => {
    expect(formerMemberName('Deleted user')).toBe('Deleted user');
    expect(formerMemberName('Joseph K.')).toBe('Joseph K. (former member)');
    expect(DECISION_FORM_COPY.formerMember('Deleted user')).toBe('Deleted user');
    expect(QUESTION_COPY.current.formerMember('Deleted user')).toBe('Deleted user');
    expect(QUESTION_COPY.current.formerMember('Joseph K.')).toBe('Joseph K. (former member)');
    expect(deciderLabel({ kind: 'member', user: { userId: 'u-x', name: 'Deleted user', formerMember: true } }, 'u-me', 'record')).toBe('Deleted user');
    expect(deciderLabel({ kind: 'member', user: { userId: 'u-j', name: 'Joseph K.', formerMember: true } }, 'u-me', 'record')).toBe('Joseph K. (former member)');
    expect(departedLabel({ userId: 'u-x', name: 'Deleted user' })).toBe('Deleted user');
  });

  it('ruling P79: Home prints "Deleted user" with no suffix too, and keeps it after a named former member', async () => {
    const { HOME_COPY } = await import('@/lib/home/copy');
    expect(HOME_COPY.formerMember('Deleted user')).toBe('Deleted user');
    expect(HOME_COPY.formerMember('Joseph K.')).toBe('Joseph K. (former member)');
  });
});

const Q = {
  id: 'Q-PP-01', type: 'likert-5', text: 'q', principle: 'P', gaps: [], expectedPractice: 'x', whyAsked: 'y', reasonPrompt: 'z',
  evidenceExamples: [], stage: 'pre-processing', moduleId: 'M1', moduleTitle: 'M', order: 0,
} as unknown as LoadedQuestion;
const V1: DecisionVersionView = {
  id: 'dv1', projectId: 'p1', stage: 'pre-processing', questionId: 'Q-PP-01', versionNumber: 1, baseVersionNumber: null,
  content: { contentVersionId: 'c1', semver: '0.0.1-fixture', contentHash: 'h' }, status: 'done', scopeAnswer: null,
  optionsInPlace: [], reasonCode: null, reason: 'r', reasonErased: null,
  decidedBy: { kind: 'member', user: { userId: 'u-left', name: 'Joseph K.', formerMember: true } }, declaredDate: '2026-10-12', declaredPrecision: 'day',
  withdrawalCode: null, enteredBy: { userId: 'u-left', name: 'Joseph K.', formerMember: true }, enteredByRole: 'assessor',
  receivedAt: '2026-10-12T07:42:00.000Z', evidence: [],
};
const PANEL: QuestionPanelData = {
  orgSlug: 'acme', projectId: 'p1', projectArchived: false, stage: 'pre-processing', question: Q, runningQuestion: Q,
  position: { index: 0, total: 24, previousId: null, nextId: null }, current: V1, historyCount: 1, seals: [], reasonCodes: [],
  members: [{ userId: 'u-a', name: 'Amani O.' }], viewer: { userId: 'u-me', name: 'Amina N.', role: 'assessor' },
  canWrite: true, canRaiseFinding: true, lastOwnSaveDate: null, openFinding: null, consequence: { kind: 'none' }, gateAnswer: null, contentSemver: '0.0.1-fixture', orgId: 'o1',
  formerDeciders: [{ userId: 'u-gone', name: 'Deleted user' }],
};

describe('the Decided by list', () => {
  it('everyone who has left sits under "Former members", by name alone, after the members and beside "Someone without a platform account"', () => {
    const h = renderToStaticMarkup(<DecisionFields data={PANEL} value={draftFromCurrent(PANEL, null)} errors={[]} disabled={false} onChange={() => {}} whoWhenOpen onOpenWhoWhen={() => {}} />);
    const select = /<select[^>]*id="decision-decided-by"[\s\S]*?<\/select>/.exec(h)![0];
    const group = /<optgroup label="Former members">([\s\S]*?)<\/optgroup>/.exec(select);
    expect(group, 'a "Former members" group').not.toBeNull();
    expect(group![1]).toMatch(/<option value="member:u-left"[^>]*>Joseph K\.<\/option>/);
    expect(group![1]).not.toContain('(former member)');
    // Members come before both groups, and no one who has left is listed among them.
    const ungrouped = select.slice(0, select.indexOf('<optgroup'));
    expect(ungrouped).toContain('Amani O.');
    expect(ungrouped).not.toContain('Joseph K.');
    expect(select).toContain(`<optgroup label="${DECISION_FORM_COPY.noAccountGroup}">`);
    expect(DECISION_FORM_COPY.formerGroup).toBe('Former members');
    expect(DECISION_FORM_COPY.formerUnnamed).toBe('A former member');
  });
});
