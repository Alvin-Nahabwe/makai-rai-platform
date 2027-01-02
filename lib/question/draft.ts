import { declaredDateFromParts, SCOPES, STATUSES, utcPlus14Date, validateDecisionFields, type DateParts } from '@/lib/decision/rules';
import { DECISION_OUTCOME_COPY } from '@/lib/decision/outcome/copy';
import type { DraftKey, DraftStore, StoredDraft } from '@/lib/client/drafts';
import type { QuestionPanelData } from '@/lib/question/panel';
import { answerKey } from '@/lib/question/items';
import { EMPTY_EXCEPTION, exceptionBody, type ExceptionDraft } from '@/lib/findings/exceptionBody';
import type { LoadedQuestion } from '@/types/content';
import { missingAfter, parseParts, partsToSend } from '@/lib/decision/parts';
import { can } from '@/lib/authz/policy';
import type { OrgRole } from '@prisma/client';
import type { DecisionVersionView, DeciderView, ExceptionBoxes, SaveDecisionBody } from '@/types/api';
import { carryParts, carryTicks, draftOutdated, type LostPart } from '@/lib/question/changedSince';
import { OUTSIDE_ROLES, type AnswerParts, type Decider, type DecisionStatus, type DeclaredDate, type FieldError, type ReasonCode, type ScopeAnswer } from '@/types/record';

/**
 * The answer a person is writing on S-12, as the form holds it and as the per-account draft store keeps it
 * (UX-26, NFR-PRIV-06): the form's fields, the evidence ids it holds, the names of files still uploading and
 * the question's address. Nothing else: no file bytes, no other person's data. Plain TypeScript with no
 * React and no server import, so the client form imports it.
 */
export interface DecisionDraft {
  status: DecisionStatus | null; scopeAnswer: ScopeAnswer | null; optionsInPlace: string[]; reasonCode: string | null;
  reason: string; decidedBy: Decider | null; date: DateParts; evidenceIds: string[]; notUploaded: string[]; href: string;
  /**
   * Whether the person changed "Decided by" or "Decided on" in this draft. Only then does a restore trust the stored
   * decider and date; otherwise it applies the defaults. A draft saved by v0.9.0 has no
   * such field: it counts as changed when its date was typed (any part of it is not empty), and as unchanged otherwise
   * (`restoreDraft`).
   */
  whoWhenChanged: boolean;
  /**
   * Whether the date is the person's own, so a restore keeps it, rather than the default of the day the draft was written,
   * which a restore on a later day replaces with that day's. Set by a change to "Decided on"
   * (`patchDraft`); a change to "Decided by" alone leaves it.
   */
  dateChanged: boolean;
  /**
   * The content version whose question the person had on screen, which a save sends. `adoptDraft` sets it to the running one once
   * the form shows that version. A draft of a build before this field has none.
   */
  contentSemver?: string;
  /**
   * What changed about the question since this was typed, which the form shows until the answer is saved or discarded: `outdated`
   * when the question or its good practice changed for the answer, in `lost` the ticks the question no longer has, and in `lostParts` the
   * parts of the answer that it no longer asks for or whose choice it no longer offers. In the draft,
   * so an edit or a reload does not lose it. Left out when nothing changed.
   */
  sinceTyped?: { outdated: boolean; lost: string[]; lostParts?: LostPart[] };
  /**
   * The web address and its name typed in the evidence block and not added (`withTypedLink`), so a reload brings them back. Only
   * what is stored has it: it is no part of the answer, and a save never sends it. `alone` when nothing else is unsaved: the rest
   * of the draft is then the saved answer, and a restore takes only the link.
   */
  typedLink?: { url: string; label: string };
  /**
   * The parts of the answer as typed, whatever of them the present answer shows, so choosing another answer and coming back finds
   * them (`partsToSend` picks what a save sends). Absent where the question has none, and in a draft whose page never showed them.
   */
  parts?: AnswerParts;
  /** The answer that a body waived it: `status` is then "Not yet", which it counts as. Only for a question that offers it. */
  waived?: true;
  /** An exception as typed, whatever the present answer is; a save sends it with the answers that take one (`takesException`). */
  exception?: ExceptionDraft;
  /** The reply about a decision that stands, with the decision the person saw. A change of the answer or of its result takes it out (`patchDraft`). */
  standing?: { decisionId: string; reply: 'yes' | 'no' | 'not_sure' };
}

