import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { draftSnapshot, issueDocument, readDocumentSnapshot, readDraftRecord } from '@/lib/data/documents';
import { requestDigest } from '@/lib/data/idempotency';
import { sealStageReview } from '@/lib/data/seals';
import { withOrg } from '@/lib/data/tenant';
import { CONTROLS_AFTER_APPROVAL } from '@/lib/documents/copy';
import { loadFieldMapOf } from '@/lib/documents/fieldMaps';
import { resolveFields } from '@/lib/documents/resolve';
import { goneNow, stageView, type OpenQuestion } from '@/lib/documents/stageView';
import { formatDay } from '@/lib/format/dates';
import { PLATFORM_ZONE } from '@/lib/format/zone';
import type { Stage } from '@/types/record';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { resetDb, testDb } from '../helpers/db';
import { answer, decide, gate, stageIs } from '../helpers/itemSave';
import { HISTORIES, Q } from '../helpers/paperHistories';
import { addEvidence, addFinding, addMitigationVersion, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

const approval = vi.hoisted(() => ({ given: true }));
vi.mock('@/lib/content/suggestions', async (actual) => {
  const own = await actual<typeof import('@/lib/content/suggestions')>();
  return { ...own, controlSuggestionsOn: (c: Parameters<typeof own.controlSuggestionsOn>[0]) => approval.given && own.controlSuggestionsOn(c) };
});

/** The mitigation plan of a stage whose questions stand on the list one by one (FR-DOC-01, FR-DOC-02): what is open first, then what was decided. */
let fx: OrgFixture;
let p: string;
const owner = () => ({ userId: fx.members.owner.userId, role: 'owner' as const });
const today = () => formatDay(new Date(), PLATFORM_ZONE);
type Plan = Record<string, string>;
const textOf = (r: ReturnType<typeof resolveFields>): Plan => Object.fromEntries(r.fields.map((f) => [f.fieldId, f.text ?? '']));
async function draft(stage: Stage) {
  const record = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, owner()), { isolationLevel: 'RepeatableRead' });
  const snap = draftSnapshot(record, 'mitigation_plan', stage);
  const resolved = resolveFields(loadFieldMapOf('mitigation_plan', snap.chosen.manifest.content.semver), snap, {});
  return { snap, view: stageView(snap.chosen)!, resolved, plan: textOf(resolved) };
}
async function seal(stage: Stage) {
  const { id: reviewId } = await addStageReview(fx, p, { stage });
  const b = { requestId: randomUUID(), reviewId };
  const { value } = await sealStageReview(ctxFor(fx, 'owner'), owner(), { ...b, projectId: p }, requestDigest(b));
  return { reviewId, sealId: value.id };
}
async function sealed(s: { reviewId: string; sealId: string }) {
  const snap = await withOrg(ctxFor(fx, 'owner'), (tx) => readDocumentSnapshot(tx, { projectId: p, ...s, documentType: 'mitigation_plan' }), { isolationLevel: 'RepeatableRead' });
  return textOf(resolveFields(loadFieldMapOf('mitigation_plan', snap.chosen.manifest.content.semver), snap, {}));
}
/** The fields that hold a question's block: its sentence with its code. */
const placesOf = (plan: Plan, q: Pick<OpenQuestion, 'sentence' | 'questionId'>): string[] => Object.keys(plan).filter((f) => plan[f].includes(`${q.sentence.replace(/\.$/, '')} (${q.questionId}).`));
const PLACE = { open: 'MP-03', later: 'MP-11', accepted: 'MP-06', exception: 'MP-12', not_examining: 'MP-16' } as const;

beforeEach(async () => { approval.given = true; await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; });

