'use client';

import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { InlineConfirm } from '@/components/ui/InlineConfirm';
import { NEAREST_INSTANT } from '@/components/ui/revealInView';
import { WITHDRAWAL_CODE_LABELS, deciderLabel } from '@/lib/decision/copy';
import { CONFLICT_EXCEPTION_COPY as X, CONFLICT_VIEW_COPY, discardConsequence } from '@/lib/decision/form/conflict/copy';
import { FORM_COPY } from '@/lib/decision/form/page/copy';
import { statusText } from '@/lib/question/stageList';
import { answerLabel, type AnswerNames } from '@/lib/question/answerWords';
import { keptEvidenceLine } from '@/lib/question/draft';
import { EXCEPTION_COPY } from '@/lib/findings/exception/copy';
import { EMPTY_EXCEPTION, exceptionDay, type ExceptionDraft } from '@/lib/findings/exceptionBody';
import { formatDay, formatDeclaredDate, formatTime } from '@/lib/format/dates';
import { evidenceDisplayName } from '@/components/evidence/EvidenceItemText';
import { conflictText } from '@/lib/question/saveOutcome';
import { declaredDateFromParts } from '@/lib/decision/rules';
import { askedOf, takesException, type DecisionDraft } from '@/lib/question/draft';
import type { QuestionItems } from '@/lib/question/items';
import { STANDING_COPY } from '@/lib/question/standing/copy';
import type { PanelQuestion } from '@/lib/question/panelQuestion';
import { carryTicks } from '@/lib/question/changedSince';
import { reportClientError } from '@/lib/client/reportClientError';
import { partRows } from '@/lib/question/partRows';
import { PART_ROWS_COPY } from '@/lib/question/parts/copy';
import type { DecisionVersionView } from '@/types/api';
import '@/components/question/workspaceStyles';

const C = { ...FORM_COPY.conflict, ...CONFLICT_VIEW_COPY };

export type ConflictViewProps = {
  current: DecisionVersionView; mine: DecisionDraft; viewerId: string;
  /** The running question, whose labels name "your version" as the form's answer cards do. */
  question: Pick<PanelQuestion, 'answerLabels' | 'waived' | 'answerParts' | 'options' | 'optionsBefore' | 'ruleBehind'>;
  /** The question in the content version `current` was saved under (`questionOfVersion`), whose labels name it and its parts. */
  currentQuestion?: Pick<PanelQuestion, 'answerLabels' | 'waived' | 'answerParts'>;
  /** What the page knows about the question's findings: whether an answer takes an exception, and what it has to say about a decision that stands. */
  items?: QuestionItems;
  /** The words of a reason code, today's or an earlier version's. */
  reasonWords?: (code: string) => string | undefined;
  onSaveMine: () => void; onEditMine: () => void; onDiscard: () => void;
  /** What changed about the question since the person wrote their version (the form's own line), said before the choice. */
  sinceTyped?: ReactNode;
  /** Who "your version" names as the decider and which evidence it holds, as the form knows them (W-4). */
  mineDecidedBy?: string; mineEvidence?: string[];
  /** Evidence ids the restored draft holds that the evidence block cannot name; Save mine attaches them too. */
  mineKeptEvidence?: number;
  /** The browser cannot keep drafts (the form's own state): the confirm says the version goes from this page, not this browser. */
  storageUnavailable?: boolean;
  /** Files still uploading, which Discard stops: the confirm says so. */
  uploading?: number;
};

/**
 * The status words of either side: the given question's label for an answer (the shared word when it has none), the
 * gate's scope answer as statusText words it, and a withdrawal named with its code (as S-13 names it).
 */
function statusWords(v: Pick<DecisionVersionView, 'status' | 'scopeAnswer' | 'withdrawalCode' | 'waived'>, question: AnswerNames): string {
  if (v.status === 'withdrawn') return C.withdrawn(v.withdrawalCode === null ? '' : WITHDRAWAL_CODE_LABELS[v.withdrawalCode]);
  if (v.status !== null) return answerLabel(question, v.status, v.waived);
  return v.scopeAnswer === null ? C.none : statusText(v);
}

/** One line of a side. `same` is what the two sides are compared by, where their words can differ for the same thing. */
type Row = { key: string; label: string; value: string; same: string };