/**
 * A draft as the store may hold it. One saved by v0.9.0 lacks `whoWhenChanged`, which `restoreDraft` reads from the typed date;
 * one saved by v0.9.0 to v0.11.0 lacks `dateChanged`, which `restoreDraft` then reads as those builds did.
 */
export type StoredDecisionDraft = Omit<DecisionDraft, 'whoWhenChanged' | 'dateChanged'> & { whoWhenChanged?: boolean; dateChanged?: boolean };

export const EMPTY_DATE: DateParts = Object.freeze({ day: '', month: '', year: '' }) as DateParts;

/** S-12's address, the draft's `href` (S-11 and S-21 link to it). */
export function questionHref(data: Pick<QuestionPanelData, 'orgSlug' | 'projectId' | 'stage'>, questionId: string): string {
  return `/orgs/${data.orgSlug}/projects/${data.projectId}/stages/${data.stage}/questions/${questionId}`;
}

/** The draft store key of this question for this account (UX-26): the account and organisation come from the server. */
export function draftKeyFor(data: QuestionPanelData): DraftKey {
  return { userId: data.viewer.userId, orgId: data.orgId, projectId: data.projectId, target: { kind: 'question', questionId: data.question.id } };
}

function deciderOf(v: DeciderView | null): Decider | null {
  if (v === null) return null;
  return v.kind === 'member' ? { kind: 'member', userId: v.user.userId } : { kind: 'outside_role', role: v.role };
}

/** Whether a version is a decision the form can open from (a withdrawal is no decision, 5.3 item 2). */
export const isDecision = (v: DecisionVersionView | null): v is DecisionVersionView => v !== null && v.status !== 'withdrawn';

/**
 * Whether the form is changing a decision someone other than the viewer made: the current version is a decision and
 * names a decider (another member, a former member, or an outside role) who is not the viewer. Read from the page's
 * data alone, so the server render and the browser agree.
 */
export function keptDeciderIsOther(data: Pick<QuestionPanelData, 'current' | 'viewer'>): boolean {
  const c = data.current;
  if (!isDecision(c) || c.decidedBy === null) return false;
  return c.decidedBy.kind !== 'member' || c.decidedBy.user.userId !== data.viewer.userId;
}

/**
 * The parts a form of the running question opens with, from those `typed` or saved in an answer to `then`: as far as the question
 * asks for them, and none filled where there are none. `parts` is absent where the question has no parts, so its draft and its request
 * stay as they were.
 */
function partsFrom(typed: AnswerParts | null | undefined, now: QuestionPanelData['runningQuestion'], then?: QuestionPanelData['question'], earlier?: readonly LostPart[]): { parts?: AnswerParts; lost: LostPart[] } {
  const carried = carryParts(typed ?? { codes: {}, texts: {} }, now, then, earlier);
  return now.answerParts === undefined ? { lost: carried.lost } : carried;
}

type AskedOf = Pick<QuestionPanelData, 'items'> & { runningQuestion: Pick<QuestionPanelData['runningQuestion'], 'ruleBehind'> };
/** Whether an exception can be recorded with the draft's answer. */
export const takesException = (d: Pick<DecisionDraft, 'status'>, data: AskedOf): boolean =>
  data.items !== undefined && data.runningQuestion.ruleBehind === 'exception' && (d.status === 'partly' || d.status === 'not_yet');

