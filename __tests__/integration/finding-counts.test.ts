import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { SaveDecisionRequest } from '@/types/api';
import type { Identity } from '@/lib/auth/identity';
import { requestDigest } from '@/lib/data/idempotency';
import { saveDecision } from '@/lib/data/decisions';
import { acceptRisk, listFindings, questionFindingLink, reopenFinding } from '@/lib/data/findings';
import { stageFollowUpCounts } from '@/lib/data/followup';
import { stageView } from '@/lib/data/projects';
import { changedSinceSeal, sealPreview } from '@/lib/data/reviews';
import { sealStageReview } from '@/lib/data/seals';
import { withOrg } from '@/lib/data/tenant';
import { loadFindingPage, loadFindingsPage } from '@/lib/findings/pageData';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { loadStagePage } from '@/lib/question/stagePage';
import { loadQuestionOpenWork } from '@/lib/question/openWork';
import { loadQuestionPanel } from '@/lib/question/panel';
import { findingLabel } from '@/components/home/parts';
import { changesSince } from '@/lib/home/queries';
import { loadHome } from '@/lib/home/load';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { addDecision, addFinding, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * Task 5 of the findings release (design §6.6, §6.7, §6.9, §7 S-14): every reader of a finding's kind and every count.
 *
 * 0.0.3-fixture uses area findings: Q-PP-04 (good practice), Q-PP-05 (must-have) and Q-PP-06 (good practice) have primary area
 * PP-03 "Historical & Societal Bias"; Q-PP-01 (must-have) and Q-PP-02 (good practice) PP-01; Q-PP-09 (must-have) PP-02. An earlier
 * finding is made by saving under 0.0.1-fixture and switching to 0.0.3-fixture (PR-1).
 */

const stage = 'pre-processing' as const;
const TODAY = '2026-11-30';
const D = 'd'.repeat(64);
let fx: OrgFixture;
let cv: string;
let project: { id: string };

const actor = (role: OrgRole) => ({ userId: fx.members[role].userId, role });
const identityOf = (role: OrgRole) => ({ userId: fx.members[role].userId } as Identity);

async function decide(questionId: string, status: 'partly' | 'not_yet' | 'done', role: OrgRole = 'assessor') {
  const base = await testDb.decisionVersion.count({ where: { projectId: project.id, questionId } });
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage, questionId, baseVersionNumber: base === 0 ? null : base, status, scopeAnswer: null, optionsInPlace: [],
    reasonCode: status === 'not_yet' ? 'ny_planned_later' : null, reason: `Fixture reason ${randomUUID().slice(0, 8)}`,
    decidedBy: { kind: 'member', userId: fx.members[role].userId }, declaredDate: '2026-11-20', evidenceIds: [],
  };
  return saveDecision(ctxFor(fx, role), actor(role), { ...b, projectId: project.id }, requestDigest({ path: { id: project.id }, body: b }));
}
const accept = (findingId: string) => acceptRisk(ctxFor(fx, 'owner'), actor('owner'), {
  requestId: randomUUID(), mode: 'accept', acceptedBy: { kind: 'outside_role', role: 'ethics_committee' }, reason: 'Out of budget this year',
  lookAgainOn: null, lookAgainNote: null, projectId: project.id, findingId,
}, D);

/** Earlier (shortfall) findings on the questions named, made under 0.0.1-fixture; 0.0.3-fixture is running again afterwards. */
/** The fixture switch, by a name the hooks lint does not read as a React hook (a plain async test helper). */
const switchContent = useFixtureContent;
async function earlier(...questionIds: string[]) {
  await switchContent('0.0.1-fixture');
  for (const q of questionIds) await decide(q, 'partly');
  cv = (await switchContent('0.0.3-fixture')).contentVersionId;
  return Promise.all(questionIds.map((q) => testDb.finding.findFirstOrThrow({ where: { projectId: project.id, questionId: q, source: 'shortfall' } })));
}
const areaFinding = () => testDb.finding.findFirstOrThrow({ where: { projectId: project.id, source: 'area', riskArea: 'PP-03' } });

/** AC 1's project: one PP-03 area finding with three lines, one team finding and earlier findings on Q-PP-01 and Q-PP-09. */
async function acProject() {
  const [e1, e2] = await earlier('Q-PP-01', 'Q-PP-09');
  await decide('Q-PP-04', 'partly');
  await decide('Q-PP-05', 'not_yet');
  await decide('Q-PP-06', 'partly');
  const team = await addFinding(fx, project.id, { stage, source: 'team', riskArea: 'PP-05' });
  return { area: await areaFinding(), team, e1, e2 };
}

