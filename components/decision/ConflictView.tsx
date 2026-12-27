'use client';

import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { InlineConfirm } from '@/components/ui/InlineConfirm';
import { NEAREST_INSTANT } from '@/components/ui/revealInView';
import { WITHDRAWAL_CODE_LABELS, deciderLabel } from '@/lib/decision/copy';
import { DECISION_FORM_COPY, discardConsequence } from '@/lib/decision/form/copy';
import { statusText } from '@/lib/question/stageList';
import { answerLabel } from '@/lib/question/answerWords';
import { keptEvidenceLine } from '@/lib/question/draft';
import { formatDeclaredDate, formatTime } from '@/lib/format/dates';
import { evidenceDisplayName } from '@/components/evidence/EvidenceItemText';
import { conflictText } from '@/lib/question/saveOutcome';
import { declaredDateFromParts } from '@/lib/decision/rules';
import type { DecisionDraft } from '@/lib/question/draft';
import type { DecisionVersionView } from '@/types/api';
import type { ContentQuestion } from '@/types/content';
import '@/components/question/workspaceStyles';

const C = DECISION_FORM_COPY.conflict;

export type ConflictViewProps = {
  current: DecisionVersionView; mine: DecisionDraft; viewerId: string;
  /** The running question, whose labels name "your version" as the form's answer cards do. */
  question: Pick<ContentQuestion, 'answerLabels'>;
  /** The question in the content version `current` was saved under (`questionOfVersion`), whose labels name it. */
  currentQuestion?: Pick<ContentQuestion, 'answerLabels'>;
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
function statusWords(v: Pick<DecisionVersionView, 'status' | 'scopeAnswer' | 'withdrawalCode'>, question: Pick<ContentQuestion, 'answerLabels'>): string {
  if (v.status === 'withdrawn') return C.withdrawn(v.withdrawalCode === null ? '' : WITHDRAWAL_CODE_LABELS[v.withdrawalCode]);
  if (v.status !== null) return answerLabel(question, v.status);
  return v.scopeAnswer === null ? C.none : statusText(v);
}

function Column({ title, rows }: { title: string; rows: Array<[string, string]> }): ReactElement {
  return (
    <div>
      <h4>{title}</h4>
      <dl className="conflict-view__list">
        {rows.map(([k, v]) => (
          <div key={k}><dt>{`${k}: `}</dt><dd><bdi>{v}</bdi></dd></div>
        ))}
      </dl>
    </div>
  );
}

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
  const theirs: Array<[string, string]> = [
    [C.status, statusWords(c, p.currentQuestion ?? p.question)],
    // An empty reason prints "None" on both sides, so the rows line up; an erased one shows the erased line.
    [C.reason, c.reasonErased !== null ? C.erased : (c.reason ?? '').trim() === '' ? C.none : (c.reason as string)],
    [C.decidedBy, c.decidedBy === null ? C.none : `${deciderLabel(c.decidedBy, p.viewerId, 'record')}${c.declaredDate ? `, ${formatDeclaredDate(c.declaredDate)}` : ''}`],
    [C.evidence, c.evidence.length === 0 ? C.none : c.evidence.map(evidenceDisplayName).join(', ')],
  ];
  const mine: Array<[string, string]> = [
    [C.status, statusWords({ status: p.mine.status, scopeAnswer: p.mine.scopeAnswer, withdrawalCode: null }, p.question)],
    [C.reason, p.mine.reason.trim() === '' ? C.none : p.mine.reason],
    // A first decision's draft may have no decider yet: say so, never "Decided by: , 14 Nov 2026".
    [C.decidedBy, `${p.mineDecidedBy || C.notChosen}${'field' in mineDate ? '' : `, ${formatDeclaredDate(mineDate.date)}`}`],
    [C.evidence, (p.mineEvidence ?? []).length === 0 ? C.none : (p.mineEvidence ?? []).join(', ')],
    ...((p.mineKeptEvidence ?? 0) > 0 ? [[C.also, keptEvidenceLine(p.mineKeptEvidence ?? 0)] as [string, string]] : []),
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
        <Column title={C.saved(c.versionNumber)} rows={theirs} />
        <Column title={C.mine} rows={mine} />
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
