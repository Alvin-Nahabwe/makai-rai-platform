import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readDraftRecord, type DraftRecord } from '@/lib/data/documents';
import { withOrg } from '@/lib/data/tenant';
import { runningContent } from '@/lib/content/loader';
import { summaryPage } from '@/lib/documents/render/summaryPage';
import { stageView, type StageView } from '@/lib/documents/stageView';
import { buildWorkingReportSummary, groupKey, type WorkingReportPageOne } from '@/lib/documents/workingReport';
import { formatDay } from '@/lib/format/dates';
import { PLATFORM_ZONE } from '@/lib/format/zone';
import { stagesThatApply } from '@/lib/project/applicability';
import { endItems } from '@/lib/question/stageEnd';
import { STAGES, type Stage } from '@/types/record';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { resetDb, testDb } from '../helpers/db';
import { firstUseProblems } from '../helpers/firstUseHtml';
import { answer, BOXES, decide, decideOnFinding, gate, stageIs } from '../helpers/itemSave';
import { decode } from '../helpers/markup';
import { HISTORIES } from '../helpers/paperHistories';
import { addFinding, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

vi.mock('next/navigation', async (original) => ({ ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/x' }));
const { Summary } = await import('@/components/report/WorkingReportView');
const { StageEnd } = await import('@/components/question/StageEnd');
const approval = vi.hoisted(() => ({ given: true }));
vi.mock('@/lib/content/suggestions', async (actual) => {
  const own = await actual<typeof import('@/lib/content/suggestions')>();
  return { ...own, controlSuggestionsOn: (c: Parameters<typeof own.controlSuggestionsOn>[0]) => approval.given && own.controlSuggestionsOn(c) };
});

/** Page 1 of the working report where questions stand on the list one by one (FR-DOC-09): what is open first, then what was decided. */
let fx: OrgFixture;
let p: string;
const today = () => formatDay(new Date(), PLATFORM_ZONE);
const plain = (html: string): string => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
const htmlOf = (summary: WorkingReportPageOne): string => renderToStaticMarkup(<Summary summary={summary} base="/orgs/o/projects/p" headingId="h" />);
const paperOf = (summary: WorkingReportPageOne): string => summaryPage(summary, { organisationName: 'O', projectName: 'P' }).plainText;
const endOf = (summary: WorkingReportPageOne, stage: Stage): string => renderToStaticMarkup(
  <StageEnd orgSlug="o" projectId="p" projectName="P" stage={stage} takenAt={summary.takenAt} rows={[]} marks={{}} summary={summary} applies={stagesThatApply(runningContent(), null)} canWrite hasQuestion={() => true} sealStep={{ kind: 'hidden' }} />);
async function report(change: (r: DraftRecord) => void = () => undefined) {
  const record = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, { userId: fx.members.owner.userId, role: 'owner' }), { isolationLevel: 'RepeatableRead' });
  change(record);
  const summary = buildWorkingReportSummary(record, runningContent());
  return { record, summary, views: STAGES.map((st) => stageView(record.stages[st]) as StageView), html: htmlOf(summary), paper: paperOf(summary) };
}
const decidedIds = (s: WorkingReportPageOne, key: string): string[] => (s.decided ?? []).filter((d) => d.key === key).flatMap((d) => d.rows.map((r) => r.id));
/** The terms that a page uses before it defines them, less those that it so uses with none of its lists of open and decided questions. */
const undefinedTerms = (s: WorkingReportPageOne, draw: (x: WorkingReportPageOne) => string): unknown[] => {
  const known = new Set(firstUseProblems(draw({ ...s, nextSteps: [], decided: [], toConfirm: [], notDue: 0, mustHaves: [] })).map((x) => x.id));
  return firstUseProblems(draw(s)).filter((x) => !known.has(x.id) || x.id.startsWith('stage-'));
};
const itemOf = (s: WorkingReportPageOne, questionId: string) => s.nextSteps.flatMap((g) => g.items).filter((i) => i.questionId === questionId);

beforeEach(async () => { approval.given = true; await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; });

describe('every history has each of its questions, findings and decisions in one place of page 1', () => {
  it.each(HISTORIES.map((h) => [h.name, h] as const))('%s', async (_name, h) => {
    await h.run(fx, p);
    const { summary: s, views, html, paper } = await report();
    const questions = views.flatMap((v) => v.questions);
    const of = (state: string) => questions.filter((q) => q.state === state).map((q) => q.id).sort();
    const findings = views.flatMap((v) => v.findings).filter((f) => f.source !== 'item');
    const older = findings.filter((f) => f.state === 'open');
    const listed = s.nextSteps.flatMap((g) => g.items);
    expect(listed.filter((i) => !older.some((f) => f.id === i.findingId)).map((i) => i.itemId).sort()).toEqual(of('open'));
    expect([...new Set(listed.map((i) => i.findingId).filter((id) => older.some((f) => f.id === id)))].sort()).toEqual(older.map((f) => f.id).sort());
    expect(decidedIds(s, 'accepted').sort()).toEqual([...of('accepted'), ...findings.filter((f) => f.state === 'accepted' || f.state === 'closed_accepted_risk').map((f) => f.id)].sort());
    expect(decidedIds(s, 'exception').sort()).toEqual(of('exception'));
    expect(decidedIds(s, 'not_examining').sort()).toEqual(of('not_examining'));
    expect(decidedIds(s, 'limits').sort()).toEqual(views.flatMap((v) => [...v.limits.keys()]).sort());
    expect(s.notDue).toBe(of('later').length + views.reduce((n, v) => n + v.unanswered.later.length, 0));
    expect(s.toConfirm).toEqual(views.flatMap((v, i) => v.toConfirm.map((c) => ({ ...c, stage: STAGES[i] }))));
    expect(s.riskAccepted).toEqual([]);

    // A question is recorded as done only where nothing about it is open or rests on a decision, and has one line among those that do not apply.
    const held = new Set([...questions.filter((q) => q.over === null).map((q) => q.questionId), ...views.flatMap((v) => [...v.limits.keys()])]);
    expect(s.inPlace.filter((q) => held.has(q.questionId))).toEqual([]);
    // What is not done any more stands there, unless the team answered the question again since.
    for (const q of questions.filter((x) => x.over?.why === 'no_longer')) {
      const again = q.latest.at > (q.over as { decision: { receivedAt: string } }).decision.receivedAt;
      expect([s.doesNotApply, s.inPlace].map((rows) => rows.filter((d) => d.questionId === q.questionId).length)).toEqual(again ? [0, 1] : [1, 0]);
    }
    // A question on the list is not also one that nobody answered.
    const onList = new Set(questions.filter((q) => q.over === null).map((q) => q.questionId));
    expect(s.mustHaves.flatMap((m) => [...m.questions, ...(m.others ?? [])]).filter((q) => onList.has(q.questionId))).toEqual([]);

    // The screen and the paper say all of it, in the same order.
    const lines = [...s.nextSteps.flatMap((g) => g.items.flatMap((i) => [i.title, ...(i.facts ?? [])])), ...(s.decided ?? []).flatMap((d) => [d.heading, ...d.rows.flatMap((r) => [r.title, ...r.facts])])];
    const [screen, page] = [plain(html), paper.replace(/\s+/g, ' ')];
    for (const text of [screen, page]) {
      let at = 0;
      for (const l of lines) { const next = text.indexOf(l.replace(/\s+/g, ' '), at); expect(next, l).toBeGreaterThanOrEqual(at); at = next; }
      for (const c of s.toConfirm ?? []) expect(text).toContain(c.text);
      expect(text).not.toMatch(/undefined|\bnull\b|\[object|NaN/);
    }
    expect(new Set(s.nextSteps.map(groupKey)).size).toBe(s.nextSteps.length);
    expect(undefinedTerms(s, htmlOf)).toEqual([]);
    const ids = [...html.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    for (const st of STAGES) {
      const end = endOf(s, st);
      expect(undefinedTerms(s, (x) => endOf(x, st))).toEqual([]);
      for (const i of endItems(s, st).groups.flatMap((g) => g.items)) expect(plain(end)).toContain(i.title.replace(/\s+/g, ' '));
    }
  });
});

describe('what is open', () => {
  it('stands under what is the matter, in the order of the findings page, problems first', async () => {
    await stageIs(fx, p, 'deployed');
    await gate(fx, p, 'yes');
    for (const [q, a] of [['Q-PP-15', { status: 'not_yet' }], ['Q-PP-11', { status: 'not_yet' }], ['Q-IP-21', { status: 'not_yet' }], ['Q-PP-21', { status: 'not_yet' }], ['Q-IP-14', { status: 'done', result: 'concern' }], ['Q-PP-05', { status: 'done', result: 'concern' }]] as const) await answer(fx, p, q, a);
    await addFinding(fx, p, { stage: 'pre-processing', source: 'team', riskArea: 'PP-03' });
    const { summary: s, paper, html } = await report();
    expect(s.nextSteps.map((g) => [g.section, g.items.map((i) => i.questionId)])).toEqual([
      ['concern', ['Q-PP-05', 'Q-IP-14']], ['required', ['Q-PP-21']], ['not_in_place', ['Q-IP-21']], ['unknown', ['Q-PP-11']], ['general', ['Q-PP-15']], ['team', [null]],
    ]);
    const heads = ['Problems found', 'Not settled yet', 'Not in place', 'Not examined, or no clear result', 'Not finished', 'Raised by the team'];
    for (const text of [plain(html), paper]) {
      const at = heads.map((h) => text.indexOf(h));
      expect(at.every((x, i) => x > (i === 0 ? -1 : at[i - 1]))).toBe(true);
      expect(text).toContain('The team reported each of these after a check, and no later check has cleared it.');
    }
    expect([...html.matchAll(/<h([3-6])/g)].map((m) => Number(m[1])).every((n, i, all) => i === 0 || n <= all[i - 1] + 1)).toBe(true);
  });

  it('a problem says when it was reported, what the check showed and what became of it, and leaves the other boxes to the plan', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
    await answer(fx, p, 'Q-PP-04', { status: 'not_yet' });
    const [item] = itemOf((await report()).summary, 'Q-PP-04');
    expect(item).toMatchObject({ title: 'The check of Q-PP-04 found a problem (Q-PP-04). Good practice.', stage: 'pre-processing', controls: [], noControlCovers: false });
    expect(item.facts).toEqual([`The team reported this problem on ${today()}.`, 'What the comparison showed: The team saw a difference that concerns it.', 'Not checked again since.', `Answer: "Not yet", on ${today()}.`]);
  });

  it('a decision that ended, or that covers a part, is told with the question', async () => {
    await stageIs(fx, p, 'testing');
    await gate(fx, p, 'yes');
    await answer(fx, p, 'Q-PP-21', { status: 'not_yet' }, { extra: { exception: { ...BOXES, covers: 'part', lastDay: null, noLastDay: true } } });
    await answer(fx, p, 'Q-PP-12', { status: 'not_yet' });
    await stageIs(fx, p, 'development');
    await decide(fx, p, 'Q-PP-12', 'not_examining');
    await stageIs(fx, p, 'deployed');
    const { summary: s } = await report();
    expect(itemOf(s, 'Q-PP-21')[0].facts).toContain('An exception covers a part of this, with no last day. The rest is open.');
    expect(itemOf(s, 'Q-PP-12')[0].facts).toContain(`The team decided on ${today()} not to examine it. That ended on ${today()}, when the project form said that the system is in use.`);
  });

  it('questions of one kind and one risk area in two stages stand in one group, each with its stage, and the controls that fit stand once', async () => {
    await stageIs(fx, p, 'deployed');
    await answer(fx, p, 'Q-PP-15', { status: 'partly' });
    await answer(fx, p, 'Q-PO-04', { status: 'partly' });
    const { summary: s, html } = await report((r) => { for (const sf of r.stages['post-processing'].findings) sf.finding.riskArea = 'PP-02'; });
    expect(s.nextSteps.map((g) => [g.section, g.areaId, g.items.map((i) => [i.questionId, i.stage])])).toEqual([['general', 'PP-02', [['Q-PP-15', 'pre-processing'], ['Q-PO-04', 'post-processing']]]]);
    expect(s.nextSteps[0].controls.map((c) => c.id)).toEqual(['C-03', 'C-04', 'C-05']);
    expect(html.match(/data-control/g)).toHaveLength(3);
    expect(html).toContain('Post-processing');
  });

  it('a control is suggested for a check that was not made and none for a problem, and nothing says that none covers it', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
    await answer(fx, p, 'Q-PP-11', { status: 'not_yet' });
    const { summary: s, html, paper } = await report();
    const controls = (section: string) => s.nextSteps.filter((g) => g.section === section).flatMap((g) => [...g.controls, ...g.items.flatMap((i) => i.controls)]).map((x) => x.id);
    expect(controls('concern')).toEqual([]);
    expect(controls('unknown')).toEqual(['C-03', 'C-04', 'C-06']);
    for (const text of [plain(html), paper]) expect(text).not.toContain('No control covers this practice yet.');
  });

  it('says that controls follow once they are approved only where one could be suggested', async () => {
    approval.given = false;
    await stageIs(fx, p, 'testing');
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
    const first = await report();
    for (const text of [first.paper, plain(first.html)]) expect(text).not.toContain('once experts approve');
    await answer(fx, p, 'Q-PP-15', { status: 'partly' });
    const next = await report();
    for (const text of [next.paper, plain(next.html)]) expect(text).toContain('once experts approve');
    expect(undefinedTerms(next.summary, htmlOf)).toEqual([]);
  });
});

it('what is open stands above the questions that nobody answered, on page 1 and at the end of a stage, and the count of those not due after both', async () => {
  await stageIs(fx, p, 'development');
  await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
  const { summary: s, html, paper } = await report();
  expect(s.notDue).toBeGreaterThan(0);
  const end = plain(endOf(s, 'pre-processing'));
  for (const text of [plain(html), paper, end]) {
    const [open, due, later] = [text.indexOf('Problems found'), text.indexOf('should be answered by now'), text.indexOf('not due yet')];
    expect(open).toBeGreaterThan(-1);
    expect(due).toBeGreaterThan(open);
    if (text !== end) expect(later).toBeGreaterThan(due);
  }
  expect(paper.indexOf('not due yet')).toBeLessThan(paper.indexOf('Recorded as done'));
});

it('an acceptance of a whole finding that ended is told once, with the first line of the finding', async () => {
  const run = (name: string) => HISTORIES.find((h) => h.name === name)!.run(fx, p);
  await run('raised by the team, accepted past its last day');
  const facts = async () => (await report()).summary.nextSteps.flatMap((g) => g.items.map((i) => i.facts ?? []));
  expect(await facts()).toEqual([[expect.stringMatching(/^It was accepted as a risk on .* That ended after .*, its last day\.$/)]]);
  p = (await addProject(fx)).id;
  await run('older, accepted and opened again');
  const lines = (await facts()).flat().filter((l) => l.startsWith('This acceptance no longer holds. The finding was opened again on'));
  expect(lines).toHaveLength(1);
});

describe('what was decided', () => {
  it('has the question, the last day and the reason', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, 'Q-PP-05', { status: 'done', result: 'concern' });
    await decide(fx, p, 'Q-PP-05', 'accepted');
    const { summary: s } = await report();
    expect(s.nextSteps).toEqual([]);
    expect(s.decided).toEqual([{ key: 'accepted', heading: 'Accepted as a risk', rows: [{
      id: expect.any(String), stage: 'pre-processing', title: 'The check of Q-PP-05 found a problem (Q-PP-05). Must-have.',
      facts: [`The team reported this problem on ${today()}.`, 'What the comparison showed: The team saw a difference that concerns it.', 'Accepted as a risk until 30 Jun 2099.', 'Reason: The reason.'],
    }] }]);
  });

  it('a whole finding that was accepted stands there under its own name, and is not dropped', async () => {
    await stageIs(fx, p, 'testing');
    const f = await addFinding(fx, p, { stage: 'pre-processing', source: 'team', riskArea: 'PP-03' });
    await decideOnFinding(fx, p, f.id, {});
    const { summary: s } = await report();
    const { title } = await testDb.finding.findUniqueOrThrow({ where: { id: f.id } });
    expect(s.decided?.[0]).toMatchObject({ key: 'accepted', rows: [{ id: f.id, title }] });
    expect(s.decided?.[0].rows[0].facts).toEqual(expect.arrayContaining(['Accepted as a risk until 30 Jun 2099.', 'Reason: The reason.']));
  });
});