beforeEach(async () => {
  await resetDb();
  cv = (await useFixtureContent('0.0.3-fixture')).contentVersionId;
  fx = await buildOrg();
  project = await addProject(fx);
});

describe('counts (design §6.7, AC 1): a finding is an area, team or earlier finding; lines are never counted', () => {
  it('one area finding with three lines, one team finding and two earlier findings count 4 open everywhere', async () => {
    const { area } = await acProject();
    expect(await testDb.findingLine.count({ where: { areaFindingId: area.id } })).toBe(3);
    const ctx = ctxFor(fx, 'viewer');
    expect((await stageFollowUpCounts(ctx, project.id, stage, TODAY)).openFindings).toBe(4);
    expect((await stageView(ctx, project.id, TODAY))[stage]).toMatchObject({ openFindings: 4, openFindingsWithoutMitigation: 4, acceptedRisks: 0 });
    const review = await addStageReview(fx, project.id, { stage });
    expect((await sealPreview(ctxFor(fx, 'reviewer'), actor('reviewer'), review.id)).openFindings).toBe(4);
    expect((await listFindings(ctx, project.id, stage)).filter((f) => f.state === 'open')).toHaveLength(4);
  });

  it('an acceptance of the area finding counts once, as one accepted risk and three open findings', async () => {
    const { area } = await acProject();
    expect((await accept(area.id)).replayed).toBe(false);
    const counts = (await stageView(ctxFor(fx, 'viewer'), project.id, TODAY))[stage];
    expect(counts).toMatchObject({ openFindings: 3, acceptedRisks: 1 });
  });
});

describe('the stage page (review C-1)', () => {
  it('flags a question whose line sits in an open area finding', async () => {
    await decide('Q-PP-04', 'partly');
    await decide('Q-PP-05', 'partly');
    const data = await loadStagePage(ctxFor(fx, 'assessor'), fx.members.assessor.userId, project.id, stage);
    const row = (id: string) => data?.rows.find((r) => r.questionId === id);
    expect(row('Q-PP-04')?.openFindings).toBe(1);
    expect(row('Q-PP-05')?.openFindings).toBe(1);
    expect(row('Q-PP-06')?.openFindings).toBe(0);
  });
});

describe('names: never "Untitled finding" for an area finding (design §6.9)', () => {
  it('listFindings carries the area name and its lines; Home and the question page name it by its area', async () => {
    const { area } = await acProject();
    const view = (await listFindings(ctxFor(fx, 'viewer'), project.id, stage)).find((f) => f.id === area.id);
    expect(view?.area).toEqual({ name: 'Historical & Societal Bias', retired: false, questionIds: ['Q-PP-04', 'Q-PP-05', 'Q-PP-06'] });
    expect(findingLabel(view!)).toBe('Historical & Societal Bias');
    const work = await loadQuestionOpenWork(ctxFor(fx, 'viewer'), { projectId: project.id, stage, questionId: 'Q-PP-05', today: TODAY });
    expect(work.findings).toEqual([{ findingId: area.id, title: 'Historical & Societal Bias', mitigations: [] }]);
  });

  it('S-14 names the area finding by its area and lists its lines with their status and tier', async () => {
    const { area } = await acProject();
    const page = await loadFindingsPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, stage: null, raise: null });
    const items = page.stages.flatMap((s) => [...s.noMitigation, ...s.overdue, ...s.other]);
    expect(items.map((i) => i.title)).not.toContain(FINDINGS_COPY.finding.untitled);
    const item = items.find((i) => i.id === area.id)!;
    expect(item).toMatchObject({ kind: 'area', title: 'Historical & Societal Bias', tier: 'must-have', shortLines: 3, folded: false });
    expect(item.area).toEqual({ id: 'PP-03', name: 'Historical & Societal Bias', retired: false });
    expect(item.lines.map((l) => [l.questionId, l.status, l.answer, l.tier, l.removed])).toEqual([
      ['Q-PP-04', 'short', 'partly', 'good-practice', false],
      ['Q-PP-05', 'short', 'not_yet', 'must-have', false],
      ['Q-PP-06', 'short', 'partly', 'good-practice', false],
    ]);
  });
});