describe('every history has each of its questions and findings in one place', () => {
  it.each(HISTORIES.map((h) => [h.name, h] as const))('%s', async (_name, h) => {
    await h.run(fx, p);
    const { view, plan, resolved } = await draft(h.stage);
    const open = new Set(view.findings.filter((f) => f.state === 'open').map((f) => f.id));
    for (const q of view.questions) {
      // A closed question stands under its finding: with the open ones while the finding is open. One that is not done any more is a question that does not apply.
      const place = PLACE[q.state as keyof typeof PLACE];
      // One that is closed has the words of its question, since the sentence says what was open. Under an open finding, what is not done any more is named too.
      const places = q.over === null ? placesOf(plan, q) : Object.keys(plan).filter((f) => !['MP-07', 'MP-14'].includes(f) && plan[f].split('\n').some((l) => l.replace(/^\d+\. /, '') === `${q.questionId}: ${q.asked?.text}`));
      const closedAt = (x: OpenQuestion): string[] => (!goneNow(x) ? [open.has(x.findingId) ? 'MP-03' : 'MP-05'] : open.has(x.findingId) ? ['MP-03', 'MP-08'] : ['MP-08']);
      const all = q.over === null ? [place] : [...new Set(view.questions.filter((x) => x.over !== null && x.questionId === q.questionId).flatMap(closedAt))].sort();
      expect([q.questionId, q.type, [...places].sort()]).toEqual([q.questionId, q.type, all]);
      if (q.over === null && q.type === 'concern') expect(plan[place]).toContain('The team reported this problem on ');
      if (q.over === null && q.type === 'concern') expect(plan['MP-05']).not.toMatch(new RegExp(`${q.questionId}[^\\n]*\\nSettled`));
    }
    for (const id of view.limits.keys()) expect(plan['MP-13']).toContain(`${id}: `);
    expect('MP-13' in plan).toBe(view.limits.size > 0);
    expect('MP-12' in plan).toBe(view.questions.some((q) => q.state === 'exception'));
    expect('MP-16' in plan).toBe(view.questions.some((q) => q.state === 'not_examining'));
    for (const c of view.toConfirm) expect(plan['MP-15']).toContain(`${c.questionId}: `);
    for (const q of view.unanswered.now) expect(plan['MP-14']).toContain(`${q.id}: ${q.text}`);
    for (const q of [...view.unanswered.later, ...view.unanswered.noMoment]) expect(plan['MP-07']).toContain(`${q.id}: ${q.text}`);
    // Each piece of work that the numbers count stands in one place, and no field sends its reader to itself.
    for (const m of view.findings.flatMap((f) => f.sealed.mitigations)) expect([m.what, Object.values(plan).join('\n').split(m.what as string).length - 1]).toEqual([m.what, 1]);
    for (const [field, text] of Object.entries(plan)) expect(text).not.toContain(`See ${field}.`);
    expect(plan['MP-02']).toContain(`${new Set([...view.questions.filter((q) => q.state === 'open').map((q) => q.questionId), ...view.findings.filter((f) => f.state === 'open').flatMap((f) => f.short)]).size} open question`);
    const [findings, waits] = [open.size, view.questions.filter((q) => q.state === 'later').length + view.unanswered.later.length];
    expect(plan['MP-02'].split('\n')).toEqual(expect.arrayContaining([expect.stringMatching(new RegExp(`^${findings} open finding`)), waits === 1 ? '1 question is not due yet.' : `${waits} questions are not due yet.`, expect.stringMatching(/^Mitigations planned: /)]));
    expect(Object.values(plan).join('\n')).not.toMatch(/undefined|null|\[object|NaN/);
    // Whatever a person typed and the plan prints can be erased from it.
    const erasable = new Set(resolved.sources.map((x) => `${x.sourceTable} ${x.field}`));
    if (view.questions.some((q) => q.decision !== null || q.over?.why === 'by_mistake' || q.over?.why === 'no_longer') || view.limits.size > 0) expect(erasable).toContain('item_decisions texts');
  });

  it('says the same from a seal as from a draft of the same moment, but for the seal itself', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, Q.check, { status: 'done', result: 'concern' });
    await answer(fx, p, Q.rule, { status: 'not_yet' });
    const a = await draft('pre-processing');
    const b = await sealed(await seal('pre-processing'));
    const { 'MP-01': _r, 'MP-09': _n, 'MP-10': _s, ...own } = a.plan;
    expect(b).toMatchObject(own);
    expect(Object.keys(b)).toEqual(Object.keys(a.plan));
  });
});

