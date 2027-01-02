'use client';

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactElement, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EvidenceBlock } from '@/components/evidence/EvidenceBlock';
import { ConflictOnDemand } from '@/components/decision/ConflictOnDemand';
import { DecisionFields, FIELD_LABEL, FIELD_TARGET, fieldTarget, isWhoWhenError, whoWhenUnreadable } from '@/components/decision/DecisionFields';
import { SaveStatus, unsavedShown } from '@/components/decision/SaveStatus';
import { HELD_ON_SAVE, SaveHeldContext } from '@/components/decision/SaveHeld';
import { cardScroller, SCROLLER_ATTRIBUTE, scrollerView } from '@/components/decision/scroller';
import { Button } from '@/components/ui/Button';
import { ChangedSince } from '@/components/decision/ChangedSince';
import { Callout } from '@/components/ui/Callout';
import { Definition, Term } from '@/components/ui/Definition';
import { TermTip } from '@/components/ui/TermTip';
import { decisionFormNote } from '@/lib/authz/permissionNotes';
import { signInAgainHref } from '@/lib/auth/idle';
import { openDraftStore, type DraftStore, type StoredDraft } from '@/lib/client/drafts';
import { announceDraftRemoved, onDraftsChanged } from '@/lib/client/draftEvents';
import { heldStorage } from '@/lib/client/heldStorage';
import { requestIdFor, sendWrite, type RetryState } from '@/lib/client/retrySafeWrite';
import { findingNote, formerMemberName, OUTSIDE_ROLE_LABELS, deciderLabel, problemCount, problemSummary, savedMessage } from '@/lib/decision/copy';
import { answerLabel, questionOfVersion } from '@/lib/question/answerWords';
import { answerKey, type QuestionItems } from '@/lib/question/items';
import { boxErrors } from '@/components/decision/AnswerPartsOnDemand';
import { isBoxField } from '@/lib/decision/form/partTarget';
import { reasonWords } from '@/lib/question/reasonWords';
import { FORM_COPY, discardedLine } from '@/lib/decision/form/page/copy';
import { departedDeciders, departedLabel, hear, memberDecider, panelWithLatestNames, withLatestNames, type Heard } from '@/lib/decision/form/departedDecider';
import { panelWithNewest } from '@/lib/decision/form/newestVersion';
import { EVIDENCE_COPY } from '@/lib/evidence/copy';
import { QUESTION_CARD_COPY } from '@/lib/question/card/copy';
import { stageEndHref } from '@/lib/question/stageEndHref';
import { TERM_ACCEPTED_RISK, TERM_FINDING, TERM_NOT_YET, TERM_PARTLY, TERM_VERSION_OF_A_DECISION } from '@/lib/vocabulary/terms';
import { termPattern } from '@/lib/vocabulary/firstUse';
import type { DefinedEntry } from '@/lib/vocabulary/types';
import { formatTime } from '@/lib/format/dates';
import { declaredDateFromParts, type DateParts } from '@/lib/decision/rules';
import { todayParts } from '@/lib/ui/dateParts';
import { askedOf, takesException, adoptDraft, answerSaved, draftErrors, draftFromCurrent, draftHeldForGate, draftKeyFor, fillToday, isDecision, isLinkOnly, isStamped, keptEvidenceLine, linkIsTyped, recordWithLink, restoreDraft, stampDraft, toSaveBody, type DecisionDraft } from '@/lib/question/draft';
import type { QuestionPanelData } from '@/lib/question/panel';
import { missingAfter, partsFor, partsToSend } from '@/lib/decision/parts';
import { conflictCurrent, conflictText, gateStatus, isOutOfDate, navigationForOutcome, refusalLines, savingStatus, statusForOutcome, type SaveStatus as SaveStatusValue, withStands } from '@/lib/question/saveOutcome';
import '@/components/question/workspaceStyles';
import type { DecisionVersionView, EvidenceItemView } from '@/types/api';
import type { FieldError, UtcInstant } from '@/types/record';
import '@/components/ui/buttonStyles';

/** The way on beside Save: the next question that applies in this stage, or null on the stage's last question. */
export type NextQuestion = { questionId: string; text: string; href: string; number: number; total: number };

/**
 * `nextQuestion` and `stageHref` come from the decision card (DecisionCard.tsx); without them (a unit test of the form
 * alone) the save bar has no way on. The line on what this save will do reads the panel's own shortfall finding.
 * `foot` is the card's foot (its History and finding links), rendered after the form inside SaveHeldContext so its links
 * are text while a Save waits or is out. `ownOrigin` is the platform's public origin, read on the server, for the
 * evidence block's link names (VersionEvidenceList `platformOrigin`; null: no link is the platform's own). `lead` is the
 * card's phone saved block, rendered before the form inside SaveHeldContext so its history link is held too.
 */
export type DecisionFormProps = { data: QuestionPanelData; nextQuestion?: NextQuestion | null; stageHref?: string; foot?: ReactNode; lead?: ReactNode; ownOrigin?: string | null };

const NO_RETRY: RetryState = { requestId: null, sentBody: null };
const NO_LINK = { url: '', label: '' };
const F = FORM_COPY;
const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** The summary's two lines about the link form: a link that was not added while Save waited, an address typed and never added. */
const isLinkLine = (e: FieldError): boolean => e.message === F.linkNotAdded || e.message === EVIDENCE_COPY.link.typedNotAdded;

/** The names of files still moving or failed, joined for a sentence. */
const fileList = (names: readonly string[]) => names.join(', ');

/** The page's current decision as the form names it: its decider and author by the name the tab heard last (departedDecider.ts). */
const CardVersion = createContext<DecisionVersionView | null>(null);

/**
 * The words before the time in the card foot's line "Decided by: …. Entered by: … on <time>.": who decided the page's current
 * decision and who entered it. DecisionCard draws the line and its time on the server and puts this in it; the form draws the foot
 * inside `CardVersion`, so each person is named by the name the server sent last, as in the conflict view beside it (FR-EXP-03).
 * Outside the form it draws nothing.
 */
export function CardEntryNames(): ReactElement | null {
  const v = useContext(CardVersion);
  if (v === null) return null;
  const C = QUESTION_CARD_COPY;
  const decider = v.decidedBy === null ? null : C.decidedBy(deciderLabel(v.decidedBy, '', 'record'), null);
  return <>{decider === null ? null : `${decider} `}{F.card.enteredBy(v.enteredBy.formerMember ? C.formerMember(v.enteredBy.name) : v.enteredBy.name)}</>;
}

/**
 * S-12's "Record a decision" (W-3, W-4; FR-DEC-01, FR-DEC-05 to FR-DEC-07, FR-DEC-10; UX-24 to UX-30;
 * NFR-REL-04, NFR-REL-05, NFR-PRIV-06). A slot of the S-12 shell; the page renders it with a key per question.
 *
 * - Every edit is written to this account's draft for this question (UX-26) and nothing is sent (UX-24). A
 *   draft found on open is restored; when its base is not the current version, W-4 shows at once.
 * - Save checks the fields first (M-11: a summary that takes focus, a link to each field); while a file is uploading or
 *   failed it waits (UX-30); otherwise it sends `POST /api/v1/orgs/[slug]/projects/[id]/decisions` with `requestIdFor`
 *   (the same id for an unchanged retry, a new one after an edit: UX-27), the press recorded in the draft first. The
 *   button keeps its label and is disabled until the reply. Only a 2xx says "Saved" (NFR-REL-04); it deletes the draft
 *   and refreshes the page's data.
 * - After a reply that says nothing was saved for sure (network, timeout), the browser's next `online` event
 *   sends the unchanged draft once more with the same id, and only once (NFR-REL-05). A refusal (4xx) is never
 *   retried by itself.
 *
 * When the role cannot record a decision (or the project is archived) the region holds only UX-14's line, and no
 * form. The evidence block lives in this client tree, so its callbacks are this form's, and it is
 * remounted with the current version's id so a save that made a new version gives it the new `initial`.
 */
export function DecisionForm({ data, nextQuestion = null, stageHref, foot, lead, ownOrigin = null }: DecisionFormProps): ReactElement | null {
  if (!data.canWrite) {
    const note = decisionFormNote(data.viewer.role, data.projectArchived);
    return note === null ? null : <p data-permission-note>{note}</p>;
  }
  return <WritableDecisionForm data={data} nextQuestion={nextQuestion} stageHref={stageHref} foot={foot} lead={lead} ownOrigin={ownOrigin} />;
}

/**
 * The neutral line the card shows in place of its saved mark while the form holds the person's own version after a conflict and
 * the page shows the newer one ("Version {n} is the current decision, saved by {who}. Your version is not saved
 * yet."), naming whoever saved it as the card's foot does (the viewer "you"; "Deleted user" bare; a named former member with the
 * suffix). Null for a withdrawal, which has no saved mark to replace.
 */
export function neutralSavedLine(current: DecisionVersionView, viewerId: string): string | null {
  if (current.status === 'withdrawn') return null;
  const e = current.enteredBy;
  const who = e.userId === viewerId ? F.conflict.you : e.formerMember ? formerMemberName(e.name) : e.name;
  return F.conflict.currentNotMine(current.versionNumber, who);
}

/**
 * What this save will do, as one sentence, then the version it becomes. The words are FORM_COPY.consequence's,
 * each true of lib/data/findings.ts (that file's comment says how); "open" is the finding a save acts on
 * (`data.openFinding`: the area finding holding the question's line, else its open earlier finding;
 * lib/question/panel.ts), never a team finding. The area's name comes from `data.consequence`: `area` and `none` with an
 * area name take the area wording; `earlier`, and content without area findings, the sentences without an area name. The
 * version is one above the newer of the base the form holds and the version on the page: the same number as the corner's
 * mark after a refresh, and a stale base meets the conflict view before any save.
 * `finding` is true when the sentence uses the word, so its definition goes beside it. `behind`: `data.current` is a version a
 * reply named that the page does not hold yet (lib/decision/form/newestVersion.ts), so `data.openFinding` is an older version's;
 * no sentence that reads it is given then, and the text is the version line alone, or empty when the answer does not differ.
 */