/** What the draft's answer has to say about the decision that stands. Nothing where an exception comes with it, which replaces the one before. */
export const askedOf = (d: DecisionDraft, data: AskedOf): 'worse' | 'covers' | null =>
  (d.status === null || d.waived === true || (d.exception !== undefined && takesException(d, data)) ? null : data.items?.asks[answerKey(d.status, d.parts?.codes.result)] ?? null);

/** `sinceTyped`, or nothing when nothing changed. */
function changed(outdated: boolean, lost: string[], lostParts: LostPart[]): Pick<DecisionDraft, 'sinceTyped'> {
  return outdated || lost.length > 0 || lostParts.length > 0 ? { sinceTyped: { outdated, lost, ...(lostParts.length > 0 && { lostParts }) } } : {};
}

/**
 * FR-DEC-01: a new version opens from the current version's fields. Who and when open filled in: "Decided by" is the
 * viewer on a first answer and after a withdrawal, and the current version's decider on a change (the viewer if that
 * version names none); "Decided on" is `today`, the device's date as three boxes, or empty when `today` is null (the
 * server render, which does not know the reader's day). On a change of a decision someone else made
 * (`keptDeciderIsOther`) the date opens empty, as in v0.9.0, so one press of Save cannot record that person deciding
 * today.
 * `whoWhenChanged` and `dateChanged` start false: the person has not yet touched either.
 * The ticks are in the running question's names (`carryTicks`), and the parts those it asks for (`carryParts`), because the form asks
 * the running question. What it cannot hold is in `sinceTyped`.
 */
export function draftFromCurrent(data: QuestionPanelData, today: DateParts | null): DecisionDraft {
  const href = questionHref(data, data.question.id);
  const viewer: Decider = { kind: 'member', userId: data.viewer.userId };
  const date = { ...(today === null || keptDeciderIsOther(data) ? EMPTY_DATE : today) };
  const c = data.current;
  const { parts, lost: lostParts } = partsFrom(isDecision(c) ? c.parts : null, data.runningQuestion, data.question);
  if (!isDecision(c)) {
    return { status: null, scopeAnswer: null, optionsInPlace: [], reasonCode: null, reason: '', decidedBy: viewer,
      date, evidenceIds: [], notUploaded: [], href, whoWhenChanged: false, dateChanged: false, contentSemver: data.contentSemver, ...(parts !== undefined && { parts }) };
  }
  const { ticks, lost } = carryTicks(c.optionsInPlace, data.runningQuestion);
  const waived = c.waived === true && data.runningQuestion.waived !== undefined ? data.items : undefined;
  return {
    ...(waived !== undefined && { waived: true as const, ...(waived.exception !== undefined && { exception: waived.exception }) }),
    status: c.status as DecisionStatus | null, scopeAnswer: c.scopeAnswer, optionsInPlace: ticks, reasonCode: c.reasonCode,
    reason: c.reason ?? '', decidedBy: deciderOf(c.decidedBy) ?? viewer,
    date, evidenceIds: c.evidence.map((e) => e.id), notUploaded: [], href, whoWhenChanged: false, dateChanged: false,
    contentSemver: data.contentSemver, ...changed(false, lost, lostParts), ...(parts !== undefined && { parts }),
  };
}

/**
 * A draft typed while another content version was on screen, as a draft of the running one: its ticks in today's names, the parts the
 * running question asks for, and in `sinceTyped` what changed for this answer, so the form asks the person to check it before saving. A draft of the running
 * version comes back as it is, with what an earlier opening found. `touched` is false for an answer the person has not changed:
 * that is the saved one, which the page marks above the form, so it is not called outdated here. A draft from before its question
 * had parts gets the empty set, because the page shows them from now on.
 */
