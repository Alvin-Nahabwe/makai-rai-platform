import type { ReactElement, ReactNode } from 'react';
import { VersionEvidenceList } from '@/components/evidence/VersionEvidenceList';
import { deciderLabel } from '@/lib/decision/copy';
import { formatDay } from '@/lib/format/dates';
import type { EndedDecision } from '@/lib/findings/itemPage';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import { accepterClause } from '@/lib/findings/labels';
import type { ItemDecisionView } from '@/types/api';
import '@/components/question/workspaceStyles';

/** What a decision about an open question holds, and what ended one. Rendered on the server; no client part, so a page that shows one loads no script for it. */
const C = FINDING_ITEMS_COPY.page;
const P = C.decision;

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
  /** A text with its day. An erasure takes the text alone. */
  const dated = (t: ReactNode, on: string | null): ReactNode => (on === null ? t : t !== null ? <>{t}{C.decision.on('', formatDay(on))}</> : d.textsErased === null ? null : P.erasedOn(formatDay(on)));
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
  if (d.kind === 'not_examining') { say(P.goOnWithout, text('goOnWithout')); say(P.bringBack, text('bringBack')); say(P.ends, d.lastDay === null ? P.endsInUse : P.endsBefore(formatDay(d.lastDay))); }
  if (d.kind === 'cannot_establish') { say(P.leavesOpen, text('leavesOpen')); say(P.lookAgain, d.lookAgainOn === null ? null : formatDay(d.lookAgainOn)); say(P.goOn, d.goOn === null ? null : P.goOnWord[d.goOn as keyof typeof P.goOnWord] ?? d.goOn); }
  if (d.kind === 'no_longer_applies') say(P.code, d.code === null ? null : P.codes[d.code as keyof typeof P.codes] ?? d.code);
  if (d.decidedBy !== null) say(P.decidedBy, <><bdi>{deciderLabel(d.decidedBy, '', 'record')}</bdi>{accepterClause(d.decidedBy.kind, d.deciderRole)}{P.recordedOn(formatDay(d.receivedAt))}</>);
  say(P.why, text('reason'));
  say(P.reference, text('reference'));
  if (d.kind === 'accepted') say(P.lastDay, d.lastDay === null ? null : formatDay(d.lastDay));
  if (d.evidence !== null) say(P.record, <VersionEvidenceList orgSlug={orgSlug} items={[d.evidence]} />);
  else if (d.kind === 'exception') say(P.toConfirm, P.noRecord);
  return (
    <>
      <dl className="finding-decision">{rows.map(([label, v]) => <div key={label}><dt>{label}</dt><dd>{v}</dd></div>)}</dl>
      {d.kind === 'accepted' && d.bearer === 'other_people' ? <p className="finding-note">{P.ownEntry}</p> : null}
      {d.textsErased === null ? null : <p className="finding-note">{P.erased(formatDay(d.textsErased.erasedOn))}</p>}
    </>
  );
}

/** What an earlier decision was, and when. */
export const decisionWas = (d: ItemDecisionView): string =>
  (d.kind === 'accepted' || d.kind === 'exception' || d.kind === 'not_examining' ? C.was[d.waiver ? 'waiver' : d.kind](formatDay(d.receivedAt)) : '');

/** What an earlier decision was, and what ended it. */
export function EndedSentence({ e }: { e: EndedDecision }): ReactElement {
  const { decision: d, how, on, word, row } = e;
  const was = decisionWas(d);
  const day = on === null ? '' : formatDay(on);
  let ended: ReactNode;
  switch (how) {
    case 'answer': ended = word === null ? C.ended.withdrawn(day) : C.ended.answer(word, day); break;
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