describe('what is open', () => {
  it('stands under its heading, problems first, with the work and the controls that fit it', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, Q.general, { status: 'partly' });
    await answer(fx, p, Q.rule, { status: 'not_yet' });
    await answer(fx, p, Q.check, { status: 'done', result: 'concern' });
    const finding = (await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, questionId: Q.check } })).areaFindingId;
    await addMitigationVersion(fx, finding, { status: 'planned', owner: 'assessor', dueDate: '2026-01-15', heldBy: 'The hospital', askedOn: '2025-12-01' });
    const { plan } = await draft('pre-processing');
    const lines = plan['MP-03'].split('\n');
    const at = (l: string) => { const i = lines.indexOf(l); if (i < 0) throw new Error(`no line "${l}" in\n${plan['MP-03']}`); return i; };
    expect(at('Problems found')).toBe(0);
    expect(lines[1]).toBe('The team reported each of these after a check, and no later check has cleared it. Where the platform suggests a control for a problem, it is listed with that problem.');
    expect(at('Problems found')).toBeLessThan(at('Not settled yet'));
    expect(at('Not settled yet')).toBeLessThan(at('Not finished'));
    expect(lines[at('1. The check of Q-PP-04 found a problem (Q-PP-04). Good practice.') + 1]).toBe(`The team reported this problem on ${today()}.`);
    expect(at('Depends on: The hospital, asked on 1 Dec 2025')).toBeGreaterThan(at('Due: 15 Jan 2026'));
    expect(at('Status: Planned (overdue)')).toBeLessThan(at('Not settled yet'));
    expect(plan['MP-03']).not.toContain('Not in place');
    expect(plan).not.toHaveProperty('MP-04');
  });

  it('says of planned work in a sealed plan that its due date has passed since', async () => {
    await answer(fx, p, Q.check, { status: 'done', result: 'concern' });
    const finding = (await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, questionId: Q.check } })).areaFindingId;
    await addMitigationVersion(fx, finding, { status: 'planned', owner: 'assessor', dueDate: '2099-01-15' });
    const s = await seal('pre-processing');
    const snap = await withOrg(ctxFor(fx, 'owner'), (tx) => readDocumentSnapshot(tx, { projectId: p, ...s, documentType: 'mitigation_plan' }), { isolationLevel: 'RepeatableRead' });
    const plan = textOf(resolveFields(loadFieldMapOf('mitigation_plan', snap.chosen.manifest.content.semver), { ...snap, today: '2099-01-16' as typeof snap.today }, {}));
    expect(plan['MP-03']).toContain('Status: Planned. The due date has passed since the stage was sealed.');
  });
  it('puts a finding that holds a must-have before one with more questions and none', async () => {
    await stageIs(fx, p, 'testing');
    for (const q of ['Q-PP-10', 'Q-PP-18', 'Q-PP-23']) await answer(fx, p, q, { status: 'not_yet' });
    const text = (await draft('pre-processing')).plan['MP-03'];
    expect(text.indexOf('(Q-PP-23). Must-have.')).toBeGreaterThan(0);
    expect(text.indexOf('(Q-PP-23).')).toBeLessThan(text.indexOf('(Q-PP-10).'));
  });
  it('names under an open finding the question that a decision holds, and prints its decision once, in its own list', async () => {
    await stageIs(fx, p, 'testing');
    for (const q of ['Q-PP-10', 'Q-PP-18']) await answer(fx, p, q, { status: 'not_yet' });
    await decide(fx, p, 'Q-PP-10', 'not_examining');
    const { plan } = await draft('pre-processing');
    expect(plan['MP-03'].split('\n')).toContain('Q-PP-10: not examined for now.');
    expect(plan['MP-16']).toContain('(Q-PP-10).');
  });
  it('suggests controls for a check not made and for what is missing, none for a problem, and none before the mapping is approved', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, Q.check, { status: 'done', result: 'concern' });
    const none = (await draft('pre-processing')).plan['MP-03'];
    expect(none).not.toContain('Controls: ');
    // Its heading says that no control covers it, once for all.
    expect(none).not.toContain('No control covers');
    await answer(fx, p, 'Q-PP-10', { status: 'not_yet' });
    await answer(fx, p, Q.general2, { status: 'partly' });
    const text = (await draft('pre-processing')).plan['MP-03'];
    expect(text.split('Controls: ')).toHaveLength(3);
    expect(text.indexOf('Controls: ')).toBeGreaterThan(text.indexOf('Not examined, or no clear result'));
    expect(text.lastIndexOf('Controls: ')).toBeGreaterThan(text.indexOf('Not finished'));
    // A question that is done, or that a decision holds, needs none.
    expect(text.slice(text.indexOf('Controls: '))).toContain('C-03 ');
    approval.given = false;
    const before = (await draft('pre-processing')).plan['MP-03'];
    expect(before).not.toContain('Controls: ');
    expect(before.split('\n').at(-1)).toBe(CONTROLS_AFTER_APPROVAL);
  });
  it('says plainly that no problem is open, and that some were accepted', async () => {
    expect((await draft('pre-processing')).plan['MP-03']).toBe('No open finding is recorded.');
    await stageIs(fx, p, 'testing');
    await answer(fx, p, Q.check, { status: 'done', result: 'concern' });
    await decide(fx, p, Q.check, 'accepted');
    expect((await draft('pre-processing')).plan['MP-03']).toBe('No open finding is recorded.\n1 problem is accepted as a risk: see MP-06.');
    await answer(fx, p, Q.rule, { status: 'not_yet' });
    expect((await draft('pre-processing')).plan['MP-03'].split('\n').slice(0, 3)).toEqual(['No problem that a check found is open.', '1 problem is accepted as a risk: see MP-06.', '']);
  });
  it('names the work that is done, and that the question was not answered again', async () => {
    const h = HISTORIES.find((x) => x.name === 'a problem, work done and confirmed by nobody')!;
    await h.run(fx, p);
    const { plan } = await draft('pre-processing');
    expect(plan['MP-03']).toContain('Status: Done\nNot confirmed by a second person.\nQ-PP-04: no new check since, so the problem is still open.');
  });
  it('a finding raised by hand from a report names who, how and when, each only where it was given', async () => {
    await addFinding(fx, p, { stage: 'pre-processing', source: 'team', riskArea: 'PP-01' });
    const f = await testDb.finding.findFirstOrThrow({ where: { projectId: p } });
    const { withTriggersDisabled } = await import('../helpers/triggers');
    await withTriggersDisabled('findings', () => testDb.finding.update({ where: { id: f.id }, data: { reportedBy: 'A nurse', reportedHow: 'By phone', reportedOn: new Date('2026-12-03') } }));
    const { plan, resolved } = await draft('pre-processing');
    expect(plan['MP-03']).toContain('Raised by the team\nThe team wrote these down itself.');
    expect(plan['MP-03']).toContain('Reported from outside the team, by A nurse. How it reached the team: By phone. Day it reached the team: 3 Dec 2026.');
    expect(resolved.sources).toEqual(expect.arrayContaining([{ sourceTable: 'findings', sourceId: f.id, field: 'reportedBy' }, { sourceTable: 'findings', sourceId: f.id, field: 'reportedHow' }]));
  });
});

