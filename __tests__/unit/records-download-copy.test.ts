import { describe, expect, it } from 'vitest';
import { EXPORT_COPY } from '@/lib/export/copy';
import { ORG_COPY } from '@/lib/org/copy';

/** The words that say what a download of records holds, and what it leaves out, before a person shares the file. */
describe('the words of the records download', () => {
  it("the organisation's page names what the file holds and what it leaves out", () => {
    expect(EXPORT_COPY.intro.organisation).toBe('The records of every project in your organisation, with the evidence files and issued documents still held. Decisions, findings, mitigations, accepted risks and reviews come with their history. Project details come only as they stand now. Invitations, changes to members, and wording typed for a document not yet issued are not included.');
  });

  it("a project's page says that the file names every member of the organisation", () => {
    expect(EXPORT_COPY.intro.project).toBe("This project's records, with the evidence files and issued documents still held. Decisions, findings, mitigations, accepted risks and reviews come with their history. Project details come only as they stand now. The names and roles of all members of your organisation are included. Check this before you share the file outside your organisation. Wording typed for a document not yet issued is not included.");
  });

  it('the link to the organisation download promises the projects\' records, not everything', () => {
    expect(ORG_COPY.organisation.download).toBe('Download the records of every project in this organisation');
  });
});
