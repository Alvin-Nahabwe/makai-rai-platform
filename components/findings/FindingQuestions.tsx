import { Fragment, type ReactElement, type ReactNode } from 'react';
import { DecideOnItems, type DecisionOffer } from '@/components/findings/DecideOnItems';
import { VersionEvidenceList } from '@/components/evidence/VersionEvidenceList';
import { TierWord } from '@/components/findings/TierWord';
import { ListLink } from '@/components/ui/ListLink';
import { deciderLabel } from '@/lib/decision/copy';
import { formatDay } from '@/lib/format/dates';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import type { EndedDecision, ItemOnPage, ItemsOfPage, PageItem } from '@/lib/findings/itemPage';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import { DECIDE_COPY } from '@/lib/findings/items/form/copy';
import { isOver } from '@/lib/findings/itemState';
import { standingWords } from '@/lib/findings/itemWords';
import { accepterClause } from '@/lib/findings/labels';
import type { FindingPageData } from '@/lib/findings/pageData';
import { LIFECYCLE_STAGE_WORDS } from '@/lib/project/labels';
import type { ItemDecisionView } from '@/types/api';

/**
 * S-15's questions of a finding of open items (FR-FND-01, FR-FND-05): how each stands, since when and why, what settles it, the decision that
 * holds, and why an earlier one does not count any more. Rendered on the server; the buttons that open a form are the one client part.
 */
const C = FINDING_ITEMS_COPY.page;
const P = C.decision;
const S = FINDINGS_COPY.separator;

/** A sentence with a person's name inside <bdi>, because a name can hold signs that reorder what follows it. */
function Named({ text, name }: { text: string; name: string }): ReactElement {
  const at = text.indexOf(name);
  return <>{text.slice(0, at)}<bdi>{name}</bdi>{text.slice(at + name.length)}</>;
}

const typed = (d: ItemDecisionView, field: string): string | null => d.texts?.[field] ?? null;

/** Everything a decision holds, for a person who did not make it: for whom, by whom, why and until when. */
export function DecisionPanel({ d, orgSlug }: { d: ItemDecisionView; orgSlug: string }): ReactElement {
  const rows: Array<[string, ReactNode]> = [];
  const say = (label: string, v: ReactNode) => { if (v !== null) rows.push([label, v]); };
  const text = (field: string): ReactNode => { const t = typed(d, field); return t === null ? null : <bdi>{t}</bdi>; };
  const dated = (t: ReactNode, on: string | null): ReactNode => (t === null || on === null ? t : <>{t}{C.decision.on('', formatDay(on))}</>);
  if (d.kind === 'accepted') {
    say(P.affected, d.bearer === 'project' ? P.project : P.others);
    say(P.inCharge, dated(text('inCharge'), d.decidedOn));
    say(P.behalf, text('onBehalfOf'));
  }
  if (d.kind === 'exception') {
    say(P.grantedBy, dated(text('body'), d.decidedOn));
    say(P.covers, text('coverage'));
    say(P.all, d.covers === null ? null : P.coversWord[d.covers]);
    say(P.lastDay, d.lastDay === null ? P.noLastDay : formatDay(d.lastDay));
  }
  if (d.kind === 'not_examining') { say(P.goOnWithout, text('goOnWithout')); say(P.bringBack, text('bringBack')); say(P.ends, P.endsInUse); }
  if (d.kind === 'no_longer_applies') say(P.code, d.code === null ? null : P.codes[d.code as keyof typeof P.codes] ?? d.code);
  if (d.decidedBy !== null) say(P.decidedBy, <><bdi>{deciderLabel(d.decidedBy, '', 'record')}</bdi>{accepterClause(d.decidedBy.kind, d.deciderRole)}{P.on('', formatDay(d.receivedAt))}</>);
  say(P.why, text('reason'));
  say(P.reference, text('reference'));
  if (d.evidence !== null) say(P.record, <VersionEvidenceList orgSlug={orgSlug} items={[d.evidence]} />);
  else if (d.kind === 'exception') say(P.toConfirm, P.noRecord);
  return (
    <>
      <dl className="finding-decision">{rows.map(([label, v]) => <div key={label}><dt>{label}</dt><dd>{v}</dd></div>)}</dl>
      {d.textsErased === null ? null : <p className="finding-note">{P.erased(formatDay(d.textsErased.erasedOn))}</p>}
    </>
  );
}

