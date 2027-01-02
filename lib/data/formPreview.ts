import { DevelopmentStage } from '@prisma/client';
import { runningContent } from '@/lib/content/loader';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import { loadRecords, reopenedAt } from '@/lib/data/findingRecords';
import { findingViewsOf } from '@/lib/data/findings';
import { itemsWithStates, readItemInputs, type ItemInputs } from '@/lib/data/items';
import { currentVersions, gateNoCounts, gateOf, lineStates } from '@/lib/data/oldFindings';
import { withOrg, type OrgContext, type TenantTx } from '@/lib/data/tenant';
import { findingName } from '@/lib/findings/findingName';
import { acceptanceEnd, type ItemState } from '@/lib/findings/itemState';
import { parseFindingSource } from '@/lib/findings/source';
import { eatDate } from '@/lib/followup/overdue';
import { gateQuestionId } from '@/lib/project/applicability';
import { previewKey, type FormEffect, type FormPreview } from '@/lib/project/form/preview';

export type { FormPreview };

type Choice = { stage: DevelopmentStage | null; started: boolean | null; personal: boolean };
const CHOICES: readonly Choice[] = [null, ...Object.values(DevelopmentStage)].flatMap((stage) => [null, true, false].flatMap((started) => [false, true].map((personal) => ({ stage, started, personal }))));

const decided = (s: ItemState): boolean => s.state === 'accepted' || s.state === 'exception' || s.state === 'not_examining';
const switchedOff = (s: ItemState): boolean => s.by?.scope === true;
/** A decision that counts, or that would if the form gave a stage. */
const stands = (s: ItemState): boolean => decided(s) || s.after?.how === 'no_stage';

/** The states of the project's items if its form said this now: the rule of states itself, with other facts, so the preview cannot say something else than the list. */
function statesIf(inputs: ItemInputs, projectId: string, { stage, started, personal }: Choice): ItemState[] {
  const now = inputs.projects.get(projectId);
  if (now === undefined) return [];
  const last = now.stages.at(-1);
  const stages = (last?.value ?? null) === stage ? now.stages : [...now.stages, { number: (last?.number ?? 0) + 1, value: stage, at: inputs.readAt }];
  const project = { ...now, stages, dataCollectionStarted: started, usesPersonalData: personal };
  return itemsWithStates({ ...inputs, projects: new Map([[projectId, project]]) }, new Date(inputs.readAt)).map((i) => i.state);
}

/** A finding accepted as a whole for the project's own risk, by its name: the stage in the form decides whether that counts. `waits`: it does not now. */
type Whole = { name: string; waits: boolean };
async function wholeFindings(tx: TenantTx, projectId: string): Promise<Whole[]> {
  const records = await loadRecords(tx, { projectId, source: { not: 'item' } });
  const own = records.flatMap((r) => {
    const last = r.old.acceptances.at(-1);
    if (last?.bearer !== 'project') return [];
    if (r.state === 'accepted') return [{ id: r.finding.id, waits: false }];
    return last.waits && r.state !== 'withdrawn' && r.state !== 'moved' && last.findingSeq > reopenedAt(r) ? [{ id: r.finding.id, waits: true }] : [];
  });
  if (own.length === 0) return [];
  const names = new Map((await findingViewsOf(tx, own.map((f) => f.id), eatDate(new Date()))).map((v) => [v.id, findingName(v)]));
  return own.map((f) => ({ name: names.get(f.id) ?? f.id, waits: f.waits }));
}
/** What becomes of such an acceptance when the form is saved with this stage, by the rule that ends one. */
const countsWith = (stage: DevelopmentStage | null, at: string): boolean =>
  acceptanceEnd({ decision: { id: '', at, kind: 'accepted', bearer: 'project', endsAt: null, stageFact: 0 }, ends: [], stages: [{ number: 1, value: stage, at }], at, archivedAt: null }) === null;

