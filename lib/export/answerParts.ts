import { type GroupRow, readGroups } from '@/lib/decision/groupRows';
import { answerHasParts, partsFor, storedParts } from '@/lib/decision/parts';
import type { ContentQuestion } from '@/types/content';
import type { PartCodes, StoredDecisionStatus } from '@/types/record';

/** By part: a chosen code with its label, the groups as rows, or a text; null for a part that was asked and left empty. */
export type ExportedParts = Record<string, { code: string; label: string } | GroupRow[] | string | null>;

/**
 * The team export's `parts` for one decision version, read against the question in the content version the answer was saved under.
 * A part that was not asked is absent, and `parts` is null when nothing was: a withdrawal, "Not yet", a question that has none. A
 * stored part that the question did not ask for, a code it does not list, or no set where the question asked is a fault and is named, never left out.
 */
export function exportAnswerParts(
  v: { id: string; status: string | null; partCodes: PartCodes | null; partTexts: string | null }, question: Pick<ContentQuestion, 'answerParts'> | undefined,
): ExportedParts | null {
  const fault = (what: string): Error => new Error(`export: decision version ${v.id}: ${what}`);
  const stored = storedParts(v);
  const status = v.status as StoredDecisionStatus | null;
  if (question === undefined || !answerHasParts(question, status)) {
    if (stored !== null) throw fault('has parts, and its question asked for none');
    return null;
  }
  if (stored === null) throw fault('has no set of parts, and its question asked for them');
  const codes: Readonly<Record<string, string>> = stored.codes;
  const texts: Readonly<Record<string, string>> = stored.texts;
  const out: ExportedParts = {};
  for (const p of partsFor(question, status, codes)) {
    const code = codes[p.id];
    if (p.id === 'groups' && texts.groups !== undefined) out.groups = readGroups(texts.groups);
    else if (p.type === 'text') out[p.id] = texts[p.id] ?? null;
    else if (code === undefined) out[p.id] = null;
    else {
      const choice = p.choices?.find((c) => c.code === code);
      if (choice === undefined) throw fault(`part ${p.id} has the code ${JSON.stringify(code)}, which its question does not list`);
      out[p.id] = { code, label: choice.label };
    }
  }
  const lost = [...Object.keys(codes), ...Object.keys(texts)].filter((id) => !Object.hasOwn(out, id));
  if (lost.length > 0) throw fault(`has parts its question did not ask for: ${lost.join(', ')}`);
  return out;
}