export function adoptDraft(
  d: DecisionDraft, data: Pick<QuestionPanelData, 'contentSemver' | 'runningQuestion'> & Partial<Pick<QuestionPanelData, 'question' | 'current'>>, touched: boolean,
): DecisionDraft {
  if (d.contentSemver === data.contentSemver) return d;
  const { sinceTyped, parts: typed, ...rest } = d;
  const carried = carryTicks(d.optionsInPlace, data.runningQuestion);
  const outdated = touched && (sinceTyped?.outdated === true || draftOutdated(data.runningQuestion, d.contentSemver, d.status));
  const lost = [...new Set([...(sinceTyped?.lost ?? []), ...carried.lost])];
  // `question` has the words of the saved answer's version, which are the draft's own only when it was typed under that one.
  const { parts, lost: lostParts } = partsFrom(typed, data.runningQuestion, data.current?.content.semver === d.contentSemver ? data.question : undefined, sinceTyped?.lostParts);
  return {
    ...rest, optionsInPlace: carried.ticks, contentSemver: data.contentSemver, ...(parts !== undefined && { parts }),
    ...changed(outdated, lost, lostParts),
  };
}

/**
 * The draft once `sent` is saved: the person has checked it against today's question, so it no longer says what changed. When the
 * questions changed while the save was out, what `adoptDraft` found then is about the new ones and stays. An exception that went with it is
 * recorded: the next save does not record it again, but for a waiver, whose answer always brings it.
 */
export function answerSaved(d: DecisionDraft, sent: Pick<DecisionDraft, 'contentSemver' | 'exception'>): DecisionDraft {
  if (d.contentSemver !== sent.contentSemver) return d;
  const saved = { ...d };
  delete saved.sinceTyped;
  if (!d.waived && JSON.stringify(d.exception) === JSON.stringify(sent.exception)) delete saved.exception;
  return saved;
}

/**
 * The form's fill of the device's today once it is known, after hydration: only while the date is still the default
 * (`dateChanged` false, whatever happened to "Decided by"), and never on a change of a decision someone else made, whose
 * date stays empty. Pure.
 */
export function fillToday(v: DecisionDraft, data: QuestionPanelData, today: DateParts): DecisionDraft {
  // The default date is `draftFromCurrent`'s, so the rule has one source.
  return v.dateChanged ? v : { ...v, date: draftFromCurrent(data, today).date };
}

/** The three date fields of a declared date at its precision (the form's two date shortcuts). */
export function dateParts(d: DeclaredDate): DateParts {
  const [year, month, day] = d.split('-');
  return { year: year ?? '', month: month === undefined ? '' : String(Number(month)), day: day === undefined ? '' : String(Number(day)) };
}

/**
 * The field errors the browser finds before sending (M-11, 7.4.1 "Validation errors"), with the shared
 * `validateDecisionFields` rules, so the browser and the server refuse the same input with the same text. The latest
 * date allowed is the device's today in UTC+14 (FR-DEC-02). A date the three fields cannot form is reported once, on
 * its field. The options are the running question's, as the server's are.
 */
export function draftErrors(d: DecisionDraft, data: QuestionPanelData, now: Date): FieldError[] {
  const parsed = declaredDateFromParts(d.date);
  const dateError = 'field' in parsed ? parsed : null;
  const errors = validateDecisionFields({
    questionType: data.question.type, options: data.runningQuestion.options ?? [], reasonCodes: data.reasonCodes,
    status: data.question.type === 'gate' ? null : d.status, scopeAnswer: data.question.type === 'gate' ? d.scopeAnswer : null,
    optionsInPlace: data.question.type === 'checklist' ? d.optionsInPlace : [], reasonCode: d.waived ? null : d.reasonCode, reason: d.reason,
    decidedBy: d.decidedBy, declaredDate: dateError === null ? (parsed as { date: DeclaredDate }).date : null, waived: d.waived,
  }, utcPlus14Date(now));
  const sent = partsToSend(d.parts, data.question.type === 'gate' ? null : d.status, missingAfter(data.runningQuestion));
  const checked = parseParts(sent, data.runningQuestion, d.status);
  if ('errors' in checked) {
    const at = errors.findIndex((e) => e.field === 'decidedBy' || e.field === 'declaredDate');
    errors.splice(at === -1 ? errors.length : at, 0, ...checked.errors);
  }
  return dateError === null ? errors : [...errors.filter((e) => e.field !== 'declaredDate'), dateError];
}