/** A row that the other side does not have, or has with something else in it, is marked by a rule at its edge and a word: with many rows a single change is hard to find. */
function Column({ title, rows, other }: { title: string; rows: readonly Row[]; other: readonly Row[] }): ReactElement {
  return (
    <div>
      <h4>{title}</h4>
      <dl className="conflict-view__list">
        {rows.map((r) => {
          const differs = other.find((o) => o.key === r.key)?.same !== r.same;
          return (
            <div key={r.key} data-differs={differs || undefined}>
              <dt>{`${r.label}: `}</dt>
              <dd><bdi>{r.value}</bdi></dd>
              {/* Its own description: the first one holds the version's words and nothing else. */}
              {differs ? <>{' '}<dd className="conflict-view__differs">{PART_ROWS_COPY.differs}</dd></> : null}
            </div>
          );
        })}
      </dl>
    </div>
  );
}

/** What a stored answer holds and its version does not explain. The view shows a row for it; the server is told once for a page. */
const reportUnreadable = (what: string): void => reportClientError({ kind: 'error', error: Object.assign(new Error(what), { name: 'AnswerPartsUnreadable' }) });

/** The parts of one side, as rows. */
const rowsOfParts = (v: Parameters<typeof partRows>[0], question: ConflictViewProps['question']): Row[] =>
  partRows(v, question, reportUnreadable).map((r) => ({ key: `part:${r.id}`, label: r.label, value: r.value, same: r.code ?? seen(r.value) }));

/** An exception in one row, each box by its name; an empty required box says so. */
function exceptionText(x: ExceptionDraft): string {
  const [granted, last] = [exceptionDay(x.decidedOn), exceptionDay(x.lastDay)];
  const typed = (d: ExceptionDraft['lastDay']): string => [d.day, d.month, d.year].map((t) => t.trim() || '?').join('/').replace('?/?/?', X.empty);
  const covers = { all: EXCEPTION_COPY.coversAll, part: EXCEPTION_COPY.coversPart, not_sure: EXCEPTION_COPY.coversNotSure, '': X.empty }[x.covers];
  return [
    `${X.body}: ${x.body.trim() || X.empty}`, `${X.coverage}: ${x.coverage.trim() || X.empty}`, `${X.covers}: ${covers}`, granted === null ? `${X.noGranted}: ${typed(x.decidedOn)}` : X.granted(formatDay(granted)),
    x.noLastDay ? X.noLastDay : `${X.lastDay}: ${last === null ? typed(x.lastDay) : formatDay(last)}`, ...(x.reference.trim() === '' ? [] : [`${X.reference}: ${x.reference.trim()}`]),
    `${X.letter}: ${x.evidenceId === null ? X.notLinked : X.linked}`,
  ].map((t) => (t.endsWith('.') ? t : `${t}.`)).join(' ');
}

/** A text as a person sees it: the same letters typed another way, or a space at an end, are no difference. */
const seen = (text: string): string => text.normalize('NFC').trim();

/**
 * W-4 (UX-28, FR-DEC-05, M-10): someone saved a newer version after this person started. Both versions side by
 * side, who saved the newer one and when (the same account is named as "you"), and three actions; nothing is
 * merged. The heading takes focus when the view opens, so the change is announced and the person starts here
 * (NFR-A11Y-03). Every record text is a React child, so it is shown as text, never as markup (NFR-SEC-11).
 */
