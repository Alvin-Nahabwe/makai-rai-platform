import { beforeEach, describe, expect, it } from 'vitest';
import { draftSnapshot, readDraftRecord } from '@/lib/data/documents';
import { withOrg } from '@/lib/data/tenant';
import { acceptanceLines, besideLines, closedLines, decisionLines, factLines, mitigationLine, mitigationNotes, questionLines, wordsOf, workLine, type Paper } from '@/lib/documents/open/block';
import { stageView, type OpenQuestion, type StageView } from '@/lib/documents/stageView';
import { formatDay } from '@/lib/format/dates';
import { PLATFORM_ZONE } from '@/lib/format/zone';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { resetDb, testDb } from '../helpers/db';
import { answer, decide, stageIs } from '../helpers/itemSave';
import { HISTORIES, Q } from '../helpers/paperHistories';
import { addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';
import { withTriggersDisabled } from '../helpers/triggers';

/** The sentences that every document prints about an open question or a decision (FR-DOC-01), over the histories of `paperHistories.ts`. */
let fx: OrgFixture;
let p: string;
const paper: Paper = { evidence: (e) => `file ${e.fileName}`, see: () => 'MP-03', limitField: 'MP-13', madeOn: null, text: (_table, _id, _field, value) => value };
const today = () => formatDay(new Date(), PLATFORM_ZONE);
const twoDaysAgo = () => formatDay(new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10));
const read = async (stage: 'pre-processing' | 'in-processing' | 'post-processing'): Promise<StageView> => {
  const r = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, { userId: fx.members.owner.userId, role: 'owner' }), { isolationLevel: 'RepeatableRead' });
  return stageView(draftSnapshot(r, 'mitigation_plan', stage).chosen)!;
};
const run = async (name: string): Promise<StageView> => { const h = HISTORIES.find((x) => x.name === name); if (h === undefined) throw new Error(name); await h.run(fx, p); return read(h.stage); };
const one = (v: StageView, type?: string): OpenQuestion => { const f = v.questions.filter((q) => type === undefined || q.type === type); if (f.length !== 1) throw new Error(`${f.length} questions`); return f[0]; };
const block = async (name: string, type?: string) => questionLines(one(await run(name), type), paper).lines;
const OWNER = () => `${fx.members.owner.name}, Owner in the organisation at the time`;
const SAW = 'What the comparison showed: The team saw a difference that concerns it.';
const HELD = ['This version does not ask what would have concerned the team.', 'This version does not ask which groups were compared.'];
const DUE = () => `Its moment came on ${today()}, when the project form gave the development status "Testing".`;
const PROBLEM = () => ['The check of Q-PP-04 found a problem (Q-PP-04). Good practice.', `The team reported this problem on ${today()}.`, SAW, ...HELD];
const ACCEPTED = () => [
  'Accepted as a risk until 30 Jun 2099.', 'Affected if it goes wrong: other people.',
  'Accepted by: Head of the clinic, on behalf of The patients of the clinic, on 1 Dec 2026. This is the team\'s own entry. The platform does not record whether that person saw it.',
  `Decided by: ${OWNER()}, recorded on ${today()}`, 'Reason: The reason.', 'Reference: Minute 7',
];
const EXCEPTION = () => ['Granted by: Research ethics committee, on 1 Dec 2026', 'It covers: The clinic records of 2024', 'Reference: REC-114', 'To confirm: no letter is linked. Only the team\'s word stands for this exception.', `Recorded by: ${OWNER()}, on ${today()}`];

beforeEach(async () => { await resetDb(); await publishFixtureContent('0.0.8-fixture'); fx = await buildOrg(); p = (await addProject(fx)).id; });

