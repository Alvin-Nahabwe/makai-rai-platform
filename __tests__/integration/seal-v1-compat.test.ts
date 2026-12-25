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
 * document of it renders exactly as v0.12.0 rendered it, except in the fields `CHANGED_SINCE` names, whether the running content
 * is the seal's own (0.0.1-fixture) or a version that uses area findings (0.0.3-fixture, as 5.3.0 will be in production). The
 * expected values were produced by v0.12.0 itself (__tests__/fixtures/seal-1-v0.12.0.json) and are never regenerated.
 */

interface ChangedField { output: number; fieldId: string; label: string; text: string }

/**
 * The fields that print other words than v0.12.0 did, each with its whole new label and text. `output` is the place in
 * `fx.outputs` (0 mitigation plan, 1 data card, 2 model card, 3 mitigation plan). A release that changes what a field prints adds
 * it here; a field that prints what v0.12.0 printed fails the test, so an entry cannot stay after its reason is gone.
 */
const CHANGED_SINCE: readonly ChangedField[] = [
  // Step 0, R4: a member who accepted a risk is named with the organisation role stored at the time. Outputs 2 and 3 name an outside
  // role alone; they change with output 0 in the sentence that says who entered an outside body's decision (the owner's approved wordings, item 17).
  { output: 0, fieldId: 'MP-06', label: 'Accepted risks', text: [
    '1. Finding on the question: Have you identified all stakeholders who are directly or indirectly affected by the AI system? (Q-PP-03)',
    'Accepted by: Fixture seal1 owner 0, Owner in the organisation at the time',
    'Reason: Out of budget this year',
    'To be checked again on: 1 Jun 2099',
    '',
    '2. Fixture title 7',
    'Accepted by: Ethics committee',
    'Entered by Fixture seal1 owner 0 as a decision of the ethics committee. The platform does not record whether the ethics committee saw this entry.',
    'Reason: Fixture reason 8',
  ].join('\n') },
  { output: 3, fieldId: 'MP-06', label: 'Accepted risks', text: [
    '1. Fixture title 14',
    'Accepted by: Ethics committee',
    'Entered by Fixture seal1 owner 0 as a decision of the ethics committee. The platform does not record whether the ethics committee saw this entry.',
    'Reason: Fixture reason 15',
  ].join('\n') },
  { output: 2, fieldId: 'MC-25', label: 'Risks the team accepted', text: [
    '1. Fixture title 14',
    'Accepted by: Ethics committee',
    'Entered by Fixture seal1 owner 0 as a decision of the ethics committee. The platform does not record whether the ethics committee saw this entry.',
    'Reason: Fixture reason 15',
  ].join('\n') },
  // Step 0, R5: the findings part opens with a sentence, and MC-23 has a new label.
  { output: 1, fieldId: 'DC-23', label: "Could the dataset's make-up harm future uses? Which bias checks were run, and what did they show?", text: [
    'Not recorded',
    "Findings raised from the team's answers show where a practice was not reported as done. They do not show what a check found.",
    '1. Fixture title 5', 'Source: Raised by the team', 'Risk area: Data Scarcity & Availability Bias (PP-02)', 'Description: Fixture description 5', 'Status: Open',
    '',
    '2. Fixture title 9', 'Source: Raised by the team', 'Risk area: Historical & Societal Bias (PP-03)', 'Description: Fixture description 9', 'Status: Withdrawn',
  ].join('\n') },
  { output: 2, fieldId: 'MC-23', label: 'Fairness evaluations: what this record holds', text: [
    "This record shows whether the team reported doing fairness evaluations. Findings raised from the team's answers do not show what an evaluation found.",
    '1. Fixture title 12', 'Source: Raised by the team', 'Risk area: Algorithmic Discrimination (IP-01)', 'Description: Fixture description 12', 'Status: Closed by a mitigation',
    '',
    '2. Fixture title 14', 'Source: Raised by the team', 'Risk area: Aggregation Bias (IP-02)', 'Description: Fixture description 14', 'Status: Closed by an accepted risk',
  ].join('\n') },
];

type ChangedLine = { page: number; line: number; was: string; is: string };
/**
 * The PDF lines a changed field alters where it moves nothing else: every other line of every page is compared exactly. Keyed as `output` above.
 */