/**
 * The body of `POST /api/v1/orgs/[slug]/projects/[id]/decisions` for this draft, without the request id: only the
 * fields the question's type takes, the base the person is saving over, and the declared date the three fields form.
 * Call it only on a draft `draftErrors` passed: a date the fields cannot form is sent as '' and the server refuses it.
 */
export function toSaveBody(
  d: DecisionDraft,
  /** `missingAfter`: from the stage list, whose row has the code and not the question's parts. */
  data: Pick<QuestionPanelData, 'stage'> & { question: Pick<LoadedQuestion, 'id' | 'type'>; runningQuestion?: Parameters<typeof missingAfter>[0] & AskedOf['runningQuestion']; missingAfter?: string; items?: QuestionPanelData['items'] },
  base: number | null,
): Omit<SaveDecisionBody, 'requestId'> {
  const gate = data.question.type === 'gate';
  const parsed = declaredDateFromParts(d.date);
  const parts = gate ? undefined : partsToSend(d.parts, d.status, data.missingAfter ?? missingAfter(data.runningQuestion ?? {}));
  const exception = d.waived ? d.exception ?? EMPTY_EXCEPTION : (d.status === 'partly' || d.status === 'not_yet') && (data.items === undefined || data.runningQuestion?.ruleBehind === 'exception') ? d.exception : undefined;
  // "Save all" has no list of findings: it sends the reply as it was given, and the server says whether it still fits.
  const stands = data.items === undefined || (askedOf(d, { items: data.items, runningQuestion: data.runningQuestion ?? {} }) !== null && d.standing?.decisionId === data.items.standing?.id);
  return {
    stage: data.stage, questionId: data.question.id, baseVersionNumber: base,
    status: gate ? null : d.status, scopeAnswer: gate ? d.scopeAnswer : null,
    optionsInPlace: data.question.type === 'checklist' ? [...d.optionsInPlace] : [],
    reasonCode: (d.status === 'not_yet' || d.status === 'not_applicable') && !gate && !d.waived ? (d.reasonCode as ReasonCode | null) : null,
    reason: d.reason, decidedBy: d.decidedBy as Decider, declaredDate: 'field' in parsed ? '' : parsed.date,
    evidenceIds: [...d.evidenceIds],
    // A draft without one is not sent: the form adopts it, and "Save all" leaves it out.
    contentSemver: d.contentSemver ?? '',
    ...(parts !== undefined && { parts }),
    ...(d.waived && { waived: true }),
    // The letter is one of the answer's own records: one that was taken off the answer is no longer linked.
    ...(exception !== undefined && { exception: exceptionBody({ ...exception, evidenceId: d.evidenceIds.find((id) => id === exception.evidenceId) ?? null }) as ExceptionBoxes }),
    // A reply about another decision than the one that stands now, or under an answer that does not ask, is not sent: the page asks again.
    ...(d.standing !== undefined && stands && { standing: d.standing }),
  };
}

/**
 * FR-DEC-08: owners and admins withdraw any current decision; an assessor only one they entered; nobody
 * a withdrawal, and nobody in an archived project. Advice for the page:
 * `POST /api/v1/orgs/[slug]/projects/[id]/questions/[questionId]/withdrawal` applies the same rule on the version it
 * reads in its own transaction.
 */
export function canWithdrawVersion(role: OrgRole, viewerId: string, current: DecisionVersionView | null, projectArchived: boolean): boolean {
  if (projectArchived || current === null || current.status === 'withdrawn' || !can(role, 'decision:withdraw')) return false;
  if (role === 'owner' || role === 'admin') return true;
  return current.enteredBy.userId === viewerId;
}