describe('an open question', () => {
  it('that nobody examined, raised after it was due', async () => {
    expect(await block('a check not made')).toEqual(['Not known yet: the outcome of Q-PP-04 (Q-PP-04). Good practice.', `Answer: "Not yet", on ${today()}.`]);
  });
  it('a problem prints its report, whatever was answered after it', async () => {
    expect(await block('a problem found')).toEqual(PROBLEM());
    p = (await addProject(fx)).id;
    expect(await block('a problem, then "Not yet"')).toEqual([...PROBLEM(), 'Not checked again since.', `Answer: "Not yet", on ${today()}.`]);
    p = (await addProject(fx)).id;
    expect(await block('a problem, then "Yes" with no result')).toEqual([...PROBLEM(), 'Not checked again since.', `Answer: "Done", on ${today()}.`, 'Result: not recorded.']);
    p = (await addProject(fx)).id;
    expect(await block('a problem, then too little information')).toEqual([...PROBLEM(), `Answer: "Done", on ${today()}.`, 'What the comparison showed: The team had too little information to say.', 'What was missing: Not recorded']);
    p = (await addProject(fx)).id;
    expect(await block('a problem, found again in a check that is not finished')).toEqual([...PROBLEM(), 'The check is not finished.']);
    p = (await addProject(fx)).id;
    expect(await block('a problem, then the answer withdrawn')).toEqual([...PROBLEM(), 'Not checked again since.', `The answer was withdrawn on ${today()}. This stays open until a new answer settles it.`]);
  });
  it('names two days where the first and the last report differ', async () => {
    const v = await run('a problem, found again in a check that is not finished');
    const q = one(v);
    const earlier: OpenQuestion = { ...q, found: { first: { ...q.found!.first, at: '2026-11-05T21:30:00.000Z' }, last: q.found!.last } };
    // 21:30 UTC is the next day in the platform's zone, which the findings pages write days in too.
    expect(questionLines(earlier, paper).lines[1]).toBe(`The team reported this problem on 6 Nov 2026, and again on ${today()}.`);
  });
  it('a check answered "Yes" with no result', async () => {
    expect(await block('"Not yet", then "Yes" with no result')).toEqual(['Not known yet: the outcome of Q-PP-04 (Q-PP-04). Good practice.', `Answer: "Done", on ${today()}.`, 'Result: not recorded.']);
  });
  it('says since when it is due, by what the project form said', async () => {
    await stageIs(fx, p, 'concept');
    await answer(fx, p, Q.rule, { status: 'not_yet' });
    await stageIs(fx, p, 'testing');
    expect(questionLines(one(await read('pre-processing')), paper).lines.at(-1)).toBe(DUE());
    await stageIs(fx, p, null);
    expect(questionLines(one(await read('pre-processing')), paper).lines.at(-1)).toBe(DUE());
    p = (await addProject(fx)).id;
    await stageIs(fx, p, 'concept');
    await answer(fx, p, Q.beforeUse, { status: 'not_yet' });
    await stageIs(fx, p, null);
    expect(questionLines(one(await read('in-processing')), paper).lines.at(-1)).toBe(`Since ${today()} the project form has given no development status, so this is not held back as not due yet.`);
    p = (await addProject(fx)).id;
    await stageIs(fx, p, 'concept');
    await answer(fx, p, Q.rule, { status: 'not_yet' });
    await testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { dataCollectionStarted: true } });
    expect(questionLines(one(await read('pre-processing')), paper).lines.at(-1)).toBe(`Its moment came on ${today()}, when the project form said that data collection has started.`);
  });
  it('points at the record that it cannot be found out', async () => {
    expect((await block('something that cannot be found out')).at(-1)).toBe(`The team recorded on ${today()} that this cannot be found out any more. See MP-13.`);
  });
});

