import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { SaveDecisionRequest } from '@/types/api';
import type { DocumentType, Stage } from '@/types/record';
import { requestDigest } from '@/lib/data/idempotency';
import { saveDecision, withdrawDecision } from '@/lib/data/decisions';
import { acceptRisk, closeByDecision, findingLineStates } from '@/lib/data/findings';
import { withOrg } from '@/lib/data/tenant';
import { draftSnapshot, issueDocument, previewDocument, readDocumentSnapshot, readDocumentText, readDraftRecord } from '@/lib/data/documents';
import { SOURCE_RESOLVERS, findingTitle, resolveFields, type DocumentSnapshot } from '@/lib/documents/resolve';
import type { FieldMapEntry, FieldSource } from '@/types/documents';
import { loadFieldMap } from '@/lib/documents/fieldMaps';
import { buildWorkingReportSummary } from '@/lib/documents/workingReport';
import { summaryPage } from '@/lib/documents/render/summaryPage';
import { renderWorkingReportPdf } from '@/lib/documents/render/workingReport';
import { publicOrigin } from '@/lib/publicOrigin';
import { pdfPageRuns } from '../helpers/pdfText';
import { loadContent } from '@/lib/content/loader';
import { UnknownFindingSourceError } from '@/lib/findings/source';
import { FindingIntegrityError } from '@/lib/findings/lines';
import { ValidationFailed } from '@/lib/http/errors';
import { captureLogs } from '../helpers/logCapture';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { addDecision, addFinding, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';
import { GATE_DERIVED_NA } from '@/lib/documents/copy';
import { FINDINGS_COPY } from '@/lib/findings/copy';

import { sealFixture } from '../helpers/sealFixture';

/**
 * Sealed documents and the working report with area findings.
 * 0.0.3-fixture uses area findings (primary areas: Q-PP-03 PP-04 must-have; Q-PP-04 PP-03 good practice; Q-PP-05
 * PP-03 must-have; Q-PP-07 PP-01 must-have; Q-PP-11 PP-03 must-have; Q-IP-02 IP-01; Q-IP-03 IP-04). The earlier finding on
 * Q-PP-11 is made by saving under 0.0.1-fixture and switching to 0.0.3-fixture.
 */

let fx: OrgFixture;
let p: string;
const D = 'd'.repeat(64);
const NO_CONTROL_COVERS = FINDINGS_COPY.areas.noControlCovers;
/** The fixture switch, by a name the hooks lint does not read as a React hook (a plain async test helper). */
const switchContent = useFixtureContent;
const actor = (role: OrgRole) => ({ userId: fx.members[role].userId, role });
const gap = (q: string) => (loadContent('0.0.3-fixture').questions.get(q)?.gapSentence as string);

async function decide(stage: Stage, questionId: string, status: 'partly' | 'not_yet' | 'done') {
  const base = await testDb.decisionVersion.count({ where: { projectId: p, questionId } });
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage, questionId, baseVersionNumber: base === 0 ? null : base, status, scopeAnswer: null, optionsInPlace: [],
    reasonCode: status === 'not_yet' ? 'ny_planned_later' : null, reason: `Reason ${randomUUID().slice(0, 8)}`,
    decidedBy: { kind: 'member', userId: fx.members.assessor.userId }, declaredDate: '2026-11-20', evidenceIds: [],
  };
  return (await saveDecision(ctxFor(fx, 'assessor'), actor('assessor'), { ...b, projectId: p }, requestDigest({ path: { id: p }, body: b }))).value;
}
const areaOf = (riskArea: string) => testDb.finding.findFirstOrThrow({ where: { projectId: p, source: 'area', riskArea } });
const accept = (findingId: string, reason: string) => acceptRisk(ctxFor(fx, 'owner'), actor('owner'), {
  requestId: randomUUID(), mode: 'accept', acceptedBy: { kind: 'outside_role', role: 'ethics_committee' }, reason, lookAgainOn: null, lookAgainNote: null,
  projectId: p, findingId,
}, D);

let ppReview: string;
let ipReview: string;
let ppSeal: string;
let ipSeal: string;

