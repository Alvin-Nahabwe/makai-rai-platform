import { Fragment, type ReactElement, type ReactNode } from 'react';
import { DecideOnItems, type DecisionOffer } from '@/components/findings/DecideOnItems';
import { DecisionPanel, decisionWas, EndedSentence } from '@/components/findings/DecisionPanel';
import { TierWord } from '@/components/findings/TierWord';
import { ListLink } from '@/components/ui/ListLink';
import { formatDay } from '@/lib/format/dates';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import type { AnswerOnPage, ItemOnPage, ItemsOfPage, PageItem } from '@/lib/findings/itemPage';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import { DECIDE_COPY } from '@/lib/findings/items/form/copy';
import { isOver } from '@/lib/findings/itemState';
import { byMistake, standingWords } from '@/lib/findings/itemWords';
import type { FindingPageData } from '@/lib/findings/pageData';
import { LIFECYCLE_STAGE_WORDS } from '@/lib/project/labels';
import type { ItemDecisionView } from '@/types/api';

/**
 * S-15's questions of a finding of open items (FR-FND-01, FR-FND-05): how each stands, since when and why, what settles it, the decision that
 * holds, and why an earlier one does not count any more. Rendered on the server; the buttons that open a form are the one client part.
 */
const C = FINDING_ITEMS_COPY.page;
const S = FINDINGS_COPY.separator;

/** A sentence on an answer, and what its check showed. */
const withResult = (sentence: string, a: AnswerOnPage): string => (a.result === null ? sentence : `${sentence} ${C.result(a.result)}`);

/** Since when the question stands as it does, and why. */
function sinceWords(i: ItemOnPage): string | null {
  const day = (at: string) => formatDay(at);
  if (i.state === 'settled') return i.scope || i.settledBy === null ? C.scope : withResult(C.settledOn(i.settledBy.word, day(i.settledBy.at)), i.settledBy);
  if (i.state === 'withdrawn') return i.settledBy === null ? null : C.withdrawnOn(day(i.settledBy.at));
  if (i.state === 'ended') {
    const at = i.latest?.at ?? i.withdrawnAt;
    if (at === null || i.decision === null || at <= i.decision.receivedAt) return null;
    return i.latest === null ? C.withdrawnOn(day(at)) : withResult(C.answeredAgain(i.latest.word, day(at)), i.latest);
  }
  const words: string[] = [];
  if (i.found !== null) {
    const [first, last] = [day(i.found.first), day(i.found.last)];
    words.push(`${FINDING_ITEMS_COPY.found(first, first === last ? null : last)}.`);
    if (i.unfinished) words.push(C.unfinished);
    else if (i.latest !== null && Date.parse(i.latest.at) > Date.parse(i.found.last)) words.push(withResult(C.answered(i.latest.word, day(i.latest.at)), i.latest), ...(i.unchecked ? [C.notCheckedSince] : []));
  } else if (i.latest !== null) words.push(withResult(C.answered(i.latest.word, day(i.latest.at)), i.latest));
  if (i.latest?.changed) words.push(C.changedSince);
  if (i.latest === null) words.push(C.withdrawnStays);
  if (i.state === 'open' && i.dueSince !== null) {
    const { at, because, stage } = i.dueSince;
    words.push(C.since(day(at), because, stage === null ? null : LIFECYCLE_STAGE_WORDS[stage] ?? stage));
  }
  return words.join(' ');
}

const stateOf = (i: PageItem): string => standingWords({ id: i.id, state: i.state, partly: i.beside !== null, until: (i.decision ?? i.beside)?.lastDay ?? null, due: i.due, mistake: byMistake(i.decision) });

/** The decision that a person may end by hand: the one that holds, the one beside an open question, or the one that waits for the project's stage. */
export const endable = (i: ItemOnPage): ItemDecisionView | null =>
  (i.state === 'ended' ? null : i.decision ?? i.beside ?? (i.ended?.how === 'no_stage' ? i.ended.decision : null));

type FormBase = Pick<Parameters<typeof DecideOnItems>[0], 'orgSlug' | 'projectId' | 'findingId' | 'members' | 'viewer' | 'barred'>;
export const formBase = (d: FindingPageData, barred: FormBase['barred']): FormBase =>
  ({ orgSlug: d.orgSlug, projectId: d.projectId, findingId: d.detail.id, members: d.members.map(({ userId, name }) => ({ userId, name })), viewer: d.viewer, barred });

