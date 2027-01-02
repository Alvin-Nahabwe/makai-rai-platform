import { Fragment, type ReactElement } from 'react';
import { deciderLabel } from '@/lib/decision/copy';
import { partText } from '@/lib/decision/groupWords';
import { declaredDateFromParts, type DateParts } from '@/lib/decision/rules';
import { formatDay, formatDeclaredDate } from '@/lib/format/dates';
import { isDraftValue, isLinkOnly, isStamped, keepsStoredDate, type StoredDecisionDraft } from '@/lib/question/draft';
import { KEPT_DRAFT_COPY as K } from '@/lib/question/kept/copy';
import { stripBidiControls } from '@/lib/text/bidi';
import type { DraftKey, DraftStore, StoredDraft } from '@/lib/client/drafts';
import type { AnswerKey } from '@/types/content';

/** What the server gives the kept answer: where to look, and the words for what a draft holds only as ids and codes. */
export type KeptDraftProps = {
  draftKey: DraftKey;
  /** Whether this person may save decisions here at all (not a reader, and not in an archived project). */
  canSave: boolean;
  /** The current version, and the evidence the form puts in a draft that starts from it (`draftFromCurrent`). */
  currentVersionNumber: number | null; currentEvidenceIds: string[];
  /** `status` holds the shared words; `statusOf` a content version's own labels, for a draft typed under it. */
  labels: { status: Record<AnswerKey, string>; statusOf: Record<string, Record<AnswerKey, string>>;
    /** By content version: what its question calls the answer that a body waived it, where it has one. */
    waivedOf?: Record<string, string>; reasonCode: Record<string, string>; person: Record<string, string>;
    /** The parts of the answer that a content version asks for, for a question that has any. */
    partsOf?: Record<string, ReadonlyArray<{ id: string; label: string; choices?: ReadonlyArray<{ code: string; label: string }> }>> };
  /** What stands in this panel's place when its code did not load; made on the server, so the loader stays small. */
  failed: ReactElement;
  /** What stands there when the stored value is not a draft this page can read (this panel is then null); from the server too. */
  unreadable: ReactElement;
};

/** The date as typed: a declared date in the interface's words, else the parts that were filled in. */
function dateText(p: DateParts): string {
  const parsed = declaredDateFromParts(p);
  return 'date' in parsed ? formatDeclaredDate(parsed.date) : [p.day, p.month, p.year].filter((part) => part !== '').join('/');
}

/**
 * Each thing the person chose, one line each, in the form's order; the typed reason is apart. The decider only when they
 * changed who or when (a draft of v0.9.0 has no mark: a date in it was typed), and the date only when it is their own, by the
 * rule a restored form uses (`keepsStoredDate`): never the form's own defaults. Evidence added and removed is counted only against
 * the version the draft started from. When another is current (a withdrawal, or a newer answer), what the person added or
 * removed cannot be known here, so one line counts what the draft holds.
 */
function choices(draft: StoredDraft<unknown>, v: StoredDecisionDraft, { labels, currentVersionNumber, currentEvidenceIds }: KeptDraftProps): string[] {
  const date = dateText(v.date);
  const whoWhen = v.whoWhenChanged ?? date !== '';
  const who = v.decidedBy;
  const sameBase = draft.baseVersionNumber === currentVersionNumber;
  const held = v.evidenceIds.length;
  const added = v.evidenceIds.filter((id) => !currentEvidenceIds.includes(id)).length;
  const removed = currentEvidenceIds.filter((id) => !v.evidenceIds.includes(id)).length;
  return [
    v.status === null ? null : K.status((v.waived === true ? labels.waivedOf?.[v.contentSemver ?? ''] : undefined) ?? (labels.statusOf[v.contentSemver ?? ''] ?? labels.status)[v.status]),
    v.optionsInPlace.length === 0 ? null : K.options(v.optionsInPlace.join('; ')),
    ...partsOf(v, labels).choices,
    v.reasonCode === null ? null : K.reasonCode(labels.reasonCode[v.reasonCode] ?? v.reasonCode),
    !whoWhen || who === null ? null
      : K.decidedBy(who.kind === 'member' ? stripBidiControls(labels.person[who.userId] ?? K.someone) : deciderLabel({ kind: 'outside_role', role: who.role }, '', 'record')),
    !keepsStoredDate(v, isStamped(draft), whoWhen) || date === '' ? null : K.decidedOn(date),
    sameBase || held === 0 ? null : K.evidenceHeld(held),
    !sameBase || added === 0 ? null : K.evidence(added),
    !sameBase || removed === 0 ? null : K.evidenceRemoved(removed),
    v.notUploaded.length === 0 ? null : K.notUploaded(v.notUploaded.map(stripBidiControls).join(', ')),
  ].filter((line) => line !== null);
}