beforeEach(async () => {
  await resetDb();
  await useFixtureContent('0.0.1-fixture');
  fx = await buildOrg();
  p = (await addProject(fx)).id;
  await decide('pre-processing', 'Q-PP-11', 'not_yet');   // an earlier finding, placed under PP-03 by 0.0.3
  await useFixtureContent('0.0.3-fixture');
  await decide('pre-processing', 'Q-PP-04', 'partly');
  await decide('pre-processing', 'Q-PP-05', 'not_yet');
  await decide('pre-processing', 'Q-PP-04', 'done');       // its line is in place; Q-PP-05's is short
  await decide('pre-processing', 'Q-PP-03', 'not_yet');
  await accept((await areaOf('PP-04')).id, 'Population checks are out of budget');
  await decide('pre-processing', 'Q-PP-07', 'partly');
  const done07 = await decide('pre-processing', 'Q-PP-07', 'done');
  await closeByDecision(ctxFor(fx, 'assessor'), actor('assessor'), {
    requestId: randomUUID(), lines: [{ questionId: 'Q-PP-07', decisionVersionId: done07.id }], projectId: p, findingId: (await areaOf('PP-01')).id,
  }, D);
  await addFinding(fx, p, { stage: 'pre-processing', source: 'team', riskArea: 'PP-02' });
  await decide('in-processing', 'Q-IP-02', 'not_yet');
  await decide('in-processing', 'Q-IP-03', 'not_yet');
  await accept((await areaOf('IP-04')).id, 'Metric review is planned for next year');
  ppReview = (await addStageReview(fx, p, { stage: 'pre-processing' })).id;
  ipReview = (await addStageReview(fx, p, { stage: 'in-processing' })).id;
  ppSeal = (await sealFixture(fx, ppReview, { projectId: p })).id;
  ipSeal = (await sealFixture(fx, ipReview, { projectId: p })).id;
});

const preview = async (documentType: DocumentType) => {
  const [reviewId, sealId] = documentType === 'model_card' ? [ipReview, ipSeal] : [ppReview, ppSeal];
  return (await previewDocument(ctxFor(fx, 'admin'), actor('admin'), { projectId: p, reviewId, sealId, documentType, typedFields: {} })).text;
};
/** The text of one field of a preview: from its heading line to the next field's. */
const field = (text: string, id: string) => {
  const start = text.indexOf(`${id} `);
  expect(start, id).toBeGreaterThan(-1);
  const next = text.slice(start + id.length).search(/\n(MP|DC|MC)-\d\d /);
  return next === -1 ? text.slice(start) : text.slice(start, start + id.length + next);
};
const count = (text: string, s: string) => text.split(s).length - 1;
/** The one line naming the moment of a preview or issue (stamped now); everything else is compared as is. */
const withoutIssuedAt = (text: string) => text.replace(/^(.*), issued \d{1,2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} UTC$/m, '$1, issued <time>');

