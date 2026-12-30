import type { ReactElement, ReactNode } from 'react';
import { Term } from '@/components/ui/Definition';
import { ListLink } from '@/components/ui/ListLink';
import { TermTip } from '@/components/ui/TermTip';
import { mustHaveTermTips } from '@/components/question/termTips';
import { STAGE_END_COPY } from '@/lib/question/end/copy';
import type { UnansweredMustHave } from '@/lib/question/unansweredMustHaves';
import type { Stage } from '@/types/record';
import './must-have-list.css';

export type MustHaveListProps = {
  /** The project's address, `/orgs/<slug>/projects/<id>`. */
  base: string;
  stage: Stage;
  questions: readonly UnansweredMustHave[];
  heading: ReactNode;
  /** The (i) of a term the heading defines. It stands in the heading, outside the words that name the list. */
  headingTip?: ReactElement;
  /** The heading's level, one under the heading the list stands in. */
  level: 2 | 3 | 4;
  /** The other questions that should have an answer by now, folded under the list; `othersLabel` is the fold's words. */
  others?: readonly UnansweredMustHave[];
  othersLabel?: string;
  /** Where only the others are there: a heading over their fold, with `headingTip`, and the fold's words under it. */
  othersHeading?: { heading: ReactNode; label: string };
  /** The page's own words ahead of the list, so a term they already use is not defined again in it. */
  before: readonly string[];
};

/**
 * A stage's must-have questions with no answer, each a link to its question: on the stage page, the end-of-stage screen and
 * page 1 of the working report. Where questions have due points, the others that are due stand in a fold after them. It only reads:
 * nothing is raised, stored or blocked by it. With no question it draws nothing, neither the heading nor a container. The list keeps role="list" because Safari drops the role from a list with no markers.
 */
export function MustHaveList({ base, stage, questions, heading, headingTip, level, before, others = [], othersLabel, othersHeading }: MustHaveListProps): ReactElement | null {
  if (questions.length === 0 && others.length === 0) return null;
  const Heading = `h${level}` as const;
  const headingId = `must-haves-${stage}`;
  const tips = mustHaveTermTips(before, [...questions, ...others]);
  const item = (q: UnansweredMustHave) => {
    const terms = tips[q.questionId] ?? [];
    return (
      <li key={q.questionId}>
        <ListLink href={`${base}/stages/${stage}/questions/${q.questionId}`}>
          <span className="must-haves__number">{q.number}</span>{' '}
          <span>{terms.reduceRight<ReactNode>((words, t) => <Term of={t}>{words}</Term>, q.text)}</span>
        </ListLink>
        {/* A term's (i) after the link, never inside it, as on a question's row. */}
        {terms.map((t) => <TermTip key={t.id} of={t} id={`must-have-term-tip-${stage}-${t.id}`} label={STAGE_END_COPY.whatMeans(t.term)} />)}
      </li>
    );
  };
  return (
    <div className="must-haves">
      {questions.length === 0 ? null : (
        <>
          <Heading className="must-haves__heading"><span id={headingId}>{heading}</span>{headingTip}</Heading>
          <ul className="must-haves__items" role="list" aria-labelledby={headingId} data-must-haves={stage}>{questions.map(item)}</ul>
        </>
      )}
      {questions.length > 0 || othersHeading === undefined ? null : <Heading className="must-haves__heading"><span>{othersHeading.heading}</span>{headingTip}</Heading>}
      {others.length === 0 ? null : (
        <details className="must-haves__others" data-also-due={stage}>
          <summary>{questions.length === 0 && othersHeading !== undefined ? othersHeading.label : othersLabel}</summary>
          <ul className="must-haves__items" role="list">{others.map(item)}</ul>
        </details>
      )}
    </div>
  );
}