describe('a decision that stands', () => {
  const lines = async (name: string) => { const q = one(await run(name)); return decisionLines((q.decision ?? q.part)!, paper, q.state).lines; };
  it('an accepted problem, for other people and for the project itself', async () => {
    expect(await lines('an accepted problem')).toEqual(ACCEPTED());
    p = (await addProject(fx)).id;
    expect(await lines('a problem that the project bears itself')).toEqual(['Accepted as a risk until 30 Jun 2099. This decision ends sooner if people start to use the system.', 'Affected if it goes wrong: the project itself.', `Decided by: ${OWNER()}, recorded on ${today()}`, 'Reason: The reason.', 'Reference: Minute 7']);
  });
  it('an exception: with a day, without one, for a part, and where the team is not sure', async () => {
    expect(await lines('an exception with a last day')).toEqual(['Under an exception until 30 Jun 2099.', ...EXCEPTION()]);
    p = (await addProject(fx)).id;
    expect(await lines('an exception for a part')).toEqual(['An exception covers a part of this, with no last day. The rest is open.', ...EXCEPTION()]);
    p = (await addProject(fx)).id;
    expect(await lines('an exception for a part of what is not due')).toEqual(['An exception was recorded, with no last day. The team is not sure that it covers everything.', ...EXCEPTION()]);
  });
  it('a waiver with its letter', async () => {
    const all = await lines('a waiver with a letter');
    expect(all[0]).toBe('Under a waiver, with no last day.');
    expect(all).toContain('Record: file letter.pdf');
    expect(all.join('\n')).not.toMatch(/To confirm|exception/);
  });
  it('not examined, not done any more, listed by mistake, and not to be found out', async () => {
    expect(await lines('decided not to examine')).toEqual(['The team decided not to examine this for now. This decision ends when people start to use the system.', 'Until then: The pilot in one clinic', 'To be examined after all if: A second clinic joins', 'Reason: The reason.', `Decided by: ${OWNER()}, recorded on ${today()}`]);
    p = (await addProject(fx)).id;
    const limit = [...(await run('something that cannot be found out')).limits.values()][0];
    expect(decisionLines(limit, paper).lines).toEqual([`The team recorded on ${today()} that this cannot be found out any more.`, 'What stays unknown: How the data was labelled in 2019', 'Reason: The reason.', 'The team will ask again on 31 Jan 2099 whether it can be found out.', `Decided by: ${OWNER()}`]);
  });
  it('keeps what is coded where the texts were erased, for every kind', async () => {
    const gone = (d: NonNullable<OpenQuestion['decision']>) => ({ ...d, texts: null, textsErased: { erasedOn: '2026-12-29' } as NonNullable<typeof d.textsErased> });
    const erased = 'The texts of this decision were erased on 29 Dec 2026 at the organisation\'s request.';
    const q = one(await run('an accepted problem'));
    expect(decisionLines(gone(q.decision!), paper, q.state).lines).toEqual(['Accepted as a risk until 30 Jun 2099.', 'Affected if it goes wrong: other people.', 'Accepted for other people, on 1 Dec 2026.', `Decided by: ${OWNER()}, recorded on ${today()}`, erased]);
    p = (await addProject(fx)).id;
    const x = one(await run('an exception with a last day'));
    expect(decisionLines(gone(x.decision!), paper, x.state).lines).toEqual(['Under an exception until 30 Jun 2099.', 'Granted on 1 Dec 2026', ...EXCEPTION().slice(3), erased]);
  });
  it('says that a last day has passed when the document is made, and names the texts as its sources', async () => {
    const q = one(await run('an accepted problem'));
    const { lines: all, sources } = decisionLines(q.decision!, { ...paper, madeOn: '2099-07-01' }, q.state);
    expect(all[0]).toBe('Accepted as a risk until 30 Jun 2099. Its last day passed before this document was made.');
    expect(decisionLines(q.decision!, { ...paper, madeOn: '2099-06-30' }, q.state).lines[0]).toBe('Accepted as a risk until 30 Jun 2099.');
    expect(sources).toEqual([{ sourceTable: 'item_decisions', sourceId: q.decision!.id, field: 'texts' }]);
  });
});

describe('a decision that does not count any more, under its question', () => {
  it.each<[string, () => string]>([
    ['an accepted problem past its last day', () => `It was accepted as a risk on DAY. That ended after ${twoDaysAgo()}, its last day.`],
    ['the project\'s own risk, and then in use', () => `It was accepted as a risk on ${today()}. That ended on ${today()}, when the project form said that the system is in use.`],
    ['not to be examined, and the stage was emptied', () => `The team decided on ${today()} not to examine it. That does not count at the moment, because the project form gives no development status.`],
    ['an accepted problem that became worse', () => `It was accepted as a risk on ${today()}. That ended on ${today()}, because the team said that the problem is, or may be, worse.`],
    ['an exception that does not cover everything', () => `An exception was recorded on ${today()}. That ended on ${today()}, because the team said that it does not, or may not, cover everything still missing.`],
    ['a waiver ended by hand', () => `A waiver was recorded on ${today()}. It ended on ${today()}. This question is not settled.`],
    ['a waiver, then "Not yet"', () => `A waiver was recorded on ${today()}. It ended on ${today()}. This question is not settled.`],
    ['a waiver past its last day', () => `A waiver was recorded on DAY. It ended after ${twoDaysAgo()}, its last day. This question is not settled.`],
  ])('%s', async (name, line) => {
    const all = (await block(name)).map((l) => l.replace(/(accepted as a risk on |waiver was recorded on )\d+ \w+ \d{4}(?=\. (That|It) ended after)/, '$1DAY'));
    expect(all).toContain(line());
  });
  it('is left out where a person or another answer ended it', async () => {
    expect((await block('an accepted problem, ended by hand')).join('\n')).not.toMatch(/accepted|ended/);
  });
});