export function ConflictView(p: ConflictViewProps): ReactElement {
  const heading = useRef<HTMLHeadingElement | null>(null);
  // Once, as the view opens. A newer version reaching the open view redraws it in place and leaves focus where the person put
  // it; its sentence below is announced, and an open Discard confirm stays open. Its sentence (`discardConsequence`) names no
  // version, so it stays true, and confirming it opens the form from the newest current version the form knows, which is then
  // that newer one (DecisionForm's `onDiscard`).
  // SC 2.4.11: the heading is brought into view by the shortest scroll that shows its scroll margin (ConflictView.css),
  // so its ring and the card's heading above it are not left above the fold, as a Save from low on the form or a browser's own
  // focus scroll left them. A heading already in view with that margin does not move.
  useEffect(() => {
    const h = heading.current;
    if (h === null) return;
    h.focus({ preventScroll: true });
    h.scrollIntoView?.(NEAREST_INSTANT);
  }, []);
  const [confirming, setConfirming] = useState(false);
  const discardButton = useRef<HTMLButtonElement | null>(null);
  const confirmBox = useRef<HTMLDivElement | null>(null);
  // The confirm opens with focus on its Cancel, the safe choice, so a second press of Enter discards nothing.
  useEffect(() => { if (confirming) confirmBox.current?.querySelector<HTMLButtonElement>('.ui-confirm__actions button')?.focus(); }, [confirming]);
  const c = p.current;
  const mineDate = declaredDateFromParts(p.mine.date);
  const row = (label: string, value: string, same = value): Row => ({ key: label, label, value, same });
  /** The person or the role, and the date: "you" on one side is a name on the other. */
  const decidedAs = (d: { kind: 'member'; userId: string } | { kind: 'outside_role'; role: string } | null, date: string): string => JSON.stringify([d, date]);
  const theirDecider = c.decidedBy === null ? null : c.decidedBy.kind === 'member' ? { kind: 'member' as const, userId: c.decidedBy.user.userId } : { kind: 'outside_role' as const, role: c.decidedBy.role };
  const mineDay = 'field' in mineDate ? '' : formatDeclaredDate(mineDate.date);
  // The ticks by the names that the options have now, and in their order; one that no option has any more stays by its own.
  const ticks = (names: readonly string[]): string[] => { const { ticks: now, lost } = carryTicks(names, p.question); return [...now, ...lost]; };
  const [theirTicks, myTicks] = [ticks(c.optionsInPlace ?? []), ticks(p.mine.optionsInPlace ?? [])];
  const tickRow = (names: string[]): Row[] => (p.question.options === undefined && theirTicks.length + myTicks.length === 0 ? []
    : [row(PART_ROWS_COPY.ticked, names.length === 0 ? PART_ROWS_COPY.noTicks : names.join('; '), JSON.stringify(names))]);
  // Only a "Not yet" or "Not applicable" is sent with a main reason; the form keeps one chosen before the answer was changed.
  const myCode = p.mine.status === 'not_yet' || p.mine.status === 'not_applicable' ? p.mine.reasonCode ?? null : null;
  const theirCode = c.reasonCode ?? null;
  const codeRow = (code: string | null): Row[] => (theirCode === null && myCode === null ? []
    : [row(PART_ROWS_COPY.mainReason, code === null ? C.none : p.reasonWords?.(code) ?? code, code ?? '')]);
  // The saved version says that it is a waiver, and not what its exception holds: the history has that.
  const about = { items: p.items, runningQuestion: { ruleBehind: p.question.ruleBehind } };
  const myException = p.mine.waived === true || takesException(p.mine, about) ? p.mine.exception ?? (p.mine.waived === true ? EMPTY_EXCEPTION : undefined) : undefined;
  const exceptionRow = (waived: boolean, value: string): Row => ({ key: 'exception', label: waived ? X.waiver : X.exception, value, same: value });
  const theirException = c.waived === true ? [exceptionRow(true, X.inHistory)] : myException !== undefined && (c.status === 'partly' || c.status === 'not_yet') ? [exceptionRow(false, X.notKnown)] : [];
  const asks = askedOf(p.mine, about);
  const reply = p.mine.standing?.decisionId === p.items?.standing?.id ? p.mine.standing?.reply : undefined;
  const replyRow = asks === null ? [] : [row(STANDING_COPY.legend[asks], reply === undefined ? C.notChosen : { yes: STANDING_COPY.yes, no: STANDING_COPY.no, not_sure: STANDING_COPY.notSure }[reply])];
  const ids = (evidence: readonly string[]): string => JSON.stringify([...evidence].sort());
  const theirs: Row[] = [
    row(C.status, statusWords(c, p.currentQuestion ?? p.question), `${c.status}:${c.scopeAnswer}:${c.waived === true}`),
    ...tickRow(theirTicks), ...codeRow(theirCode),
    // An empty reason prints "None" on both sides, so the rows line up; an erased one shows the erased line.
    row(C.reason, c.reasonErased !== null ? C.erased : (c.reason ?? '').trim() === '' ? C.none : (c.reason as string), c.reasonErased !== null ? C.erased : seen(c.reason ?? '')),
    ...rowsOfParts(c, p.currentQuestion ?? p.question), ...theirException,
    row(C.decidedBy, c.decidedBy === null ? C.none : `${deciderLabel(c.decidedBy, p.viewerId, 'record')}${c.declaredDate ? `, ${formatDeclaredDate(c.declaredDate)}` : ''}`,
      decidedAs(theirDecider, c.declaredDate ? formatDeclaredDate(c.declaredDate) : '')),
    row(C.evidence, c.evidence.length === 0 ? C.none : c.evidence.map(evidenceDisplayName).join(', '), ids(c.evidence.map((e) => e.id))),
  ];
  const mine: Row[] = [
    row(C.status, statusWords({ status: p.mine.status, scopeAnswer: p.mine.scopeAnswer, withdrawalCode: null, waived: p.mine.waived }, p.question), `${p.mine.status}:${p.mine.scopeAnswer}:${p.mine.waived === true}`),
    ...tickRow(myTicks), ...codeRow(myCode),
    row(C.reason, p.mine.reason.trim() === '' ? C.none : p.mine.reason, seen(p.mine.reason)),
    ...rowsOfParts({ status: p.mine.status, parts: p.mine.parts ?? null, partTextsErased: null }, p.question), ...(myException === undefined ? [] : [exceptionRow(p.mine.waived === true, exceptionText(myException))]), ...replyRow,
    // A first decision's draft may have no decider yet: say so, never "Decided by: , 14 Nov 2026".
    row(C.decidedBy, `${p.mineDecidedBy || C.notChosen}${mineDay === '' ? '' : `, ${mineDay}`}`, decidedAs(p.mine.decidedBy ?? null, mineDay)),
    row(C.evidence, (p.mineEvidence ?? []).length === 0 ? C.none : (p.mineEvidence ?? []).join(', '), ids(p.mine.evidenceIds ?? [])),
    ...((p.mineKeptEvidence ?? 0) > 0 ? [row(C.also, keptEvidenceLine(p.mineKeptEvidence ?? 0))] : []),
  ];
  return (
    <section className="conflict-view" data-region="conflict" aria-labelledby="decision-conflict-heading">
      <h3 id="decision-conflict-heading" tabIndex={-1} ref={heading}>{C.heading}</h3>
      {/* A polite live region from the moment the view opens, so when a newer version reaches the open view its sentence
          is announced, in its own words, with focus left where it is. The sentence is keyed by the version it names, so each new
          version puts a new sentence in and is announced once, even when the words are the same (the same saver within the minute);
          a redraw with no new version keeps the node and announces nothing. */}
      <div aria-live="polite" aria-atomic="true" data-conflict-sentence>
        <p key={c.versionNumber}>{conflictText(c, p.viewerId, formatTime)}</p>
      </div>
      {p.sinceTyped}
      <div className="conflict-view__columns">
        <Column title={C.saved(c.versionNumber)} rows={theirs} other={mine} />
        <Column title={C.mine} rows={mine} other={theirs} />
      </div>
      <div className="conflict-view__actions">
        <Button variant="primary" onClick={p.onSaveMine}>{C.saveMine}</Button>
        <Button variant="secondary" onClick={p.onEditMine}>{C.editMine}</Button>
        {/* While the confirm is open it takes this button's place. */}
        {confirming ? null : <Button variant="secondary" ref={discardButton} onClick={() => setConfirming(true)}>{C.discardMine}</Button>}
      </div>
      {/* Discard deletes the person's version: it is confirmed in place, Cancel first (DESIGN.md, <InlineConfirm>). */}
      {confirming ? (
        <div ref={confirmBox}>
          <InlineConfirm
            objectName={C.discardObject} consequence={discardConsequence({ storageUnavailable: p.storageUnavailable === true, uploading: p.uploading ?? 0 })}
            actionLabel={C.discardMine} destructive onConfirm={p.onDiscard}
            onCancel={() => { setConfirming(false); requestAnimationFrame(() => discardButton.current?.focus()); }}
          />
        </div>
      ) : null}
    </section>
  );
}
