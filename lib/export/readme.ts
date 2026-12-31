/**
 * README.txt of every download of records (SRS 6.3): what each file is, the format id, how to
 * check a seal, and why link evidence is not in the ZIP file. Fixed text: no name, title or other
 * value a team wrote goes into it (NFR-PRIV-03), so it is the same in every download. Its words are each
 * checked against what lib/data/export.ts writes:
 * finding events are only `reopened` or `withdrawn`, and document events only `withdrawn`, with a reason
 * (migration 20261030000300_v060_03_tenant); `evidence/` and `documents/` hold only files whose bytes are
 * still stored; erased values are null and each erasure has a row under `tombstones`; a decision's reason is also null when
 * none was given (`storedReason`, lib/decision/rules.ts; reason optional since v0.10.0, required for not applicable by
 * `reasonRequiredFor`, and older not applicable rows keep their NULL), and has no such row. The sentence
 * "MAK-AI can send the format description on request" is left out: no code can show it true. The answerLabel
 * sentences match `lib/export/answerLabel.ts`: null for a withdrawal and for the gate, whose status is null. The sentences on
 * parts match `lib/export/answerParts.ts` and `partTextsErasedAt` (lib/data/export.ts).
 */
export const README_TEXT = `MAK-AI RAI Platform: downloaded records

This ZIP file holds your organisation's records, or one project's, as they stood when they were downloaded.

Files
- export.json: every record in this ZIP file, in the format makrai.team-export/4. It lists the organisation and its members, with their names and roles. For each project it lists the project's details and every decision version, evidence item, finding, area finding line (findingLines), mitigation version, accepted risk, stage review, seal and issued document. It also records when a finding was reopened or withdrawn, and when a document was withdrawn and why. It lists what was decided about an open item, a question or a whole finding (itemDecisions), what the project's form has said and when the project was archived (projectFacts), who confirmed an action (actionConfirmations) and each attempt to email a person before a decision ends (endNotices). An attempt has a row with the outcome claimed, written before the email goes out, and as a rule a second one with sent or failed. An empty byId of a projectFacts entry means that the platform does not know who stated it. Evidence that was uploaded but never attached to a saved version is listed under unattachedEvidence. answerLabel is each decision version's answer in the words its question used when the answer was saved. It is empty for a withdrawal and for an answer to the personal data question. parts holds the answers to a question's further fields, such as what a comparison showed: a choice with its label, a text, or the groups that were compared, each with its number of cases, in digits or as “fewer than” a number, and its figure as typed. A field that was asked and left empty is null. An empty box of a group is an empty text. A field that was not asked is not listed. All times are UTC.
- evidence/: every evidence file still held, named with its evidence id, a hyphen and its file name. Some characters are removed from the names, and long names are shortened. If a file name was erased, or no character of it can be kept, the word "file" stands in its place. The original name is in export.json under fileName, unless it was erased.
- documents/: the PDF of every issued document still held, named with its document id and .pdf.
- README.txt: this file.

Which questions were open
The rows of export.json do not say which questions were open. For the day on which a stage was sealed, the seal does: under items, a manifest in the format makrai.seal/3 lists the questions of that stage that had been put on the list, each with its state. A mitigation plan made from that seal says the same in words. For today, use the pages of the platform. The rows hold what the state follows from. Each entry of findingLines with a type is a question that was put on the list, by the answer in decisionVersionId. What became of it can depend on later answers to the question, on the answer to the personal data question, on what was decided about it (itemDecisions, with the last day of a decision and the entry of a person who ended it; an end that came about in another way has no entry) and on what the project's form said at the time (projectFacts). The rules that join these are not in this file, so do not work out the result from the rows alone.

How to check a seal
Each seal in export.json carries its manifest as base64 and its fingerprint. Decode the manifest to bytes, compute the SHA-256 of the manifest bytes, and compare it with the fingerprint written in lowercase hexadecimal. If the two are equal, the manifest matches the fingerprint in export.json. That alone does not rule out that both were changed after the seal was made. To check that, compare the fingerprint with the one the platform shows for the same seal. You can check an evidence file or an issued PDF the same way, against its sha256.

Links
Link evidence is listed in export.json with its address, but no file for it is in the ZIP file, because the platform never fetched what a link points to.

Erased items
Where MAK-AI erased a file or text at your organisation's request, the item stays in export.json with the erased value empty. A separate entry records when and why it was erased.
A decision's reason is also empty when none was given. A reason is optional for every answer except not applicable (status not_applicable), and a not applicable answer saved before a reason was required may have none. Only an erased reason has that separate entry.
The texts under parts are erased together. partTextsErasedAt says when, and every text under parts of that answer is then empty. The choices stay. The reason is not one of these texts and is erased separately.
`;