describe('documents from a /2 seal with area findings (design §6.8)', () => {
  it('AC 7: a mitigation plan, data card and model card issued from a /2 seal holding an area finding with an accepted risk render; each acceptance prints once; no "Description" line for an area finding', async () => {
    const plan = await preview('mitigation_plan');
    // Issued, not only previewed: the stored text is the preview's, its printed sources written with the area findings in it.
    const issued = await issueDocument(ctxFor(fx, 'admin'), actor('admin'), {
      projectId: p, reviewId: ppReview, sealId: ppSeal, documentType: 'mitigation_plan', typedFields: {}, requestId: randomUUID(),
    }, D);
    // The stored text, under the copy line `readDocumentText` adds, is the preview's.
    expect(withoutIssuedAt(await readDocumentText(ctxFor(fx, 'admin'), issued.value.id))).toContain(withoutIssuedAt(plan));
    const printed = await testDb.issuedDocumentSource.findMany({ where: { documentId: issued.value.id, sourceTable: 'findings' } });
    const areaIds = (await testDb.finding.findMany({ where: { projectId: p, source: 'area' }, select: { id: true } })).map((f) => f.id);
    expect(printed.filter((x) => areaIds.includes(x.sourceId))).toEqual([]);
    const data = await preview('data_card');
    const model = await preview('model_card');
    expect(count(plan, 'Population checks are out of budget')).toBe(1);
    expect(count(model, 'Metric review is planned for next year')).toBe(1);
    // MP-03 lists the open PP-03 area finding by its area's name, with no Description line, then its lines, then the earlier finding.
    const mp03 = field(plan, 'MP-03');
    const pp03 = mp03.slice(mp03.indexOf('Historical & Societal Bias (PP-03)'));
    const block = pp03.slice(0, pp03.search(/\n\n/) === -1 ? undefined : pp03.search(/\n\n/));
    expect(block).not.toContain('Description:');
    expect(block).toContain(gap('Q-PP-05'));
    expect(block).toContain(gap('Q-PP-04'));
    expect(block).toMatch(/Must-have/);
    // The earlier finding prints after its area's area finding and before the team finding, under its placed area.
    const earlier = mp03.indexOf('(Q-PP-11)\nSource: question Q-PP-11');
    expect(earlier).toBeGreaterThan(mp03.indexOf('Historical & Societal Bias (PP-03)\nSource:'));
    expect(earlier).toBeLessThan(mp03.indexOf('Source: Raised by the team'));
    expect(mp03.slice(earlier)).toMatch(/^\(Q-PP-11\)\nSource: question Q-PP-11 \(decision version 1\)\nRisk area: Historical & Societal Bias \(PP-03\)/);
    // MP-02 counts findings, never lines: open are the PP-03 area finding, the earlier finding and the team finding.
    expect(field(plan, 'MP-02')).toContain('Open findings: 3. Closed by a mitigation: 0. Closed by an accepted risk: 1. Closed: 1.');
    // MP-06 names the area where a finding title is printed.
    expect(field(plan, 'MP-06')).toContain('Population Bias (PP-04)');
    // The data card lists area names with their short lines' gap sentences only.
    const dc23 = field(data, 'DC-23');
    expect(dc23).toContain('Historical & Societal Bias (PP-03)');
    expect(dc23).toContain(gap('Q-PP-05'));
    expect(dc23).not.toContain(gap('Q-PP-04'));
    expect(dc23).toContain('Population Bias (PP-04)');
    expect(dc23).toContain(gap('Q-PP-03'));
    // The model card: its findings field and its accepted risks name the area.
    expect(field(model, 'MC-23')).toContain('Algorithmic Discrimination (IP-01)');
    expect(field(model, 'MC-23')).toContain(gap('Q-IP-02'));
    expect(field(model, 'MC-25')).toContain('Metric Selection Bias (IP-04)');
  });

  it('review I-6: closingCause gives an area closure the line "Closed when none of its questions kept it open." in a sealed plan', async () => {
    const plan = await preview('mitigation_plan');
    const closed = field(plan, 'MP-05');
    expect(closed).toContain('Techno-solutionist Bias (PP-01)');
    expect(closed).toContain('Closed when none of its questions kept it open.');
  });

  it('review M-7: a preview from a /2 seal places earlier findings and reads tiers by the seal\'s content version, not the running content', async () => {
    const before = await preview('mitigation_plan');
    await useFixtureContent('0.0.1-fixture');   // running content without area findings
    const after = await preview('mitigation_plan');
    expect(withoutIssuedAt(after)).toBe(withoutIssuedAt(before));
    expect(field(after, 'MP-03')).toContain('Source: question Q-PP-11 (decision version 1)\nRisk area: Historical & Societal Bias (PP-03)');
    expect(field(after, 'MP-03')).toContain(`- When raised: ${gap('Q-PP-05')} Question Q-PP-05, answer in this record: Not yet. Must-have.`);
  });

  it('item A: every resolver that reads a finding\'s source refuses one it does not know, by name', async () => {
    const forge = <T extends DocumentSnapshot>(snap: T): T => {
      const chosen = { ...snap.chosen, findings: snap.chosen.findings.map((sf) => ({ ...sf, finding: { ...sf.finding, source: 'bogus' as never } })) };
      return { ...snap, chosen, stages: { ...snap.stages, [snap.reviewStage]: chosen } };
    };
    const snap = forge(await withOrg(ctxFor(fx, 'admin'), (tx) => readDocumentSnapshot(tx, { projectId: p, reviewId: ppReview, sealId: ppSeal, documentType: 'mitigation_plan' }),
      { isolationLevel: 'RepeatableRead' }));
    const entry = { fieldId: 'X', label: 'X', section: 'X', sources: [] } as unknown as FieldMapEntry;
    // Each reader on its own, so a throw in one does not stand for another; mitigation counts read no source and are left out.
    const sources: FieldSource[] = [
      ...(['open', 'closed_by_mitigation', 'all', 'open_and_closed', 'counts'] as const).map((filter) => ({ kind: 'findings', stage: 'review', filter }) as FieldSource),
      ...(['current'] as const).map((filter) => ({ kind: 'mitigations', stage: 'review', filter }) as FieldSource),
      { kind: 'accepted_risks', stage: 'review' } as FieldSource,
      { kind: 'mapping' } as FieldSource,
    ];
    for (const src of sources) {
      expect(() => SOURCE_RESOLVERS[src.kind](src as never, snap, {}, entry, new Map(), { fields: [] }), JSON.stringify(src)).toThrow(UnknownFindingSourceError);
    }
    for (const sf of snap.chosen.findings) expect(() => findingTitle(sf.finding, snap.chosen, snap)).toThrow(UnknownFindingSourceError);
    // The issued path, whole, for the other two documents.
    for (const [documentType, reviewId, sealId] of [['data_card', ppReview, ppSeal], ['model_card', ipReview, ipSeal]] as const) {
      const other = forge(await withOrg(ctxFor(fx, 'admin'), (tx) => readDocumentSnapshot(tx, { projectId: p, reviewId, sealId, documentType }), { isolationLevel: 'RepeatableRead' }));
      expect(() => resolveFields(loadFieldMap(documentType), other, {}), documentType).toThrow(UnknownFindingSourceError);
    }
    // The working report.
    const record = await withOrg(ctxFor(fx, 'admin'), (tx) => readDraftRecord(tx, p, actor('admin')), { isolationLevel: 'RepeatableRead' });
    const pre = forge(draftSnapshot(record, 'mitigation_plan', 'pre-processing')).chosen;
    expect(() => buildWorkingReportSummary({ ...record, stages: { ...record.stages, 'pre-processing': pre } }, loadContent('0.0.3-fixture'))).toThrow(UnknownFindingSourceError);
  });

  it('PR-3: a withdrawn line and a line whose question the gate left out print their status at sealing', async () => {
    await decide('pre-processing', 'Q-PP-06', 'partly');
    await withdrawDecision(ctxFor(fx, 'owner'), actor('owner'), {
      requestId: randomUUID(), stage: 'pre-processing', baseVersionNumber: 1, withdrawalCode: 'entered_in_error', reason: 'Entered in error', projectId: p, questionId: 'Q-PP-06',
    }, D);
    await decide('pre-processing', 'Q-PP-13', 'partly');
    // Q-PP-14 is withdrawn and then left out by the gate: it reads withdrawn in the document as on screens.
    await decide('pre-processing', 'Q-PP-14', 'partly');
    await withdrawDecision(ctxFor(fx, 'owner'), actor('owner'), {
      requestId: randomUUID(), stage: 'pre-processing', baseVersionNumber: 1, withdrawalCode: 'entered_in_error', reason: 'Entered in error', projectId: p, questionId: 'Q-PP-14',
    }, D);
    const cv = (await testDb.decisionVersion.findFirstOrThrow({ where: { projectId: p, questionId: 'Q-PP-13' } })).contentVersionId;
    await addDecision(fx, p, { stage: 'pre-processing', questionId: 'Q-PP-GATE-SENSITIVE', contentVersionId: cv, scopeAnswer: 'no' });
    const seal = (await sealFixture(fx, ppReview, { projectId: p })).id;
    const plan = (await previewDocument(ctxFor(fx, 'admin'), actor('admin'), { projectId: p, reviewId: ppReview, sealId: seal, documentType: 'mitigation_plan', typedFields: {} })).text;
    expect(plan).toContain(`- When raised: ${gap('Q-PP-06')} Question Q-PP-06, answer in this record: Withdrawn. Good practice.`);
    expect(plan).toContain(`- When raised: ${gap('Q-PP-13')} Question Q-PP-13, answer in this record: ${GATE_DERIVED_NA}. Must-have.`); // in place only because of the gate
    expect(plan).toContain(`- When raised: ${gap('Q-PP-05')} Question Q-PP-05, answer in this record: Not yet. Must-have.`);
    expect(plan).toContain(`- When raised: ${gap('Q-PP-14')} Question Q-PP-14, answer in this record: Withdrawn. Good practice.`);
    const pp06 = await areaOf('PP-06');
    const screen = (await findingLineStates(ctxFor(fx, 'admin'), p, [{ id: pp06.id, source: 'area', questionId: null, decisionVersionId: null }])).get(pp06.id);
    expect(screen?.map((l) => [l.questionId, l.status])).toEqual([['Q-PP-13', 'in_place'], ['Q-PP-14', 'withdrawn']]);
    const data = (await previewDocument(ctxFor(fx, 'admin'), actor('admin'), { projectId: p, reviewId: ppReview, sealId: seal, documentType: 'data_card', typedFields: {} })).text;
    expect(field(data, 'DC-23')).not.toContain(gap('Q-PP-06'));
  });
});

