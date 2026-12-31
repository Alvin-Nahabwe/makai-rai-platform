import { beforeEach, describe, expect, it } from 'vitest';
import { STAGES } from '@/types/record';
import { withOrg } from '@/lib/data/tenant';
import { checkSeal } from '@/lib/data/seals';
import { previewDocument, readDocumentSnapshot } from '@/lib/data/documents';
import { resolveFields } from '@/lib/documents/resolve';
import { loadFieldMap } from '@/lib/documents/fieldMaps';
import { RENDERERS } from '@/lib/documents/render';
import { resetDb } from '../helpers/db';
import { useFixtureContent, type FixtureSemver } from '../helpers/content';
import { pdfPageRuns } from '../helpers/pdfText';
import { readSeal1Fixture, restoreSeal1Fixture, seal1Ctx, type Seal1Output } from '../helpers/seal1Fixture';

/**
 * Review Focus 1: a stage sealed under `makrai.seal/1` before the release still verifies, and every
 * document of it renders exactly as v0.12.0 rendered it, except in the fields `CHANGED_SINCE` names, the section
 * names of `CHANGED_SECTIONS` and the statement in the footer, whether the running content
 * is the seal's own (0.0.1-fixture) or a version that uses area findings (0.0.3-fixture, as 5.3.0 will be in production). The
 * expected values were produced by v0.12.0 itself (__tests__/fixtures/seal-1-v0.12.0.json) and are never regenerated.
 */

/** One field's new words. `label` and `text` are given where they differ from what v0.12.0 printed; `text: null` prints "Not recorded". */
interface ChangedField { output: number; fieldId: string; label?: string; text?: string | null }

const PROBLEM = 'Have you clearly defined the problem your AI system aims to solve, including specific objectives and success criteria?';
const PROBLEM_FIELD = [PROBLEM, 'Status: Done', 'Reason: Reason for Q-PP-02 done', 'Evidence: none attached'].join('\n');
const APPROACH = 'Finding on the question: Have you evaluated whether AI/ML is the most appropriate approach, compared to simpler alternatives (e.g., statistical models, rule-based systems, manual processes)? (Q-PP-01)';
const GROUPS = 'Finding on the question: Have you assessed how the AI system might affect protected or vulnerable groups (e.g., by gender, age, ethnicity, disability, socioeconomic status)? (Q-PP-04)';
const ARCHITECTURE = 'Finding on the question: Have you justified the choice of model architecture relative to the problem complexity and data availability? (Q-IP-01)';
const MP04 = 'Controls the framework suggests for open findings';
const MP05 = 'What the team recorded about each closed finding';
const MP08 = 'Questions recorded as not applicable, and why';

/**
 * The fields that print other words than v0.12.0 did, each with its whole new label or text. `output` is the place in
 * `fx.outputs` (0 mitigation plan, 1 data card, 2 model card, 3 mitigation plan). A release that changes what a field prints adds
 * it here; a field that prints what v0.12.0 printed fails the test, so an entry cannot stay after its reason is gone.
 *
 * Every entry with no reason of its own beside it: the owner, 25 Dec 2026, on the 33 document corrections, "Both groups (Recommended)":
 * every new document prints the corrected words and fields, whatever the seal's age.
 * The sentence that begins "Entered by Fixture seal1 owner 0 as a decision of" (outputs 0, 2 and 3) is item 17 of the 76 wordings the
 * owner approved the same day.
 */