/** A decider the form can write: a member with an account id, or one of the outside roles. */
function isDraftDecider(v: unknown): v is Decider {
  if (typeof v !== 'object' || v === null) return false;
  const d = v as Record<string, unknown>;
  return (d.kind === 'member' && typeof d.userId === 'string' && d.userId !== '')
    || (d.kind === 'outside_role' && (OUTSIDE_ROLES as readonly unknown[]).includes(d.role));
}

const isLostPart = (v: unknown): boolean => {
  const l = v as Record<string, unknown> | null;
  return typeof l === 'object' && l !== null && typeof l.id === 'string' && ['part', 'code', 'choice', 'text'].every((k) => l[k] === undefined || typeof l[k] === 'string');
};

const isSinceTyped = (v: unknown): boolean => {
  const s = v as Record<string, unknown> | null;
  return typeof s === 'object' && s !== null && typeof s.outdated === 'boolean' && Array.isArray(s.lost) && s.lost.every((x) => typeof x === 'string')
    && (s.lostParts === undefined || (Array.isArray(s.lostParts) && s.lostParts.every(isLostPart)));
};

const isPartsValue = (v: unknown): boolean => {
  const list = (x: unknown) => typeof x === 'object' && x !== null && !Array.isArray(x) && Object.values(x).every((s) => typeof s === 'string');
  const p = v as Record<string, unknown> | null;
  return typeof p === 'object' && p !== null && list(p.codes) && list(p.texts);
};

const isDay = (v: unknown): boolean => typeof v === 'object' && v !== null && ['day', 'month', 'year'].every((k) => typeof (v as Record<string, unknown>)[k] === 'string');
const isExceptionValue = (v: unknown): boolean => {
  const x = v as Record<string, unknown> | null;
  return typeof x === 'object' && x !== null && ['body', 'coverage', 'reference'].every((k) => typeof x[k] === 'string') && ['', 'all', 'part', 'not_sure'].includes(x.covers as string)
    && isDay(x.decidedOn) && isDay(x.lastDay) && typeof x.noLastDay === 'boolean' && (x.evidenceId === null || typeof x.evidenceId === 'string');
};
const isReply = (v: unknown): boolean => {
  const s = v as Record<string, unknown> | null;
  return typeof s === 'object' && s !== null && typeof s.decisionId === 'string' && ['yes', 'no', 'not_sure'].includes(s.reply as string);
};

const isTypedLink = (v: unknown): boolean => {
  const l = v as Record<string, unknown> | null;
  return typeof l === 'object' && l !== null && typeof l.url === 'string' && typeof l.label === 'string';
};

/**
 * A stored value that has the draft's shape, with a status, scope answer and decider the form can write; anything else
 * (an older shape, a hand edit) is ignored (S-12, S-11).
 */
export function isDraftValue(v: unknown): v is StoredDecisionDraft {
  if (typeof v !== 'object' || v === null) return false;
  const d = v as Record<string, unknown>;
  const strings = (x: unknown) => Array.isArray(x) && x.every((s) => typeof s === 'string');
  return typeof d.reason === 'string' && strings(d.optionsInPlace) && strings(d.evidenceIds) && strings(d.notUploaded)
    && isDay(d.date)
    && (d.status === null || (STATUSES as readonly unknown[]).includes(d.status))
    && (d.scopeAnswer === null || (SCOPES as readonly unknown[]).includes(d.scopeAnswer))
    && (d.reasonCode === null || typeof d.reasonCode === 'string') && (d.decidedBy === null || isDraftDecider(d.decidedBy))
    && (d.whoWhenChanged === undefined || typeof d.whoWhenChanged === 'boolean')
    && (d.dateChanged === undefined || typeof d.dateChanged === 'boolean')
    && (d.contentSemver === undefined || typeof d.contentSemver === 'string')
    && (d.sinceTyped === undefined || isSinceTyped(d.sinceTyped))
    && (d.typedLink === undefined || isTypedLink(d.typedLink))
    && (d.parts === undefined || isPartsValue(d.parts))
    && (d.waived === undefined || d.waived === true) && (d.exception === undefined || isExceptionValue(d.exception)) && (d.standing === undefined || isReply(d.standing));
}