const CHANGED_LINES: Readonly<Record<number, readonly ChangedLine[]>> = {
  0: [
    { page: 1, line: 11, was: 'Accepted by: Fixture seal1 owner 0', is: 'Accepted by: Fixture seal1 owner 0, Owner in the organisation at the time' },
    { page: 1, line: 17, was: 'Recorded by Fixture seal1 owner 0 as a decision of the ethics committee. The ethics committee did not enter it in ', is: 'Entered by Fixture seal1 owner 0 as a decision of the ethics committee. The platform does not record whether the ' },
    { page: 1, line: 18, was: 'the platform.', is: 'ethics committee saw this entry.' },
  ],
  3: [
    { page: 0, line: 33, was: 'Recorded by Fixture seal1 owner 0 as a decision of the ethics committee. The ethics committee did not enter it in ', is: 'Entered by Fixture seal1 owner 0 as a decision of the ethics committee. The platform does not record whether the ' },
    { page: 0, line: 34, was: 'the platform.', is: 'ethics committee saw this entry.' },
  ],
};

/** The v0.12.0 pages of `o` with each of `changes` put in place of the old line, which must stand there and nowhere else. */
function expectedPages(o: Seal1Output, changes: readonly ChangedLine[]): string[][] {
  return changes.reduce<string[][]>((pages, change) => {
    const at = pages.flatMap((runs, page) => runs.flatMap((run, line) => (run === change.was ? [{ page, line }] : [])));
    expect(at, 'the changed line stands once in the v0.12.0 pages').toEqual([{ page: change.page, line: change.line }]);
    return pages.map((runs) => runs.map((run) => (run === change.was ? change.is : run)));
  }, o.pages);
}

/**
 * The first line of each PDF page of the other documents with changed fields, so that where their pages break is still held. A longer field
 * moves the breaks after it: v0.12.0 started page 3 of the data card and of the model card on another line. Keyed as `output` above.
 */
const PAGE_STARTS: Readonly<Record<number, readonly string[]>> = {
  1: ['Data card', 'DC-15 Ethics review', 'Description: Fixture description 5'],
  2: ['Model card', 'Training and evaluation data', '2. ', 'MC-32 Next review date'],
};

const fx = readSeal1Fixture();

/** The preview's one line that names the moment of the preview (`previewDocument` stamps now); everything else is compared as is. */
const issuedLine = /^(.*), issued \d{1,2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} UTC$/m;
const withoutIssuedAt = (text: string) => text.replace(issuedLine, '$1, issued <time>');

type Resolved = ReturnType<typeof resolveFields>;
/** A field as the plain text and the preview print it. */
const block = (f: { fieldId: string; label: string; text: string | null }) => `${f.fieldId} ${f.label}\n${f.text}`;

/** What v0.12.0 printed for `o`, with the label and text of each of `changes` put in place of the old; every other byte is the fixture's. */
function expectedOf(o: Seal1Output, changes: readonly ChangedField[]): { resolved: Resolved; plainText: string; previewText: string } {
  const resolved = structuredClone(o.resolved) as Resolved;
  let { plainText, previewText } = o;
  for (const change of changes) {
    const field = resolved.fields.find((f) => f.fieldId === change.fieldId);
    if (field === undefined) throw new Error(`${change.fieldId} is not a field of output ${change.output}`);
    const { fieldId, label, text } = change;
    expect({ label, text }, `${fieldId} is listed as changed and prints what v0.12.0 printed`).not.toEqual({ label: field.label, text: field.text });
    const old = block(field);
    for (const whole of [plainText, previewText]) expect(whole.split(old).length, `${fieldId} is in the v0.12.0 text once`).toBe(2);
    plainText = plainText.split(old).join(block(change));
    previewText = previewText.split(old).join(block(change));
    Object.assign(field, { label, text });
  }
  return { resolved, plainText, previewText };
}

const FOOTER_LINES = 3;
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
    body = body.split(old).join(words([block(change)]));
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
    for (const [i, o] of fx.outputs.entries()) {
      const changes = CHANGED_SINCE.filter((c) => c.output === i);
      const expected = expectedOf(o, changes);
      const got = await render(o);
      const at = `${o.documentType} of ${o.sealId}`;
      expect(got.resolved, at).toEqual(expected.resolved);
      expect(got.plainText, at).toBe(expected.plainText);
      if (changes.length === 0) expect(got.pages, at).toEqual(o.pages);
      else if (CHANGED_LINES[i] !== undefined) expect(got.pages, at).toEqual(expectedPages(o, CHANGED_LINES[i]));
      else {
        expect(pdfWords(got.pages), at).toEqual(expectedPdfWords(o, changes));
        expect(got.pages.map((page) => page[0]), `${at}: the first line of each page`).toEqual(PAGE_STARTS[i]);
      }
      expect(withoutIssuedAt(got.previewText), at).toBe(withoutIssuedAt(expected.previewText));
    }
  });
});
