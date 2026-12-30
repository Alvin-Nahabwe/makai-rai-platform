import { DevelopmentStage } from '@prisma/client';
import { runningContent } from '@/lib/content/loader';
import { usesTypedFindings } from '@/lib/content/typedFindings';
import { itemsWithStates, readItemInputs, type ItemInputs } from '@/lib/data/items';
import { withOrg, type OrgContext } from '@/lib/data/tenant';
import { previewKey, type FormEffect, type FormPreview } from '@/lib/project/form/preview';

export type { FormPreview };

const DECIDED: readonly string[] = ['accepted', 'exception', 'not_examining'];

/** The states of the project's items if its form said this now: the rule of states itself, with one more fact, so the preview cannot say something else than the list. */
function statesIf(inputs: ItemInputs, projectId: string, stage: DevelopmentStage | null, dataCollectionStarted: boolean | null): string[] {
  const now = inputs.projects.get(projectId);
  if (now === undefined) return [];
  const last = now.stages.at(-1);
  const stages = (last?.value ?? null) === stage ? now.stages : [...now.stages, { number: (last?.number ?? 0) + 1, value: stage, at: inputs.readAt }];
  return itemsWithStates({ ...inputs, projects: new Map([[projectId, { ...now, stages, dataCollectionStarted }]]) }, new Date(inputs.readAt)).map((i) => i.state.state);
}

/**
 * For each stage and answer about data collection that the form can be saved with, what changes on the list of open questions. Null before
 * findings have types. The person's present choice, and any other that changes nothing, has no entry.
 */
export async function formPreview(ctx: OrgContext, projectId: string): Promise<FormPreview | null> {
  const content = runningContent();
  if (!usesTypedFindings(content)) return null;
  const inputs = await withOrg(ctx, (tx) => readItemInputs(tx, { projectIds: [projectId] }), { isolationLevel: 'RepeatableRead' });
  const now = itemsWithStates(inputs, new Date(inputs.readAt)).map((i) => i.state.state);
  const questions = (at: (i: number) => boolean): string[] => [...new Set(inputs.items.filter((_, i) => at(i)).map((i) => i.questionId))];
  const out: Record<string, FormEffect> = {};
  for (const stage of [null, ...Object.values(DevelopmentStage)]) {
    for (const started of [null, true, false]) {
      const then = statesIf(inputs, projectId, stage, started);
      const over = (i: number): boolean => DECIDED.includes(now[i]) && !DECIDED.includes(then[i]);
      const effect: FormEffect = {
        opens: questions((i) => now[i] === 'later' && then[i] === 'open').length,
        waits: questions((i) => now[i] === 'open' && then[i] === 'later').length,
        ends: questions(over).map((id) => content.questions.get(id)?.text ?? id),
        back: questions((i) => !DECIDED.includes(now[i]) && DECIDED.includes(then[i])).length,
      };
      if (effect.opens + effect.waits + effect.ends.length + effect.back > 0) out[previewKey(stage ?? '', started === null ? '' : String(started))] = effect;
    }
  }
  return out;
}