const CHANGED_SINCE: readonly ChangedField[] = [
  { output: 0, fieldId: 'MP-03', text: [
    `1. ${APPROACH}`, 'Source: question Q-PP-01 (decision version 1)', 'Risk area: Not recorded', 'Raised on: 30 Nov 2026', 'Status: Open',
    '',
    '2. Fixture title 5', 'Source: Raised by the team', 'Risk area: Data Scarcity & Availability Bias (PP-02)', 'Description: Fixture description 5',
    'Raised on: 30 Nov 2026', 'Status: Open',
    `1. ${APPROACH}`, 'Mitigation 1: Fixture what 2', 'Assigned to: Fixture seal1 assessor 0', 'Due: 1 Jan 2099', 'Status: Planned',
    'Mitigation 2: Fixture what 3', 'Assigned to: Fixture seal1 admin 0', 'Due: 1 Jan 2020', 'Status: In progress (overdue)',
    '',
    '2. Fixture title 5', 'Mitigation 1: Fixture what 6', 'Assigned to: Fixture seal1 assessor 0', 'Due: 1 Feb 2099', 'Status: Planned',
  ].join('\n') },
  { output: 0, fieldId: 'MP-04', label: MP04 },
  // Also step 0, R4: a member who accepted a risk is named with the organisation role stored at the time. Outputs 2 and 3 name an outside role alone.
  { output: 0, fieldId: 'MP-06', text: [
    '1. Finding on the question: Have you identified all stakeholders who are directly or indirectly affected by the AI system? (Q-PP-03)',
    'Accepted by: Fixture seal1 owner 0, Owner in the organisation at the time',
    'Reason: Out of budget this year',
    'Date set to check this risk again: 1 Jun 2099',
    '',
    '2. Fixture title 7',
    'Accepted by: Ethics committee',
    'Entered by Fixture seal1 owner 0 as a decision of the ethics committee. The platform does not record whether the ethics committee saw this entry.',
    'Reason: Fixture reason 8',
  ].join('\n') },
  { output: 0, fieldId: 'MP-05', label: MP05, text: [
    `1. Finding on the question: ${PROBLEM} (Q-PP-02)`, 'Source: question Q-PP-02', 'Risk area: Not recorded', 'Status: Closed',
    'Closed by Fixture seal1 assessor 0 on 30 Nov 2026.', 'Closed because the decision changed.',
    '',
    `2. ${GROUPS}`, 'Source: question Q-PP-04 (decision version 1)', 'Risk area: Not recorded', 'Status: Closed by a mitigation',
    '1. Fixture what 4', `Finding: ${GROUPS}`, 'Assigned to: Fixture seal1 assessor 0', 'Due: 1 Nov 2026', 'Closure note: Fixture closureNote 4',
  ].join('\n') },
  { output: 0, fieldId: 'MP-08', label: MP08 },
  { output: 1, fieldId: 'DC-02', label: "Dataset creators, and the project's institution and department" },
  { output: 1, fieldId: 'DC-03', label: 'Project funding, and who paid for the dataset' },
  { output: 1, fieldId: 'DC-09', label: 'What is known about missing data? Which data quality checks does the team report?' },
  { output: 1, fieldId: 'DC-14', label: "The project's country, and the places the data covers" },
  // DC-16 names a waiver beside consent, and DC-26 covers sharing, storing and keeping, not access alone.
  { output: 1, fieldId: 'DC-16', label: 'Informed consent or a recorded waiver' },
  // DC-19 has one source left, so its gap is the empty field itself; the document prints "Not recorded" either way.
  { output: 1, fieldId: 'DC-19', text: null },
  { output: 1, fieldId: 'DC-20', label: 'What quality checks were applied to labels? Which bias types does the team report assessing?' },
  { output: 1, fieldId: 'DC-21', label: "What problem is the project's system meant to solve?", text: PROBLEM_FIELD },
  // Step 0, R5: the findings part opens with a sentence, and MC-23 has a new label.
  { output: 1, fieldId: 'DC-23', label: "Could the dataset's make-up harm future uses? Which bias checks were run, and what did they show?", text: [
    'Not recorded',
    "Findings raised from the team's answers show where a practice was not reported as done. They do not show what a check found.",
    '1. Fixture title 5', 'Source: Raised by the team', 'Risk area: Data Scarcity & Availability Bias (PP-02)', 'Description: Fixture description 5', 'Status: Open',
    '',
    '2. Fixture title 9', 'Source: Raised by the team', 'Risk area: Historical & Societal Bias (PP-03)', 'Description: Fixture description 9', 'Status: Withdrawn',
  ].join('\n') },
  { output: 1, fieldId: 'DC-26', label: 'Rules for using, sharing, storing and keeping the data' },
  { output: 2, fieldId: 'MC-09', text: PROBLEM_FIELD },
  { output: 2, fieldId: 'MC-10', label: 'Intended users, others the system affects, and the sector', text: [
    'Have you identified all stakeholders who are directly or indirectly affected by the AI system?', 'Status: Not yet (Planned for a later point in the project)',
    'Reason: Reason for Q-PP-03 not_yet', 'Evidence: none attached',
  ].join('\n') },
  { output: 2, fieldId: 'MC-21', label: 'Sensitive attributes and personal data: what the team reported' },
  { output: 2, fieldId: 'MC-23', label: 'Fairness evaluations: what this record holds', text: [
    "This record shows whether the team reported doing fairness evaluations. Findings raised from the team's answers do not show what an evaluation found.",
    '1. Fixture title 12', 'Source: Raised by the team', 'Risk area: Algorithmic Discrimination (IP-01)', 'Description: Fixture description 12', 'Status: Closed by a mitigation',
    '',
    '2. Fixture title 14', 'Source: Raised by the team', 'Risk area: Aggregation Bias (IP-02)', 'Description: Fixture description 14', 'Status: Closed by an accepted risk',
  ].join('\n') },
  // Its "Not recorded" was question Q-IP-15's, which MC-19 now reads.
  { output: 2, fieldId: 'MC-24', label: 'Mitigations marked done on findings of the in-processing stage', text: [
    '1. Fixture what 13', 'Assigned to: Fixture seal1 assessor 0', 'Due: 2 Nov 2026', 'Closure note: Fixture closureNote 13',
  ].join('\n') },
  // Outputs 2 and 3 also change, as output 0 does, in the sentence that says who entered an outside body's decision.
  { output: 2, fieldId: 'MC-25', label: 'Risks accepted on findings of the in-processing stage', text: [
    '1. Fixture title 14',
    'Accepted by: Ethics committee',
    'Entered by Fixture seal1 owner 0 as a decision of the ethics committee. The platform does not record whether the ethics committee saw this entry.',
    'Reason: Fixture reason 15',
  ].join('\n') },
  { output: 3, fieldId: 'MP-03', text: [
    `1. ${ARCHITECTURE}`, 'Source: question Q-IP-01 (decision version 1)', 'Risk area: Not recorded', 'Raised on: 30 Nov 2026', 'Status: Open',
    `1. ${ARCHITECTURE}`, 'Mitigations: None',
  ].join('\n') },
  { output: 3, fieldId: 'MP-04', label: MP04 },
  { output: 3, fieldId: 'MP-05', label: MP05 },
  { output: 3, fieldId: 'MP-06', text: [
    '1. Fixture title 14',
    'Accepted by: Ethics committee',
    'Entered by Fixture seal1 owner 0 as a decision of the ethics committee. The platform does not record whether the ethics committee saw this entry.',
    'Reason: Fixture reason 15',
  ].join('\n') },
  { output: 3, fieldId: 'MP-08', label: MP08 },
];