describe('documents, fix round 1 (rulings T6-R2, T6-R3; reviews sfh M1-M3, task Minor 5)', () => {
  const titles = (text: string) => [...text.matchAll(/^\d+\. (.*)$/gm)].map((m) => m[1]);

  it('T6-R2: an area finding sealed on content without area findings still prints its lines, worded by their raising version\'s content', async () => {
    await useFixtureContent('0.0.1-fixture');
    const seal = (await sealFixture(fx, ppReview, { projectId: p })).id;
    const plan = (await previewDocument(ctxFor(fx, 'admin'), actor('admin'), { projectId: p, reviewId: ppReview, sealId: seal, documentType: 'mitigation_plan', typedFields: {} })).text;
    expect(field(plan, 'MP-03')).toContain(`- When raised: ${gap('Q-PP-05')} Question Q-PP-05, answer in this record: Not yet. Must-have.`);
    expect(field(plan, 'MP-03')).toContain(`- When raised: ${gap('Q-PP-04')} Question Q-PP-04, answer in this record: Done. Good practice.`);
  });

  it('T6-R2: a line no content can word is an integrity error, never a finding printed without it', async () => {
    const area = await areaOf('PP-03');
    await useFixtureContent('0.0.1-fixture');
    const cv01 = (await testDb.frameworkVersion.findFirstOrThrow({ where: { semver: '0.0.1-fixture' } })).id;
    const v = await addDecision(fx, p, { stage: 'pre-processing', questionId: 'Q-PP-06', contentVersionId: cv01, status: 'partly' });
    await testDb.findingLine.create({ data: { id: randomUUID(), orgId: fx.org.id, projectId: p, stage: 'pre-processing', areaFindingId: area.id, questionId: 'Q-PP-06', decisionVersionId: v.id } });
    const seal = (await sealFixture(fx, ppReview, { projectId: p })).id;
    await expect(previewDocument(ctxFor(fx, 'admin'), actor('admin'), { projectId: p, reviewId: ppReview, sealId: seal, documentType: 'mitigation_plan', typedFields: {} }))
      .rejects.toThrow(FindingIntegrityError);
  });

  it('sfh M1, T6-R5: "Risk area:" of a /2 document reads the seal\'s content; an area no listed content names is an integrity error', async () => {
    await addFinding(fx, p, { stage: 'pre-processing', source: 'team', riskArea: 'ZZ-99' });
    const seal = (await sealFixture(fx, ppReview, { projectId: p })).id;
    await expect(previewDocument(ctxFor(fx, 'admin'), actor('admin'), { projectId: p, reviewId: ppReview, sealId: seal, documentType: 'mitigation_plan', typedFields: {} }))
      .rejects.toThrow(FindingIntegrityError);
  });

  it('T6-R5: a team finding whose area the seal\'s content no longer holds is named from the newest content holding it, "(area retired)"; issuing is not blocked', async () => {
    await addFinding(fx, p, { stage: 'pre-processing', source: 'team', riskArea: 'PP-07' });
    const seal = (await sealFixture(fx, ppReview, { projectId: p })).id;
    // The seal's own content (0.0.3-fixture) stops holding PP-07, as a later release that retires the area would leave it; 0.0.2-fixture still does.
    const sealContent = loadContent('0.0.3-fixture').areas as Map<string, unknown>;
    const pp07 = sealContent.get('PP-07');
    sealContent.delete('PP-07');
    try {
      const plan = (await previewDocument(ctxFor(fx, 'admin'), actor('admin'), { projectId: p, reviewId: ppReview, sealId: seal, documentType: 'mitigation_plan', typedFields: {} })).text;
      expect(plan).toContain(`Risk area: ${loadContent('0.0.2-fixture').areas.get('PP-07')?.name} (PP-07) (area retired)`);
      const issued = await issueDocument(ctxFor(fx, 'admin'), actor('admin'), {
        projectId: p, reviewId: ppReview, sealId: seal, documentType: 'mitigation_plan', typedFields: {}, requestId: randomUUID(),
      }, D);
      expect(issued.value.id).toEqual(expect.any(String));
    } finally {
      sealContent.set('PP-07', pp07);
    }
  });

  it('sfh M2: a /2 line whose raising version was changed under the seal reaches the seal check: 422 on sealId and SEAL_CHECK_FAILED', async () => {
    const raised = await testDb.decisionVersion.findFirstOrThrow({ where: { projectId: p, questionId: 'Q-PP-04', versionNumber: 1 } });
    await testDb.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('ALTER TABLE decision_versions DISABLE TRIGGER decision_versions_refuse_row');
      await tx.$executeRaw`UPDATE decision_versions SET "questionId" = 'Q-PP-09' WHERE id = ${raised.id}`;
      await tx.$executeRawUnsafe('ALTER TABLE decision_versions ENABLE ALWAYS TRIGGER decision_versions_refuse_row');
    });
    const { result, lines } = await captureLogs(() => previewDocument(ctxFor(fx, 'admin'), actor('admin'),
      { projectId: p, reviewId: ppReview, sealId: ppSeal, documentType: 'mitigation_plan', typedFields: {} }).then(() => null, (e: unknown) => e));
    expect(result).toBeInstanceOf(ValidationFailed);
    expect(lines.some((l) => l.includes('SEAL_CHECK_FAILED') && l.includes(ppSeal))).toBe(true);
  });

  it('sfh M3, task Minor 5: MP-04 lists the open findings in MP-03\'s order, and places the earlier finding as MP-03 does', async () => {
    const plan = await preview('mitigation_plan');
    const mp03 = field(plan, 'MP-03');
    const findingsPart = mp03.slice(0, mp03.indexOf('\n\n1. ', mp03.indexOf('Status:')) === -1 ? undefined : undefined);
    const order03 = titles(findingsPart).slice(0, 3);
    const mp04 = field(plan, 'MP-04');
    expect(titles(mp04)).toEqual(order03);
    expect(mp04).toContain('(Q-PP-11)\nRisk area: Historical & Societal Bias (PP-03)');
  });

  it('T6-R3, ts M1: the data card lists the earlier finding under its area; no finding of the field\'s areas disappears from it', async () => {
    const dc23 = field(await preview('data_card'), 'DC-23');
    expect(dc23).toContain('(Q-PP-11)');
    for (const t of ['Historical & Societal Bias (PP-03)', 'Population Bias (PP-04)', 'Fixture title']) expect(dc23, t).toContain(t);
  });
});