it('"Recorded as done" marks an answer that the record does not back yet', async () => {
  await stageIs(fx, p, 'testing');
  await answer(fx, p, 'Q-PP-21', { status: 'done' });
  const { summary: s, html, paper } = await report();
  expect(s.inPlace).toMatchObject([{ questionId: 'Q-PP-21', toConfirm: 'No record is linked.' }]);
  for (const text of [plain(html), paper]) expect(text).toContain('To confirm: No record is linked.');
});

it('"Recorded as done" says once that a check has no result', async () => {
  await stageIs(fx, p, 'concept');
  await answer(fx, p, 'Q-IP-13', { status: 'done' });
  const { summary: s } = await report();
  expect(s.inPlace).toMatchObject([{ questionId: 'Q-IP-13', toConfirm: 'No result is recorded.' }]);
  expect(s.inPlace[0]).not.toHaveProperty('result');
});

it('"Doesn\'t apply" says so when the question it lists is worded otherwise today', async () => {
  await stageIs(fx, p, 'testing');
  await answer(fx, p, 'Q-PP-15', { status: 'partly' });
  await decide(fx, p, 'Q-PP-15', 'no_longer_applies');
  const { record } = await report();
  const running = runningContent();
  const q = running.questions.get('Q-PP-15')!;
  const reworded = { ...running, questions: new Map([...running.questions, ['Q-PP-15', { ...q, text: 'Today it is asked like this?' }]]) };
  const s = buildWorkingReportSummary(record, reworded);
  expect(s.doesNotApply).toMatchObject([{ questionId: 'Q-PP-15', questionText: q.text, questionWhenAnswered: true }]);
});