/** What an earlier decision was, and what ended it. */
export function EndedSentence({ e }: { e: EndedDecision }): ReactElement {
  const { decision: d, how, on, word, row } = e;
  const was = d.kind === 'accepted' || d.kind === 'exception' || d.kind === 'not_examining' ? C.was[d.kind](formatDay(d.receivedAt)) : '';
  const day = on === null ? '' : formatDay(on);
  let ended: ReactNode;
  switch (how) {
    case 'answer': ended = C.ended.answer(word ?? '', day); break;
    case 'last_day': ended = C.ended.lastDay(day); break;
    case 'first_use': ended = C.ended.firstUse(day); break;
    case 'no_stage': ended = C.ended.noStage; break;
    case 'ended': {
      if (row === null) throw new Error(`finding page: decision ${d.id} ended by a row that was not read`);
      const { name } = row.enteredBy;
      const reason = typed(row, 'reason');
      ended = row.code === 'worse' ? <Named text={C.ended.worse(name, day)} name={name} /> : row.code === 'not_all' ? <Named text={C.ended.notAll(name, day)} name={name} />
        : <><Named text={C.ended.byHand(name, day)} name={name} />{reason === null ? null : <> <bdi>{reason}</bdi></>}</>;
      break;
    }
    default: { const never: never = how; throw new Error(`finding page: a decision ended in the unknown way ${JSON.stringify(never)}`); }
  }
  return <p>{was} {ended}</p>;
}

/** Since when the question stands as it does, and why. */
function sinceWords(i: ItemOnPage): string | null {
  const day = (at: string) => formatDay(at);
  if (i.state === 'settled') return i.scope || i.settledBy === null ? C.scope : C.settledOn(i.settledBy.word, day(i.settledBy.at));
  if (i.state === 'withdrawn') return i.settledBy === null ? null : C.withdrawnOn(day(i.settledBy.at));
  if (i.state === 'ended') return null;
  const words: string[] = [];
  if (i.found !== null) {
    const [first, last] = [day(i.found.first), day(i.found.last)];
    words.push(`${FINDING_ITEMS_COPY.found(first, first === last ? null : last)}.`);
    if (i.unfinished) words.push(C.unfinished);
    else if (i.latest !== null && Date.parse(i.latest.at) > Date.parse(i.found.last)) words.push(C.answered(i.latest.word, day(i.latest.at)), C.notCheckedSince);
  } else if (i.latest !== null) words.push(C.answered(i.latest.word, day(i.latest.at)));
  if (i.latest === null) words.push(C.withdrawnStays);
  if (i.state === 'open' && i.dueSince !== null) {
    const { at, because, stage } = i.dueSince;
    words.push(C.since(day(at), because, stage === null ? null : LIFECYCLE_STAGE_WORDS[stage] ?? stage));
  }
  return words.join(' ');
}

const stateOf = (i: PageItem): string => standingWords({ id: i.id, state: i.state, partly: i.beside !== null, until: (i.decision ?? i.beside)?.lastDay ?? null, due: i.due });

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
  // A finding of one problem is headed by its sentence already.
  const headed = items.list.length === 1 && i.sentence === d.title;
  return (
    <li className="finding-question" data-item={i.id} data-question={i.questionId}>
      {headed ? null : <h3><bdi>{i.sentence}</bdi></h3>}
      <p><span className="finding-line__state">{stateOf(i)}</span>{i.tier === null || items.list.length === 1 ? null : <>{S}<TierWord tier={i.tier} /></>}{since === null ? null : <>{S}{since}</>}</p>
      {i.state !== 'open' ? null : <p>{C.settles[items.type]}</p>}
      {i.noControlCovers && i.state === 'open' ? <p className="finding-line__note">{FINDINGS_COPY.areas.noControlCovers}</p> : null}
      {shown === null ? null : <DecisionPanel d={shown} orgSlug={d.orgSlug} />}
      {i.ended === null ? null : <EndedSentence e={i.ended} />}
      {!items.canDecide || over ? null : (
        <DecideOnItems {...formBase(d, items.barred)} offers={end === null ? [] : [{ kind: 'end', label: DECIDE_COPY.open.end, about: i.sentence, questions: null, decisionId: end.id }]} />
      )}
      {i.earlier.length === 0 ? null : (
        <details className="finding-history">
          <summary>{C.earlier(i.earlier.length)}</summary>
          {i.earlier.map((e) => <Fragment key={e.id}><p className="finding-line__state">{C.was[e.kind as keyof typeof C.was]?.(formatDay(e.receivedAt))}</p><DecisionPanel d={e} orgSlug={d.orgSlug} /></Fragment>)}
        </details>
      )}
      {i.href === null ? <p className="finding-line__note">{FINDINGS_COPY.areas.removedLine}</p>
        : <p><ListLink href={i.href}>{over ? C.openQuestion : C.answerAgain}<span className="visually-hidden">{DECIDE_COPY.about(i.sentence)}</span></ListLink></p>}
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
    itemId: i.id, answerNumber: i.answerNumber, sentence: i.sentence, standing: i.decision === null && i.beside === null ? null : stateOf(i), unfinished: i.unfinished, href: i.href,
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
    words.push(W.intro);
    if (items.type === 'required') words.push(items.list.some((i) => i.ruleBehind === 'exception') ? W.ruleException : W.rule);
    if (items.type === 'unknown' && items.canDecide && items.barred !== null) {
      words.push(<>{items.barred === 'in_use' ? W.notExaminingInUse : W.notExaminingNoStage} <ListLink href={projectFormOf(d)}>{C.projectForm}</ListLink></>);
    }
    if (!items.canDecide) words.push(offers.length > 0 ? W.onlyException : W.onlyOwners);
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
