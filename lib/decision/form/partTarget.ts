import { isWrong, readGroups } from '@/lib/decision/groupRows';
import type { PanelPart } from '@/lib/question/panelQuestion';

/** The id of a box about a decision, from the field's name in a refusal: `standing`, `exception` or one of its boxes. */
export const boxId = (field: string): string => `decision-${field.replace('.', '-')}`;
export const isBoxField = (field: string): boolean => /^(standing$|exception)/.test(field);
/** The id of a part's control. */
export const partId = (part: string): string => `decision-part-${part}`;
/** The id of a box in row `i` of the groups. The first of all has the id of the part. */
export const groupBoxId = (id: string, i: number, box: string): string => (i === 0 && box === 'group' ? id : `${id}-${i}-${box}`);

/** The control of a part that a link in the error summary leads to: the text box, the first choice, or of the groups the first number that is refused. */
export function partTarget(p: PanelPart | undefined, groups = ''): string | undefined {
  if (p === undefined) return undefined;
  const id = partId(p.id);
  if (p.id === 'groups') { const wrong = readGroups(groups).findIndex((r) => isWrong(r.cases)); return wrong < 0 ? id : groupBoxId(id, wrong, 'cases'); }
  return p.type === 'text' ? id : `${id}-${p.choices?.[0]?.code}`;
}