describe('a closed question', () => {
  const closed = async (name: string, type?: string) => closedLines(one(await run(name), type), paper).lines;
  it.each<[string, string | undefined, () => string[]]>([
    ['a problem, then a clean check', undefined, () => [`Settled: the team answered "Done" on ${today()}. The team had reported a problem on ${today()}.`, 'What the comparison showed: The team saw no difference that concerns it.']],
    ['a rule, "Yes" with nothing linked', undefined, () => [`Settled: the team answered "Done" on ${today()}.`]],
    ['"Not yet", then a problem', 'unknown', () => [`The team reported a problem on ${today()}. See MP-03.`]],
    ['a problem that is said not to apply', undefined, () => [`The team answered "Not applicable" on ${today()}. The team had reported a problem on ${today()}.`]],
    ['a rule, then "Not applicable"', undefined, () => [`The team answered "Not applicable" on ${today()}.`]],
    ['consent not asked any more', undefined, () => ['Not asked any more: the team answered No to the personal data question.']],
    ['answered in another form', undefined, () => [`On ${today()} it was answered when the question was of another kind (version 0.0.9-fixture of the questions).`]],
    ['"Not yet", withdrawn', undefined, () => [`The answer was withdrawn on ${today()}.`]],
    ['"Not yet", withdrawn, then a problem', 'unknown', () => [`The answer was withdrawn on ${today()}. The team answered "Done" on ${today()} and reported a problem. See MP-03.`]],
    ['something listed by mistake', undefined, () => [`Listed by mistake, recorded on ${today()} by ${fx.members.owner.name}.`, 'Reason: The reason.']],
    ['something not done any more', undefined, () => [`No longer applies, recorded on ${today()} by ${OWNER()}.`, 'The team says that the project stopped doing what this question is about.', 'Reason: The reason.', `The team had reported a problem on ${today()}.`]],
    ['a waiver, then "Yes"', undefined, () => [`Settled: the team answered "Done" on ${today()}.`, `A waiver was recorded on ${today()}. It ended on ${today()}.`]],
  ])('%s', async (name, type, lines) => { expect(await closed(name, type)).toEqual(lines()); });
  it.each(HISTORIES.map((h) => h.name))('is called settled only where a clean result or a "Yes" closed it: %s', async (name) => {
    for (const q of (await run(name)).questions.filter((x) => x.over !== null)) expect([q.id, closedLines(q, paper).lines.join('\n').includes('Settled')]).toEqual([q.id, q.over!.why === 'settled']);
  });
});

describe('beside an answer that a card prints', () => {
  const beside = async (name: string) => { const v = await run(name); const latest = v.questions[0].latest.id; return besideLines(v.questions, latest, v.limits.get(v.questions[0].questionId) ?? null, paper).lines; };
  it('names a problem that stands, with its parts where another answer reported it', async () => {
    expect(await beside('a problem found')).toEqual([`The team reported a problem on ${today()}. It is still open.`]);
    p = (await addProject(fx)).id;
    expect(await beside('a problem, then "Not yet"')).toEqual([`The team reported a problem on ${today()}. It is still open. Not checked again since.`, SAW, ...HELD]);
    p = (await addProject(fx)).id;
    expect(await beside('an accepted problem')).toEqual([`The team reported a problem on ${today()}.`, ...ACCEPTED()]);
  });
  it('names the end of a waiver over a settled question, and nothing over another settled one', async () => {
    expect(await beside('a waiver, then "Yes"')).toEqual([`A waiver was recorded on ${today()}. It ended on ${today()}.`]);
    p = (await addProject(fx)).id;
    expect(await beside('a problem, then a clean check')).toEqual([]);
    p = (await addProject(fx)).id;
    expect(await beside('a check not made')).toEqual([]);
  });
  it('names what cannot be found out, also for a question that is never on the list', async () => {
    const v = await run('the same about a record');
    expect(besideLines([], v.limits.get(Q.record)!.id, v.limits.get(Q.record)!, paper).lines[0]).toBe(`The team recorded on ${today()} that this cannot be found out any more.`);
  });
});