/** The sections that have new names, for the same reason: old name, new name, fields of each document. */
const PLAN_SECTIONS: ReadonlyArray<{ was: string; is: string; fieldIds: readonly string[] }> = [
  { was: 'Remaining risks: open findings and accepted risks', is: 'Open findings and accepted risks', fieldIds: ['MP-03', 'MP-04', 'MP-06'] },
  { was: 'Findings closed by a mitigation', is: 'Findings closed by a mitigation or a changed decision', fieldIds: ['MP-05'] },
  { was: 'Gaps the reader should know about', is: 'Questions left unanswered or recorded as not applicable', fieldIds: ['MP-07', 'MP-08'] },
  // "Sign-off" could read as an approval of the content; the same holds for the cards' section below.
  { was: 'Notes and sign-off', is: 'Notes and stage seal', fieldIds: ['MP-09', 'MP-10'] },
];
const CHANGED_SECTIONS: Readonly<Record<Seal1Output['documentType'], typeof PLAN_SECTIONS>> = {
  mitigation_plan: PLAN_SECTIONS,
  data_card: [{ was: 'Record and sign-off', is: 'Stage record and seal', fieldIds: ['DC-31', 'DC-32', 'DC-33', 'DC-34'] }],
  model_card: [{ was: 'Record and sign-off', is: 'Stage record and seal', fieldIds: ['MC-29', 'MC-30', 'MC-31', 'MC-32'] }],
};

/** The statement in the footer of every page: v0.12.0 printed it on one line; the owner's words of 29 December 2026 take two. */
const STATEMENT_WAS = "Made from this team's own records in the MAK-AI RAI Platform. It is not an ethics approval, audit, certification or compliance statement.";
const STATEMENT_IS = ["Made from this team's own unverified records in the MAK-AI RAI Platform. MAK-AI has not checked these statements, and this document is ", 'not legal advice, an ethics approval, an audit, a certification or a compliance statement.'];

