import type { ReactElement } from 'react';
import type { DecisionCardProps } from '@/components/decision/DecisionCard';
import { WithdrawDecision } from '@/components/decision/WithdrawDecision';
import { QuestionFindingLink } from '@/components/findings/QuestionFindingLink';
import { ReadingDecision } from '@/components/question/ReadingDecision';
import { WayOn } from '@/components/question/WayOn';
import { QUESTION_COPY } from '@/lib/question/copy';
import { reasonWords } from '@/lib/question/reasonWords';
import { canWithdrawVersion } from '@/lib/question/draft';

/**
 * What a person who may record gets on a question the personal data answer switched off, in place of the decision card: no
 * form, because the server refuses an answer to it. An answer stored before is read in its own card, with its history, its
 * withdrawal and its finding, which all still work; with none there is no card. Always the way on, which the form's Save row
 * holds otherwise. The sentence that says why is the page's, under the question.
 */
export function SwitchedOffDecision({ data, next, stageHref }: Pick<DecisionCardProps, 'data' | 'next' | 'stageHref'>): ReactElement {
  const { current, question } = data;
  const decision = current !== null && current.status !== 'withdrawn' ? current : null;
  const canRaise = decision !== null && data.canRaiseFinding;
  return (
    <>
      {current === null ? null : (
        <>
          <ReadingDecision orgSlug={data.orgSlug} current={current} historyCount={data.historyCount} historyHref={`${stageHref}/questions/${question.id}/history`}
            seals={data.seals} isScopeQuestion={false} question={question} mainReason={reasonWords(data)(current.reasonCode)} />
          {/* Mounted whenever there is a version, as in the decision card, so after a withdrawal it stays to say so. */}
          <div className="decision-card__more">
            <WithdrawDecision
              key={question.id} orgSlug={data.orgSlug} projectId={data.projectId} stage={data.stage} questionId={question.id}
              current={current} canWithdraw={canWithdrawVersion(data.viewer.role, data.viewer.userId, current, data.projectArchived)} inMoreMenu
            />
          </div>
        </>
      )}
      {data.openFinding === null && !canRaise ? null : (
        <section data-region="finding-link" aria-labelledby="s12-finding-link">
          <h2 id="s12-finding-link">{QUESTION_COPY.headings.findings}</h2>
          <QuestionFindingLink orgSlug={data.orgSlug} projectId={data.projectId} stage={data.stage} questionId={question.id}
            currentVersionId={decision?.id ?? null} openFinding={data.openFinding} canRaise={canRaise} />
        </section>
      )}
      <WayOn next={next} stageHref={stageHref} />
    </>
  );
}