function Question({ d, items, i }: { d: FindingPageData; items: ItemsOfPage; i: PageItem }): ReactElement {
  const since = sinceWords(i);
  const shown = i.decision ?? i.beside;
  const end = endable(i);
  const over = isOver(i.state);
  // One that waits for the project's stage counts again, so it is shown; one that is over is the first of the earlier ones.
  const waits = i.ended?.how === 'no_stage' ? i.ended.decision : null;
  const earlier = i.ended === null || waits !== null || i.earlier.some((e) => e.id === i.ended?.decision.id) ? i.earlier : [i.ended.decision, ...i.earlier];
  // A finding of one problem is headed by its sentence already.
  const headed = items.list.length === 1 && i.sentence === d.title;
  return (
    <li className="finding-question" data-item={i.id} data-question={i.questionId}>
      {headed ? null : <h3><bdi>{i.sentence}</bdi></h3>}
      <p><span className="finding-line__state">{stateOf(i)}</span>{i.tier === null || items.list.length === 1 ? null : <>{S}<TierWord tier={i.tier} /></>}{since === null ? null : <>{S}{since}</>}</p>
      {i.state !== 'open' ? null : <p>{C.settles[items.type === 'unknown' && !i.asksResult ? 'unknownNoResult' : items.type]}</p>}
      {i.noControlCovers && i.state === 'open' ? <p className="finding-line__note">{FINDINGS_COPY.areas.noControlCovers}</p> : null}
      {shown === null ? null : <DecisionPanel d={shown} orgSlug={d.orgSlug} />}
      {i.ended === null ? null : <EndedSentence e={i.ended} />}
      {waits === null ? null : <DecisionPanel d={waits} orgSlug={d.orgSlug} />}
      {/* Kept in its place when the question is over, so that a form somebody is writing in keeps its text. */}
      {!items.canDecide ? null : (
        <DecideOnItems {...formBase(d, items.barred)} offers={end === null || over ? [] : [{ kind: 'end', label: DECIDE_COPY.open.end, about: i.sentence, questions: null, decisionId: end.id }]} />
      )}
      {earlier.length === 0 ? null : (
        <details className="finding-history">
          <summary>{C.earlier(earlier.length)}</summary>
          {earlier.map((e) => <Fragment key={e.id}><p className="finding-line__state">{decisionWas(e)}</p><DecisionPanel d={e} orgSlug={d.orgSlug} /></Fragment>)}
        </details>
      )}
      {i.href === null ? <p className="finding-line__note">{FINDINGS_COPY.areas.removedLine}</p>
        : <p><ListLink href={i.href}>{over || !items.canExcept ? C.openQuestion : C.answerAgain}<span className="visually-hidden">{DECIDE_COPY.about(i.sentence)}</span></ListLink></p>}
    </li>
  );
}

export function FindingQuestions({ d, items }: { d: FindingPageData; items: ItemsOfPage }): ReactElement {
  const waitsForStage = items.barred === 'no_stage' && items.list.some((i) => i.due !== null && !isOver(i.state));
  return (
    <section aria-labelledby="f-lines" className="finding-section">
      <h2 id="f-lines">{C.heading}</h2>
      {waitsForStage ? <p className="finding-note">{C.noStage} <ListLink href={projectFormOf(d)}>{C.projectForm}</ListLink></p> : null}
      <ul className="finding-questions">{items.list.map((i) => <Question key={i.id} d={d} items={items} i={i} />)}</ul>
    </section>
  );
}

const projectFormOf = (d: FindingPageData): string => `/orgs/${d.orgSlug}/projects/${d.projectId}/edit`;

/** The decisions that the finding's type allows, each with the questions it can be about, for what this person may do. */
export function offersOf(items: ItemsOfPage): DecisionOffer[] {
  const still = items.list.filter((i) => !isOver(i.state));
  const asked = (i: PageItem) => ({
    itemId: i.id, answerNumber: i.answerNumber, sentence: i.sentence, standing: i.decision === null && i.beside === null ? null : stateOf(i), comesBack: i.comesBack, notDue: i.notDue, href: i.href,
  });
  const offer = (kind: keyof typeof DECIDE_COPY.open & DecisionOffer['kind'], of: PageItem[]): DecisionOffer[] => (of.length === 0 ? [] : [{ kind, label: DECIDE_COPY.open[kind], questions: of.map(asked) }]);
  return [
    ...(items.canExcept && items.type === 'required' ? offer('exception', still.filter((i) => i.ruleBehind === 'exception')) : []),
    ...(!items.canDecide ? [] : [
      ...(items.type === 'unknown' ? (items.barred === null ? offer('not_examining', still) : []) : items.type === 'required' ? [] : offer('accepted', still)),
      ...offer('no_longer_applies', still),
    ]),
  ];
}

/** "Record a decision instead": what this person may record about the questions, or who may. */
export function DecideSection({ d, items }: { d: FindingPageData; items: ItemsOfPage }): ReactElement {
  const W = C.decide;
  const offers = offersOf(items);
  const over = items.list.every((i) => isOver(i.state));
  const words: ReactNode[] = [];
  if (!over && d.archived) words.push(W.archived);
  else if (!over) {
    const exception = items.type === 'required' && items.list.some((i) => i.ruleBehind === 'exception');
    // Nobody can record why the work is not done where a rule asks for it, or where the check can no longer be put off.
    const canWait = items.type !== 'required' && !(items.type === 'unknown' && items.barred !== null);
    words.push(canWait ? `${W.intro} ${W.why}` : W.intro);
    if (items.type === 'required') words.push(exception && items.canExcept ? W.ruleException : W.rule);
    if (items.type === 'unknown' && items.canDecide && items.barred !== null) {
      words.push(<>{items.barred === 'in_use' ? W.notExaminingInUse : W.notExaminingNoStage} <ListLink href={projectFormOf(d)}>{C.projectForm}</ListLink></>);
    }
    if (!items.canDecide) words.push(!exception ? W.onlyOwners : items.canExcept ? W.onlyException : W.whoException);
  }
  return (
    <section aria-labelledby={over ? undefined : 'f-decide'} className="finding-section">
      {over ? null : <h2 id="f-decide">{W.heading}</h2>}
      {words.map((x, n) => <p key={n}>{x}</p>)}
      {/* Kept in its place whatever is offered: it holds the line that says a decision was saved. */}
      {items.canDecide || items.canExcept ? <DecideOnItems key="decide" {...formBase(d, items.barred)} offers={offers} /> : null}
    </section>
  );
}
