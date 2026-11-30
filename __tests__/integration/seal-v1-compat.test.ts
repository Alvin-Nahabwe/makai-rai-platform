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
 * Review Focus 1 (findings release Task 6): a stage sealed under `makrai.seal/1` before the release still verifies, and every
 * document of it renders exactly as v0.12.0 rendered it, whether the running content is the seal's own (0.0.1-fixture) or a
 * version that uses area findings (0.0.3-fixture, as 5.3.0 will be in production). The expected values were produced by
 * v0.12.0 itself (__tests__/fixtures/seal-1-v0.12.0.json); nothing here recomputes them.
 */

const fx = readSeal1Fixture();

/** The preview's one line that names the moment of the preview (`previewDocument` stamps now); everything else is compared as is. */
const issuedLine = /^(.*), issued \d{1,2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} UTC$/m;
const withoutIssuedAt = (text: string) => text.replace(issuedLine, '$1, issued <time>');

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

  it('Review Focus 1: a /1 seal fixture verifies and renders byte-for-byte as at v0.12.0', async () => {
    expect(fx.builtAt).toBe('4a9d1671');
    for (const s of fx.seals) {
      expect(await checkSeal(seal1Ctx(fx, 'admin'), s.id), s.id).toEqual({ kind: 'valid', erasedFields: 0, erasedFiles: 0, erasedOn: null, clockWarnings: [] });
    }
    expect(fx.outputs.map((o) => o.documentType)).toEqual(['mitigation_plan', 'data_card', 'model_card', 'mitigation_plan']);
    for (const o of fx.outputs) {
      const got = await render(o);
      const at = `${o.documentType} of ${o.sealId}`;
      expect(got.resolved, at).toEqual(o.resolved);
      expect(got.plainText, at).toBe(o.plainText);
      expect(got.pages, at).toEqual(o.pages);
      expect(withoutIssuedAt(got.previewText), at).toBe(withoutIssuedAt(o.previewText));
    }
  });
});