describe('S-14 placement (design §6.4, §6.6, §7)', () => {
  it('an area holding only earlier findings has a heading but no area-level actions; an area finding\'s area has them', async () => {
    const { area, e1 } = await acProject();
    const page = await loadFindingsPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, stage: null, raise: null });
    const heading = (areaId: string) => page.areaHeadings.find((h) => h.stage === stage && h.areaId === areaId);
    expect(heading('PP-01')).toMatchObject({ name: 'Techno-solutionist Bias', tier: 'must-have', areaFindingId: null, areaActions: false, findingIds: [e1.id] });
    expect(heading('PP-03')).toMatchObject({ areaFindingId: area.id, areaActions: true, findingIds: [area.id] });
    expect(heading('PP-03')?.controls.map((c) => c.id)).toEqual(['C-03', 'C-04', 'C-06']);
    const items = page.stages.flatMap((s) => [...s.noMitigation, ...s.overdue, ...s.other]);
    expect(items.find((i) => i.id === e1.id)).toMatchObject({ kind: 'earlier', area: { id: 'PP-01', name: 'Techno-solutionist Bias', retired: false }, folded: false });
    // Team findings sit under no area heading (they close the stage's list).
    expect(page.areaHeadings.flatMap((h) => h.findingIds)).toHaveLength(3);
  });

  it('a closed earlier finding is marked folded under its area', async () => {
    const [e] = await earlier('Q-PP-02');
    await accept(e.id);
    const page = await loadFindingsPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, stage: null, raise: null });
    expect(page.closed.find((i) => i.id === e.id)).toMatchObject({ kind: 'earlier', folded: true, area: { id: 'PP-01' } });
  });

  it('an area finding whose lines are all in place is offered under "Decision now done: close it" with its line set', async () => {
    await decide('Q-PP-04', 'partly');
    await addDecision(fx, project.id, { stage, questionId: 'Q-PP-04', contentVersionId: cv, status: 'done' });
    const area = await areaFinding();
    const page = await loadFindingsPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, stage: null, raise: null });
    const current = await testDb.decisionVersion.findFirstOrThrow({ where: { projectId: project.id, questionId: 'Q-PP-04' }, orderBy: { versionNumber: 'desc' } });
    expect(page.decisionDone.find((i) => i.id === area.id)).toMatchObject({
      kind: 'area', closeReason: 'area_in_place', closeLines: [{ questionId: 'Q-PP-04', decisionVersionId: current.id }], shortLines: 0,
    });
    const s15 = await loadFindingPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, findingId: area.id });
    expect(s15).toMatchObject({ title: 'Historical & Societal Bias', kind: 'area', closeArea: { lines: [{ questionId: 'Q-PP-04', decisionVersionId: current.id }] } });
  });

  it('S-15 of an area finding carries its lines, tier, area name and the earlier findings placed in its area', async () => {
    const [e] = await earlier('Q-PP-11');
    await decide('Q-PP-05', 'not_yet');
    const area = await areaFinding();
    const s15 = await loadFindingPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, findingId: area.id });
    expect(s15).toMatchObject({ kind: 'area', tier: 'must-have', riskAreaName: 'Historical & Societal Bias', closeArea: null, closeBlocked: false });
    expect(s15.lines.map((l) => [l.questionId, l.status, l.answer])).toEqual([['Q-PP-05', 'short', 'not_yet']]);
    expect(s15.areaEarlier).toEqual([{ findingId: e.id, title: expect.any(String), state: 'open', gapSentence: 'Fixture gap for Q-PP-11: the team has not recorded this practice.' }]);
  });

  it('under content without area findings, S-14 keeps oldest raised first and team findings in place', async () => {
    await switchContent('0.0.1-fixture');
    const team = await addFinding(fx, project.id, { stage, source: 'team' });
    await decide('Q-PP-01', 'partly');
    const shortfall = await testDb.finding.findFirstOrThrow({ where: { projectId: project.id, source: 'shortfall' } });
    const page = await loadFindingsPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, stage: null, raise: null });
    expect(page.stages[0].noMitigation.map((i) => i.id)).toEqual([team.id, shortfall.id]);
    expect(page.areaHeadings).toEqual([]);
    // No live lines are read under earlier content (review Minor 2): the earlier finding counts no short line.
    expect(page.stages[0].noMitigation.find((i) => i.id === shortfall.id)?.shortLines).toBe(0);
  });
});