/** Whether the evidence block's link boxes hold anything. */
export const linkIsTyped = (l: { url: string; label: string }): boolean => `${l.url}${l.label}`.trim() !== '';

/** The answer as it is stored: with what the link boxes hold, or without a trace of them when they are empty. */
export function withTypedLink(d: DecisionDraft, link: { url: string; label: string }): DecisionDraft {
  const rest = { ...d };
  delete rest.typedLink;
  return linkIsTyped(link) ? { ...rest, typedLink: link } : rest;
}

/**
 * The draft with what the link boxes hold. While they hold something, the answer does not count as pressed: "Save all"
 * would send it without the link, and remove both.
 */
export function recordWithLink(d: StoredDraft<DecisionDraft>, link: { url: string; label: string }): StoredDraft<DecisionDraft> {
  return { ...d, value: withTypedLink(d.value, link), savePressedAt: linkIsTyped(link) ? null : d.savePressedAt };
}

/**
 * The stored record as this build writes it: marked as written by a build that keeps `dateChanged` current. Every write
 * of a decision draft goes through it (DecisionForm's `keep`, `draftHeldForGate`). Builds up to v0.11.0 write the outer
 * record anew with its five fields, so a write by one of them drops the mark, while the value, spread, keeps a
 * `dateChanged` it does not update. `linkOnly`: what the link boxes hold is all the person typed, and the answer in the
 * record is the saved one. It is dropped the same way, because an earlier build's write can hold a typed answer.
 */
export function stampDraft<V>(d: StoredDraft<V>, linkOnly = false): StampedDraft<V> {
  return { ...d, dateChangedCurrent: true, ...(linkOnly && { linkOnly }) };
}

/**
 * A stored record with `stampDraft`'s mark. The store keeps it as written (lib/client/drafts.ts writes the record as JSON and
 * returns it as parsed), so the mark needs no change to the store; a record without it reads as unstamped.
 */
export type StampedDraft<V> = StoredDraft<V> & { dateChangedCurrent?: true; linkOnly?: true };

/** Whether a record the store returned holds only what was typed in the link boxes (`stampDraft`). */
export const isLinkOnly = (found: StoredDraft<unknown>): boolean => (found as StampedDraft<unknown>).linkOnly === true;

/** Whether a record the store returned carries `stampDraft`'s mark: anything but `true` there reads as no mark. */
export function isStamped(found: StoredDraft<unknown>): boolean {
  return (found as StampedDraft<unknown>).dateChangedCurrent === true;
}

/**
 * Whether a restore keeps the stored date. `stamped`: the record carries `stampDraft`'s mark, so this build wrote it last.
 * - No `dateChanged`: a draft from v0.9.0 to v0.11.0, read as those builds did: kept when who or when was changed (`changed`).
 * - A stamped record: its `dateChanged` is current, so the date is kept only when the person changed it.
 * - An unstamped record with `dateChanged`: an older build wrote over this build's draft, and may have typed the date
 *   (even the value it showed) without updating `dateChanged`. A typed date is never replaced, so it is kept.
 */
export function keepsStoredDate(found: StoredDecisionDraft, stamped: boolean, changed: boolean): boolean {
  if (found.dateChanged === undefined) return changed;
  return stamped ? found.dateChanged : true;
}