describe('the numbers and the facts beneath them', () => {
  it('counts findings, questions, what should be answered by now, what waits, and the checks with a result', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, Q.check, { status: 'done', result: 'concern' });
    await answer(fx, p, Q.check2, { status: 'done' });
    await answer(fx, p, Q.rule, { status: 'not_yet' });
    await decide(fx, p, Q.rule, 'exception');
    const { plan, view } = await draft('pre-processing');
    const lines = plan['MP-02'].split('\n');
    expect(lines[0]).toBe('1 open finding, 1 open question.');
    expect(lines[1]).toBe(`Besides these, ${view.unanswered.now.length} questions that should be answered by now have no answer.`);
    expect(lines).toContain('2 answers still need a result or a record.');
    expect(lines.find((l) => l.startsWith('Of the '))).toMatch(/^Of the \d+ questions in this stage that ask what a check showed, 1 has a result recorded\.$/);
    expect(lines).toContain('Under an exception or a waiver: 1.');
    expect(plan['MP-02']).not.toMatch(/Accepted as a risk|not to examine/);
    expect(lines).toContain('From version 5.4.0 of the questions on, findings are grouped by kind, so their number cannot be compared with that of an older plan.');
    expect(lines.at(-1)).toMatch(/^Mitigations planned: 0/);
  });
  it('does not say that a system came into use after a seal that was taken in use', async () => {
    await stageIs(fx, p, 'deployed');
    const s = await seal('pre-processing');
    await stageIs(fx, p, 'development');
    await stageIs(fx, p, 'deployed');
    expect((await sealed(s))['MP-01']).not.toContain('came into use');
  });
  it('names the stage of the project, and what changed after the seal', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, Q.check, { status: 'done', result: 'concern' });
    const first = await seal('pre-processing');
    expect((await sealed(first))['MP-01'].split('\n').slice(1)).toEqual(['Development status: Testing, from the project form. The platform did not keep since when.', 'Data collected or received: not stated.']);
    await stageIs(fx, p, 'deployed');
    await stageIs(fx, p, 'development');
    await seal('pre-processing');
    const after = (await sealed(first))['MP-01'].split('\n').slice(3);
    expect(after).toEqual([
      `This document shows the record as it was sealed on ${today()}. Since ${today()} the project form gives the development status "Development".`,
      `On ${today()}, after the seal, the project form said that the system is in use. Decisions that held only until people use the system have ended.`,
      `A newer seal of this stage exists, made on ${today()}.`,
    ]);
  });
});