describe('the review page names a changed area finding by its area (design §6.9)', () => {
  it('reviewFindingLabel gives the area name', async () => {
    const { reviewFindingLabel } = await import('@/lib/findings/labels');
    await decide('Q-PP-04', 'partly');
    const view = (await listFindings(ctxFor(fx, 'viewer'), project.id, stage)).find((f) => f.source === 'area')!;
    expect(reviewFindingLabel(view, new Map(), 'a finding')).toBe('Historical & Societal Bias');
  });
});

describe('the question page link and the form\'s consequence data (design §7 "Question page", §6.9)', () => {
  it('links to the open area finding holding the question\'s line, with the area name', async () => {
    await decide('Q-PP-04', 'partly');
    const area = await areaFinding();
    expect(await withOrg(ctxFor(fx, 'viewer'), (tx) => questionFindingLink(tx, project.id, 'Q-PP-04'))).toEqual({ kind: 'area', findingId: area.id, areaId: 'PP-03' });
    const panel = await loadQuestionPanel(ctxFor(fx, 'assessor'), identityOf('assessor'), { projectId: project.id, stage, questionId: 'Q-PP-04' });
    expect(panel.openFinding).toEqual({ findingId: area.id });
    expect(panel.consequence).toEqual({ kind: 'area', areaName: 'Historical & Societal Bias' });
  });

  it('links to the open earlier finding when the question has no line', async () => {
    const [e] = await earlier('Q-PP-01');
    expect(await withOrg(ctxFor(fx, 'viewer'), (tx) => questionFindingLink(tx, project.id, 'Q-PP-01'))).toEqual({ kind: 'earlier', findingId: e.id, areaId: 'PP-01' });
    const panel = await loadQuestionPanel(ctxFor(fx, 'assessor'), identityOf('assessor'), { projectId: project.id, stage, questionId: 'Q-PP-01' });
    expect(panel.consequence).toEqual({ kind: 'earlier' });
  });

  it('with no open finding, the consequence names the question\'s primary area, and there is no link', async () => {
    expect(await withOrg(ctxFor(fx, 'viewer'), (tx) => questionFindingLink(tx, project.id, 'Q-PP-05'))).toBeNull();
    const panel = await loadQuestionPanel(ctxFor(fx, 'assessor'), identityOf('assessor'), { projectId: project.id, stage, questionId: 'Q-PP-05' });
    expect(panel.openFinding).toBeNull();
    expect(panel.consequence).toEqual({ kind: 'none', areaName: 'Historical & Societal Bias' });
  });
});

describe('changed since the seal (design §6.9)', () => {
  it('a new line on an area finding the seal holds lists the area finding as changed', async () => {
    await decide('Q-PP-04', 'partly');
    const area = await areaFinding();
    const review = await addStageReview(fx, project.id, { stage });
    await sealStageReview(ctxFor(fx, 'reviewer'), actor('reviewer'), { requestId: randomUUID(), projectId: project.id, reviewId: review.id }, D);
    await decide('Q-PP-05', 'partly');
    const changed = await changedSinceSeal(ctxFor(fx, 'viewer'), review.id);
    expect(changed?.changedQuestions).toContain('Q-PP-05');
    expect(changed?.changedFindings).toContain(area.id);
  });

  it('an area event after the seal (an acceptance) lists the area finding as changed', async () => {
    await decide('Q-PP-04', 'partly');
    const area = await areaFinding();
    const review = await addStageReview(fx, project.id, { stage });
    await sealStageReview(ctxFor(fx, 'reviewer'), actor('reviewer'), { requestId: randomUUID(), projectId: project.id, reviewId: review.id }, D);
    await accept(area.id);
    expect((await changedSinceSeal(ctxFor(fx, 'viewer'), review.id))?.changedFindings).toEqual([area.id]);
    await reopenFinding(ctxFor(fx, 'owner'), actor('owner'), { requestId: randomUUID(), reason: 'Closed too early', eventCode: null, projectId: project.id, findingId: area.id }, D);
    expect((await changedSinceSeal(ctxFor(fx, 'viewer'), review.id))?.changedFindings).toEqual([area.id]);
  });
});

