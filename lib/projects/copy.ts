/**
 * The messages the project routes answer for a descriptive field's value (audit B rows 357 to 362), read by
 * lib/projects/metadataValues.ts. Server only: no file with 'use client' imports it.
 */
export const PROJECT_FIELD_MESSAGES = Object.freeze({
  developmentStage: 'Choose a development status from the list.',
  datasetSize: 'Choose a dataset size from the list.',
  processesPersonalData: 'Choose Yes or No.',
  dataCollectionStarted: 'Choose Yes or No.',
  useOfSystem: 'Choose an answer from the list.',
  teamSize: 'Enter a whole number from 0 to 2,147,483,647.',
  date: 'Enter a date.',
  textMax: (max: number) => `Use ${max} characters or fewer.`,
});