describe('what was decided, and what is to confirm', () => {
  it('tells the work on a finding once, with the first of its questions that a decision holds', async () => {
    await stageIs(fx, p, 'testing');
    for (const q of ['Q-PP-10', 'Q-PP-18']) { await answer(fx, p, q, { status: 'not_yet' }); await decide(fx, p, q, 'not_examining'); }
    const finding = (await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, questionId: 'Q-PP-10' } })).areaFindingId;
    await addMitigationVersion(fx, finding, { status: 'planned', owner: 'assessor', dueDate: '2099-01-15' });
    const text = (await draft('pre-processing')).plan['MP-16'];
    expect(text.split('Mitigation: ')).toHaveLength(2);
  });
  it('prints a decision beside a question that is not due yet', async () => {
    await HISTORIES.find((x) => x.name === 'an exception for a part of what is not due')!.run(fx, p);
    expect((await draft('pre-processing')).plan['MP-11']).toContain('An exception was recorded, with no last day. The team is not sure that it covers everything.\nGranted by: ');
  });
  it('points from a question that waits, answered or not, to the record that it cannot be found out', async () => {
    await stageIs(fx, p, 'concept');
    for (const q of ['Q-PP-10', 'Q-PP-18']) { if (q === 'Q-PP-10') await answer(fx, p, q, { status: 'not_yet' }); await decide(fx, p, q, 'cannot_establish'); }
    const { plan } = await draft('pre-processing');
    const all = Object.values(plan).join('\n').split('\n');
    for (const q of ['Q-PP-10', 'Q-PP-18']) {
      const at = plan['MP-11'].split('\n').findIndex((l) => l.includes(q));
      const waits = at >= 0 ? plan['MP-11'].split('\n').slice(at, at + 2).join(' ') : all.filter((l) => l.includes(q)).join(' ');
      expect(waits, q).toContain('See MP-13.');
    }
    // The questions without an answer that nobody decided about.
    const others = all.filter((l) => /Q-PP-\d+/.test(l) && !/Q-PP-1[08]\b/.test(l));
    expect(others.length).toBeGreaterThan(10);
    expect(others.filter((l) => l.includes('See MP-13.'))).toEqual([]);
  });
  it('lists an older accepted finding with the accepted risks and nowhere else', async () => {
    await HISTORIES.find((x) => x.name === 'older, accepted with no day')!.run(fx, p);
    const { plan } = await draft('pre-processing');
    expect(plan['MP-06']).toContain('with no last day. The platform did not ask then who is affected if it goes wrong.');
    expect(plan['MP-05']).toBe('None');
  });
  it('a closed question points to where its problem stands, accepted or open', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, Q.check, { status: 'not_yet' });
    await answer(fx, p, Q.check, { status: 'done', result: 'concern' });
    expect((await draft('pre-processing')).plan['MP-05']).toContain(`The team reported a problem on ${today()}. See MP-03.`);
    await decide(fx, p, Q.check, 'accepted');
    expect((await draft('pre-processing')).plan['MP-05']).toContain(`The team reported a problem on ${today()}. See MP-06.`);
    // Cleared, it stands in the same list; not done any more, with what does not apply.
    const { value: [d] } = await decide(fx, p, Q.check, 'no_longer_applies');
    expect(d.kind).toBe('no_longer_applies');
    expect((await draft('pre-processing')).plan['MP-05']).toContain(`The team reported a problem on ${today()}. See MP-08.`);
  });
  it('a finding whose questions were all raised again names the newer one, and says nothing else', async () => {
    await HISTORIES.find((x) => x.name.startsWith('raised again on another finding'))!.run(fx, p);
    expect((await draft('pre-processing')).plan['MP-05']).toMatch(new RegExp(`^1\\. .*\\(PP-02\\)\\nRaised again on ${today()}\\. See ".*\\(PO-01\\)"\\.$`));
  });
  it('names in one line what nobody recorded, and leaves out the fields that would be empty', async () => {
    const { plan } = await draft('pre-processing');
    expect(plan['MP-15']).toBe('No answer is waiting for a result or a record.\nIn this stage nobody recorded an exception or a waiver, a check that the team decided not to make, or something that cannot be found out.');
    expect(plan['MP-06']).toBe('None');
    expect(Object.keys(plan)).not.toEqual(expect.arrayContaining(['MP-12']));
  });
  it('counts a decision that has ended as one that was recorded', async () => {
    await HISTORIES.find((x) => x.name === 'a waiver ended by hand')!.run(fx, p);
    const { plan } = await draft('pre-processing');
    expect(plan['MP-15'].split('\n').at(-1)).toBe('In this stage nobody recorded a check that the team decided not to make, or something that cannot be found out.');
  });
  it('an accepted problem keeps its report, its reason and the work on it', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, Q.check, { status: 'done', result: 'concern' });
    await decide(fx, p, Q.check, 'accepted');
    const finding = (await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, questionId: Q.check } })).areaFindingId;
    await addMitigationVersion(fx, finding, { status: 'done', owner: 'assessor', dueDate: '2026-12-20', evidenceIds: [(await addEvidence(fx, p, { kind: 'file' })).id] });
    const text = (await draft('pre-processing')).plan['MP-06'];
    expect(text).toMatch(/^1\. The check of Q-PP-04 found a problem \(Q-PP-04\)\. Good practice\.\nThe team reported this problem on /);
    expect(text).toContain('Accepted as a risk until 30 Jun 2099.');
    expect(text).toMatch(/\nMitigation: .*, Done\.\nNot confirmed by a second person\./);
  });
});