describe('the acceptance of a whole finding', () => {
  const accepted = async (name: string) => { const v = await run(name); return acceptanceLines(v.findings.find((f) => f.acceptance !== null)!, v.at, paper).lines; };
  it('raised by hand', async () => {
    expect(await accepted('raised by the team, accepted')).toEqual(ACCEPTED());
    p = (await addProject(fx)).id;
    expect(await accepted('raised by the team, accepted for the project itself, and the stage was emptied')).toEqual([`It was accepted as a risk on ${today()}. That does not count at the moment, because the project form gives no development status.`]);
  });
  it('from before the release: with no day, with a day that passed, opened again, and accepted again', async () => {
    const none = await accepted('older, accepted with no day');
    expect(none[0]).toBe(`Accepted on ${today()} with no last day. The platform did not ask then who is affected if it goes wrong.`);
    expect(none).toContain(`Accepted by: ${OWNER()}`);
    const f = (await read('pre-processing')).findings.find((x) => x.acceptance !== null)!;
    const erased = acceptanceLines({ ...f, acceptance: { ...f.acceptance!, risk: { ...f.sealed.acceptedRisk!, reason: null } } as typeof f.acceptance }, f.sealed.finding.raisedAt, { ...paper, text: (t, id, field, v) => v ?? (field === 'reason' ? `erased ${t}` : null) });
    expect(erased.lines).toContain('Reason: erased accepted_risks');
    expect(erased.sources).toEqual([{ sourceTable: 'accepted_risks', sourceId: f.sealed.acceptedRisk!.id, field: 'reason' }]);
    p = (await addProject(fx)).id; await publishFixtureContent('0.0.8-fixture');
    expect(await accepted('older, accepted with a day that passed')).toContain('Date set to check this risk again: 31 Jan 2026. That day has passed.');
    p = (await addProject(fx)).id; await publishFixtureContent('0.0.8-fixture');
    expect(await accepted('older, accepted and opened again')).toEqual([`This acceptance no longer holds. The finding was opened again on ${today()}.`]);
    p = (await addProject(fx)).id; await publishFixtureContent('0.0.8-fixture');
    expect(await accepted('older, accepted and accepted again')).toEqual(ACCEPTED());
  });
  it('names the questions that it covers no longer, and those it still covers', async () => {
    const some = await accepted('older, accepted, one question on a newer finding');
    expect(some.slice(0, 2)).toEqual([`This acceptance no longer covers Q-PP-04 (on a newer finding since ${today()}). It still covers Q-PP-05.`, `Accepted on ${today()} with no last day. The platform did not ask then who is affected if it goes wrong.`]);
    const v = await read('pre-processing');
    const f = v.findings.find((x) => x.acceptance !== null)!;
    expect(acceptanceLines({ ...f, short: [] }, v.at, paper).lines).toEqual([`This acceptance no longer covers anything: Q-PP-04 (on a newer finding since ${today()}).`]);
  });
});

describe('what finished work changed', () => {
  it.each<[string, string, () => string]>([
    ['a check not made', 'before', () => 'Q-PP-04: not answered again since, so still open.'],
    ['a problem found', 'before', () => 'Q-PP-04: no new check since, so the problem is still open.'],
    ['a problem, then "Not yet"', 'after', () => 'Q-PP-04: no new check since, so the problem is still open.'],
    ['a problem, found again in a check that is not finished', 'after', () => `Q-PP-04: answered again on ${today()}, still open.`],
    ['an accepted problem', 'before', () => 'Q-PP-04: accepted as a risk until 30 Jun 2099.'],
    ['a waiver with a letter', 'before', () => 'Q-PP-13: under a waiver, with no last day.'],
    ['an exception with a last day', 'before', () => 'Q-PP-21: under an exception until 30 Jun 2099.'],
    ['decided not to examine', 'before', () => 'Q-PP-04: not examined for now.'],
    ['a problem, then a clean check', 'after', () => `Q-PP-04: settled on ${today()}.`],
    ['a problem that is said not to apply', 'after', () => `Q-PP-04: answered "Not applicable" on ${today()}.`],
    ['a rule, withdrawn', 'after', () => `Q-PP-21: the answer was withdrawn on ${today()}, still open.`],
    ['"Not yet", withdrawn', 'after', () => `Q-PP-04: answer withdrawn on ${today()}.`],
    ['something not done any more', 'after', () => 'Q-PP-04: no longer applies.'],
    ['something listed by mistake', 'after', () => 'Q-PP-15: listed by mistake.'],
    ['a safeguard that is not due yet', 'before', () => 'Q-PO-03: not due yet.'],
  ])('%s', async (name, when, line) => {
    const doneAt = when === 'before' ? '2099-01-01T00:00:00.000Z' : '2026-01-01T00:00:00.000Z';
    // `before`: every answer came before the work was done.
    expect(workLine(one(await run(name)), doneAt)).toBe(line());
  });
});

