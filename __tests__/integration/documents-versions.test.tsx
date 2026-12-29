import { randomUUID } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerParts } from '@/types/record';
import type { GenerateDocumentFormProps } from '@/components/documents/GenerateDocumentForm';
import { saveDecision } from '@/lib/data/decisions';
import * as documents from '@/lib/data/documents';
import { documentDraft, issueDocument, previewDocument } from '@/lib/data/documents';
import { ValidationFailed } from '@/lib/http/errors';
import { MSG_SEAL_CHECK_FAILED, otherStageSealFailed } from '@/lib/documents/copy';
import { requestDigest } from '@/lib/data/idempotency';
import { runningContent } from '@/lib/content/loader';
import { parseSaveDecisionRequest } from '@/lib/decision/parse';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { clearSession, sessionFor } from '../helpers/authSession';
import { addDecision, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';
import { captureLogs } from '../helpers/logCapture';
import { sealFixture } from '../helpers/sealFixture';
import { withTriggersDisabled } from '../helpers/triggers';

/**
 * A project with one seal from before the questions asked for a result and one from after. Each document follows the field map of the
 * seal it is made from: its fields, their labels and their boxes (FR-DOC-01 to FR-DOC-03).
 */
vi.setConfig({ testTimeout: 60_000 });
const shown = vi.hoisted(() => ({ props: null as unknown }));
vi.mock('@/components/documents/GenerateDocumentForm', async (original) => ({
  ...(await original<typeof import('@/components/documents/GenerateDocumentForm')>()),
  GenerateDocumentForm: (p: unknown) => { shown.props = p; return null; },
}));
vi.mock('next/navigation', async (orig) => ({ ...(await orig<typeof import('next/navigation')>()), useRouter: () => ({ refresh() {} }) }));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-pathname': '/orgs/x/documents' }) }));
const { default: DocumentsPage } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/reviews/[reviewId]/documents/page');

/** The fixture switch, by a name the hooks lint does not read as a React hook. */
const switchContent = useFixtureContent;
let fx: OrgFixture;
let project: string;
let review: string;
let older: string;
let newer: string;
const actor = () => ({ userId: fx.members.owner.userId, role: 'owner' as const });

async function answer(questionId: string, parts: AnswerParts): Promise<string> {
  const base = await testDb.decisionVersion.count({ where: { projectId: project, questionId } });
  const body = parseSaveDecisionRequest({
    requestId: randomUUID(), stage: 'in-processing', questionId, baseVersionNumber: base === 0 ? null : base, contentSemver: runningContent().semver, status: 'done', scopeAnswer: null,
    optionsInPlace: [], reasonCode: null, reason: 'Checked.', decidedBy: { kind: 'member', userId: fx.members.owner.userId }, declaredDate: '2026-12-20', evidenceIds: [], parts,
  });
  return (await saveDecision(ctxFor(fx, 'owner'), actor(), { ...body, projectId: project }, requestDigest({ path: { id: project }, body }))).value.id;
}
const request = (sealId: string, typedFields: Record<string, string> = {}) => ({ projectId: project, reviewId: review, sealId, documentType: 'model_card' as const, typedFields });
const preview = async (sealId: string, typed?: Record<string, string>) => previewDocument(ctxFor(fx, 'owner'), actor(), request(sealId, typed));
const issue = async (sealId: string, typed: Record<string, string>) => {
  const a = { ...request(sealId, typed), requestId: randomUUID() };
  const { value } = await issueDocument(ctxFor(fx, 'owner'), actor(), a, requestDigest({ path: { id: project, reviewId: review }, body: { ...a } }));
  return testDb.issuedDocument.findUniqueOrThrow({ where: { id: value.id }, include: { sources: true } });
};
const flat = (text: string): string => text.replace(/\s+/g, ' ');
/** Without the times of making, which two previews made a second apart do not share. */
const untimed = (text: string): string => flat(text).replace(/\d{1,2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} UTC/g, 'TIME');

beforeEach(async () => {
  await resetDb();
  clearSession();
  await switchContent('0.0.5-fixture');
  const { contentVersionId } = await switchContent('0.0.3-fixture');
  fx = await buildOrg();
  project = (await addProject(fx)).id;
  for (const questionId of ['Q-IP-04', 'Q-IP-08']) {
    await addDecision(fx, project, { stage: 'in-processing', questionId, contentVersionId, status: 'done', decidedBy: { kind: 'member', userId: fx.members.owner.userId }, declaredDate: '2026-12-01' });
  }
  review = (await addStageReview(fx, project, { stage: 'in-processing' })).id;
  older = (await sealFixture(fx, review, { projectId: project })).id;
  await switchContent('0.0.5-fixture');
  await answer('Q-IP-04', { codes: { result: 'concern' }, texts: { threshold: 'A gap of 5 points.' } });
  newer = (await sealFixture(fx, review, { projectId: project })).id;
});

describe('a document follows the map of its seal', () => {
  it('the older seal prints the older labels and order and no part; the newer one its own, with the parts', async () => {
    const [before, after] = [flat((await preview(older)).text), flat((await preview(newer)).text)];
    expect(before).toContain('Dataset name');
    expect(before.indexOf('Overall metrics')).toBeLessThan(before.indexOf('Performance for each group'));
    for (const s of ['Name of the training dataset', 'What the comparison showed', 'What would have concerned the team', 'This version does not ask']) expect(before).not.toContain(s);
    expect(after).toContain('Name of the training dataset');
    expect(after.indexOf('Performance for each group')).toBeLessThan(after.indexOf('Overall metrics'));
    expect(after).toContain('What the comparison showed: The team saw a difference that concerns it.');
    // Beside its answer, and once more in the field that prints this part.
    expect(after.split('What would have concerned the team: A gap of 5 points.')).toHaveLength(3);
  });

  it('a seal whose question the running content has lost still makes its document', async () => {
    const before = untimed((await preview(older)).text);
    expect(before).toContain('TIME');
    await switchContent('0.0.7-fixture');
    expect(runningContent().questions.has('Q-IP-08')).toBe(false);
    expect(untimed((await preview(older)).text)).toBe(before);
  });

  it('a typed value is checked against, and printed under, the field of the seal\'s own map', async () => {
    await expect(preview(older, { 'MC-90': 'Mulago only' })).rejects.toMatchObject({ status: 422 });
    await expect(preview(newer, { 'MC-08': 'CC BY 4.0' })).rejects.toMatchObject({ status: 422 });
    const one = await issue(older, { 'MC-08': 'CC BY 4.0', 'MC-12': 'Clinic set' });
    expect(flat(one.plainText as string)).toContain('CC BY 4.0');
    const two = await issue(newer, { 'MC-90': 'Mulago only', 'MC-12': 'Clinic set' });
    expect(flat(two.plainText as string)).toContain('Mulago only');
    expect(flat(two.plainText as string)).not.toContain('CC BY 4.0');
    // What was typed for a field that only the other seal has is kept for the next time.
    expect(await documentDraft(ctxFor(fx, 'owner'), project, 'model_card')).toEqual({ 'MC-08': 'CC BY 4.0', 'MC-12': 'Clinic set', 'MC-90': 'Mulago only' });
  });

  it('a text erased while a document is made from the other seal does not come back to the draft', async () => {
    const { id } = await issue(older, { 'MC-08': 'CC BY 4.0', 'MC-12': 'Clinic set' });
    let commit = (): void => {};
    const held = new Promise<void>((resolve) => { commit = resolve; });
    let erased = (): void => {};
    const done = new Promise<void>((resolve) => { erased = resolve; });
    const erasure = testDb.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE makrai_operator_fn');
      await tx.$executeRaw`SELECT erase_typed_field(${fx.org.id}, ${id}, 'MC-08', 'PRIV-01', 'TEST-1')`;
      erased();
      await held;
    }, { timeout: 30_000 });
    await done;
    const second = issue(newer, { 'MC-90': 'Mulago only' });
    // The document waits for the draft row that the erasure holds.
    await vi.waitFor(async () => {
      const [{ n }] = await testDb.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND cardinality(pg_blocking_pids(pid)) > 0`;
      expect(n).toBe(1);
    }, { timeout: 20_000, interval: 100 });
    commit();
    await Promise.all([erasure, second]);
    expect(await documentDraft(ctxFor(fx, 'owner'), project, 'model_card')).toEqual({ 'MC-90': 'Mulago only' });
  });

  it('a document names the texts it printed as a source, and one that printed none does not', async () => {
    const texts = async (sealId: string) => (await issue(sealId, {})).sources.filter((s) => s.field === 'partTexts').length;
    expect([await texts(older), await texts(newer)]).toEqual([0, 1]);
  });

  it('the documents page sends the boxes and the figures of each version, the newest seal\'s first', async () => {
    sessionFor(fx.members.owner.userId);
    renderToStaticMarkup(await DocumentsPage({ params: Promise.resolve({ slug: fx.org.slug, id: project, reviewId: review }) }));
    const { seals, documents } = shown.props as GenerateDocumentFormProps;
    expect(seals.map((s) => [s.sealNumber, s.contentSemver])).toEqual([[2, '0.0.5-fixture'], [1, '0.0.3-fixture']]);
    const card = documents.find((d) => d.type === 'model_card')!;
    const own = (fields: Array<{ fieldId: string }>) => fields.map((f) => f.fieldId).filter((id) => id === 'MC-08' || id === 'MC-90');
    expect(own(card.typedFields)).toEqual(['MC-90']);
    expect(Object.keys(card.otherVersions ?? {})).toEqual(['0.0.3-fixture']);
    const before = card.otherVersions!['0.0.3-fixture'];
    expect(own(before.typedFields)).toEqual(['MC-08']);
    expect([card.fromRecord?.sealNumber, before.fromRecord?.sealNumber]).toEqual([undefined, 1]);
  });

  /** The page's log lines about seals, and the form's props, or null where the page shows the failed-check line instead. */
  async function openPage(): Promise<{ failed: Array<{ level: string; sealId: string; chosen?: boolean; at?: string }>; form: GenerateDocumentFormProps | null; html: string }> {
    sessionFor(fx.members.owner.userId);
    shown.props = null;
    const { result: html, lines } = await captureLogs(async () => renderToStaticMarkup(await DocumentsPage({ params: Promise.resolve({ slug: fx.org.slug, id: project, reviewId: review }) })));
    const failed = lines.filter((l) => l.includes('SEAL_CHECK_FAILED')).map((l) => JSON.parse(l)).map((l) => ({ level: l.level, sealId: l.details.sealId, chosen: l.details.chosen, ...(l.details.at !== undefined && { at: l.details.at }) }));
    return { failed, form: shown.props as GenerateDocumentFormProps | null, html };
  }
  /** Bytes and a fingerprint that match each other and name another seal: only reading the seal finds it. */
  const copyInto = (id: string, from: string) => withTriggersDisabled('seals', () => testDb.$executeRaw`
    UPDATE seals SET manifest = (SELECT manifest FROM seals WHERE id = ${from}), fingerprint = (SELECT fingerprint FROM seals WHERE id = ${from}) WHERE id = ${id}`);

  it('a version whose only seal cannot be read is logged once, by that seal, and cannot be chosen; the other version keeps the form', async () => {
    await copyInto(older, newer);
    const { failed, form } = await openPage();
    expect(failed).toEqual([{ level: 'critical', sealId: older, chosen: true, at: 'seal.id' }]);
    expect(form!.seals.map((s) => [s.sealId, s.bytesMatch])).toEqual([[newer, true], [older, false]]);
    expect(form!.documents.map((d) => Object.keys(d.otherVersions ?? {}))).toEqual([[], [], []]);
  });

  it('where the newest seal of a version cannot be read, the seal before it stands for the version, and only the bad one is refused', async () => {
    const newest = (await sealFixture(fx, review, { projectId: project })).id;
    await copyInto(newest, newer);
    const { failed, form } = await openPage();
    expect(failed).toEqual([{ level: 'critical', sealId: newest, chosen: true, at: 'seal.id' }]);
    expect(form!.seals.map((s) => [s.sealId, s.bytesMatch])).toEqual([[newest, false], [newer, true], [older, true]]);
    expect(form!.documents[0].fromRecord).not.toHaveProperty('sealNumber');
    expect(Object.keys(form!.documents[0].otherVersions ?? {})).toEqual(['0.0.3-fixture']);
  });

  it('a seal in a format that this version of the application does not know is told apart from a damaged one in the log', async () => {
    await withTriggersDisabled('seals', () => testDb.$executeRaw`
      WITH changed AS (SELECT id, convert_to(regexp_replace(convert_from(manifest, 'UTF8'), '"format":"[^"]+"', '"format":"a-later-format"'), 'UTF8') AS bytes FROM seals WHERE id = ${older})
      UPDATE seals s SET manifest = c.bytes, fingerprint = encode(sha256(c.bytes), 'hex') FROM changed c WHERE s.id = c.id`);
    expect((await openPage()).failed).toEqual([{ level: 'critical', sealId: older, chosen: true, at: 'format' }]);
  });

  it('a seal whose bytes do not match is logged also while another seal of the review can be used', async () => {
    await withTriggersDisabled('seals', () => testDb.$executeRaw`UPDATE seals SET manifest = manifest || '\x20'::bytea WHERE id = ${older}`);
    const { failed, form } = await openPage();
    expect(failed).toEqual([{ level: 'error', sealId: older, chosen: undefined }]);
    expect(form!.seals.map((s) => s.bytesMatch)).toEqual([true, false]);
  });

  it('another stage\'s bad seal is logged once and by its own id, no seal of this review is called bad, and the page names the stage', async () => {
    const elsewhere = (await addStageReview(fx, project, { stage: 'pre-processing' })).id;
    const other = (await sealFixture(fx, elsewhere, { projectId: project })).id;
    await withTriggersDisabled('seals', () => testDb.$executeRaw`UPDATE seals SET manifest = manifest || '\x20'::bytea WHERE id = ${other}`);
    const { failed, form, html } = await openPage();
    expect(failed).toEqual([{ level: 'critical', sealId: other, chosen: false }]);
    expect(form).toBeNull();
    expect(html).toContain(otherStageSealFailed('Pre-processing'));
    expect(html).not.toContain(MSG_SEAL_CHECK_FAILED);
  });

  it('a fault that is no bad seal stops the page', async () => {
    vi.spyOn(documents, 'documentSummaries').mockRejectedValue(new ValidationFailed([{ field: 'sealId', message: 'This seal is not one of this review.' }]));
    await expect(openPage()).rejects.toThrow(ValidationFailed);
    vi.restoreAllMocks();
  });
});
