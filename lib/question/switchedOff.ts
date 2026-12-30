import type { KeptDraftProps } from '@/components/decision/KeptDraftPanel';
import { questionApplies, reasonLabels, runningContent } from '@/lib/content/loader';
import { STATUSES } from '@/lib/decision/rules';
import { answerLabel } from '@/lib/question/answerWords';
import { draftFromCurrent, draftKeyFor } from '@/lib/question/draft';
import type { QuestionPanelData } from '@/lib/question/panel';

/**
 * Whether the team's answer to the personal data question switches this question off: the page then says so and offers no
 * form, and the server refuses an answer (409 `question_does_not_apply`, lib/data/decisions.ts). Server only: it reads the
 * running content.
 */
export function switchedOff(data: Pick<QuestionPanelData, 'runningQuestion' | 'gateAnswer'>): boolean {
  return data.gateAnswer === 'no' && !questionApplies(runningContent(), data.runningQuestion.id, data.gateAnswer);
}

/**
 * What the page hands KeptDraft on such a question: this account's draft key, and words for the ids and codes a draft holds.
 * A person who may record already gets the members' names with the form; a reader gets only their own.
 */
export function keptDraftProps(data: QuestionPanelData): Omit<KeptDraftProps, 'failed' | 'unreadable'> {
  const labelsOf = (q: Pick<QuestionPanelData['question'], 'answerLabels'>) => Object.fromEntries(STATUSES.map((s) => [s, answerLabel(q, s)])) as KeptDraftProps['labels']['status'];
  const partsOf = Object.fromEntries([...(data.current === null ? [] : [[data.current.content.semver, data.question] as const]), [data.contentSemver, data.runningQuestion] as const]
    .flatMap(([semver, q]) => (q.answerParts === undefined ? [] : [[semver, q.answerParts.map(({ id, label, choices }) => ({ id, label, ...(choices !== undefined && { choices: choices.map((c) => ({ code: c.code, label: c.label })) }) }))]])));
  const waivedOf = Object.fromEntries([...(data.current === null ? [] : [[data.current.content.semver, data.question] as const]), [data.contentSemver, data.runningQuestion] as const]
    .flatMap(([semver, q]) => (q.waived === undefined ? [] : [[semver, q.waived.label]])));
  const people = data.canWrite ? [...data.members, ...(data.formerDeciders ?? [])] : [];
  return {
    draftKey: draftKeyFor(data), canSave: data.canWrite,
    currentVersionNumber: data.current?.versionNumber ?? null, currentEvidenceIds: draftFromCurrent(data, null).evidenceIds,
    labels: {
      status: labelsOf({}),
      statusOf: {
        ...(data.current !== null && data.current.status !== 'withdrawn' ? { [data.current.content.semver]: labelsOf(data.question) } : {}),
        [data.contentSemver]: labelsOf(data.runningQuestion),
      },
      ...(Object.keys(partsOf).length > 0 && { partsOf }), ...(Object.keys(waivedOf).length > 0 && { waivedOf }),
      reasonCode: reasonLabels(),
      person: Object.fromEntries([...people, data.viewer].map((m) => [m.userId, m.name])),
    },
  };
}