describe('a mitigation', () => {
  const done = async () => (await run('a problem, work done and confirmed by nobody')).findings.flatMap((f) => f.sealed.mitigations)[0];
  it('says whether a second person confirmed the work, and whom outside the team it depends on', async () => {
    const m = await done();
    expect(mitigationNotes(m, paper)).toEqual({ lines: ['Not confirmed by a second person.'], sources: [] });
    const by = { userId: 'u', name: 'A. Person', formerMember: false };
    const said = mitigationNotes({ ...m, heldBy: 'The hospital', askedOn: '2026-12-02', confirmation: { by, byRole: 'reviewer', receivedAt: '2026-12-05T22:00:00.000Z', evidenceId: null } }, paper);
    expect(said).toEqual({ lines: ['Depends on: The hospital, asked on 2 Dec 2026', 'Confirmed by A. Person, Reviewer in the organisation at the time, on 6 Dec 2026, that this work was done.'], sources: [{ sourceTable: 'mitigation_versions', sourceId: m.id, field: 'heldBy' }] });
    expect(mitigationNotes({ ...m, status: 'planned', heldBy: 'The hospital', askedOn: null }, paper).lines).toEqual(['Depends on: The hospital']);
  });
  it('is one line under a finding that is not open', async () => {
    const m = await done();
    expect(mitigationLine(m, 'Label the data again.', 'Planned', 'overdue')).toBe(`Mitigation: Label the data again. Assigned to ${m.owner.name}, due 20 Dec 2026, Planned, overdue.`);
    expect(mitigationLine(m, 'Label the data again', 'Done', null)).toBe(`Mitigation: Label the data again. Assigned to ${m.owner.name}, due 20 Dec 2026, Done.`);
    expect(mitigationLine(m, 'Label the data again', 'Planned', 'passed_since')).toBe(`Mitigation: Label the data again. Assigned to ${m.owner.name}, due 20 Dec 2026, Planned. The due date has passed since the stage was sealed.`);
  });
});

describe('the facts that the states rest on', () => {
  it('names the stage, who gave it and when, and that it was set back', async () => {
    await run('nothing recorded');
    expect(factLines((await read('pre-processing')).project)).toEqual(['The project form gives no development status, so no question can wait as not due yet.', 'Data collected or received: not stated.']);
    await stageIs(fx, p, 'testing');
    expect(factLines((await read('pre-processing')).project)).toEqual(['Development status: Testing, from the project form. The platform did not keep since when.', 'Data collected or received: not stated.']);
    await stageIs(fx, p, 'development');
    await testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { dataCollectionStarted: false } });
    await testDb.project.update({ where: { id: p }, data: { archivedAt: new Date() } });
    const { project } = await read('pre-processing');
    expect(factLines({ ...project, stage: { ...project.stage!, by: { userId: 'u', name: 'A. Person', formerMember: false } } })).toEqual([
      `Development status: Development, stated on ${today()} by A. Person. It was set back from Testing.`, 'Data collected or received: not yet.', `Archived on ${today()}. A last day counts as passed only if it came before that day.`,
    ]);
  });
});

it('prints a decision once, and what cannot be found out after it', async () => {
  await stageIs(fx, p, 'testing');
  await answer(fx, p, Q.check, { status: 'done', result: 'concern' });
  await decide(fx, p, Q.check, 'accepted');
  await decide(fx, p, Q.check, 'cannot_establish');
  const v = await read('pre-processing');
  const all = besideLines(v.questions, v.questions[0].latest.id, v.limits.get(Q.check) ?? null, paper).lines;
  expect(all.filter((l) => l.startsWith('Accepted as a risk'))).toHaveLength(1);
  expect(all).toContain(`The team recorded on ${today()} that this cannot be found out any more.`);
});