export function consequenceOf(d: DecisionDraft, data: QuestionPanelData, base: number | null, behind = false): { text: string; finding: boolean; tips: DefinedEntry[] } {
  const C = F.consequence;
  // The version line only while the answer differs from the saved version; render only.
  const version = answerDiffers(d, data) ? C.version(Math.max(base ?? 0, data.current?.versionNumber ?? 0) + 1) : '';
  const join = (sentence: string) => (version === '' ? sentence : sentence === '' ? version : `${sentence} ${version}`);
  if (data.question.type === 'gate') {
    return { text: join(d.scopeAnswer === null ? '' : data.scopeWords?.[d.scopeAnswer] ?? ''), finding: false, tips: [] };
  }
  // The first-use rule: with no status chosen no card's definition shows, so the line gives Partly, Not
  // yet, "accepted risk" and "version" each its (i); "finding" has its definition after the line.
  if (data.items !== undefined) return onList(d, data, data.items, behind, version, join);
  if (d.status === null) {
    // A question with its own labels names the two that count as Partly and Not yet.
    const rq = data.runningQuestion;
    const note = findingNote(rq.answerLabels === undefined ? null : { partly: answerLabel(rq, 'partly'), notYet: answerLabel(rq, 'not_yet') });
    return { text: join(note), finding: true, tips: version === '' ? [TERM_PARTLY, TERM_NOT_YET, TERM_ACCEPTED_RISK] : [TERM_PARTLY, TERM_NOT_YET, TERM_ACCEPTED_RISK, TERM_VERSION_OF_A_DECISION] };
  }
  if (behind) return { text: version, finding: false, tips: [] };
  const label = answerLabel(data.runningQuestion, d.status);
  const open = data.openFinding !== null;
  const area = data.consequence.kind === 'earlier' ? undefined : data.consequence.areaName;
  if (d.status === 'partly' || d.status === 'not_yet') {
    return open ? { text: join(C.keepsOpen(label, area)), finding: true, tips: [] } : { text: join(C.raises(label, area)), finding: true, tips: [TERM_ACCEPTED_RISK] };
  }
  return { text: join(open ? C.closesNot(label, area) : C.raisesNone(label)), finding: open, tips: [] };
}

/**
 * The same under content whose findings have types: the server has said what each answer would do (`QuestionItems.says`). Nothing is said
 * under an exception that is being typed, whose own boxes say it, nor under an answer that is asked about a decision that stands.
 */
function onList(d: DecisionDraft, data: QuestionPanelData, items: QuestionItems, behind: boolean, version: string, join: (s: string) => string): ReturnType<typeof consequenceOf> {
  const typed = d.waived === true || (d.exception !== undefined && takesException(d, data));
  const sentence = behind || typed ? '' : items.says[d.status === null ? '' : answerKey(d.status, d.parts?.codes.result)] ?? '';
  const tips: DefinedEntry[] = d.status === null && version !== '' ? [TERM_ACCEPTED_RISK, TERM_VERSION_OF_A_DECISION] : [TERM_ACCEPTED_RISK];
  return { text: join(sentence), finding: termPattern(TERM_FINDING.term, 'iu').test(sentence), tips: sentence === '' ? [] : tips };
}

/**
 * The line's words with the first use of "finding" (when its definition follows the line) and of each `tips` term marked
 * as the term (`Term`), each tip term followed by its (i) (`TermTip`, named "What does "<term>" mean?").
 * The words stay exactly as written.
 */