describe('Home (rulings T5-R1, T5-R2)', () => {
  it('changes since: every line of an area finding is an added_to_finding change, by the person who entered its decision version', async () => {
    const since = new Date(Date.now() - 60_000);
    await decide('Q-PP-04', 'partly', 'assessor');
    await decide('Q-PP-05', 'not_yet', 'owner');
    await decide('Q-PP-06', 'partly', 'owner');
    const { groups } = await changesSince(ctxFor(fx, 'viewer'), { since, excludeUserId: null, limitGroups: 10 });
    const of = (kind: string) => groups.filter((g) => g.kind === kind).map((g) => [g.who.userId, g.count]);
    // No person raises an area finding (T5-R2): its first line is a question added to it, by its saver; never "raised a finding".
    expect(of('finding')).toEqual([]);
    // Two lines on one area finding by one person count one finding added to.
    expect(of('added_to_finding').sort()).toEqual([[fx.members.assessor.userId, 1], [fx.members.owner.userId, 1]].sort());
  });

  it('an area finding is not listed under "Findings you raised", but stays in the project\'s findings and counts', async () => {
    const v = await addDecision(fx, project.id, { stage, questionId: 'Q-PP-04', contentVersionId: cv, status: 'partly', by: 'reviewer' });
    // An area finding whose first line's saver is the reviewer, written directly (a reviewer cannot save decisions).
    const area = await testDb.finding.create({ data: {
      orgId: fx.org.id, projectId: project.id, stage, source: 'area', riskArea: 'PP-03', questionId: null, decisionVersionId: null, title: null,
      description: null, raisedById: fx.members.reviewer.userId, requestId: randomUUID(), requestDigest: D,
    } });
    await testDb.findingLine.create({ data: { orgId: fx.org.id, projectId: project.id, stage, areaFindingId: area.id, questionId: 'Q-PP-04', decisionVersionId: v.id } });
    const team = await addFinding(fx, project.id, { stage, source: 'team', by: 'reviewer' });
    const data = await loadHome(ctxFor(fx, 'reviewer'), { userId: fx.members.reviewer.userId, name: fx.members.reviewer.name },
      { orgSlug: fx.org.slug, welcome: false, today: TODAY, now: new Date() });
    if (data.variant !== 'reviewer') throw new Error(`expected reviewer, got ${data.variant}`);
    expect(data.raisedByMe.map((f) => f.id)).toEqual([team.id]);
    expect((await stageFollowUpCounts(ctxFor(fx, 'viewer'), project.id, stage, TODAY)).openFindings).toBe(2);
  });
});

describe('Task 5 review fixes (S-14, S-15)', () => {
  it('S-15 of a healthy area finding loads although another area finding of its stage is broken (sfh M1)', async () => {
    await decide('Q-PP-04', 'partly');
    const healthy = await areaFinding();
    await testDb.finding.create({ data: {
      orgId: fx.org.id, projectId: project.id, stage, source: 'area', riskArea: 'PP-01', questionId: null, decisionVersionId: null, title: null,
      description: null, raisedById: fx.members.assessor.userId, requestId: randomUUID(), requestDigest: D,
    } });
    const s15 = await loadFindingPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, findingId: healthy.id });
    expect(s15.title).toBe('Historical & Societal Bias');
  });

  it('area headings put must-have areas first, then good practice, then area order (review Minor 3)', async () => {
    await earlier('Q-PP-02');
    await decide('Q-PP-05', 'partly');
    const page = await loadFindingsPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, stage: null, raise: null });
    expect(page.areaHeadings.map((h) => [h.areaId, h.tier])).toEqual([['PP-03', 'must-have'], ['PP-01', 'good-practice']]);
  });

  it('an earlier finding on the look-again list is not folded (review Minor 9)', async () => {
    const [e] = await earlier('Q-PP-02');
    const today = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
    expect((await acceptRisk(ctxFor(fx, 'owner'), actor('owner'), {
      requestId: randomUUID(), mode: 'accept', acceptedBy: { kind: 'outside_role', role: 'ethics_committee' }, reason: 'Out of budget this year',
      lookAgainOn: today, lookAgainNote: 'Check next quarter', projectId: project.id, findingId: e.id,
    }, D)).replayed).toBe(false);
    const page = await loadFindingsPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, stage: null, raise: null });
    expect(page.lookAgain.find((i) => i.id === e.id)).toMatchObject({ kind: 'earlier', folded: false });
  });
});