it('an older finding does not repeat the answer to a question that stands on a newer one', async () => {
  await HISTORIES.find((x) => x.name === 'older, accepted, one question on a newer finding')!.run(fx, p);
  const { plan } = await draft('pre-processing');
  expect(plan['MP-06']).toMatch(/Question Q-PP-04, answer in this record: Moved to a newer finding\./);
  expect(plan['MP-03']).toContain('The check of Q-PP-04 found a problem (Q-PP-04).');
});

it('the whole plan can be issued and stored', async () => {
  await stageIs(fx, p, 'testing');
  await gate(fx, p, 'yes');
  await answer(fx, p, Q.check, { status: 'done', result: 'concern' });
  await decide(fx, p, Q.check, 'accepted');
  await answer(fx, p, Q.duty, { status: 'not_yet', waived: true });
  const s = await seal('pre-processing');
  const b = { requestId: randomUUID(), sealId: s.sealId, documentType: 'mitigation_plan' as const, typedFields: {} };
  const { value } = await issueDocument(ctxFor(fx, 'owner'), owner(), { ...b, projectId: p, reviewId: s.reviewId }, requestDigest({ path: { id: p, reviewId: s.reviewId }, body: b }));
  const text = (await testDb.issuedDocument.findUniqueOrThrow({ where: { id: value.id } })).plainText!;
  expect(text).toContain('Under a waiver, with no last day.');
  expect(text).toContain('Accepted as a risk until 30 Jun 2099.');
  const sources = await testDb.issuedDocumentSource.findMany({ where: { documentId: value.id, sourceTable: 'item_decisions' } });
  expect(sources).toHaveLength(2);
});

