/**
 * What saving the form with other choices does to the list of findings. `opens`: questions that were not due yet; `waits`: questions that are
 * not due any more; `ends`: the names of what a decision was about that stops counting; `back`: decisions that count again; `returns` and
 * `leaves`: questions that the choice about personal data puts on the list or takes off it.
 */
export type FormEffect = { opens: number; waits: number; ends: string[]; back: number; returns: number; leaves: number };
/** By `previewKey`; a choice that changes nothing has no entry. */
export type FormPreview = Readonly<Record<string, FormEffect>>;

/** The values as the form holds them: '' for none. For the list, "No" on personal data and no choice are the same. */
export const previewKey = (developmentStage: string, dataCollectionStarted: string, processesPersonalData: string): string =>
  `${developmentStage}|${dataCollectionStarted}|${processesPersonalData === 'true' ? 'true' : ''}`;
