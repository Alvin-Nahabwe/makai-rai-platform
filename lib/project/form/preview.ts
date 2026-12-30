/** What saving the form with a stage and an answer about data collection does to the list: counts of questions, and the questions whose decision ends. */
export type FormEffect = { opens: number; waits: number; ends: string[]; back: number };
/** By `previewKey`; a choice that changes nothing has no entry. */
export type FormPreview = Readonly<Record<string, FormEffect>>;

/** Both values as the form holds them: '' for none. */
export const previewKey = (developmentStage: string, dataCollectionStarted: string): string => `${developmentStage}|${dataCollectionStarted}`;
