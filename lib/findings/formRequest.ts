/**
 * S-15's opener in the address (design §7 S-15; findings release Task 7, fix round 1, sfh C1 and task M4): `?control=<id>`
 * ("Use this control") opens the add form with that control chosen, `?add=1` (S-14's "Add a mitigation"; any `add`
 * value) opens it with none.
 * A request the page will not honour is never dropped without a word: it comes back `refused` with why, and S-15 says so in
 * one status line. Order of the checks: the address itself, then the finding (open), then the person (may add), then the
 * control (one of this finding's controls now).
 */

import type { ControlCoverage } from '@/lib/findings/lines';

export type FormRefusal = 'not_offered' | 'none_covered' | 'no_open_line' | 'cannot_add' | 'not_open' | 'malformed';
export type FormRequest =
  | { kind: 'none' }
  | { kind: 'add'; control: string | null }
  | { kind: 'refused'; control: string | null; reason: FormRefusal };

type Param = string | string[] | undefined;

/**
 * Ruling T13-R3 (screen review M-9): the only `?control=` value the refusal line names back is one shaped like a control id. Any
 * other value is refused as malformed and not echoed, so a hand-made link cannot put its own words in the page's status line.
 */
const CONTROL_ID = /^C-\d{1,3}$/;

export function formRequestOf(
  q: { control?: Param; add?: Param },
  f: { controls: ReadonlyArray<{ id: string }>; canMitigate: boolean; open: boolean; coverage: ControlCoverage },
): FormRequest {
  const { control, add } = q;
  if (control === undefined && add === undefined) return { kind: 'none' };
  // A repeated `control` (an array), an empty one, or one not shaped like a control id names no single control (T13-R3: unechoed).
  if (Array.isArray(control) || (control !== undefined && !CONTROL_ID.test(control))) return { kind: 'refused', control: null, reason: 'malformed' };
  // Any `add` value opens the form as `add=1` does (round 2, N4): only a control can be malformed.
  const id = control ?? null;
  if (!f.open) return { kind: 'refused', control: id, reason: 'not_open' };
  if (!f.canMitigate) return { kind: 'refused', control: id, reason: 'cannot_add' };
  // `coverage` (`controlCoverage`): a finding whose open lines no control covers offers no control, and its refusal points to
  // writing one (the owner, 1 Dec 2026, "Point to writing one"); one with no open line says so in its own words (2 Dec 2026).
  if (id !== null && !f.controls.some((c) => c.id === id)) {
    return { kind: 'refused', control: id, reason: f.coverage === 'covered' ? 'not_offered' : f.coverage };
  }
  return { kind: 'add', control: id };
}
