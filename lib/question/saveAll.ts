import type { DraftKey, DraftStore } from '@/lib/client/drafts';
import { requestIdFor, sendWrite } from '@/lib/client/retrySafeWrite';
import { isBoxField } from '@/lib/decision/form/partTarget';
import { formatTime } from '@/lib/format/dates';
import { toSaveBody, unpressDraft, type DecisionDraft } from '@/lib/question/draft';
import { STAGE_LIST_COPY } from '@/lib/question/list/copy';
import { isOutOfDate, statusForOutcome } from '@/lib/question/saveOutcome';
import { SAVE_ALL_BOXES_FIRST, SAVE_ALL_NOT_KEPT_COPY, SAVE_ALL_OPEN_FIRST } from '@/lib/question/saveAll/copy';
import { resultSaved, type StageRow } from '@/lib/question/stageList';
import type { DecisionVersionView } from '@/types/api';
import type { CalendarDate, Stage } from '@/types/record';

/** One decision draft of this browser, as the stage list holds it. */
export type DeviceDraft = { keptUntil: CalendarDate; pressed: boolean; value: DecisionDraft; base: number | null; retry: { requestId: string | null; sentBody: string | null } };
/** Each sent question's outcome: its message id and the line its row shows. */
export type SendResults = Map<string, { id: string; text: string }>;

type Drafts = Map<string, DeviceDraft>;

export type SaveAllRequest = {
  at: { orgSlug: string; orgId: string; projectId: string; stage: Stage; viewerId: string; contentSemver: string; rows: readonly StageRow[] };
  pressed: ReadonlyArray<readonly [string, DeviceDraft]>;
  store: DraftStore | null; results: SendResults;
  onResults: (results: SendResults) => void;
  /** Changes the list's own copy of the drafts, as a state setter does. */
  onDrafts: (change: (drafts: Drafts | null) => Drafts) => void;
};

/** By message id, what a "Save all" line says once this browser no longer holds its answer; the ids not here keep their sentence. */
const G = SAVE_ALL_NOT_KEPT_COPY;
const NOT_KEPT: Readonly<Record<string, string>> = {
  'M-05': G.unconfirmed, 'M-06': G.unconfirmed, 'M-07': G.unconfirmed, 'M-08': G.signedOut, 'M-10': G.notSaved, 'M-11': G.notSaved, OPEN_FIRST: G.notSaved,
};

/** A row's "Save all" line, or null with none. Once the browser no longer holds the answer, the line says that and never that the text is kept. */
export function rowResult(result: { id: string; text: string } | undefined, held: boolean): string | null {
  if (result === undefined) return null;
  if (held || resultSaved(result.id) || result.text.endsWith(STAGE_LIST_COPY.notKept)) return result.text;
  return `${NOT_KEPT[result.id] ?? result.text} ${STAGE_LIST_COPY.notKept}`;
}

/** The list's drafts after one was sent: gone when this browser no longer holds it, else no longer offered to send. */
export function draftsAfterSend(drafts: ReadonlyMap<string, DeviceDraft> | null, questionId: string, held: boolean): Drafts {
  const after = new Map(drafts);
  const d = after.get(questionId);
  if (held && d) after.set(questionId, { ...d, pressed: false });
  else after.delete(questionId);
  return after;
}

/**
 * Sends each draft whose Save was pressed, in turn, with its own stored request id (UX-27), and gives each result as it arrives.
 * A draft typed while another content version was on screen is not sent: its row says to open the question, where the form
 * shows what is asked now. So does the row of a save the server refuses because this page is older than the running questions, or because the answer
 * needs a box about a decision, which only the question's own page has.
 */
export async function saveAll({ at, pressed, store, results, onResults, onDrafts }: SaveAllRequest): Promise<void> {
  const next = new Map(results);
  for (const [questionId, d] of pressed) {
    const row = at.rows.find((r) => r.questionId === questionId);
    if (row === undefined) continue;
    if (d.value.contentSemver !== at.contentSemver) {
      next.set(questionId, { id: 'OPEN_FIRST', text: SAVE_ALL_OPEN_FIRST });
      onResults(new Map(next));
      continue;
    }
    const body = toSaveBody(d.value, { stage: at.stage, question: { id: questionId, type: row.questionType }, ...(row.missingAfter !== undefined && { missingAfter: row.missingAfter }) }, d.base) as unknown as Record<string, unknown>;
    const id = requestIdFor(d.retry, body);
    const outcome = await sendWrite<DecisionVersionView>(
      `/api/v1/orgs/${at.orgSlug}/projects/${at.projectId}/decisions`, 'POST', { ...body, requestId: id.requestId }, { onSlow: () => {} },
    );
    const status = statusForOutcome(outcome, { viewerId: at.viewerId, timeText: formatTime });
    const refused = outcome.kind === 'rejected' && outcome.status === 422 ? outcome.body.fields ?? [] : [];
    const openFirst = isOutOfDate(refused) ? SAVE_ALL_OPEN_FIRST : refused.some((f) => isBoxField(f.field)) ? SAVE_ALL_BOXES_FIRST : null;
    next.set(questionId, openFirst !== null ? { id: 'OPEN_FIRST', text: openFirst } : { id: status.id, text: status.text });
    const key: DraftKey = { userId: at.viewerId, orgId: at.orgId, projectId: at.projectId, target: { kind: 'question', questionId } };
    if (status.id === 'M-03' || status.id === 'M-04') {
      store?.remove(key);
      onDrafts((m) => draftsAfterSend(m, questionId, false));
    }
    if (status.id === 'DOES_NOT_APPLY') {
      // The question takes no answer now: the draft stays in this browser, but is not offered to send again. When the
      // browser did not keep it, the row stops saying so and its result says it is gone.
      const held = unpressDraft(store, key, new Date());
      if (!held) next.set(questionId, { id: status.id, text: `${status.text} ${STAGE_LIST_COPY.notKept}` });
      onDrafts((m) => draftsAfterSend(m, questionId, held));
    }
    onResults(new Map(next));
  }
}