describe('the working report with area findings (design §7 "Working report")', () => {
  it('task Minor 4: an area\'s tier is over every question under its heading, not its short lines only', async () => {
    await decide('pre-processing', 'Q-PP-13', 'partly');
    await decide('pre-processing', 'Q-PP-14', 'partly');
    await decide('pre-processing', 'Q-PP-13', 'done');   // the must-have line is in place; the good-practice line is short
    const record = await withOrg(ctxFor(fx, 'admin'), (tx) => readDraftRecord(tx, p, actor('admin')), { isolationLevel: 'RepeatableRead' });
    const s = buildWorkingReportSummary(record, loadContent('0.0.3-fixture'));
    expect(s.nextSteps.find((g) => g.areaId === 'PP-06')?.tier).toBe('must-have');
  });

  it('sfh M4: with content that has no gap sentence, a short line shows its question, never the area finding\'s name repeated', async () => {
    await useFixtureContent('0.0.1-fixture');
    const record = await withOrg(ctxFor(fx, 'admin'), (tx) => readDraftRecord(tx, p, actor('admin')), { isolationLevel: 'RepeatableRead' });
    const s = buildWorkingReportSummary(record, loadContent('0.0.1-fixture'));
    const items = s.nextSteps.flatMap((g) => g.items).filter((i) => i.questionId === 'Q-PP-05');
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe(loadContent('0.0.1-fixture').questions.get('Q-PP-05')?.text);
  });

  it('groups by area, must-have first, gap sentences in place of question text, earlier findings under their area', async () => {
    const record = await withOrg(ctxFor(fx, 'admin'), (tx) => readDraftRecord(tx, p, actor('admin')), { isolationLevel: 'RepeatableRead' });
    const s = buildWorkingReportSummary(record, loadContent('0.0.3-fixture'));
    const pre = s.nextSteps.filter((g) => g.items.some((i) => i.stage === 'pre-processing'));
    const pp03 = pre.find((g) => g.areaId === 'PP-03');
    expect(pp03).toBeDefined();
    expect(pp03!.tier).toBe('must-have');
    // The area finding's short line reads as its gap sentence (no question text); the earlier finding is under the same area.
    expect(pp03!.items.map((i) => i.title)).toEqual(expect.arrayContaining([gap('Q-PP-05'), expect.stringContaining(gap('Q-PP-11'))]));
    expect(pp03!.items.find((i) => i.title === gap('Q-PP-05'))!.questionText).toBeNull();
    expect(pp03!.items.map((i) => i.title)).not.toContain(gap('Q-PP-04'));   // in place: not a next step
    // Must-have areas first.
    const tiers = s.nextSteps.filter((g) => g.areaId !== null).map((g) => g.tier);
    expect(tiers.indexOf('good-practice') === -1 || tiers.lastIndexOf('must-have') < tiers.indexOf('good-practice')).toBe(true);
    // The accepted area finding is listed once among the accepted risks, by its area's name.
    expect(s.riskAccepted.filter((a) => a.reason === 'Population checks are out of budget')).toHaveLength(1);
    expect(s.riskAccepted.find((a) => a.reason === 'Population checks are out of budget')!.title).toContain('Population Bias');
  });
});

