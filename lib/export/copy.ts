/** The words of S-20, Download records: the two pages and their panel. */
export const EXPORT_COPY = Object.freeze({
  titles: Object.freeze({ downloadRecords: 'Download records' }),
  intro: Object.freeze({
    organisation: 'The records of every project in your organisation, with the evidence files and issued documents still held. Answers, and the work that follows from them, come with their history. Project details come only as they stand now. The names and roles of all members of your organisation are included. Check this before you share the file outside your organisation. Invitations, changes to members, and wording typed for a document that is still a draft are not included.',
    project: "This project's records, with the evidence files and issued documents still held. Answers, and the work that follows from them, come with their history. Project details come only as they stand now. The names and roles of all members of your organisation are included. Check this before you share the file outside your organisation. Wording typed for a document that is still a draft is not included.",
  }),
  panel: Object.freeze({
    download: 'Download records',
    preparing: 'Export requested. Large projects can take a few minutes.',
    refused: Object.freeze({
      export_busy: 'Two exports are already being prepared. Try again when one has finished.',
      rate_limited: 'You can start 3 exports an hour. Try again later.',
    }),
  }),
});

/** The panel's sentence (M-37): what will be downloaded and about how big, `size` already written ("2.4 MB"). */
export const recordsOf = (scopeName: string, size: string): string => `Records of ${scopeName}, as one ZIP file of about ${size} or more.`;