/** The fields v0.12.0 counted as not recorded that are recorded now: MC-24 lists a finished mitigation and no longer reads question Q-IP-15. */
const NO_LONGER_A_GAP: Readonly<Record<number, readonly string[]>> = { 2: ['MC-24'] };

/**
 * The PDF lines the mitigation plans' changes alter. They move nothing else, so every line of every page is compared exactly: each old line
 * stands in the v0.12.0 pages `times` times. Keyed as `output` above.
 */
const PLAN_LINES: ReadonlyArray<{ was: string; is: string; times: number }> = [
  ...PLAN_SECTIONS.map(({ was, is }) => ({ was, is, times: 1 })),
  { was: 'MP-04 Controls the framework suggests for each open finding', is: `MP-04 ${MP04}`, times: 1 },
  { was: 'MP-05 Findings closed, with their evidence', is: `MP-05 ${MP05}`, times: 1 },
  { was: 'MP-08 Questions marked Not applicable, and why', is: `MP-08 ${MP08}`, times: 1 },
  { was: 'Recorded by Fixture seal1 owner 0 as a decision of the ethics committee. The ethics committee did not enter it in ', is: 'Entered by Fixture seal1 owner 0 as a decision of the ethics committee. The platform does not record whether the ', times: 1 },
  { was: 'the platform.', is: 'ethics committee saw this entry.', times: 1 },
];
const CHANGED_LINES: Readonly<Record<number, ReadonlyArray<{ was: string; is: string; times: number }>>> = {
  0: [...PLAN_LINES,
    { was: 'Risk area: none', is: 'Risk area: Not recorded', times: 3 },
    { was: 'Accepted by: Fixture seal1 owner 0', is: 'Accepted by: Fixture seal1 owner 0, Owner in the organisation at the time', times: 1 },
    { was: 'To be checked again on: 1 Jun 2099', is: 'Date set to check this risk again: 1 Jun 2099', times: 1 }],
  3: [...PLAN_LINES, { was: 'Risk area: none', is: 'Risk area: Not recorded', times: 1 }],
};

/** The v0.12.0 pages of `o` with each changed line put in place of the old, which must stand there exactly as often as listed. */
function expectedPages(o: Seal1Output, changes: ReadonlyArray<{ was: string; is: string; times: number }>): string[][] {
  for (const c of changes) expect(o.pages.flat().filter((run) => run === c.was).length, `"${c.was}" in the v0.12.0 pages`).toBe(c.times);
  const is = new Map(changes.map((c) => [c.was, c.is]));
  return o.pages.map((runs) => runs.map((run) => is.get(run) ?? run));
}

/**
 * The first line of each PDF page of the other documents with changed fields, so that where their pages break is still held. A longer field
 * moves the breaks after it, and so does the room that a field's name now keeps for the start of its text. Keyed as `output` above.
 */
const PAGE_STARTS: Readonly<Record<number, readonly string[]>> = {
  0: ['Mitigation plan', 'Consultation', 'Q-PP-10: Have you analyzed the demographic distribution of your data across relevant subgroups?'],
  1: ['Data card', 'DC-15 Ethics review', 'Risk area: Data Scarcity & Availability Bias (PP-02)'],
  2: ['Model card', 'MC-11 Out-of-scope uses', 'Status: Closed by a mitigation', 'MC-32 Next review date'],
  3: ['Mitigation plan', 'Due: 2 Nov 2026', 'Notes and stage seal'],
};

const fx = readSeal1Fixture();

/** `o` with the statement's new words in its texts and in the footer of every page. Each must hold the old words: a page once, a text once. */
function withStatement(o: Seal1Output): Seal1Output {
  const inText = (text: string): string => {
    expect(text.split(STATEMENT_WAS).length, `${o.sealId}: the statement stands in the v0.12.0 text once`).toBe(2);
    return text.split(STATEMENT_WAS).join(STATEMENT_IS.join(''));
  };
  const pages = o.pages.map((runs) => {
    expect(runs.filter((run) => run === STATEMENT_WAS).length, `${o.sealId}: the statement stands on each v0.12.0 page once`).toBe(1);
    return runs.flatMap((run) => (run === STATEMENT_WAS ? [...STATEMENT_IS] : [run]));
  });
  return { ...o, pages, plainText: inText(o.plainText), previewText: inText(o.previewText) };
}