it('"Doesn\'t apply" lists what the team stopped doing, with its reason', async () => {
  await stageIs(fx, p, 'testing');
  await answer(fx, p, 'Q-PP-15', { status: 'partly' });
  await decide(fx, p, 'Q-PP-15', 'no_longer_applies');
  const { summary: s, html, paper } = await report();
  expect(s.doesNotApply).toMatchObject([{ questionId: 'Q-PP-15', questionText: runningContent().questions.get('Q-PP-15')?.text, questionWhenAnswered: false, answer: null }]);
  for (const text of [plain(html), paper]) { expect(text).toContain('The team says that the project stopped doing what this question is about.'); expect(text).toContain('Reason: The reason.'); }
});

it('the end of a stage shows the first three of its open questions, problems first, and counts the rest', async () => {
  await stageIs(fx, p, 'testing');
  for (const q of ['Q-PP-15', 'Q-PP-06', 'Q-PP-11']) await answer(fx, p, q, { status: 'not_yet' });
  await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
  const { summary: s } = await report();
  const { groups, more } = endItems(s, 'pre-processing');
  expect(groups.flatMap((g) => g.items.map((i) => i.questionId)).slice(0, 2)).toEqual(['Q-PP-04', 'Q-PP-11']);
  expect(more).toBe(1);
  const text = plain(endOf(s, 'pre-processing'));
  expect(text.indexOf('Problems found')).toBeGreaterThan(-1);
  expect(text.indexOf('Not examined, or no clear result')).toBeGreaterThan(text.indexOf('Problems found'));
});