/** What the draft holds of the answer's parts, with what a change of content version took out of the form (`lostParts`). */
function partsOf(v: StoredDecisionDraft, labels: KeptDraftProps['labels']): { choices: string[]; texts: Array<{ label: string; text: string }> } {
  const asked = labels.partsOf?.[v.contentSemver ?? ''] ?? [];
  const lost = v.sinceTyped?.lostParts ?? [];
  const chosen = (part: string | undefined, choice: string | undefined): string => (part === undefined || choice === undefined ? K.choiceUnknown : K.part(part, choice));
  // Only a "Yes" or a "Partly" has choices; every text typed is still there to copy.
  const choices = v.status !== 'done' && v.status !== 'partly' ? [] : [
    ...Object.entries(v.parts?.codes ?? {}).map(([id, code]) => { const p = asked.find((x) => x.id === id); return chosen(p?.label, p?.choices?.find((c) => c.code === code)?.label); }),
    ...lost.filter((l) => l.code !== undefined).map((l) => chosen(l.part, l.choice)),
  ];
  const texts = [
    ...Object.entries(v.parts?.texts ?? {}).map(([id, text]) => ({ label: asked.find((x) => x.id === id)?.label ?? K.textUnknown, text: partText(id, text) })),
    ...lost.flatMap((l) => (l.text === undefined ? [] : [{ label: l.part ?? K.textUnknown, text: partText(l.id, l.text) }])),
  ];
  return { choices: [...new Set(choices)], texts: texts.filter((t) => t.text.trim() !== '') };
}

/**
 * The answer this browser still holds for a question the personal data answer switched off, read-only: the page has no form
 * there, so this is the one place its text can be read and copied. Null when this browser holds none that can be read. It
 * takes the reading card's classes (components/question/reading.css, which the page always loads). Loaded by KeptDraft,
 * only when there is a draft: every value is a React child, so it is text, never markup.
 */
export function keptDraftPanel(p: KeptDraftProps, store: DraftStore | null, now: Date): ReactElement | null {
  const { userId, orgId, projectId, target } = p.draftKey;
  const kept = store?.list(userId, now, { orgId, projectId })
    .find((d) => d.key.target.kind === 'question' && target.kind === 'question' && d.key.target.questionId === target.questionId);
  if (kept === undefined || !isDraftValue(kept.draft.value)) return null;
  const v = kept.draft.value;
  // What was typed in the link boxes and not added. When that is all the person typed, the rest of the draft is the saved answer.
  const link = v.typedLink;
  const alone = isLinkOnly(kept.draft);
  const lines = [
    ...(alone ? [] : choices(kept.draft, v, p)),
    ...(link === undefined || link.url === '' ? [] : [K.linkTyped(stripBidiControls(link.url))]),
    ...(link === undefined || link.label === '' ? [] : [K.linkTypedName(stripBidiControls(link.label))]),
  ];
  const reason = alone ? '' : v.reason;
  const texts = alone ? [] : partsOf(v, p.labels).texts;
  return (
    <section data-region="kept-draft" aria-labelledby="s12-kept-draft" className="reading-decision">
      <div className="reading-decision__head"><h2 id="s12-kept-draft">{K.heading}</h2></div>
      <p>{(p.canSave ? K.lead : K.leadReader)(formatDay(kept.keptUntil))}</p>
      {lines.map((line) => <p key={line}>{line}</p>)}
      {reason === '' ? null : <><p>{K.reason}</p><blockquote className="reading-decision__reason">{reason}</blockquote></>}
      {texts.map((t) => <Fragment key={`${t.label} ${t.text}`}><p>{t.label}</p><blockquote className="reading-decision__reason">{t.text}</blockquote></Fragment>)}
      {lines.length === 0 && reason === '' && texts.length === 0 ? <p>{K.empty}</p> : null}
    </section>
  );
}