export function ConsequenceWords({ text, finding, tips }: { text: string; finding: boolean; tips: readonly DefinedEntry[] }): ReactElement {
  const entries: Array<{ of: DefinedEntry; tip: boolean }> = [...(finding ? [{ of: TERM_FINDING as DefinedEntry, tip: false }] : []), ...tips.map((of) => ({ of, tip: true }))];
  const uses = entries
    .map((e) => ({ ...e, m: termPattern(e.of.term, 'iu').exec(text) }))
    .filter((u): u is typeof u & { m: RegExpExecArray } => u.m !== null)
    .sort((a, b) => a.m.index - b.m.index);
  const parts: ReactNode[] = [];
  let from = 0;
  for (const u of uses) {
    if (u.m.index < from) continue;
    parts.push(text.slice(from, u.m.index));
    parts.push(<Term key={u.of.id} of={u.of}>{u.m[0]}</Term>);
    from = u.m.index + u.m[0].length;
    // "version 2" reads as one: its (i) follows the number, not the word.
    const number = u.of.id === TERM_VERSION_OF_A_DECISION.id ? /^\s\d+/.exec(text.slice(from)) : null;
    if (number !== null) { parts.push(number[0]); from += number[0].length; }
    if (u.tip) parts.push(<TermTip key={`${u.of.id}-tip`} of={u.of} label={F.whatMeans(u.of.term)} id={`decision-consequence-tip-${u.of.id}`} />);
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}

/** The parts a save would send, as one text in one order, so two answers' parts compare. */
const partsText = (d: DecisionDraft, data: QuestionPanelData): string => {
  const p = partsToSend(d.parts, d.status, missingAfter(data.runningQuestion));
  const list = (x: Readonly<Record<string, string>>) => Object.entries(x).map(([id, v]) => [id, v.trim()]).sort(([a], [b]) => (a! < b! ? -1 : 1));
  return p === undefined ? '' : JSON.stringify([list(p.codes), list(p.texts)]);
};

/**
 * Whether the form's answer differs from the saved version: any answer differs when there is no saved decision (none yet,
 * or a withdrawal); otherwise any field the save sends, the evidence in any order, and the date when the form holds one;
 * and every answer while the saved version was answered against other wording (its content version). The date is compared
 * as the server's `repeats` compares it (lib/data/decisions.ts): the form's declared date, typed or defaulted to the
 * device's today, against the saved version's. So an untouched change on a day other than the saved version's date does
 * differ: Save will create a version, and the line says so. An empty date (the server render, before the device's day is
 * filled) is not a different answer. Render only: what a save sends, and the server's own "unchanged" refusal, are
 * untouched. The "unsaved" line is not this function's: it follows `draftSavedAt` (SaveStatus `unsavedShown`), which the
 * mount fill of today does not set.
 */
export function answerDiffers(d: DecisionDraft, data: QuestionPanelData): boolean {
  const c = data.current;
  if (!isDecision(c)) return true;
  // The server's "unchanged" rule also needs the same content version (lib/data/decisions.ts `repeats`), so
  // the same answer saved against newer wording than the current version's is a new version.
  if (c.content.semver !== data.contentSemver) return true;
  const o = draftFromCurrent(data, null);
  const sorted = (a: readonly string[]) => [...a].sort().join('\n');
  if (d.status !== o.status || d.scopeAnswer !== o.scopeAnswer || d.reasonCode !== o.reasonCode || d.reason !== o.reason) return true;
  if (sorted(d.optionsInPlace) !== sorted(o.optionsInPlace) || sorted(d.evidenceIds) !== sorted(o.evidenceIds)) return true;
  if (partsText(d, data) !== partsText(o, data)) return true;
  // The server keeps an exception and a reply with a version of their own, so a save that carries one always makes a new version.
  const sent = toSaveBody(d, data, null);
  if (d.waived !== o.waived || sent.exception !== undefined || sent.standing !== undefined) return true;
  if (JSON.stringify(d.decidedBy) !== JSON.stringify(o.decidedBy)) return true;
  if (d.date.day === '' && d.date.month === '' && d.date.year === '') return false;
  const typed = declaredDateFromParts(d.date);
  return !('date' in typed) || typed.date !== c.declaredDate;
}

/**
 * Whether the form's one submit control reads "Retry" (Save and Retry are one control whose label changes). Exactly when
 * today's separate Retry would have re-sent the same request: a request was sent, the answer the field holds is the one
 * it carried (`requestIdFor` gives its id back), and either the reply offered a retry or a restored draft's Save was
 * pressed and never confirmed. While a pressed Retry's own request is out it keeps its label (it stays the same control,
 * busy, with focus); while a Save's request is out the control reads "Save decision", disabled.
 */
export function saveControlIsRetry(s: {
  retry: RetryState; body: Record<string, unknown>; status: SaveStatusValue | null; restoredPressed: boolean; saving: boolean; retrying: boolean;
}): boolean {
  if (s.saving) return s.retrying;
  return s.retry.requestId !== null
    && requestIdFor(s.retry, s.body, () => '').requestId === s.retry.requestId
    && (s.status?.next === 'retry' || (s.status === null && s.restoredPressed));
}

/**
 * The wait card's lines (UX-30): "Waiting for {files} to finish uploading." for the files still uploading, and
 * "{name} did not upload. Remove it, or save without it. If its line has Retry upload, you can try it again."
 * for each failed or refused file, which will not finish by itself.
 */
export function WaitLines({ uploading, failed }: { uploading: readonly string[]; failed: readonly string[] }): ReactElement | null {
  if (uploading.length === 0 && failed.length === 0) return null;
  return (
    <>
      {uploading.length > 0 ? <p>{F.waiting.before}<bdi>{fileList(uploading)}</bdi>{F.waiting.after}</p> : null}
      {failed.map((name) => <p key={name}><bdi>{name}</bdi>{F.waiting.failed}</p>)}
    </>
  );
}

/**
 * The way on beside Save: "Next: <question>" with "Question n of N", a link drawn as the kit's secondary button (Save is
 * the one primary), or on the stage's last question the line that says so and All questions. While a Save waits for an
 * upload or a link, or its request is out (`held`), the next question's words are text, not a link, and quieter, so the
 * card's own control cannot take the person away from a Save that has not gone yet (following it unmounts the form and
 * its uploads). Leaving by the browser or the route column is unchanged.
 */
export function NextWay({ next, stageHref, held }: { next: NextQuestion | null; stageHref?: string; held: boolean }): ReactElement | null {
  if (next !== null) {
    // The question's words on a wide screen; "Next question" on a phone, where only about 12 characters of them would fit.
    // The stylesheet shows one of the two; the other is display:none, so the link's
    // name is what it shows at each width (WCAG 2.5.3).
    const words = <><span className="decision-next__words">{F.card.next(next.text)}</span><span className="decision-next__short">{F.card.nextQuestion}</span><span className="decision-next__position">{F.card.position(next.number, next.total)}</span></>;
    return held
      ? <p className="decision-next decision-next--held" data-next-held>{words}</p>
      : <Link className="ui-button ui-button--secondary decision-next" href={next.href} {...{ [HELD_ON_SAVE]: '' }}>{words}</Link>;
  }
  if (stageHref === undefined) return null;
  // On the stage's last question, All questions is held as Next is, and so is the way to the stage's end screen.
  return (
    <p className="decision-next decision-next--last">
      {QUESTION_CARD_COPY.last}{' '}
      {held
        ? <span className="decision-next--held" data-next-held>{QUESTION_CARD_COPY.allQuestions}</span>
        : <Link href={stageHref} {...{ [HELD_ON_SAVE]: '' }}>{QUESTION_CARD_COPY.allQuestions}</Link>}
      {' '}
      {held
        ? <span className="decision-next--held" data-next-held>{QUESTION_CARD_COPY.endLink}</span>
        : <Link href={stageEndHref(stageHref)} prefetch={false} {...{ [HELD_ON_SAVE]: '' }}>{QUESTION_CARD_COPY.endLink}</Link>}
    </p>
  );
}

/**
 * What a saved outcome carries that the person must see: its status line, the files the save left out, text typed while it was out, and
 * whether a link was being added or a file uploading when the reply arrived (`workInFlight`: moving on would unmount the block that
 * sends it, and the link or file would be lost, so the person stays and the page refreshes). `stands`: the line names an earlier decision
 * that still holds under the answer, which the next question would take off the screen unread.
 */
export type SavedCarries = { statusId: string; leftOut: readonly string[]; typedDuringSave: boolean; workInFlight?: boolean; stands?: boolean };

/**
 * Where a save leaves the person. After a clean "Saved" they go to the stage's `next` page, which chooses on the server,
 * from what the project holds then, the next question with no answer, or the stage's end screen when none is left. Clean
 * is M-03 that carries no other message: "Saved without <file>... save again", text typed while the save was out (UX-25:
 * the kept copy must be shown), a link being added or a file uploading when the reply arrives, and "already saved" (M-04)
 * are read on the question, which stays. The caller pushes this address after the save has resolved, never through a
 * prefetching link: a prefetch would run the page and choose "next" before the save landed. Null: stay. Also null when
 * the card was given no stage address.
 */
export function hrefAfterSave(stageHref: string | undefined, questionId: string, saved: SavedCarries): string | null {
  if (stageHref === undefined) return null;
  return saved.statusId === 'M-03' && saved.leftOut.length === 0 && !saved.typedDuringSave && saved.workInFlight !== true && saved.stands !== true ? `${stageHref}/next?after=${encodeURIComponent(questionId)}` : null;
}

/**
 * Whether the save bar covers the screen's foot now (W-3 narrow, and on wide screens): fixed to the bottom at 768 px
 * and below; above that it is `position: sticky` at the bottom of the card's form, which is pinned exactly while its
 * own place is below the fold, so it is read from geometry: its box reaches the screen's foot and is on the screen. In
 * the flow (static: an open withdrawal confirmation on a phone) it covers nothing. "The screen" for the sticky row is
 * the box that scrolls the card (the page frame from 1024 px, the document below; components/decision/scroller.ts): the
 * row pins to that box's foot, which is the window's only while that box ends on it.
 */
function pinnedBar(bar: HTMLElement): boolean {
  const position = getComputedStyle(bar).position;
  if (position === 'fixed') return true;
  if (position !== 'sticky') return false;
  const r = bar.getBoundingClientRect();
  const foot = scrollerView(cardScroller(bar)).bottom;
  return r.top < foot && r.bottom >= foot - 1;
}

function WritableDecisionForm({ data: page, nextQuestion = null, stageHref, foot, lead, ownOrigin = null }: DecisionFormProps): ReactElement {
  const router = useRouter();
  // The newest saved version a save's reply has named to this form (a conflict's current version, the version a save made; the page's
  // own when a draft is restored behind it), and the panel everything below reads: the page's, or that version's while the page is
  // older (`behind`). What runs proved, for a version a reply named: the panel's current version is never older than it (unit,
  // decision-newest-version: "never holds an older current version"), and in the states e2e/decision-conflict-saved-claims.spec.ts
  // runs (its grid, and "data older than the version a save's reply named") the form states nothing about the version it replaced.
  // Not covered: a version the form knows only from the page. `newest` does not hold it, so page data older than it, arriving with
  // nothing typed, would be drawn: the answer, the base and the card (the branch on `seenCurrentId` below). The next Save would
  // meet the server's 409, so nothing wrong would be stored; no run has made such data arrive. `page` itself is read to build the
  // panel, for `behind`, and to see that the page's data changed. The reload that brings the page level is the conflict's (when this
  // browser holds the draft), a save's, or "Discard my version"'s.
  const [newest, setNewest] = useState<DecisionVersionView | null>(null);
  /** A reply named `v` as saved: it becomes the newest version the form knows, unless it already knows a later one. */
  const named = useCallback((v: DecisionVersionView): void => setNewest((n) => (n !== null && n.versionNumber > v.versionNumber ? n : v)), []);
  // The one name source: the latest name the server sent for each account the form can name, by arrival, from each page data (its
  // viewer, its listed members, its former deciders, its current version) and each version a save's reply named (`hear`,
  // departedDecider.ts). A name for an account id only, so a version replaced by a newer one still names its decider. The last name
  // to arrive wins, except over "Deleted user", which is final: page data read before an account was deleted but arriving after a
  // reply that named it so does not bring the earlier name back (FR-EXP-03). Save sends account ids only, so no name is stored from it. Recorded during render, as
  // `seenCurrentId` is, when the page's data or the newest version is a new object. Kept in memory only; nothing about a name is
  // stored on the device.
  const [heard, setHeard] = useState<Heard>({ page: null, newest: null, names: [] });
  const nowHeard = hear(heard, page, newest);
  if (nowHeard !== heard) setHeard(nowHeard);
  const panel = useMemo(() => panelWithNewest(page, newest), [page, newest]);
  const behind = panel !== page;
  // The panel everything below reads, its accounts under those names (`panelWithLatestNames`): no place of the form names an account
  // from the page's or a reply's own object. It is `panel` itself until a name has changed.
  const data = useMemo(() => panelWithLatestNames(panel, heard.names), [panel, heard.names]);
  const key = draftKeyFor(data);
  const currentNumber = data.current?.versionNumber ?? null;

  const [value, setValue] = useState<DecisionDraft>(() => draftFromCurrent(data, null));
  const [base, setBase] = useState<number | null>(currentNumber);
  const [retry, setRetry] = useState<RetryState>(NO_RETRY);
  const [status, setStatus] = useState<SaveStatusValue | null>(null);
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [saving, setSaving] = useState(false);
  // The conflict view is open on the newest version the form knows: the one the reply named, or a later one a reload brought while
  // the view was open, so the view
  // describes the version its three actions act on and Discard loads ("Save my version" saves over it).
  const [conflictOpen, setConflictOpen] = useState(false);
  const conflict = conflictOpen ? panel.current : null;
  const [uploads, setUploads] = useState<{ uploading: string[]; failed: string[]; linkAdding: boolean }>({ uploading: [], failed: [], linkAdding: false });
  const [waiting, setWaiting] = useState(false);
  // Whether a link's request is out, as the evidence block last reported it (it reports the start inside
  // the press of "Add link"), and whether a Save is waiting: refs beside the two states, because Save reads the first at
  // its own press and the block's report reads the second inside an effect flush, and in both places the state can be a
  // render behind.
  const linkAdding = useRef(false);
  // How many files are uploading, as the evidence block last reported: read when a save's reply arrives, to decide between moving on and staying.
  const uploadingNow = useRef(0);
  // A clean reply has been answered with a move to the next page: from then until the page lands the form is held, so nothing is typed into it.
  const [moving, setMoving] = useState(false);
  const waitingNow = useRef(false);
  // The open link form holds an address that was never added (the block reports it), and how often a save was refused for
  // it: the block shows each refusal at the box.
  const linkTyped = useRef(false);
  const [linkRefusals, setLinkRefusals] = useState(0);
  // The link boxes as last typed: when a new version replaces the evidence block, an address typed and not added goes
  // into the new block's boxes, not away; and the draft holds it, so a reload brings it back.
  const [typedLink, setTypedLink] = useState(NO_LINK);
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [draftSavedAt, setDraftSavedAt] = useState<UtcInstant | null>(null);
  // Why this browser holds no copy of what is typed, when it does not: it refused to keep it, or the copy it kept was deleted
  // (in another tab, or by a sign-out that was then refused).
  const [notKept, setNotKept] = useState<'refused' | 'deleted' | null>(null);
  const storageUnavailable = notKept !== null;
  const [evidenceItems, setEvidenceItems] = useState<EvidenceItemView[]>(data.current?.evidence ?? []);
  const [evidenceInitial, setEvidenceInitial] = useState<EvidenceItemView[]>(data.current?.evidence ?? []);
  // The member who decided the version the answer was last opened from, kept as the evidence it opened with is: after a conflict the
  // answer still names them, and if they have left the organisation no newer version or member list does (departedDecider.ts).
  const [openedDecider, setOpenedDecider] = useState(() => memberDecider(data.current));
  // The departed deciders the form has shown as the chosen one since it was last drawn from saved data, by account id: they stay on
  // the Decided by list after a pick of someone else, until the answer is saved or discarded (departedDecider.ts).
  const [heldDeciders, setHeldDeciders] = useState<readonly string[]>([]);
  const holds = value.decidedBy;
  if (holds?.kind === 'member' && holds.userId !== data.viewer.userId && !data.members.some((m) => m.userId === holds.userId)
    && !heldDeciders.includes(holds.userId)) setHeldDeciders([...heldDeciders, holds.userId]);
  const [evidenceKey, setEvidenceKey] = useState(`${data.current?.id ?? 'none'}:open`);
  const [seenCurrentId, setSeenCurrentId] = useState(data.current?.id ?? null);
  // M-18: the files a restored draft says were still uploading when the page closed; shown once, as the block's prop.
  const [restoredNotUploaded, setRestoredNotUploaded] = useState<string[]>([]);
  // Evidence a restored draft holds that the block cannot name (uploaded after the current version, before the page
  // closed): kept in the answer and said so, never dropped without a word.
  const [extraEvidenceIds, setExtraEvidenceIds] = useState<string[]>([]);
  // A restored draft whose Save was pressed and never confirmed (7.4.1 "Offline or slow"): Retry is offered at once.
  const [restoredPressed, setRestoredPressed] = useState(false);
  // True once the form has mounted and read the device's draft: before that, a click is not yet the form's.
  const [ready, setReady] = useState(false);
  // The device's date as three boxes, known only after mount: the server render does not depend on it (no hydration mismatch),
  // and until then the summary line reads "today". Decided by and Decided on stay closed behind Change until it is pressed,
  // and stay open once opened, or when the server finds a field error in either (the M-11 links need their controls). On a
  // change of a decision someone else made they are open from the start, the date empty (DecisionFields, `fillToday`).
  const [today, setToday] = useState<DateParts | null>(null);
  const [whoWhenOpen, setWhoWhenOpen] = useState(false);
  // How many times Discard has been pressed: each one gives the evidence block a key it has never had.
  const discards = useRef(0);
  // The reason box once it has held text (DecisionFields `reasonOpen`): clearing it with no answer chosen leaves it on the page.
  const [reasonOpen, setReasonOpen] = useState(false);
  const focusWhoWhen = useRef(false);
  // Whether the field holds an answer of the person's that the current version does not: set by every edit and by a
  // restored draft, cleared by a save of exactly what the field holds and by Discard. The form keeps it itself, so it
  // holds in a browser that cannot keep drafts too: a new version replaces the form only when this is false.
  const [typedSinceCurrent, setTypedSinceCurrent] = useState(false);
  // The form holds the person's own version after a conflict: from the conflict (a save's reply, or a draft restored over a newer
  // version) until the form is next drawn from saved data (a successful save, "Discard my version", or a new version replacing the
  // field). The starting note ("Starting from version N.") is not shown meanwhile.
  const [heldOwnVersion, setHeldOwnVersion] = useState(false);
  // A pressed Retry stays mounted, busy, while its own request is out, so focus stays on it.
  const [retrying, setRetrying] = useState(false);
  const saveBar = useRef<HTMLDivElement | null>(null);
  // The one submit control: after a Retry's answer that leaves it reading "Save decision", focus moves to the bar.
  const submit = useRef<HTMLButtonElement | null>(null);
  const retryLabel = useRef(false);
  // Set when a Retry's request is answered, when a send removed a focused control of the bar, when a Save that waits or is out turned a
  // focused way off the page into text (`leaveHeldLink`), or by "Save my version" and "Discard my version" in the conflict view: if
  // nothing else took focus, the bar takes it.
  const afterRetry = useRef(false);

  const store = useRef<DraftStore | null>(null);
  // The draft this form last wrote or restored, while it is there, and whether it holds only a typed link. It keeps the press
  // of Save, which the stored record leaves out while the link boxes hold something.
  const own = useRef<(StoredDraft<DecisionDraft> & { alone: boolean }) | null>(null);
  // That draft was deleted. Only the person's next edit of the answer or a link box, or a press, writes or sends it again,
  // not a reply, an upload that ends or the connection coming back.
  const deleted = useRef(false);
  const summary = useRef<HTMLParagraphElement | null>(null);
  const focusSummary = useRef(false);
  // The draft as last sent when its reply said nothing was saved for sure; the `online` event sends it once.
  const pendingAuto = useRef<{ state: RetryState; omitted: string[] } | null>(null);
  const sending = useRef(false);
  // Read by the evidence block's callbacks, which its own effects call: a layout effect, so it is current before
  // any child's passive effect of the same commit runs.
  const latest = useRef({ value, base, retry, link: typedLink, typed: typedSinceCurrent });
  useLayoutEffect(() => { latest.current = { value, base, retry, link: typedLink, typed: typedSinceCurrent }; });

  // An error on Decided by or Decided on, or a who or when the line cannot state (a restored draft's half-typed date), opens
  // them for good: the M-11 summary's links need their controls, and the fields must not close under the person's typing.
  if (!whoWhenOpen && (errors.some(isWhoWhenError) || whoWhenUnreadable(value))) setWhoWhenOpen(true);

  /**
   * Draws the form from the current version it knows, as on a new page: the answer, its evidence and the base of the next save
   * together, so a Save always sends what the form shows on the version it shows.
   */
  const openFromCurrent = (): void => {
    const evidence = data.current?.evidence ?? [];
    setHeldOwnVersion(false);
    setValue(draftFromCurrent(data, today));
    setBase(currentNumber);
    setRetry(NO_RETRY);
    setEvidenceInitial(evidence);
    setOpenedDecider(memberDecider(data.current));
    setHeldDeciders([]);
    setEvidenceItems(evidence);
    setEvidenceKey(`${data.current?.id ?? 'none'}:open`);
    setExtraEvidenceIds([]);
    // A form drawn afresh from the current version has not held typed text yet.
    setReasonOpen(false);
  };

  // The running content changed under the open form (a refresh after a release): what it holds becomes an answer to the question now
  // on screen, in place, so typed text and a file still uploading stay. Before the block below, whose fresh draft wins.
  if (value.contentSemver !== data.contentSemver) setValue(adoptDraft(value, data, typedSinceCurrent));

  // The page's current version changed (a save's router.refresh, the conflict's, or "Discard my version"'s): open from the current
  // version, as on a new page.
  if ((page.current?.id ?? null) !== seenCurrentId) {
    setSeenCurrentId(page.current?.id ?? null);
    // Only when the field holds nothing of the person's that the new version lacks, and no link's request or file upload
    // is out: the block that sent it would be replaced, and the link or the file lost with it. "Save
    // without this file" saves while the file uploads, and the new version's remount aborted that upload and dropped it
    // without a word (e2e/decision-save-without-upload.spec.ts); kept, it finishes and edits the answer, so the next Save
    // adds it as the "Saved without" line promises.
    if (conflict === null && !typedSinceCurrent && !uploads.linkAdding && uploads.uploading.length === 0) openFromCurrent();
  }

  // On open: the store (or none: a private window), the purge of drafts past seven days, and this question's draft.
  useEffect(() => {
    // A full browser takes no new draft but still holds the earlier ones, so it is read all the same.
    const free = openDraftStore();
    const s = free ?? openDraftStore(heldStorage());
    store.current = s;
    // The device's date exists only in the browser, after hydration: filled here while the date is still the default
    // (whoWhenChanged false), never on the server, and not on a change of a
    // decision someone else made (`fillToday`).
    const t = todayParts(new Date());
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(t);
    setValue((v) => fillToday(v, data, t));
    // localStorage exists only in the browser, after hydration: a one-shot read on mount, as ThemeToggle's.
    setReady(true);
    if (free === null) setNotKept('refused');
    if (s === null) return;
    const now = new Date();
    s.purgeExpired(now);
    const found = s.read<DecisionDraft>(key, now);
    if (found === null) return;
    const restored = restoreDraft(found.value, data, t, isStamped(found));
    if (restored === null) return;
    const { typedLink: link, ...kept } = restored;
    const alone = isLinkOnly(found);
    own.current = { ...found, alone };
    setNotKept(null);
    setDraftSavedAt(found.savedAt);
    if (link !== undefined) setTypedLink({ url: link.url, label: link.label });
    // Only a link was typed: the answer stays the saved one, and there is no older version to compare.
    if (alone) { setEvidenceKey(`${data.current?.id ?? 'none'}:restored`); return; }
    // As it was typed: the next render adopts it to the questions on screen (above).
    setValue(kept);
    setTypedSinceCurrent(true);
    setBase(found.baseVersionNumber);
    setRetry(found.retry);
    setRestoredNotUploaded(kept.notUploaded);
    setRestoredPressed(found.savePressedAt !== null);
    // The evidence block shows the restored ids it can name: those of the current version still in the answer.
    const carried = (data.current?.evidence ?? []).filter((e) => kept.evidenceIds.includes(e.id));
    setEvidenceInitial(carried);
    setEvidenceItems(carried);
    setExtraEvidenceIds(kept.evidenceIds.filter((id) => !carried.some((e) => e.id === id)));
    setEvidenceKey(`${data.current?.id ?? 'none'}:restored`);
    if (found.baseVersionNumber !== currentNumber && data.current !== null) { setNewest(data.current); setConflictOpen(true); setHeldOwnVersion(true); }
    // Read once on open, for this question's key: the page gives the form a key per question.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The copy this form speaks of can be deleted, or replaced, while the form is open: in another tab, or on this page by "Delete them
  // and sign out" when the sign-out is refused. The form then stops saying that it is kept. The deletion stands until the next edit or
  // press (`deleted`), so a Save that waited for a file or a link no longer waits, and nothing is left to send by itself.
  useEffect(() => onDraftsChanged(() => {
    if (own.current === null || store.current?.read(key, new Date())?.savedAt === own.current.savedAt) return;
    own.current = null;
    deleted.current = true;
    hold(false);
    pendingAuto.current = null;
    setDraftSavedAt(null);
    setNotKept('deleted');
    // For this question's key only: the page gives the form a key per question.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  useEffect(() => {
    if (focusSummary.current) { focusSummary.current = false; summary.current?.focus(); }
  });

  // After the answer to a Retry: a Retry still offered keeps its focus; the summary, and the line that says that
  // the conflict view is loading, take focus themselves (their effects run before this one); otherwise focus would fall to the page, so the save bar, which holds
  // the status line, takes it. While the conflict view is open nothing is decided: its Save and Discard set the flag before the
  // render that closes it, and the effects of an earlier render (the page's reload) can run in between, with the focus still on the pressed button.
  useEffect(() => {
    if (!afterRetry.current || conflict !== null) return;
    afterRetry.current = false;
    // The Retry is the one submit control relabelled, not removed; when the answer leaves it reading "Save decision",
    // the Retry the person had is gone as before, and the bar takes focus as it did then.
    const active = document.activeElement;
    if (active === null || active === document.body || (active === submit.current && !retryLabel.current)) saveBar.current?.focus();
  });

  // W-3 narrow: the fixed save bar's height is the space the page reserves under its content (DecisionForm.css); on wide
  // screens the pinned row's height is the scrolling box's scroll padding at its foot.
  // Measured after every render too, not only by the observer below: a render that grows the bar (the unsaved line
  // appearing on the first edit) is followed at once by the next key, and the observer reports only at the next
  // rendering frame, so a Tab before that frame scrolled the next field into view above the bar's old height and the
  // bar covered it (SC 2.4.11). A layout effect runs inside the same event, before the next key is handled.
  // When the bar has grown over the control that has focus (the radio whose Space made the first edit), that control
  // is scrolled clear once, above the new height; nothing moves when nothing is covered or focus is outside the form.
  // The box that scrolls the card at this width carries the attribute that gives it the row's height as scroll padding
  // (DecisionForm.css); it is found again on every measure, so a resize across 1024 px moves it to the new scroller.
  const scroller = useRef<HTMLElement | null>(null);
  const applyBarHeight = useCallback((): void => {
    const bar = saveBar.current;
    if (bar === null) return;
    const now = cardScroller(bar);
    if (scroller.current !== now) {
      scroller.current?.removeAttribute(SCROLLER_ATTRIBUTE);
      now.setAttribute(SCROLLER_ATTRIBUTE, '');
      scroller.current = now;
    }
    const root = document.documentElement;
    const was = parseFloat(root.style.getPropertyValue('--decision-save-bar-h')) || 0;
    const h = bar.offsetHeight;
    if (h === was) return;
    root.style.setProperty('--decision-save-bar-h', `${h}px`);
    const focused = document.activeElement;
    if (h < was || !(focused instanceof HTMLElement) || bar.contains(focused) || !(bar.closest('form')?.contains(focused) ?? false)) return;
    // Covered: its lower edge under the bar's top, and it is on the screen at all (one the person scrolled away from stays).
    const r = focused.getBoundingClientRect();
    if (pinnedBar(bar) && r.bottom > bar.getBoundingClientRect().top && r.top < scrollerView(now).bottom) {
      focused.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }, []);
  useLayoutEffect(applyBarHeight);

  /**
   * Brings what took focus wholly into view, unless it already is: between the screen's top and the top of the bar while
   * it covers the screen's foot (fixed, or pinned on a wide screen), or the screen's foot when the bar is in its place. A
   * control inside the bar is measured against the screen's foot: the bar holds it. A press on a control that is in view
   * must not move the page, or the press ends on whatever slid under it and is lost.
   */
  const footOfView = useCallback((): number => {
    const bar = saveBar.current;
    if (bar === null) return document.documentElement.clientHeight;
    return pinnedBar(bar) ? bar.getBoundingClientRect().top : scrollerView(cardScroller(bar)).bottom;
  }, []);
  const reveal = useCallback((el: Element): void => {
    const r = el.getBoundingClientRect();
    // Only the wide screens' pinned (sticky) row holds its controls at the screen's foot; the phone's fixed
    // bar is measured as it was at 757f56ca (footOfView), so a control its own overflow clips is still scrolled into view.
    const bar = saveBar.current;
    const view = bar === null ? { top: 0, bottom: document.documentElement.clientHeight } : scrollerView(cardScroller(bar));
    const inPinnedRow = bar !== null && bar.contains(el) && getComputedStyle(bar).position === 'sticky';
    // While the sticky row is pinned, scrolling its scroller cannot move it (it is held at the scroller's foot); it
    // only moves the card under a press on Save, and the press is lost. That happened when a box above the page frame (the
    // offline notice) pushed the frame's foot, row and all, below the window's: the button's foot was past the window's.
    if (inPinnedRow && pinnedBar(bar)) return;
    const foot = inPinnedRow ? view.bottom : footOfView();
    if (r.top >= view.top && r.bottom <= foot) return;
    el.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
  }, [footOfView]);

  /**
   * M-11: a summary link brings its field into view, the field's group (legend or label, hint and error) from its top,
   * or, when the group does not fit above the bar, the control itself just above it; then focuses the control without a
   * scroll of its own. Nothing is left in the address: a fragment would keep the control the :target, and a later press
   * on it would scroll by the target's margin and be lost. The link keeps its href for a page without
   * JavaScript. False when the control is not on the page, so the browser follows the href.
   */
  const land = useCallback((id: string): boolean => {
    const el = document.getElementById(id);
    if (el === null) return false;
    (el.closest('fieldset, .ui-field') ?? el).scrollIntoView({ block: 'start', behavior: 'instant' });
    if (el.getBoundingClientRect().bottom > footOfView()) el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    el.focus({ preventScroll: true });
    return true;
  }, [footOfView]);

  // Change opened Decided by and Decided on: focus goes to the select, as the person pressed Change to edit it. The page moves
  // only if the select is out of view (`reveal`), not to the field group's top as an M-11 link's jump does (`land`).
  useEffect(() => {
    if (!focusWhoWhen.current || !whoWhenOpen) return;
    focusWhoWhen.current = false;
    const select = document.getElementById('decision-decided-by');
    if (select === null) return;
    select.focus({ preventScroll: true });
    reveal(select);
  });
  useEffect(() => {
    const bar = saveBar.current;
    if (bar === null || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    const observer = new ResizeObserver(applyBarHeight);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--decision-save-bar-h');
      scroller.current?.removeAttribute(SCROLLER_ATTRIBUTE);
      scroller.current = null;
    };
  }, [applyBarHeight]);

  /** What this browser holds now, as the form says it: `d` if it was `held`, else nothing, because it was refused. */
  const nowKept = useCallback((held: boolean, d: StoredDraft<DecisionDraft>, alone: boolean): void => {
    own.current = held ? { ...d, alone } : null;
    if (held) setDraftSavedAt(d.savedAt);
    setNotKept(held ? null : 'refused');
  }, []);

  /** Keeps the draft on this device, with what the link boxes hold: `pressed` when Save was pressed on this answer, `alone` when the link is all that is unsaved. */
  const keep = useCallback((from: number | null, answer: DecisionDraft, state: RetryState, pressed: UtcInstant | null = null, alone = false): void => {
    const s = store.current;
    if (s === null || deleted.current) return;
    const d = { baseVersionNumber: from, value: answer, savedAt: new Date().toISOString(), savePressedAt: pressed, retry: state };
    nowKept(s.write(key, stampDraft(recordWithLink(d, latest.current.link), alone)), d, alone);
  }, [key, nowKept]);

  /** Removes this form's draft: what the form holds is saved, or given up. A draft that is not this form's stays (`own`). */
  const forget = useCallback((): void => {
    if (own.current !== null) store.current?.remove(key);
    own.current = null;
    deleted.current = false;
    setDraftSavedAt(null);
    setNotKept((k) => (k === 'deleted' ? null : k));
  }, [key]);

  /** Whether this browser holds the draft, written now with what the link boxes hold, and read back (`draftHeldForGate`). */
  const holdNow = useCallback((d: StoredDraft<DecisionDraft>): boolean => {
    if (deleted.current) return false;
    const ok = draftHeldForGate(store.current, key, recordWithLink(d, latest.current.link), new Date());
    nowKept(ok, d, false);
    return ok;
  }, [key, nowKept]);

  /**
   * A change in the link boxes: kept with the answer when that is unsaved too, else alone, and gone again when the boxes are empty.
   * No edit of the answer, so nothing else on the form changes. The block's first report repeats what it was given.
   */
  const linkInput = useCallback((l: { url: string; label: string }): void => {
    const { link, typed, value: answer, base: from, retry: state } = latest.current;
    if (link.url === l.url && link.label === l.label) return;
    latest.current = { ...latest.current, link: l };
    setTypedLink(l);
    if (linkIsTyped(l)) deleted.current = false;
    const alone = !typed && (own.current === null || own.current.alone);
    if (alone && !linkIsTyped(l)) { forget(); return; }
    // Another tab keeps an answer typed since this form opened: a link alone does not take its place.
    if (alone && own.current === null && store.current?.read(key, new Date())) { setNotKept('deleted'); return; }
    // Emptied, the boxes leave the answer as pressed as it was, unless the questions changed since.
    keep(from, answer, alone ? NO_RETRY : state, own.current?.value.contentSemver === answer.contentSemver ? own.current?.savePressedAt : null, alone);
  }, [forget, keep, key]);

  /**
   * An edit: kept on this device, never sent (UX-24). An edit after a press is no longer the answer that was pressed.
   * `byBlock`: the evidence block's report, which can come by itself (an upload that ends), so a deleted draft stays deleted.
   */
  const edit = useCallback((next: DecisionDraft, byBlock?: true): void => {
    if (!byBlock) deleted.current = false;
    // The ref is made current here, not only by the layout effect after the next render: the evidence block reports a
    // finished upload with two edits in one effect flush, and the second must build on the first, not on the old value.
    // A box that held text (typed now, or restored from a draft) stays when it is cleared.
    if (next.reason !== '' || latest.current.value.reason !== '') setReasonOpen(true);
    // What a refused save said of the boxes of an exception goes with them.
    if (next.exception === undefined) setErrors((e) => e.filter((x) => !x.field.startsWith('exception.')));
    latest.current = { ...latest.current, value: next, typed: true };
    setValue(next);
    // The discard line is about the version just deleted; the next edit starts a new one, so the line goes and the unsaved
    // line can show again.
    setStatus((s) => (s?.id === 'DISCARDED' ? null : s));
    setRestoredPressed(false);
    setTypedSinceCurrent(true);
    keep(latest.current.base, next, latest.current.retry);
  }, [keep]);

  /**
   * A focused way off the page (Next, All questions, a foot link) that a Save waiting or out turns into text would leave
   * focus on the page body; the bar takes it after that render (the after-Retry effect above).
   */
  const leaveHeldLink = useCallback((): void => {
    const a = document.activeElement;
    if (a instanceof HTMLElement && a.closest(`[${HELD_ON_SAVE}]`) !== null) afterRetry.current = true;
  }, []);

  const send = useCallback(async (d: DecisionDraft, saveBase: number | null, state: RetryState, omitted: string[], auto = false, fromRetry = false): Promise<void> => {
    if (sending.current) return;
    sending.current = true;
    // Whatever this send's reply is, the automatic retry of an earlier one is spent or superseded (NFR-REL-05).
    pendingAuto.current = null;
    const body = toSaveBody(d, data, saveBase) as unknown as Record<string, unknown>;
    const id = requestIdFor(state, body);
    const now = new Date().toISOString();
    setRetry(id.state);
    deleted.current = false;
    keep(saveBase, d, id.state, now);
    // A focused control in the bar that this send removes or disables (a Retry the person did not press, as on the
    // automatic retry or after waiting for uploads; Save itself) would leave focus on the page body: the bar takes it,
    // after the render that removed it and again after the answer (the effect below moves focus only from the body).
    const focusInBar = saveBar.current?.contains(document.activeElement) ?? false;
    if (focusInBar && !fromRetry) afterRetry.current = true;
    leaveHeldLink();
    setSaving(true);
    setRetrying(fromRetry);
    setErrors([]);
    setStatus(savingStatus(false));
    const outcome = await sendWrite<DecisionVersionView>(
      `/api/v1/orgs/${data.orgSlug}/projects/${data.projectId}/decisions`, 'POST', { ...body, requestId: id.requestId },
      { onSlow: () => setStatus(savingStatus(true)) },
    );
    sending.current = false;
    setSaving(false);
    setRetrying(false);
    afterRetry.current = fromRetry || focusInBar;
    const next = statusForOutcome(outcome, { viewerId: data.viewer.userId, timeText: formatTime });
    if ((next.id === 'M-03' || next.id === 'M-04') && outcome.kind === 'saved') {
      const saved = outcome.body.versionNumber;
      // A clean "Saved" moves on to the next question with no answer (or the stage's end screen), chosen by the server after
      // this save. A message the person must read keeps them here, so the form is refreshed with the new answer instead.
      const typedDuringSave = JSON.stringify(latest.current.value) !== JSON.stringify(d);
      const on = hrefAfterSave(stageHref, data.question.id, { statusId: next.id, stands: outcome.body.stands !== undefined, leftOut: omitted, typedDuringSave, workInFlight: linkAdding.current || uploadingNow.current > 0 || linkIsTyped(latest.current.link) });
      if (on !== null) {
        // While the page moves on, the card stays as it was drawn before the reply, so nothing in it disappears or opens while
        // the next page loads; only the save bar's status line says the answer is saved. Nothing was typed during the save (else
        // the form stays), so the device's draft is the saved answer: it is removed, and with it the line saying the text is kept
        // in this browser.
        forget();
        setRetry(NO_RETRY);
        setStatus(next);
        setMoving(true);
        router.push(on);
        return;
      }
      // The version this save made is the base of anything typed from now on, and the current version the form states until the
      // page's data is that version's.
      setBase(saved);
      named(outcome.body);
      setHeldOwnVersion(false);
      setRetry(NO_RETRY);
      latest.current = { ...latest.current, value: answerSaved(latest.current.value, d), base: saved, retry: NO_RETRY };
      setValue(latest.current.value);
      setLeftOut(omitted);
      setConflictOpen(false);
      // Saved: a departed decider picked before is no longer held (one the saved or typed answer still names is held again).
      setHeldDeciders([]);
      setStatus(next);
      if (typedDuringSave) {
        // Typed while the save was out (7.4.1: typing still works): that answer is kept on the device on the new base, and
        // the form keeps it when the new version arrives.
        keep(saved, latest.current.value, NO_RETRY);
      } else {
        // A name typed for a link, with no address, was not in this save: it takes the draft's place.
        if (linkIsTyped(latest.current.link)) keep(saved, latest.current.value, NO_RETRY, null, true); else forget();
        setExtraEvidenceIds([]);
        setTypedSinceCurrent(false);
      }
      // A save that stays: the form is refreshed with the new answer, and the card's change is real news (the saved confirmation).
      router.refresh();
      return;
    }
    // Outcomes that navigate: S-05, S-29 or the page's own not-found. The draft is already on the
    // device, its press kept, so Retry is offered when the person comes back. Whether the device holds it is decided now,
    // from what it holds now (the field's answer, written and read back): when it does not, the field is the only copy,
    // and a gate does not navigate by itself, it says what to do first and links there.
    const nav = navigationForOutcome(outcome, d.href);
    if (nav !== null && nav.kind === 'go') {
      const v = latest.current.value;
      const pressed = JSON.stringify(v) === JSON.stringify(d);
      const draft = { baseVersionNumber: saveBase, value: v, savedAt: new Date().toISOString(), savePressedAt: pressed ? now : null, retry: id.state };
      if (!holdNow(draft)) {
        setStatus(gateStatus(nav));
        return;
      }
    }
    if (nav !== null) {
      setStatus(null);
      if (nav.kind === 'go') router.push(nav.href); else router.refresh();
      return;
    }
    // One automatic retry, armed only by a reply that says nothing was saved for sure, and never by a retry itself or once
    // the draft was deleted.
    if (outcome.kind === 'not_saved' && !auto && !deleted.current) pendingAuto.current = { state: id.state, omitted };
    if (outcome.kind === 'rejected' && outcome.status !== 401) {
      // A refusal reached the server and was answered: the answer was not pressed into a pending save, so S-11 and a
      // reload do not offer it as one. After request_id_reused the next press must not send the same id (UX-27).
      const reused = outcome.body.code === 'request_id_reused';
      if (reused) setRetry(NO_RETRY);
      keep(saveBase, latest.current.value, reused ? NO_RETRY : id.state);
    }
    if (next.next === 'fix') {
      const fields = outcome.kind === 'rejected' ? outcome.body.fields ?? [] : [];
      const line = outcome.kind === 'rejected' && outcome.body.error !== '' ? outcome.body.error : next.text;
      // The server asks about another decision than this page does: it was made, or replaced, after the page opened. The page is loaded
      // again with the question about it, when this browser holds what was typed; else the person reloads, and copies the text first.
      if (fields.some((x) => x.field === 'standing') && (body.standing !== undefined || askedOf(d, data) === null)) {
        const held = holdNow({ baseVersionNumber: saveBase, value: latest.current.value, savedAt: now, savePressedAt: null, retry: id.state });
        setErrors([{ field: 'form', message: held ? F.standingNew : F.standingNewCopyFirst }]);
        setStatus(null);
        focusSummary.current = true;
        if (held) router.refresh();
        return;
      }
      setErrors(fields.length > 0 ? fields : [{ field: 'form', message: line }]);
      setStatus(null);
      focusSummary.current = true;
      return;
    }
    if (next.next === 'conflict') {
      const current = conflictCurrent(outcome);
      if (current !== null) {
        named(current);
        setConflictOpen(true);
        // The field now holds an answer the current version lacks, whether or not anything was typed (an answer sent as it opened
        // can be refused too): marked so, the new version that the refresh below brings never replaces it, even when the view
        // is closed before the refresh lands ("The page's current version changed", above).
        setTypedSinceCurrent(true);
        setHeldOwnVersion(true);
        // The card, its foot and the More menu are drawn on the server from the version this page opened with; until a reload
        // brings the current one, the form hides them (`cardBehind`, below) and states the current decision from the reply's
        // version (`data`, above). The reload runs only when this browser holds the draft, written and read back as for a gate: a
        // reload that fails falls back to loading the page, and without a kept draft that would drop the person's answer. Without
        // one, nothing reloads and the hidden parts stay hidden until a save or "Discard my version".
        // e2e/decision-conflict-saved-claims.spec.ts covers both.
        const draft = { baseVersionNumber: saveBase, value: latest.current.value, savedAt: now, savePressedAt: null, retry: id.state };
        if (holdNow(draft)) router.refresh();
      }
    }
    setStatus(next);
  }, [data, forget, holdNow, keep, router, leaveHeldLink, stageHref, named]);

  // NFR-REL-05: one automatic retry when the browser says it is online again, of the unchanged draft, same id.
  useEffect(() => {
    const onOnline = () => {
      const pending = pendingAuto.current;
      // Not while a pressed Save waits for a file or a link: that Save is the newer answer, and it disarms this one when it is sent.
      // Nor while the link boxes hold something never added, which the answer would go without. A link on its way joins the form when it is in.
      if (pending === null || sending.current || waitingNow.current || (linkIsTyped(latest.current.link) && !linkAdding.current)) return;
      pendingAuto.current = null;
      const { value: v, base: b } = latest.current;
      const body = toSaveBody(v, data, b) as unknown as Record<string, unknown>;
      // Only the answer whose reply was lost: after an edit the body differs and nothing is sent by itself.
      if (requestIdFor(pending.state, body).requestId !== pending.state.requestId) return;
      void send(v, b, pending.state, pending.omitted, true);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [data, send]);

  /** Starts or ends the wait of a pressed Save, for the callout and for the block's next report. */
  function hold(on: boolean): void {
    if (on) leaveHeldLink();
    waitingNow.current = on;
    setWaiting(on);
  }

  function save(withoutUploads: boolean, files: { uploading: string[]; failed: string[] } = uploads, saveBase: number | null = base, fromRetry = false): void {
    if (saving) return;
    // The wait path runs inside the evidence block's effect flush, before this form re-renders, so the render's `value` can be one edit behind.
    const answer = latest.current.value;
    const fieldErrs = [...draftErrors(answer, data, new Date()), ...boxErrors(answer, data, new Date())];
    // An address typed in the link box and never added is not in the answer, and the save would discard it without a word:
    // the save does not go, and the link is not added for the person. Not while the link's request is out: the box then
    // holds the address that is being added, and the save waits for it below.
    const unadded = linkTyped.current && !linkAdding.current;
    const errs = unadded ? [...fieldErrs, { field: 'form', message: EVIDENCE_COPY.link.typedNotAdded }] : fieldErrs;
    if (unadded) setLinkRefusals((n) => n + 1);
    if (errs.length > 0) {
      setErrors(errs);
      setStatus(null);
      hold(false);
      focusSummary.current = true;
      return;
    }
    const pendingFiles = [...files.uploading, ...files.failed];
    // A link whose request is out is not in the answer yet: the save waits for it as for a file, "Save without" included,
    // because nothing would say the link was left out.
    if (linkAdding.current || (pendingFiles.length > 0 && !withoutUploads)) { hold(true); return; }
    hold(false);
    void send(answer, saveBase, retry, withoutUploads ? pendingFiles : [], false, fromRetry);
  }

  // UX-30: a Save that waited is sent once every chosen file has finished and no link's request is out (the block reports
  // each change of its uploads and of its link). A link that was not added while the Save waited ends the wait unsent:
  // the decision is never saved without it by itself.
  const afterUploads = useRef<(s: { uploading: string[]; failed: string[]; linkAdding: boolean; linkNotAdded: boolean; linkTyped: boolean }) => void>(() => {});
  useLayoutEffect(() => {
    afterUploads.current = (s) => {
      const linkEnded = linkAdding.current && !s.linkAdding;
      linkAdding.current = s.linkAdding;
      uploadingNow.current = s.uploading.length;
      linkTyped.current = s.linkTyped;
      // The summary's lines about the link form are true of the form as it was at the press. Once a link is being sent, or
      // the box is empty, they are not, and they go; a field's own line stays until the next Save, as it always has.
      if (s.linkAdding || !s.linkTyped) setErrors((e) => (e.some(isLinkLine) ? e.filter((x) => !isLinkLine(x)) : e));
      if (!waitingNow.current || s.linkAdding) return;
      if (linkEnded && s.linkNotAdded) {
        hold(false);
        setErrors([{ field: 'form', message: F.linkNotAdded }]);
        setStatus(null);
        focusSummary.current = true;
        return;
      }
      if (s.uploading.length === 0 && s.failed.length === 0) save(false, s);
    };
  });

  /**
   * The one Save/Retry control's press, and a submit by Enter in a field: "Retry" takes the path today's Retry took
   * (`fromRetry`: it stays the pressed, busy control while its request is out), "Save decision" the path Save took.
   */
  function onSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    if (isRetry) save(false, uploads, base, true); else save(false);
  }

  const deciderName = (() => {
    const d = value.decidedBy;
    if (d === null) return '';
    if (d.kind === 'outside_role') return OUTSIDE_ROLE_LABELS[d.role];
    if (d.userId === data.viewer.userId) return F.you(data.viewer.name);
    const departed = departedDeciders(data, openedDecider, d, heard.names, heldDeciders).find((u) => u.userId === d.userId);
    return data.members.find((m) => m.userId === d.userId)?.name ?? (departed === undefined ? '' : departedLabel(departed));
  })();

  // The newest version a reply named, its decider and author under the latest name heard (FR-EXP-03). The conflict view shows it, and
  // the two status lines that name someone from it name them the same way: the conflict's (the view's sentence, while the view is
  // open) and a save's "Saved … Decided by: …", which stays on a save that does not move on. While that line shows, `newest` is the
  // version that save made: a 201 makes a version above every one a reply named before, and nothing names another until the next send.
  const newestShown = newest === null ? null : withLatestNames(newest, heard.names);
  // The version the open conflict view describes, under the latest names (the newest the form knows, `data.current`).
  const conflictShown = conflict === null ? null : data.current;
  const shownStatus = status === null || newestShown === null ? status
    : status.id === 'M-10' && conflictShown !== null ? { ...status, text: conflictText(conflictShown, data.viewer.userId, formatTime) }
    // While the page moves on, `newest` is held at what it was before the reply, so the reply's own line stands.
    : status.id === 'M-03' && !moving ? { ...status, text: withStands(savedMessage(newestShown, formatTime(newestShown.receivedAt), data.viewer.userId), newestShown) }
    : status;

  // Only a control that shows is a target. A part's message names its part, so the line needs no label before it.
  const targetOf = (e: FieldError) => isBoxField(e.field) && !(e.field === 'standing' ? askedOf(value, data) !== null : takesException(value, data)) ? undefined : fieldTarget(e.field, { answerParts: partsFor(data.runningQuestion, value.status, value.parts?.codes ?? {}) }, value.parts?.texts.groups);
  const signInHref = signInAgainHref(value.href, '');
  const waitingFiles = [...uploads.uploading, ...uploads.failed];
  const consequence = consequenceOf(value, data, base, behind);
  const isRetry = saveControlIsRetry({
    retry, body: toSaveBody(value, data, base) as unknown as Record<string, unknown>, status, restoredPressed, saving, retrying,
  });
  useLayoutEffect(() => { retryLabel.current = isRetry; });

  const held = waiting || saving || moving;
  // The card is behind when the form knows of a saved version newer than the one the card was drawn from on the server: the one a
  // reply named (`behind`), or a base above the page's version. Everything the card says about the older version is then not drawn:
  // the phone's saved block and the foot here, the corner and the More menu by the stylesheet
  // (DecisionForm.css, `data-card-behind`). Derived each render, so it holds whether the reload has started, landed, failed or never runs.
  const cardBehind = behind || (base ?? 0) > (currentNumber ?? 0);
  // When the card goes behind, its More menu is hidden (DecisionForm.css). A save not
  // started from the save bar (Enter in a field, a click that does not focus the button, the online auto-retry) leaves no after-reply
  // focus rule to catch focus inside the menu, so the save bar takes it here and it never falls to the page.
  useLayoutEffect(() => {
    if (!cardBehind) return;
    const a = document.activeElement;
    if (a instanceof HTMLElement && a.closest('.decision-card__more') !== null) saveBar.current?.focus();
  }, [cardBehind]);
  // The form holds the person's own version while the card shows a newer answer: the neutral line replaces the saved mark.
  const notMine = heldOwnVersion && conflict === null && !cardBehind && data.current !== null ? neutralSavedLine(data.current, data.viewer.userId) : null;
  // "(from the current decision)" beside the evidence the block opened with: only while every such item still shown is evidence of the
  // current version the form knows. After a conflict the block can hold the older version's items, which the newer one may not have.
  const ofCurrent = new Set(data.current?.evidence.map((e) => e.id));
  const evidenceFromCurrent = isDecision(data.current) && evidenceInitial.every((i) => ofCurrent.has(i.id) || !evidenceItems.some((x) => x.id === i.id));
  // Above the fields, and in the conflict view, whose "Save my version" sends the same answer.
  const sinceTyped = (outdated: string) => <ChangedSince value={value} outdated={outdated} />;
  // Said only when a reload would bring everything back: the draft is stored, with what waits in the link boxes.
  const textKept = !storageUnavailable && draftSavedAt !== null;
  return (
    <SaveHeldContext.Provider value={held}>
    {/* The phone's saved block is not drawn while the conflict view is shown: a "saved" claim beside its "Not saved" reads as a
        contradiction, and the view itself names the saved version. */}
    {/* After "Edit my version", once the reload lands: a neutral ink line names the current version and whose it is, in place of
        the green saved mark, at every width; the card's corner hides its saved line meanwhile. */}
    {conflict === null && !cardBehind ? (notMine === null ? lead : <p className="decision-card__not-mine" data-not-mine="true">{notMine}</p>) : null}
    {/* SC 2.4.11: a control that takes focus anywhere in the answer form, the evidence block included, is brought wholly
        into view, instantly rather than with the page's smooth scroll (app/globals.css:225): the browser reveals a focused
        text control's caret, not its box, in a scroll it issues after this handler, and when both animate the browser's
        wins and leaves the box 2 px below the fold at <= 768 px, where the document and not .app-main scrolls. An instant
        scroll lands first, and the browser's if-needed reveal then finds the caret already in view. When the error
        summary's first line takes focus, the whole summary is brought into view, so its list is not left under the bar.
        A control already wholly in view is left where it is (reveal). */}
    <form method="post" noValidate onSubmit={onSubmit} onFocus={(e) => { const t: Element = e.target; reveal(t === summary.current ? t.parentElement ?? t : t); }} data-region-form="answer-form" data-ready={ready ? 'true' : undefined} data-conflict={conflict !== null ? 'true' : undefined} data-card-behind={cardBehind ? 'true' : undefined} data-not-mine={notMine !== null ? 'true' : undefined} aria-labelledby="s12-answer-form">
      {conflict !== null ? (
        <ConflictOnDemand
          historyHref={`/orgs/${data.orgSlug}/projects/${data.projectId}/stages/${data.stage}/questions/${data.question.id}/history`}
          reasonWords={reasonWords(data)}
          current={conflictShown ?? conflict} mine={value} question={data.runningQuestion} items={data.items} currentQuestion={questionOfVersion(conflictShown ?? conflict, page)} viewerId={data.viewer.userId}
          sinceTyped={sinceTyped(F.outdatedVersion)} mineDecidedBy={deciderName} mineEvidence={evidenceItems.map((i) => i.fileName ?? i.label ?? i.url ?? F.evidenceFallback)}
          mineKeptEvidence={extraEvidenceIds.length} storageUnavailable={storageUnavailable} uploading={uploads.uploading.length}
          // The view goes with its focused button: the save bar, which holds the status line, takes focus rather than the page.
          onSaveMine={() => { const b = conflict.versionNumber; afterRetry.current = true; setConflictOpen(false); setBase(b); save(false, uploads, b); }}
          onEditMine={() => {
            const b = conflict.versionNumber;
            setConflictOpen(false); setBase(b); setStatus(null);
            deleted.current = false;
            // The focus goes to the field below, not to the bar.
            afterRetry.current = false;
            keep(b, value, retry);
            requestAnimationFrame(() => document.getElementById(data.question.type === 'gate' ? FIELD_TARGET.scopeAnswer : 'decision-reason')?.focus());
          }}
          onDiscard={() => {
            // The person gives up their version: the form opens at once from the current version it knows (the one the view named, or a
            // later one the page already holds), and the page's data is reloaded. A Save before that reload lands sends that version's
            // answer on that version, never the discarded one.
            // The view goes with the confirm's focused button: the save bar takes focus, as after "Save my version".
            afterRetry.current = true;
            forget(); announceDraftRemoved(); openFromCurrent(); setTypedLink(NO_LINK); setConflictOpen(false);
            // The status line says what happened, in the confirm's words.
            // The line is set in the frame after the form (and its status region) is shown again, never in the same commit that
            // shows the region, so a screen reader hears the change of an already present, empty region.
            setStatus(null);
            const line = discardedLine(storageUnavailable);
            requestAnimationFrame(() => setStatus({ id: 'DISCARDED', text: line, live: 'polite', next: 'none' }));
            // A new key on every Discard remounts the evidence block, whose unmount aborts what it was sending
            // (EvidenceBlock). Today the version-id part of the key already changes in every conflict flow, so this guards a path that
            // key already covers; it stays for a Discard whose current version id would not change.
            discards.current += 1;
            setEvidenceKey(`${data.current?.id ?? 'none'}:discarded:${discards.current}`);
            setTypedSinceCurrent(false); router.refresh();
          }}
        />
      ) : null}

      <div hidden={conflict !== null}>
        {/* Until the form has hydrated and read the device's draft, its controls refuse input visibly: a pick, a click or a
            native submit before then would be lost. */}
        <fieldset disabled={!ready || moving} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        {errors.length > 0 ? (
          <div role="alert" className="card" data-error-summary>
            <p tabIndex={-1} ref={summary} style={{ fontWeight: 700 }}>{textKept ? problemSummary(errors.length) : problemCount(errors.length)}</p>
            <ul>
              {/* Worded by what this browser can keep now, which can change after the refusal. */}
              {refusalLines(errors, storageUnavailable).map((e) => (
                <li key={`${e.field}:${e.message}`}>
                  {targetOf(e) !== undefined
                    ? <a href={`#${targetOf(e)}`} onClick={(ev) => { if (land(targetOf(e)!)) ev.preventDefault(); }}>{FIELD_LABEL[e.field] === undefined ? e.message : `${FIELD_LABEL[e.field]}: ${e.message}`}</a>
                    : e.message}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* There from the start, so a caution that arrives while the form is open is announced. */}
        <div role="status" data-caution-status>{conflict === null ? sinceTyped(F.outdated) : null}</div>

        <DecisionFields
          data={data} value={value} errors={errors} disabled={false} onChange={edit} whoWhenOpen={whoWhenOpen}
          onOpenWhoWhen={() => { focusWhoWhen.current = true; setWhoWhenOpen(true); }} ownVersion={heldOwnVersion || behind}
          openedDecider={openedDecider} heardNames={heard.names} heldDeciders={heldDeciders} reasonOpen={reasonOpen} records={evidenceItems}
        />

        {/* Named once, by the block's own fieldset legend "Evidence". */}
        <section data-region="evidence-block">
          <EvidenceBlock
            key={evidenceKey}
            orgSlug={data.orgSlug}
            projectId={data.projectId}
            initial={evidenceInitial}
            disabled={false}
            onChange={(ids) => {
              const now = latest.current.value;
              const all = [...ids, ...extraEvidenceIds.filter((x) => !ids.includes(x))];
              if (sameIds(all, now.evidenceIds)) return;   // the block's first report repeats what the form opened with
              edit({ ...now, evidenceIds: all }, true);
            }}
            onUploadState={(s) => {
              setUploads({ uploading: s.uploading, failed: s.failed, linkAdding: s.linkAdding });
              const now = latest.current.value;
              // The draft names the files moving now, so a reload can say which did not finish (M-18).
              if (!sameIds(s.uploading, now.notUploaded)) edit({ ...now, notUploaded: [...s.uploading] }, true);
              // Last, so a Save that waited sends the answer with that edit already in it; otherwise `send` sees the answer change under it.
              afterUploads.current(s);
            }}
            onItemsChange={setEvidenceItems}
            notUploaded={restoredNotUploaded}
            fromVersionNumber={evidenceFromCurrent ? currentNumber : null}
            saveOut={saving || moving}
            unaddedLinkRefusals={linkRefusals}
            initialLink={typedLink}
            onLinkInput={linkInput}
            examples={data.runningQuestion.evidenceExamples} decisionCard keptCount={extraEvidenceIds.length}
            saveWithout={waiting || waitingFiles.length === 0 ? null : { label: F.saveWithout(waitingFiles.length), onPress: () => save(true) }}
            ownOrigin={ownOrigin}
          />
        </section>

        {/* A status region that is on the page before the wait, so the card put into it is announced, once (one added with its words often is not). */}
        <div role="status" data-wait-status>
        {waiting ? (
          <div className="decision-form__box" data-upload-wait>
            <Callout kind="note">
              <WaitLines uploading={uploads.uploading} failed={uploads.failed} />
              {/* With no file to wait for, the wait is for a link, whether or not its report has been rendered yet. */}
              {uploads.linkAdding || waitingFiles.length === 0 ? <p>{EVIDENCE_COPY.link.waiting}</p> : null}
              <div className="form-actions">
                {waitingFiles.length > 0 ? <Button variant="secondary" onClick={() => save(true)}>{F.saveWithout(waitingFiles.length)}</Button> : null}
                <Button variant="secondary" onClick={() => hold(false)}>{F.cancel}</Button>
              </div>
            </Callout>
          </div>
        ) : null}
        </div>

        {/* One line on what this save will do, after the fields and the evidence and before Save. Not a live region: it
            follows the choice as the person makes it, and the save's own status line announces what happened. */}
        {/* Nothing to say (the page is behind the version the form shows, and the answer is that version's): no line, not an icon alone. */}
        {consequence.text === '' ? null : (
        <div className="decision-consequence">
          <svg className="decision-consequence__icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" />
          </svg>
          <div>
            <p data-consequence><ConsequenceWords {...consequence} /></p>
            {consequence.finding ? <Definition of={TERM_FINDING} as="p" /> : null}
          </div>
        </div>
        )}

        {/* tabIndex -1: after a Retry's answer removes the Retry, focus comes here, beside the status line, not to the page. */}
        {/* Above 768 px the bar is sticky at the foot of the form, so it pins to the screen's foot
            while its place is below the fold and returns to it at the card's end (DecisionForm.css); the inner box carries the
            pinned look, which a scroll-state query sets on the bar's descendants. One bar, one Save, at every width. */}
        <div className="decision-save-bar" ref={saveBar} tabIndex={-1}>
          <div className="decision-save-bar__pin">
          <div className="decision-save-bar__row">
          <div className="form-actions">
            {/* One control, "Save decision" or "Retry". A pressed Retry is busy, not disabled, while its request is out, so
                it keeps focus; Save is disabled while its request is out. */}
            <Button variant="primary" type="submit" ref={submit} disabled={(saving && !retrying) || moving} busy={saving && retrying}>{isRetry ? F.retry : F.save}</Button>
            {/* Native links in the kit's button classes: ButtonLink is next/link, and the gate link carries data-gate-link. */}
            {status?.next === 'sign_in' ? <a className="ui-button ui-button--secondary" href={signInHref}>{F.signInAgain}</a> : null}
            {status?.next === 'go' && status.action !== undefined ? <a className="ui-button ui-button--secondary" href={status.action.href} data-gate-link>{status.action.label}</a> : null}
          </div>
          {/* The way on beside Save, a quiet link, never a second orange control; text while a Save waits or is out. */}
          <NextWay next={nextQuestion} stageHref={stageHref} held={held} />
          </div>
          <SaveStatus status={shownStatus} draftSavedAt={draftSavedAt} storageUnavailable={storageUnavailable} draftGone={notKept === 'deleted'} outOfDate={isOutOfDate(errors)} />
          {leftOut.length > 0 && status !== null && (status.id === 'M-03' || status.id === 'M-04')
            ? <p>{F.savedWithout.before}<bdi>{fileList(leftOut)}</bdi>{leftOut.length === 1 ? F.savedWithout.after : F.savedWithout.afterMany}</p>
            : null}
          </div>
        </div>
        {/* GUARD: insert no block inside this fieldset on the frame a draft is restored (Chromium left .decision-fields 0 px
            tall while it was a size container; that container has been removed); the save bar stays its last
            child. Such blocks go after it, below. */}
        </fieldset>
        {/* After the fieldset, as the unsaved line below is: it appears on the frame a draft is restored. */}
        {extraEvidenceIds.length > 0 ? (
          <div className="decision-form__box" data-kept-evidence>
            <Callout kind="note">
              <p>{keptEvidenceLine(extraEvidenceIds.length)}</p>
              <Button variant="secondary" size="compact" onClick={() => {
                const now = latest.current.value;
                setExtraEvidenceIds([]);
                edit({ ...now, evidenceIds: now.evidenceIds.filter((x) => !extraEvidenceIds.includes(x)) });
              }}>{F.removeKept(extraEvidenceIds.length)}</Button>
            </Callout>
          </div>
        ) : null}
        {/* The unsaved line's words after its first sentence, under the bar's own place in the card, so the pinned
            bar stays one line taller and these show when it is back in its place. Hidden from assistive technology: the bar's
            live span reads the whole sentence. Not drawn on a phone, whose fixed bar shows the whole line (DecisionForm.css).
            After the fieldset, not in it, so the bar stays the fieldset's last child: drawn inside it on the frame a restored
            draft is read (the fieldset enabled, the fields refilled), Chromium left the fields' inline-size container
            (.decision-fields, DecisionFields.css) 0 px tall, every field undrawn, until the next layout. That container
            has been removed for a related flake; the rule stays. Inside the div the
            conflict view hides, so it is hidden with the form. */}
        {unsavedShown({ status, draftSavedAt, storageUnavailable })
          ? <p className="text-muted decision-unsaved-more" aria-hidden="true" data-unsaved-more>{F.unsavedMore}</p>
          : null}
      </div>
    </form>
    <CardVersion.Provider value={page.current === null || page.current.status === 'withdrawn' ? null : withLatestNames(page.current, heard.names)}>
      {cardBehind ? null : foot}
    </CardVersion.Provider>
    </SaveHeldContext.Provider>
  );
}