it('content without types has none of these parts', async () => {
  await publishFixtureContent('0.0.3-fixture');
  await answer(fx, p, 'Q-PP-15', { status: 'partly' });
  const { summary: s } = await report();
  expect(Object.keys(s)).not.toEqual(expect.arrayContaining(['decided']));
  expect([s.notDue, s.toConfirm, s.nextSteps[0].section]).toEqual([undefined, undefined, undefined]);
});

it('content without types leaves out the questions that a "No" to personal data switches off, whatever the project form says', async () => {
  await publishFixtureContent('0.0.3-fixture');
  await stageIs(fx, p, 'testing');
  await testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { processesPersonalData: true } });
  await gate(fx, p, 'no');
  const { summary: s } = await report();
  expect(s.mustHaves.flatMap((m) => m.questions.map((q) => q.questionId))).not.toContain('Q-PP-13');
  await publishFixtureContent('0.0.8-fixture');
  expect((await report()).summary.mustHaves.flatMap((m) => m.questions.map((q) => q.questionId))).toContain('Q-PP-13');
});

describe('each question in one place, once', () => {
  const doneIds = (s: WorkingReportPageOne) => s.inPlace.map((r) => r.questionId);
  it('a check that is not due and has no result stands under what to confirm, and not among what is recorded as done', async () => {
    await stageIs(fx, p, 'concept');
    await answer(fx, p, 'Q-IP-13', { status: 'not_yet' });
    await answer(fx, p, 'Q-IP-13', { status: 'done' });
    const { summary: s } = await report();
    expect([doneIds(s), s.toConfirm?.map((c) => [c.questionId, c.why]), s.notDue]).toEqual([[], [['Q-IP-13', 'result']], expect.any(Number)]);
  });
  it('what cannot be found out stands under the decisions and not among what is recorded as done', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, 'Q-PP-11', { status: 'done' });
    await decide(fx, p, 'Q-PP-11', 'cannot_establish');
    const { summary: s } = await report();
    expect([decidedIds(s, 'limits'), doneIds(s)]).toEqual([['Q-PP-11'], []]);
  });
  it('a must-have problem of a later stage stands before a good practice problem of an earlier one', async () => {
    await stageIs(fx, p, 'deployed');
    for (const q of ['Q-PP-04', 'Q-IP-14']) await answer(fx, p, q, { status: 'done', result: 'concern' });
    expect((await report()).summary.nextSteps.map((g) => g.items.map((i) => i.questionId))).toEqual([['Q-IP-14', 'Q-PP-04']]);
  });
  it('a group has the tier of its questions, and not the controls that they leave out', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, 'Q-PP-15', { status: 'partly' });
    const { summary: s, record } = await report();
    const content = runningContent();
    const q = content.questions.get('Q-PP-15')!;
    expect(s.nextSteps[0].tier).toBe(q.tier);
    const without = buildWorkingReportSummary(record, { ...content, questions: new Map(content.questions).set('Q-PP-15', { ...q, controlsNotSuggested: ['C-04'] }) });
    expect(without.nextSteps[0].controls.map((c) => c.id)).toEqual(['C-03', 'C-05']);
  });
  it('"Doesn\'t apply" has a question once, and leaves out what was listed by mistake', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, 'Q-PP-15', { status: 'partly' });
    await decide(fx, p, 'Q-PP-15', 'no_longer_applies');
    await answer(fx, p, 'Q-PP-15', { status: 'not_applicable' }, { extra: { reasonCode: 'na_not_this_kind_of_system' } });
    await answer(fx, p, 'Q-PO-04', { status: 'partly' });
    await decide(fx, p, 'Q-PO-04', 'no_longer_applies', { code: 'recorded_by_mistake' });
    expect((await report()).summary.doesNotApply.map((r) => r.questionId)).toEqual(['Q-PP-15']);
    // Behind the personal data question: ended first, and then switched off.
    p = (await addProject(fx)).id;
    await stageIs(fx, p, 'testing');
    await gate(fx, p, 'yes');
    await answer(fx, p, 'Q-PP-14', { status: 'not_yet' });
    await decide(fx, p, 'Q-PP-14', 'no_longer_applies');
    await gate(fx, p, 'no');
    expect((await report()).summary.doesNotApply.map((r) => r.questionId).sort()).toEqual(['Q-PP-13', 'Q-PP-14']);
  });
  it('leaves the day that a question counts from to the plan, and says that the texts of a decision were erased', async () => {
    await stageIs(fx, p, 'concept');
    await answer(fx, p, 'Q-PP-04', { status: 'not_yet' });
    await stageIs(fx, p, 'testing');
    expect(itemOf((await report()).summary, 'Q-PP-04')[0].facts?.join(' ')).not.toContain('Its moment came on');
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
    const { value: [d] } = await decide(fx, p, 'Q-PP-04', 'accepted');
    await testDb.$transaction(async (tx) => { await tx.$queryRaw`SELECT erase_text_field(${fx.org.id}, 'item_decisions', ${d.id}, 'texts', 'ER-1', 'INSTR-1')::text`; });
    const facts = (await report()).summary.decided?.[0].rows[0].facts;
    expect(facts?.at(-1)).toBe(`The texts of this decision were erased on ${today()} at the organisation's request.`);
  });
});