describe('T9-R3: documents show an area\'s controls only while an open line is a practice some control covers (design §5)', () => {
  // 0.0.3-fixture: Q-PP-02 carries noControlCovers; Q-PP-07 does not; both have primary area PP-01 (C-01, C-02, C-20). The
  // beforeEach closed PP-01's first area finding by decision, so these saves open a second one.
  const pp01 = () => loadContent('0.0.3-fixture').areas.get('PP-01')!;
  const mp04 = async () => {
    const seal = (await sealFixture(fx, ppReview, { projectId: p })).id;
    const plan = (await previewDocument(ctxFor(fx, 'admin'), actor('admin'), { projectId: p, reviewId: ppReview, sealId: seal, documentType: 'mitigation_plan', typedFields: {} })).text;
    return field(plan, 'MP-04');
  };
  const report = async () => {
    const record = await withOrg(ctxFor(fx, 'admin'), (tx) => readDraftRecord(tx, p, actor('admin')), { isolationLevel: 'RepeatableRead' });
    return buildWorkingReportSummary(record, loadContent('0.0.3-fixture'));
  };

  /** A flagged earlier finding: Q-PP-02 saved Not yet under 0.0.1-fixture (a shortfall finding), placed in PP-01 by 0.0.3-fixture. */
  const flaggedEarlier = async () => {
    await switchContent('0.0.1-fixture');
    await decide('pre-processing', 'Q-PP-02', 'not_yet');
    await switchContent('0.0.3-fixture');
  };
  /** MP-04's block for one finding: from its title line to the next blank line. */
  const blockOf = (text: string, title: string) => {
    const at = text.indexOf(title);
    expect(at, title).toBeGreaterThanOrEqual(0);
    const end = text.indexOf('\n\n', at);
    return text.slice(at, end === -1 ? undefined : end);
  };

  it('MP-04 (sealed; the owner, 2 Dec 2026, "Say it in documents too"): an area finding whose open lines are all flagged is listed with the design\'s sentence in place of controls; with an unflagged open line it lists the area\'s controls', async () => {
    await decide('pre-processing', 'Q-PP-02', 'partly');
    const flagged = await mp04();
    expect(flagged).toContain(`Risk area: ${pp01().name} (PP-01)`);
    const own = blockOf(flagged, `Risk area: ${pp01().name} (PP-01)`);
    expect(own).toContain(NO_CONTROL_COVERS);
    expect(own).not.toContain('Controls: ');
    expect(flagged).toContain('Controls: ');   // the other open findings still list theirs
    await decide('pre-processing', 'Q-PP-07', 'partly');
    const shown = await mp04();
    expect(shown).toContain(`Risk area: ${pp01().name} (PP-01)`);
    expect(shown).toContain(`${pp01().controls![0]} `);
    expect(shown).not.toContain(NO_CONTROL_COVERS);
  });

  it('MP-04 (sealed; the owner, 2 Dec 2026, "Treat them the same"): an earlier finding on a flagged question says the design\'s sentence in place of controls', async () => {
    await flaggedEarlier();
    const text = await mp04();
    expect(text).toContain(NO_CONTROL_COVERS);
  });

  it('working report (the owner, 2 Dec 2026, "Once per area"; "Say it in documents too"): an area\'s controls are listed once, on its group; a flagged line\'s item says the design\'s sentence', async () => {
    await decide('pre-processing', 'Q-PP-02', 'partly');
    let group = (await report()).nextSteps.find((g) => g.areaId === 'PP-01');
    expect(group?.controls).toEqual([]);
    expect(group?.items.map((i) => [i.questionId, i.controls.length, i.noControlCovers])).toEqual([['Q-PP-02', 0, true]]);
    await decide('pre-processing', 'Q-PP-07', 'partly');
    group = (await report()).nextSteps.find((g) => g.areaId === 'PP-01');
    expect(group?.controls.map((c) => c.id)).toEqual(pp01().controls);
    expect(group?.items.map((i) => [i.questionId, i.controls.length, i.noControlCovers])).toEqual([['Q-PP-02', 0, true], ['Q-PP-07', 0, false]]);
    // Every area group lists its controls once: no item under an area carries them.
    expect((await report()).nextSteps.filter((g) => g.areaId !== null).flatMap((g) => g.items).every((i) => i.controls.length === 0)).toBe(true);
  });

  it('MP-04: an open area finding with no line is a fault in a sealed /2 record, but in a draft it is one whose questions running content dropped, left out as before', async () => {
    await decide('pre-processing', 'Q-PP-07', 'partly');
    // The beforeEach closed PP-01's first area finding; this save opened a second, the open one.
    const pp01 = (await testDb.finding.findFirstOrThrow({ where: { projectId: p, source: 'area', riskArea: 'PP-01' }, orderBy: { raisedAt: 'desc' } })).id;
    const entry = { fieldId: 'MP-04', label: 'MP-04', section: 'X', sources: [] } as unknown as FieldMapEntry;
    const mapping = { kind: 'mapping' } as FieldSource;
    // As readDraftRecord leaves a draft when running content no longer holds a line's question (lib/data/documents.ts: the cut).
    const withoutLines = (snap: DocumentSnapshot): DocumentSnapshot => {
      const chosen = { ...snap.chosen, lines: snap.chosen.lines.filter((l) => l.areaFindingId !== pp01) };
      return { ...snap, chosen, stages: { ...snap.stages, [snap.reviewStage]: chosen } };
    };
    const record = await withOrg(ctxFor(fx, 'admin'), (tx) => readDraftRecord(tx, p, actor('admin')), { isolationLevel: 'RepeatableRead' });
    const draft = withoutLines(draftSnapshot(record, 'mitigation_plan', 'pre-processing'));
    expect(draft.chosen.manifest.format).toBe('makrai.seal/2');
    const text = (SOURCE_RESOLVERS.mapping(mapping as never, draft, {}, entry, new Map(), { fields: [] }) as { text: string }).text;
    expect(text).not.toContain('(PP-01)');
    // The same record presented as sealed: a /2 seal holds every line of every sealed finding, so none is a fault.
    expect(() => SOURCE_RESOLVERS.mapping(mapping as never, { ...draft, provenance: { kind: 'sealed' } }, {}, entry, new Map(), { fields: [] })).toThrow(FindingIntegrityError);
  });

  it('working report (the owner, 2 Dec 2026): an earlier finding on a flagged question says the design\'s sentence, and alone gives its area no controls', async () => {
    await flaggedEarlier();
    const group = (await report()).nextSteps.find((g) => g.areaId === 'PP-01');
    expect(group?.items.map((i) => [i.questionId, i.noControlCovers])).toEqual([['Q-PP-02', true]]);
    expect(group?.controls).toEqual([]);
  });

  // On 0.0.3-fixture content: the summary the builder makes for an area, drawn as the
  // PDF's page 1, lists the area's controls once, after its items, and links the notebook of each control that has one.
  it('working report PDF: an area\'s controls are drawn once after its items, with a link to each released notebook', async () => {
    await decide('pre-processing', 'Q-PP-04', 'partly');
    await decide('pre-processing', 'Q-PP-05', 'not_yet');
    const summary = await report();
    const group = summary.nextSteps.find((g) => g.areaId === 'PP-03')!;
    expect(group.controls.map((c) => c.id)).toEqual(loadContent('0.0.3-fixture').areas.get('PP-03')!.controls);
    expect(group.items.every((i) => i.controls.length === 0)).toBe(true);
    const withBook = group.controls.filter((c) => c.notebookHref !== null);
    expect(withBook.length, 'PP-03 holds a control with a released notebook').toBeGreaterThan(0);
    const pdf = (await renderWorkingReportPdf([summaryPage({ ...summary, nextSteps: [group] }, { organisationName: 'Org', projectName: 'Project' })], 'Working report')).pdf;
    const printed = pdfPageRuns(pdf).flat().join(' ').replace(/\s+/g, ' ');
    for (const c of group.controls) expect(printed.split(`${c.name} (${c.id})`).length - 1, c.id).toBe(1);
    // The drawn list opens with its own heading, once, before its first control.
    expect(printed.split(FINDINGS_COPY.finding.ways).length - 1).toBe(1);
    expect(printed.indexOf(FINDINGS_COPY.finding.ways)).toBeLessThan(printed.indexOf(`${group.controls[0].name} (${group.controls[0].id})`));
    expect(printed.indexOf(FINDINGS_COPY.finding.ways)).toBeGreaterThan(printed.indexOf(group.items[group.items.length - 1].title.replace(/\s+/g, ' ')));
    const lastItem = group.items[group.items.length - 1].title.replace(/\s+/g, ' ');
    expect(printed.indexOf(`${group.controls[0].name} (${group.controls[0].id})`)).toBeGreaterThan(printed.indexOf(lastItem));
    const annotations = [...pdf.toString('latin1').matchAll(/\/URI \(([^)]*)\)/g)].map((m) => m[1]);
    expect(annotations.sort()).toEqual(withBook.map((c) => new URL(c.notebookHref as string, publicOrigin()).toString()).sort());
  });

  it('working report: an open area finding with no short line left lists no controls', async () => {
    await decide('pre-processing', 'Q-PP-07', 'partly');
    await decide('pre-processing', 'Q-PP-07', 'done');
    const items = (await report()).nextSteps.flatMap((g) => g.items).filter((i) => i.stage === 'pre-processing' && i.title.includes('(PP-01)'));
    expect(items).toHaveLength(1);
    expect(items[0].controls).toEqual([]);
    expect(items[0].noControlCovers).toBe(false);
    expect((await report()).nextSteps.find((g) => g.areaId === 'PP-01')?.controls).toEqual([]);
  });
});