describe('what a decision leaves of the lines about an open question', () => {
  it('a question under a decision does not count as open since a day, and does not stay open', async () => {
    const v = await run('an accepted problem whose answer was withdrawn');
    const lines = questionLines(one(v), paper).lines;
    expect(lines).toContain(`The answer was withdrawn on ${today()}.`);
    expect(lines.join('\n')).not.toMatch(/stays open|Counts as open/);
    p = (await addProject(fx)).id;
    await stageIs(fx, p, 'concept');
    await answer(fx, p, Q.rule, { status: 'not_yet' });
    await stageIs(fx, p, 'testing');
    expect(questionLines(one(await read('pre-processing')), paper).lines).toContain(DUE());
    await decide(fx, p, Q.rule, 'exception');
    expect(questionLines(one(await read('pre-processing')), paper).lines.join('\n')).not.toContain('Counts as open');
  });
  it('an exception with no letter is to confirm, also once the answer is withdrawn', async () => {
    const v = await run('an exception without a letter, and the answer withdrawn');
    expect(v.toConfirm).toEqual([expect.objectContaining({ questionId: Q.rule, why: 'letter' })]);
  });
  it('"No longer applies" names who recorded it, and who decided it where that was somebody else', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, Q.general, { status: 'not_yet' });
    await decide(fx, p, Q.general, 'no_longer_applies', { decidedBy: { kind: 'outside_role', role: 'ethics_committee' }, deciderRole: null });
    expect(closedLines(one(await read('pre-processing')), paper).lines).toEqual([
      `No longer applies, recorded on ${today()} by ${OWNER()}.`, 'The team says that the project stopped doing what this question is about.', 'Reason: The reason.', 'Decided by: Ethics committee',
      expect.stringMatching(/^Entered by .* as a decision of the ethics committee\./),
    ]);
  });
  it('the letter of an exception can be erased from the document', async () => {
    const v = await run('a waiver with a letter');
    const { sources } = questionLines(one(v), paper);
    expect(sources.filter((s) => s.sourceTable === 'evidence').map((s) => s.field)).toEqual([null, 'fileName']);
  });
  it('the day on which the project decided to bear its own risk prints where it was given', () => {
    const d = { id: 'd', kind: 'accepted', bearer: 'project', lastDay: '2099-06-30', decidedOn: '2026-12-01', decidedBy: { kind: 'outside_role', role: 'supervisor' }, deciderRole: null, enteredBy: { userId: 'u', name: 'Ada', formerMember: false }, enteredByRole: 'owner', receivedAt: '2026-12-02T08:00:00.000Z', texts: { reason: 'Small.' }, textsErased: null, evidence: null } as unknown as Parameters<typeof decisionLines>[0];
    expect(decisionLines(d, paper).lines).toContain('Decided on 1 Dec 2026.');
  });
});

