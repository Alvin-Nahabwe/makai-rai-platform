import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FindingView, UserRef } from '@/types/api';
import type { LoadedContent, LoadedQuestion } from '@/types/content';
import { STAGES } from '@/types/record';
import { loadContent } from '@/lib/content/loader';
import { TIER_WORD } from '@/lib/documents/copy';
import { loadFieldMap } from '@/lib/documents/fieldMaps';
import { resolveFields, type DocumentSnapshot, type SealedLine, type SealedStage } from '@/lib/documents/resolve';

/**
 * The lines of an area finding, where the content it was raised under words a gap differently from the content the seal was made on.
 * The mitigation plan writes "When raised:" before the sentence, so the sentence is the raising version's. The tier and the order of
 * the lines, and the short sentences on the cards, stay the sealed content's.
 */
const SEALED = '0.0.3-fixture';
const RAISED = '0.0.3-raised';
const raising = vi.hoisted(() => ({ withoutGap: null as string | null }));
vi.mock('@/lib/content/loader', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/content/loader')>();
  /** The sealed content as another version: each gap in other words, the tiers swapped, the order turned round. */
  const raisedContent = (): LoadedContent => {
    const c = actual.loadContent('0.0.3-fixture');
    const other = (q: LoadedQuestion): LoadedQuestion => (q.gapSentence === undefined ? q : {
      ...q, order: -q.order, tier: q.tier === 'must-have' ? 'good-practice' : 'must-have',
      gapSentence: q.id === raising.withoutGap ? undefined : `Raised words for ${q.id}.`,
    });
    return { ...c, semver: '0.0.3-raised', questions: new Map([...c.questions].map(([id, q]) => [id, other(q)])) };
  };
  return { ...actual, loadContent: (semver: string) => (semver === '0.0.3-raised' ? raisedContent() : actual.loadContent(semver)) };
});
afterEach(() => { raising.withoutGap = null; });

const content = loadContent(SEALED);
const STAGE = 'in-processing' as const;
const CARD_FIELD = 'MC-23';   // prints the short lines of an area finding of this area
const AREA = 'IP-01';
const [FIRST, SECOND] = [...content.questions.values()].filter((q) => q.stage === STAGE && q.primaryArea === AREA).sort((a, b) => a.order - b.order);
const user: UserRef = { userId: 'u', name: 'Asha Assessor', formerMember: false };
const line = (q: LoadedQuestion, status: SealedLine['status'], answer: string | null, raisingSemver = RAISED): SealedLine =>
  ({ id: `ln-${q.id}`, areaFindingId: 'fa', questionId: q.id, raisingVersionId: `dv-${q.id}`, raisingSemver, status, answer });

function fieldText(type: 'mitigation_plan' | 'model_card', fieldId: string, lines: SealedLine[]): string {
  const finding: FindingView = {
    id: 'fa', projectId: 'p', stage: STAGE, source: 'area', questionId: null, decisionVersionId: null, riskArea: AREA, title: null, description: null,
    raisedBy: user, raisedAt: '2026-11-14T08:00:00.000Z', state: 'open', openMitigations: 0, hasNoMitigation: true, overdueMitigations: 0,
  };
  const chosen: SealedStage = {
    stage: STAGE,
    seal: {
      kind: 'sealed', sealId: 's', sealNumber: 1, reviewId: 'r', reviewName: 'Review 1', fingerprint: 'c0ffee00'.repeat(8),
      sealedAt: '2026-11-14T19:00:00.000Z', sealedBy: user, sealedByRole: 'owner', enteredByPeople: 1,
    },
    preparedFor: null, manifest: { format: 'makrai.seal/2', content: { semver: SEALED, contentHash: 'h' }, decisions: [] } as never,
    decisions: new Map(), derived: new Map(), lines, findings: [{ finding, mitigations: [], acceptedRisk: null, events: [] }],
  };
  const snap: DocumentSnapshot = {
    provenance: { kind: 'sealed' }, documentType: type, reviewStage: STAGE, chosen, contents: new Map([['cv1', content]]),
    stages: Object.fromEntries(STAGES.map((s) => [s, s === STAGE ? chosen : null])) as DocumentSnapshot['stages'],
    project: { name: 'Project', description: null, metadata: {} }, organisationName: 'Org', today: '2026-11-14',
    erasures: { evidence: new Map(), findings: new Map(), mitigation_versions: new Map(), accepted_risks: new Map(), stage_reviews: new Map() },
  };
  return resolveFields(loadFieldMap(type), snap, {}).fields.find((f) => f.fieldId === fieldId)?.text ?? '';
}
const tier = (q: LoadedQuestion): string => TIER_WORD[q.tier as keyof typeof TIER_WORD];

describe('the lines of an area finding raised under other words than its seal\'s', () => {
  it('the plan prints the raising version\'s sentence after "When raised:", with the sealed content\'s tier and order', () => {
    const plan = fieldText('mitigation_plan', 'MP-03', [line(SECOND, 'in_place', 'Done'), line(FIRST, 'short', 'Not yet')]);
    const a = `- When raised: Raised words for ${FIRST.id}. Question ${FIRST.id}, answer in this record: Not yet. ${tier(FIRST)}.`;
    const b = `- When raised: Raised words for ${SECOND.id}. Question ${SECOND.id}, answer in this record: Done. ${tier(SECOND)}.`;
    expect(plan).toContain(`${a}\n${b}`);
    expect(plan).not.toContain(FIRST.gapSentence);
  });

  it('a finding raised under the sealed content prints that content\'s sentence', () => {
    expect(fieldText('mitigation_plan', 'MP-03', [line(FIRST, 'withdrawn', null, SEALED)]))
      .toContain(`- When raised: ${FIRST.gapSentence} Question ${FIRST.id}, answer in this record: Withdrawn. ${tier(FIRST)}.`);
  });

  it('a card prints the short lines alone, in the sealed content\'s sentence', () => {
    const card = fieldText('model_card', CARD_FIELD, [line(FIRST, 'short', 'Not yet'), line(SECOND, 'in_place', 'Done')]);
    expect(card).toContain(`- ${FIRST.gapSentence}`);
    expect(card).not.toContain(SECOND.gapSentence);
    expect(card).not.toContain('Raised words');
  });

  it('a raising version with no sentence for the question is refused: the plan never says another version\'s words were said when raised', () => {
    raising.withoutGap = FIRST.id;
    expect(() => fieldText('mitigation_plan', 'MP-03', [line(FIRST, 'short', 'Not yet')])).toThrow(/no sentence for .* in the content it was raised under/);
  });
});