/** The preview's one line that names the moment of the preview (`previewDocument` stamps now); everything else is compared as is. */
const issuedLine = /^(.*), issued \d{1,2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} UTC$/m;
const withoutIssuedAt = (text: string) => text.replace(issuedLine, '$1, issued <time>');

type Resolved = ReturnType<typeof resolveFields>;
/** A field as the plain text and the preview print it. */
const block = (f: { fieldId: string; label: string; text: string | null }) => `${f.fieldId} ${f.label}\n${f.text ?? 'Not recorded'}`;

/** `field` with the words of `change`: a label or text the entry leaves out stays as v0.12.0 printed it. */
const changedField = (field: Resolved['fields'][number], change: ChangedField): { fieldId: string; label: string; text: string | null } =>
  ({ fieldId: field.fieldId, label: change.label ?? field.label, text: change.text === undefined ? field.text : change.text });

/** What v0.12.0 printed for `o`, with each of `changes` and each new section name put in place of the old; every other byte is the fixture's. */
function expectedOf(o: Seal1Output, changes: readonly ChangedField[]): { resolved: Resolved; plainText: string; previewText: string } {
  const resolved = structuredClone(o.resolved) as Resolved;
  let { plainText, previewText } = o;
  for (const change of changes) {
    const field = resolved.fields.find((f) => f.fieldId === change.fieldId);
    if (field === undefined) throw new Error(`${change.fieldId} is not a field of output ${change.output}`);
    const now = changedField(field, change);
    const { fieldId, label, text } = now;
    expect({ label, text }, `${fieldId} is listed as changed and prints what v0.12.0 printed`).not.toEqual({ label: field.label, text: field.text });
    const old = block(field);
    for (const whole of [plainText, previewText]) expect(whole.split(old).length, `${fieldId} is in the v0.12.0 text once`).toBe(2);
    plainText = plainText.split(old).join(block(now));
    previewText = previewText.split(old).join(block(now));
    Object.assign(field, { label, text });
  }
  for (const { was, is, fieldIds } of CHANGED_SECTIONS[o.documentType]) {
    expect(resolved.fields.filter((f) => f.section === was).map((f) => f.fieldId), `the fields under "${was}"`).toEqual(fieldIds);
    for (const f of resolved.fields) if (f.section === was) f.section = is;
    const heading = (name: string) => `\n\n${name}\n`;
    for (const whole of [plainText, previewText]) expect(whole.split(heading(was)).length, `"${was}" is a heading once`).toBe(2);
    plainText = plainText.split(heading(was)).join(heading(is));
    previewText = previewText.split(heading(was)).join(heading(is));
  }
  const recordedNow = NO_LONGER_A_GAP[changes[0]?.output] ?? [];
  expect(resolved.notRecordedFields, 'the fields listed as recorded now were not recorded').toEqual(expect.arrayContaining([...recordedNow]));
  resolved.notRecordedFields = resolved.notRecordedFields.filter((id) => !recordedNow.includes(id));
  return { resolved, plainText, previewText };
}

const FOOTER_LINES = 4;
const words = (runs: string[]): string => runs.join(' ').replace(/\s+/g, ' ').trim();
/**
 * The PDF of a document with changed fields: a longer field moves the page breaks after it, so the pages are read as one run of words.
 * Each page still ends in the same footer lines.
 */
function pdfWords(pages: string[][]): { body: string; footers: string[] } {
  const footers = [...new Set(pages.map((p) => p.slice(-FOOTER_LINES).join('\n')))];
  return { body: words(pages.flatMap((p) => p.slice(0, -FOOTER_LINES))), footers };
}
/** The v0.12.0 PDF's words with each changed field's block replaced, as `expectedOf` does for the plain text. */
function expectedPdfWords(o: Seal1Output, changes: readonly ChangedField[]): { body: string; footers: string[] } {
  const before = pdfWords(o.pages);
  let { body } = before;
  for (const change of changes) {
    const field = (o.resolved as Resolved).fields.find((f) => f.fieldId === change.fieldId);
    if (field === undefined) throw new Error(`${change.fieldId} is not a field of output ${change.output}`);
    const old = words([block(field)]);
    expect(body.split(old).length, `${change.fieldId} is in the v0.12.0 PDF once`).toBe(2);
    body = body.split(old).join(words([block(changedField(field, change))]));
  }
  for (const { was, is } of CHANGED_SECTIONS[o.documentType]) {
    expect(body.split(was).length, `"${was}" is in the v0.12.0 PDF once`).toBe(2);
    body = body.split(was).join(is);
  }
  return { body, footers: before.footers };
}