describe('what a reader of the paper needs beside the latest answer', () => {
  const LITTLE = 'What the comparison showed: The team had too little information to say.';
  it('a check that gave too little information is told with what was missing, also after a later "Not yet"', async () => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, Q.check, { status: 'done', result: 'too_little' });
    await answer(fx, p, Q.check, { status: 'not_yet' });
    const q = one(await read('pre-processing'));
    expect(questionLines(q, paper).lines.slice(1)).toEqual([`The team last checked this on ${today()}.`, LITTLE, 'What was missing: Not recorded', ...HELD, `Answer: "Not yet", on ${today()}.`]);
    expect(questionLines(q, paper, true).lines.slice(1)).toEqual([`The team last checked this on ${today()}.`, LITTLE, `Answer: "Not yet", on ${today()}.`]);
    // The same after a problem; what the version does not ask is said once.
    p = (await addProject(fx)).id;
    const lines = await block('a problem, too little information, then "Not yet"');
    expect(lines).toEqual([...PROBLEM(), `The team last checked this on ${today()}.`, LITTLE, 'What was missing: Not recorded', `Answer: "Not yet", on ${today()}.`]);
  });
  it('a card tells the last check that gave too little information beside a later answer, and not beside that check itself', async () => {
    await run('a problem, too little information, then "Not yet"');
    let v = await read('pre-processing');
    const q = one(v);
    const last = [`The team last checked this on ${today()}.`, LITTLE, 'What was missing: Not recorded'];
    expect(besideLines(v.questions, q.latest.id, null, paper).lines).toEqual([expect.stringContaining('The team reported a problem on'), SAW, ...HELD, ...last]);
    p = (await addProject(fx)).id;
    await stageIs(fx, p, 'testing');
    await answer(fx, p, Q.check, { status: 'done', result: 'too_little' });
    v = await read('pre-processing');
    expect(besideLines(v.questions, one(v).latest.id, null, paper).lines).toEqual([]);
    await answer(fx, p, Q.check, { status: 'not_yet' });
    v = await read('pre-processing');
    expect(besideLines(v.questions, one(v).latest.id, null, paper).lines).toEqual([...last, ...HELD]);
  });
  it('an exception for a part stands under its question, and says whether the rest is due', async () => {
    expect(await block('an exception for a part')).toContain('An exception covers a part of this, with no last day. The rest is open.');
    p = (await addProject(fx)).id;
    await stageIs(fx, p, 'concept');
    await answer(fx, p, Q.rule, { status: 'not_yet' });
    await decide(fx, p, Q.rule, 'exception', { covers: 'part' });
    expect(questionLines(one(await read('pre-processing')), paper).lines).toContain('An exception covers a part of this, with no last day. The rest is not due yet.');
  });
  it('a decision of a body outside the team is named as the team\'s own entry', async () => {
    await run('a problem found');
    await decide(fx, p, Q.check, 'accepted', { decidedBy: { kind: 'outside_role', role: 'ethics_committee' }, deciderRole: null });
    expect(questionLines(one(await read('pre-processing')), paper).lines).toEqual(expect.arrayContaining([expect.stringMatching(/^Entered by .* as a decision of the ethics committee\. The platform does not record whether/)]));
  });
  it('an accepted problem that was not checked again does not read as open work', async () => {
    await run('a problem found');
    await decide(fx, p, Q.check, 'accepted');
    await answer(fx, p, Q.check, { status: 'not_yet' });
    const v = await read('pre-processing');
    expect(v.questions[0].state).toBe('accepted');
    expect(besideLines(v.questions, null, null, paper).lines.join('\n')).not.toContain('Not checked again since');
  });
  it('an older acceptance: its day has passed only once it is over, and in an archived project never after the archiving', async () => {
    const v = await run('older, accepted with a day that passed');
    const f = v.findings.find((x) => x.acceptance?.kind === 'older')!;
    const day = (f.acceptance as { risk: { lookAgainOn: string } }).risk.lookAgainOn;
    const said = (at: string) => acceptanceLines(f, at, paper).lines.join('\n').includes('That day has passed.');
    expect([said(`${day}T09:00:00.000Z`), said(v.daysAsOf)]).toEqual([false, true]);
    // Archived on that day.
    await testDb.project.update({ where: { id: p }, data: { archivedAt: new Date() } });
    await withTriggersDisabled('project_facts', async () => { await testDb.projectFact.updateMany({ where: { projectId: p, fact: 'archived' }, data: { at: new Date(`${day}T09:00:00.000Z`) } }); });
    expect(said((await read('pre-processing')).daysAsOf)).toBe(false);
  });
  it('names a decision that is not kept as nobody\'s where a question left the version that is in use', async () => {
    const r = await run('an exception without a letter, and the answer withdrawn');
    expect(r.toConfirm.map((c) => c.questionId)).toEqual([Q.rule]);
    const record = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, p, { userId: fx.members.owner.userId, role: 'owner' }), { isolationLevel: 'RepeatableRead' });
    const stage = draftSnapshot(record, 'mitigation_plan', 'pre-processing').chosen;
    const own = stage.record!.own;
    const questions = new Map([...own.questions].filter(([id]) => id !== Q.rule));
    const lost = stageView({ ...stage, record: { ...stage.record!, own: { ...own, questions } } });
    expect(lost?.toConfirm.map((c) => [c.questionId, c.why])).toEqual([[Q.rule, 'letter']]);
  });
  it('calls a closed question that left the version in use by the words it was raised with, and stops where nobody holds them', async () => {
    const q = (await run('a rule, then "Not applicable"')).questions[0];
    const { asked: _asked, ...left } = q;
    expect(q.raised.question!.text).not.toBe(q.sentence);
    expect(wordsOf(left as typeof q)).toBe(q.raised.question!.text);
    expect(() => wordsOf({ ...left, raised: { ...q.raised, question: undefined } } as typeof q)).toThrow(q.questionId);
  });
  it.each([['Did it work?', 'Mitigation: Did it work? Assigned'], ['Retrain it.', 'Mitigation: Retrain it. Assigned'], ['Retrain it', 'Mitigation: Retrain it. Assigned']])('a mitigation keeps its own last mark: %s', (what, start) => {
    const m = { owner: { name: 'Ada' }, dueDate: '2026-12-20' } as Parameters<typeof mitigationLine>[0];
    expect(mitigationLine(m, what, 'planned', null)).toMatch(new RegExp(`^${start.replace(/[?.]/g, '\\$&')}`));
  });
});