/**
 * The draft a stored value restores to on open, or null when it is not a draft (`isDraftValue`). Everything the person
 * typed comes back, and `href` is this page's. The decider comes back only when the draft says the person changed who or
 * when (`whoWhenChanged`); the date only when it is the person's own (`keepsStoredDate`). Otherwise they take today's
 * defaults, so a decider or a date from an older day is never trusted unseen.
 *
 * A draft with no `whoWhenChanged` was saved by v0.9.0, where the date always opened empty: a date in it was typed by the
 * person, so it is kept with its decider (the default one when the draft has none), and the draft counts as changed.
 * A flagless draft with an empty date takes the defaults.
 */
export function restoreDraft(found: unknown, data: QuestionPanelData, today: DateParts | null, stamped: boolean): DecisionDraft | null {
  if (!isDraftValue(found)) return null;
  const defaults = draftFromCurrent(data, today);
  const typedDate = found.date.day !== '' || found.date.month !== '' || found.date.year !== '';
  const changed = found.whoWhenChanged === undefined ? typedDate : found.whoWhenChanged;
  const dateKept = keepsStoredDate(found, stamped, changed);
  return {
    ...found, href: defaults.href,
    decidedBy: changed ? (found.decidedBy ?? defaults.decidedBy) : defaults.decidedBy,
    date: dateKept ? found.date : defaults.date,
    whoWhenChanged: changed,
    dateChanged: dateKept,
  };
}

/**
 * A change to the draft's fields. A patch that carries "Decided by" or "Decided on" records that the person changed who
 * or when, so a restore keeps the decider; one that carries "Decided on" also records that the date is the person's own
 * (`dateChanged`). Any other patch leaves the record as it was. Pure.
 */
export function patchDraft(value: DecisionDraft, patch: Partial<DecisionDraft>): DecisionDraft {
  // A choice made for a part ends the one that a change of version took out, also when it is cleared later.
  const { lostParts, ...since } = value.sinceTyped ?? { outdated: false, lost: [] };
  const chosen: Readonly<Record<string, string | undefined>> = patch.parts?.codes ?? {};
  const left = lostParts?.filter((l) => l.code === undefined || chosen[l.id] === undefined);
  const next = { ...value, ...patch };
  // The reply was about the answer as it was.
  if (value.standing !== undefined && patch.standing === undefined && (next.status !== value.status || next.parts?.codes.result !== value.parts?.codes.result)) delete next.standing;
  return {
    ...next,
    ...(left !== undefined && left.length < lostParts!.length && { sinceTyped: undefined, ...changed(since.outdated, since.lost, left) }),
    ...('decidedBy' in patch || 'date' in patch ? { whoWhenChanged: true } : {}),
    ...('date' in patch ? { dateChanged: true } : {}),
  };
}

/** The line for evidence a restored draft holds that the evidence block cannot name (S-12 and W-4's "Your version"). */
export function keptEvidenceLine(n: number): string {
  return DECISION_OUTCOME_COPY.keptEvidence(n);
}

/**
 * Whether this device holds the answer when a 403 gate reply arrives, so the form may navigate away. Decided
 * then, not at the press: a write refused while the save was out removes the older draft under the key (DraftStore
 * write), so the press-time result is no evidence. Writes the answer the field holds now, then reads it back; false
 * when there is no store, the write is refused, or the read does not return that answer.
 */
export function draftHeldForGate<V>(store: DraftStore | null, key: DraftKey, d: StoredDraft<V>, now: Date): boolean {
  if (store === null || !store.write(key, stampDraft(d))) return false;
  const back = store.read<V>(key, now);
  return back !== null && JSON.stringify(back.value) === JSON.stringify(d.value);
}

/**
 * Keeps the draft but no longer as one whose Save was pressed, so "Save all" does not offer it again: for an answer the
 * server refused because the question does not apply. Its `savedAt`, and so its last day here, stays. False when this
 * browser holds no draft after the call: there was none, or it refused the write, which removes the older one (DraftStore).
 */
export function unpressDraft(store: DraftStore | null, key: DraftKey, now: Date): boolean {
  const kept = store?.read(key, now);
  return kept ? store!.write(key, { ...kept, savePressedAt: null }) : false;
}