async function render(o: Seal1Output) {
  const snap = await withOrg(seal1Ctx(fx, 'admin'), (tx) => readDocumentSnapshot(tx, { projectId: fx.projectId, reviewId: o.reviewId, sealId: o.sealId, documentType: o.documentType }),
    { isolationLevel: 'RepeatableRead' });
  const map = loadFieldMap(o.documentType);
  const resolved = resolveFields(map, snap, {});
  const seals = resolved.sealIds.map((id) => {
    const s = STAGES.map((x) => snap.stages[x]).find((x) => x?.seal.sealId === id);
    if (s === undefined || s === null || s.seal.kind !== 'sealed') throw new Error(`no sealed stage for ${id}`);
    return { sealId: id, sealNumber: s.seal.sealNumber, reviewId: s.seal.reviewId, reviewName: s.seal.reviewName, fingerprint: s.seal.fingerprint };
  });
  const renderer = RENDERERS[o.documentType];
  if (renderer === null) throw new Error(`no renderer for ${o.documentType}`);
  const rendered = await renderer({ map, fields: resolved.fields, stamp: { kind: 'issued', issuedAt: fx.stamp, seals }, organisationName: snap.organisationName, projectName: snap.project.name });
  const preview = await previewDocument(seal1Ctx(fx, 'admin'), { userId: fx.members.admin, role: 'admin' },
    { projectId: fx.projectId, reviewId: o.reviewId, sealId: o.sealId, documentType: o.documentType, typedFields: {} });
  return { resolved, plainText: rendered.plainText, pages: pdfPageRuns(rendered.pdf), previewText: preview.text };
}

describe.each<FixtureSemver>(['0.0.1-fixture', '0.0.3-fixture'])('a v0.12.0 /1 seal, running content %s', (semver) => {
  beforeEach(async () => {
    await resetDb();
    await useFixtureContent('0.0.1-fixture');
    await restoreSeal1Fixture(fx);
    await useFixtureContent(semver);
  });

  it('Review Focus 1: a /1 seal fixture verifies, and its documents print what v0.12.0 printed except in the fields CHANGED_SINCE names', async () => {
    expect(fx.builtAt).toBe('4a9d1671');
    for (const s of fx.seals) {
      expect(await checkSeal(seal1Ctx(fx, 'admin'), s.id), s.id).toEqual({ kind: 'valid', erasedFields: 0, erasedFiles: 0, erasedOn: null, clockWarnings: [] });
    }
    expect(fx.outputs.map((o) => o.documentType)).toEqual(['mitigation_plan', 'data_card', 'model_card', 'mitigation_plan']);
    expect(CHANGED_SINCE.filter((c) => fx.outputs[c.output] === undefined), 'every entry of CHANGED_SINCE names a document of the fixture').toEqual([]);
    for (const [i, printed] of fx.outputs.entries()) {
      const o = withStatement(printed);
      const changes = CHANGED_SINCE.filter((c) => c.output === i);
      const expected = expectedOf(o, changes);
      const got = await render(o);
      const at = `${o.documentType} of ${o.sealId}`;
      expect(got.resolved, at).toEqual(expected.resolved);
      expect(got.plainText, at).toBe(expected.plainText);
      if (changes.length === 0) expect(got.pages, at).toEqual(o.pages);
      else {
        const lines = CHANGED_LINES[i];
        expect(pdfWords(got.pages), at).toEqual(lines === undefined ? expectedPdfWords(o, changes) : pdfWords(expectedPages(o, lines)));
        expect(got.pages.map((page) => page[0]), `${at}: the first line of each page`).toEqual(PAGE_STARTS[i]);
      }
      expect(withoutIssuedAt(got.previewText), at).toBe(withoutIssuedAt(expected.previewText));
    }
  });
});