/**
 * The number of questions on findings from before findings had types that are short and that a "No" to the personal data question switches off,
 * also where the finding is closed because its other questions stand on newer ones, and whether the form contradicts that "No" now, so that they are listed all the same. None while it is not answered "No".
 */
async function oldBehindGate(tx: TenantTx, projectId: string): Promise<{ count: number; listed: boolean }> {
  const content = runningContent();
  const gateId = gateQuestionId(content);
  const saysNo = gateId !== null && (await currentVersions(tx, projectId, [gateId])).get(gateId)?.scopeAnswer === 'no';
  const records = saysNo ? (await loadRecords(tx, { projectId, source: { in: ['area', 'shortfall'] } })).filter((r) => r.state !== 'withdrawn') : [];
  if (records.length === 0) return { count: 0, listed: false };
  const lines = await lineStates(tx, projectId, records.map(({ finding: f }) => ({ id: f.id, source: parseFindingSource(f.source), questionId: f.questionId, decisionVersionId: f.decisionVersionId })));
  const short = [...lines.values()].flat().filter((l) => l.status !== 'moved' && (l.currentStatus === 'not_yet' || l.currentStatus === 'partly') && gateOf(content, l.questionId) !== null);
  return { count: new Set(short.map((l) => l.questionId)).size, listed: !(await gateNoCounts(tx, projectId)) };
}

/**
 * For each stage, answer about data collection and choice about personal data that the form can be saved with, what changes on the list of
 * findings. Null before findings have types. The person's present choices, and any others that change nothing, have no entry.
 */
export async function formPreview(ctx: OrgContext, projectId: string): Promise<FormPreview | null> {
  const content = runningContent();
  if (!usesTypedFindings(content)) return null;
  const { inputs, wholes, old } = await withOrg(ctx, async (tx) => ({
    inputs: await readItemInputs(tx, { projectIds: [projectId] }), wholes: await wholeFindings(tx, projectId), old: await oldBehindGate(tx, projectId),
  }), { isolationLevel: 'RepeatableRead' });
  const now = itemsWithStates(inputs, new Date(inputs.readAt)).map((i) => i.state);
  const questions = (at: (i: number) => boolean): string[] => [...new Set(inputs.items.filter((_, i) => at(i)).map((i) => i.questionId))];
  const out: Record<string, FormEffect> = {};
  for (const choice of CHOICES) {
    const then = statesIf(inputs, projectId, choice);
    const same = (i: number): boolean => switchedOff(now[i]) === switchedOff(then[i]);
    const over = (i: number): boolean => same(i) && ((decided(now[i]) && !decided(then[i])) || (stands(now[i]) && !stands(then[i])));
    const counts = countsWith(choice.stage, inputs.readAt);
    const used = choice.stage === 'deployed';
    const effect: FormEffect = {
      opens: questions((i) => same(i) && now[i].state === 'later' && then[i].state === 'open').length,
      waits: questions((i) => same(i) && now[i].state === 'open' && then[i].state === 'later').length,
      ends: [...questions(over).map((id) => content.questions.get(id)?.text ?? id), ...wholes.filter((w) => (w.waits ? used : !counts)).map((w) => w.name)],
      back: questions((i) => same(i) && !decided(now[i]) && decided(then[i])).length + wholes.filter((w) => w.waits && counts).length,
      returns: questions((i) => switchedOff(now[i]) && !switchedOff(then[i])).length + (choice.personal && !old.listed ? old.count : 0),
      leaves: questions((i) => !switchedOff(now[i]) && switchedOff(then[i])).length + (!choice.personal && old.listed ? old.count : 0),
    };
    if (effect.opens + effect.waits + effect.ends.length + effect.back + effect.returns + effect.leaves > 0) {
      out[previewKey(choice.stage ?? '', choice.started === null ? '' : String(choice.started), String(choice.personal))] = effect;
    }
  }
  return out;
}
