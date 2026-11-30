/**
 * S-15's opener in the address (design §7 S-15; findings release Task 7, fix round 1, sfh C1 and task M4): `?control=<id>`
 * ("Use this control") opens the add form with that control chosen, `?add=1` (S-14's "Add a mitigation") opens it with none.
 * A request the page will not honour is never dropped without a word: it comes back `refused` with why, and S-15 says so in
 * one status line. Order of the checks: the address itself, then the finding (open), then the person (may add), then the
 * control (one of this finding's controls now).
 */

export type FormRefusal = 'not_offered' | 'cannot_add' | 'not_open' | 'malformed';
export type FormRequest =
  | { kind: 'none' }
  | { kind: 'add'; control: string | null }
  | { kind: 'refused'; control: string | null; reason: FormRefusal };

type Param = string | string[] | undefined;

export function formRequestOf(
  q: { control?: Param; add?: Param },
  f: { controls: ReadonlyArray<{ id: string }>; canMitigate: boolean; open: boolean },
): FormRequest {
  const { control, add } = q;
  if (control === undefined && add === undefined) return { kind: 'none' };
  // A repeated parameter (an array) or an empty one names no single control; `add` has one valid value.
  if (Array.isArray(control) || control === '') return { kind: 'refused', control: Array.isArray(control) ? control.join(', ') : control, reason: 'malformed' };
  const id = control ?? null;
  if (id === null && add !== '1') return { kind: 'refused', control: null, reason: 'malformed' };
  if (!f.open) return { kind: 'refused', control: id, reason: 'not_open' };
  if (!f.canMitigate) return { kind: 'refused', control: id, reason: 'cannot_add' };
  if (id !== null && !f.controls.some((c) => c.id === id)) return { kind: 'refused', control: id, reason: 'not_offered' };
  return { kind: 'add', control: id };
}