describe('an outsider reads it', () => {
  it('a question that is closed in a finding that is still open says so without its old sentence, and tells its decision once', async () => {
    await stageIs(fx, p, 'testing');
    for (const q of ['Q-PP-10', 'Q-PP-16', 'Q-PP-17']) await answer(fx, p, q, { status: 'not_yet' });
    const [finding] = (await draft('pre-processing')).view.findings.filter((f) => f.questions.length >= 2 && f.state === 'open');
    const [settled, gone] = finding.questions;
    await answer(fx, p, settled.questionId, { status: 'done', result: 'none' });
    if (finding.questions.length > 2) await decide(fx, p, gone.questionId, 'no_longer_applies');
    const { plan } = await draft('pre-processing');
    expect(plan['MP-03']).toContain(`${settled.questionId}: ${settled.asked?.text}\nSettled: the team answered "Done" on ${today()}.`);
    expect(plan['MP-03']).not.toContain(settled.sentence);
    expect(plan['MP-03']).toContain(`${gone.questionId}: ${gone.asked?.text}\nNo longer applies. See MP-08.`);
    expect(Object.values(plan).join('\n').split('Reason: The reason.')).toHaveLength(2);
  });
  it('a problem that was cleared says that there was one', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, Q.check, { status: 'done', result: 'concern' });
    await answer(fx, p, Q.check, { status: 'done', result: 'none' });
    expect((await draft('pre-processing')).plan['MP-05']).toContain(`Settled: the team answered "Done" on ${today()}. The team had reported a problem on ${today()}.`);
  });
  it('places a finding by the questions that are still open in it', async () => {
    await stageIs(fx, p, 'testing');
    // Must-have, and settled; the good practice beside it is still open.
    await answer(fx, p, 'Q-PP-05', { status: 'not_yet' });
    await answer(fx, p, Q.check, { status: 'not_yet' });
    await answer(fx, p, 'Q-PP-05', { status: 'done', result: 'none' });
    await answer(fx, p, 'Q-PP-09', { status: 'not_yet' });
    const text = (await draft('pre-processing')).plan['MP-03'];
    expect(text.indexOf('(Q-PP-09). Must-have.')).toBeGreaterThan(-1);
    expect(text.indexOf('(Q-PP-09). Must-have.')).toBeLessThan(text.indexOf(`(${Q.check}). Good practice.`));
  });
  it('an empty draft has its numbers, those of the work included', async () => {
    const { plan } = await draft('pre-processing');
    expect(plan['MP-02']).not.toContain('Not recorded');
    expect(plan['MP-02'].split('\n').at(-1)).toMatch(/^Mitigations planned: 0/);
  });
});
