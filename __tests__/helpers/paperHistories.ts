import { useFixtureContent as publishFixtureContent } from './content';
import { testDb } from './db';
import { answer, BOXES, decide, decideOnFinding, end, gate, stageIs, type Answer } from './itemSave';
import { addAcceptedRisk, addEvidence, addFinding, addFindingEvent, addMitigationVersion, type OrgFixture } from './recordFixture';
import type { Stage } from '@/types/record';

/**
 * Histories of one project that its documents must tell truthfully. `stage`: whose record it is about. Each leaves the project as a team would,
 * through the services that the pages call; a day that has passed is written by moving the record's own days (`expired`).
 */
export type PaperHistory = { name: string; stage: Stage; run: (fx: OrgFixture, p: string) => Promise<unknown> };

export const Q = {
  check: 'Q-PP-04', check2: 'Q-PP-05', printed: 'Q-PP-09', duty: 'Q-PP-13', gated: 'Q-PP-14', rule: 'Q-PP-21', general: 'Q-PP-15', general2: 'Q-PP-06', record: 'Q-PP-02',
  inUse: 'Q-PO-03', noException: 'Q-PO-22', beforeUse: 'Q-IP-04', safeguardIn: 'Q-IP-21',
} as const;
const [PRE, IN, POST] = ['pre-processing', 'in-processing', 'post-processing'] as const;
const NOT_YET: Answer = { status: 'not_yet' };
const YES: Answer = { status: 'done' };
const PROBLEM: Answer = { status: 'done', result: 'concern' };
const CLEAN: Answer = { status: 'done', result: 'none' };
const LITTLE: Answer = { status: 'done', result: 'too_little' };
const history = (name: string, stage: Stage, run: PaperHistory['run']): PaperHistory => ({ name, stage, run });
/** Answers to one question, in a project that is being tested unless `at` says otherwise. */
const says = (name: string, q: string, answers: Answer[], more: (fx: OrgFixture, p: string) => Promise<unknown> = async () => undefined, at: Parameters<typeof stageIs>[2] = 'testing', stage: Stage = PRE) =>
  history(name, stage, async (fx, p) => {
    if (at !== null) await stageIs(fx, p, at);
    if (q === Q.duty || q === Q.gated) await gate(fx, p, 'yes');
    for (const a of answers) await answer(fx, p, q, a);
    await more(fx, p);
  });
const old = (p: string) => testDb.finding.findFirstOrThrow({ where: { projectId: p, source: { in: ['area', 'shortfall'] } } });
const ownFinding = async (p: string, questionId: string) => (await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, questionId }, orderBy: { linkedAt: 'desc' } })).areaFindingId;
/** The day before yesterday, for a last day that has passed. The services refuse such a day, so the row is moved afterwards. */
export async function expired(decisionId: string): Promise<void> {
  const { withTriggersDisabled } = await import('./triggers');
  const day = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  await withTriggersDisabled('item_decisions', async () => {
    await testDb.$executeRaw`UPDATE item_decisions SET "lastDay" = ${day}::date, "endsAt" = (${day}::date + 1)::timestamp - interval '3 hours', "receivedAt" = "receivedAt" - interval '5 days' WHERE id = ${decisionId}`;
  });
}
/** Answers under content whose findings have no types, then the newer questions. */
const before = (name: string, answers: Record<string, Answer['status']>, more: (fx: OrgFixture, p: string, findingId: string) => Promise<unknown>) => history(name, PRE, async (fx, p) => {
  await publishFixtureContent('0.0.3-fixture');
  await stageIs(fx, p, 'testing');
  for (const [q, status] of Object.entries(answers)) await answer(fx, p, q, { status });
  const f = await old(p);
  await publishFixtureContent('0.0.8-fixture');
  await more(fx, p, f.id);
});

/** The histories, with a question that a card prints in place of one that no card prints, or the other way round: `asked` replaces questions of `Q`. */
export const historiesOf = (asked: Partial<Record<keyof typeof Q, string>> = {}): readonly PaperHistory[] => histories({ ...Q, ...asked });
type Asked = Readonly<Record<keyof typeof Q, string>>;
const histories = (Q: Asked): readonly PaperHistory[] => [
  history('nothing recorded', PRE, async () => undefined),
  // One question, by its answers.
  says('a check not made', Q.check, [NOT_YET]),
  says('a problem found', Q.check, [PROBLEM]),
  says('a problem, then "Not yet"', Q.check, [PROBLEM, NOT_YET]),
  says('a problem, then "Yes" with no result', Q.check, [PROBLEM, YES]),
  says('a problem, then too little information', Q.check, [PROBLEM, LITTLE]),
  says('a problem, too little information, then "Not yet"', Q.check, [PROBLEM, LITTLE, NOT_YET]),
  says('an accepted problem whose answer was withdrawn', Q.check, [PROBLEM], async (fx, p) => { await decide(fx, p, Q.check, 'accepted'); await answer(fx, p, Q.check, { status: 'withdrawn' }); }),
  says('an exception without a letter, and the answer withdrawn', Q.rule, [NOT_YET], async (fx, p) => { await decide(fx, p, Q.rule, 'exception'); await answer(fx, p, Q.rule, { status: 'withdrawn' }); }),
  says('a problem, found again in a check that is not finished', Q.check, [PROBLEM, { status: 'partly', result: 'concern' }]),
  says('a problem, then "Partly" with no result', Q.check, [PROBLEM, { status: 'partly' }]),
  says('a problem, then the answer withdrawn', Q.check, [PROBLEM, { status: 'withdrawn' }]),
  says('a problem, then a clean check', Q.check, [PROBLEM, CLEAN]),
  says('a problem, a clean check, then "Not yet"', Q.check, [PROBLEM, CLEAN, NOT_YET]),
  says('a problem that is said not to apply', Q.check, [PROBLEM, { status: 'not_applicable' }]),
  says('"Not yet", then a problem', Q.check, [NOT_YET, PROBLEM]),
  says('"Not yet", withdrawn', Q.check, [NOT_YET, { status: 'withdrawn' }]),
  says('"Not yet", withdrawn, then a problem', Q.check, [NOT_YET, { status: 'withdrawn' }, PROBLEM]),
  says('"Yes" to a check with no result', Q.check, [YES]),
  says('"Not yet", then "Yes" with no result', Q.check, [NOT_YET, YES]),
  says('a general question, not finished and then "Yes"', Q.general, [{ status: 'partly' }, YES]),
  says('a rule, "Yes" with nothing linked', Q.rule, [NOT_YET, YES]),
  says('a rule, then "Not applicable"', Q.rule, [NOT_YET, { status: 'not_applicable' }]),
  says('a rule, withdrawn', Q.rule, [NOT_YET, { status: 'withdrawn' }]),
  says('a rule that allows no exception', Q.noException, [NOT_YET], undefined, 'testing', POST),
  says('a safeguard that is not due yet', Q.inUse, [NOT_YET], undefined, 'testing', POST),
  // Decisions that stand.
  says('an accepted problem', Q.check, [PROBLEM], (fx, p) => decide(fx, p, Q.check, 'accepted')),
  says('a problem that the project bears itself', Q.check, [PROBLEM], (fx, p) => decide(fx, p, Q.check, 'accepted', { bearer: 'project', inCharge: null, onBehalfOf: null, decidedOn: null })),
  says('decided not to examine', Q.check, [NOT_YET], (fx, p) => decide(fx, p, Q.check, 'not_examining')),
  says('an exception with a last day', Q.rule, [NOT_YET], (fx, p) => decide(fx, p, Q.rule, 'exception', { lastDay: '2099-06-30', noLastDay: false })),
  says('an exception for a part', Q.rule, [NOT_YET], (fx, p) => decide(fx, p, Q.rule, 'exception', { covers: 'part' })),
  says('an exception for a part of what is not due', Q.rule, [NOT_YET], (fx, p) => decide(fx, p, Q.rule, 'exception', { covers: 'not_sure' }), 'concept'),
  says('a waiver with a letter', Q.duty, [], async (fx, p) => {
    const letter = (await addEvidence(fx, p, { kind: 'file', fileName: 'letter.pdf' })).id;
    await answer(fx, p, Q.duty, { status: 'not_yet', waived: true }, { extra: { exception: { ...BOXES, evidenceId: letter }, evidenceIds: [letter] } });
  }),
  says('something not done any more', Q.check, [PROBLEM], (fx, p) => decide(fx, p, Q.check, 'no_longer_applies')),
  says('something not done any more, and checked again without a problem', Q.check, [PROBLEM], async (fx, p) => { await decide(fx, p, Q.check, 'no_longer_applies'); await answer(fx, p, Q.check, CLEAN); }),
  says('a check not made, then a problem that is not done any more', Q.check, [NOT_YET, PROBLEM], (fx, p) => decide(fx, p, Q.check, 'no_longer_applies')),
  says('a check not made, then a problem that a clean check cleared', Q.check, [NOT_YET, PROBLEM, CLEAN]),
  says('work on a question that is not due yet', Q.rule, [NOT_YET], async (fx, p) => addMitigationVersion(fx, await ownFinding(p, Q.rule), { status: 'planned', owner: 'assessor', dueDate: '2026-01-15' }), 'concept'),
  says('work on something not done any more', Q.check, [PROBLEM], async (fx, p) => {
    await addMitigationVersion(fx, await ownFinding(p, Q.check), { status: 'planned', owner: 'assessor', dueDate: '2026-01-15' });
    await decide(fx, p, Q.check, 'no_longer_applies');
  }),
  says('something listed by mistake', Q.general, [NOT_YET], (fx, p) => decide(fx, p, Q.general, 'no_longer_applies', { code: 'recorded_by_mistake' })),
  says('something that cannot be found out', Q.check, [NOT_YET], (fx, p) => decide(fx, p, Q.check, 'cannot_establish')),
  says('the same about a record', Q.record, [NOT_YET], (fx, p) => decide(fx, p, Q.record, 'cannot_establish')),
  says('the same, and then a full answer', Q.check, [NOT_YET], async (fx, p) => { await decide(fx, p, Q.check, 'cannot_establish'); await answer(fx, p, Q.check, CLEAN); }),
  // Decisions that ended.
  says('an accepted problem past its last day', Q.check, [PROBLEM], async (fx, p) => expired((await decide(fx, p, Q.check, 'accepted')).value[0].id)),
  says('an accepted problem that became worse', Q.check, [PROBLEM], async (fx, p) => {
    const [d] = (await decide(fx, p, Q.check, 'accepted')).value;
    await answer(fx, p, Q.check, PROBLEM, { extra: { standing: { decisionId: d.id, reply: 'yes' } } });
  }),
  says('an accepted problem, ended by hand', Q.check, [PROBLEM], async (fx, p) => end(fx, p, (await decide(fx, p, Q.check, 'accepted')).value[0].id)),
  says('an accepted problem, then a clean check', Q.check, [PROBLEM], async (fx, p) => { await decide(fx, p, Q.check, 'accepted'); await answer(fx, p, Q.check, CLEAN); }),
  says('the project\'s own risk, and then in use', Q.check, [PROBLEM], async (fx, p) => {
    await decide(fx, p, Q.check, 'accepted', { bearer: 'project', inCharge: null, onBehalfOf: null, decidedOn: null });
    await stageIs(fx, p, 'deployed');
  }),
  says('not to be examined, and the stage was emptied', Q.check, [NOT_YET], async (fx, p) => { await decide(fx, p, Q.check, 'not_examining'); await stageIs(fx, p, null); }),
  says('an exception that does not cover everything', Q.rule, [NOT_YET], async (fx, p) => {
    const [d] = (await decide(fx, p, Q.rule, 'exception')).value;
    await answer(fx, p, Q.rule, { status: 'not_yet' }, { extra: { standing: { decisionId: d.id, reply: 'no' } } });
  }),
  says('a waiver ended by hand', Q.duty, [{ status: 'not_yet', waived: true }], async (fx, p) => end(fx, p, (await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p } })).id)),
  says('a waiver past its last day', Q.duty, [{ status: 'not_yet', waived: true }], async (_fx, p) => expired((await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p } })).id)),
  says('a waiver, then "Not yet"', Q.duty, [{ status: 'not_yet', waived: true }, NOT_YET]),
  says('a waiver, then "Yes"', Q.duty, [{ status: 'not_yet', waived: true }, YES]),
  // Personal data.
  says('consent not asked any more', Q.gated, [NOT_YET], (fx, p) => gate(fx, p, 'no')),
  says('consent asked although the answer is "No"', Q.gated, [NOT_YET], async (fx, p) => {
    await testDb.projectMetadata.updateMany({ where: { projectId: p }, data: { processesPersonalData: true } });
    await gate(fx, p, 'no');
  }),
  // Another version of the questions.
  history('answered in another form', POST, async (fx, p) => {
    await stageIs(fx, p, 'deployed');
    await answer(fx, p, Q.inUse, NOT_YET);
    await publishFixtureContent('0.0.9-fixture');
    await answer(fx, p, Q.inUse, NOT_YET);
  }),
  history('raised again on another finding, because the question moved to another risk area', PRE, async (fx, p) => {
    await stageIs(fx, p, 'testing');
    await answer(fx, p, 'Q-PP-20', NOT_YET);
    await answer(fx, p, 'Q-PP-20', CLEAN);
    await publishFixtureContent('0.0.9-fixture');
    await answer(fx, p, 'Q-PP-20', NOT_YET);
  }),
  // The project's form.
  says('a stage that was set back', Q.beforeUse, [NOT_YET], (fx, p) => stageIs(fx, p, 'development'), 'testing', IN),
  says('an archived project with a last day since', Q.check, [PROBLEM], async (fx, p) => {
    await decide(fx, p, Q.check, 'accepted');
    await testDb.project.update({ where: { id: p }, data: { archivedAt: new Date() } });
  }),
  // Work on it.
  says('a problem, work done and confirmed by nobody', Q.check, [PROBLEM], async (fx, p) => addMitigationVersion(fx, await ownFinding(p, Q.check), { status: 'done', owner: 'assessor', dueDate: '2026-12-20', evidenceIds: [(await addEvidence(fx, p, { kind: 'file' })).id] })),
  says('two questions of one finding, one accepted', Q.check, [PROBLEM], async (fx, p) => { await answer(fx, p, Q.check2, PROBLEM); await decide(fx, p, Q.check, 'accepted'); }),
  // Raised by hand.
  history('raised by the team, open', PRE, (fx, p) => addFinding(fx, p, { stage: PRE, source: 'team', riskArea: 'PP-01' })),
  history('raised by the team, accepted', PRE, async (fx, p) => { await stageIs(fx, p, 'testing'); await decideOnFinding(fx, p, (await addFinding(fx, p, { stage: PRE, source: 'team', riskArea: 'PP-01' })).id); }),
  history('raised by the team, accepted past its last day', PRE, async (fx, p) => {
    await stageIs(fx, p, 'testing');
    await expired((await decideOnFinding(fx, p, (await addFinding(fx, p, { stage: PRE, source: 'team', riskArea: 'PP-01' })).id)).value[0].id);
  }),
  history('raised by the team, accepted for the project itself, and the stage was emptied', PRE, async (fx, p) => {
    await stageIs(fx, p, 'testing');
    await decideOnFinding(fx, p, (await addFinding(fx, p, { stage: PRE, source: 'team', riskArea: 'PP-01' })).id, { bearer: 'project', inCharge: null, onBehalfOf: null, decidedOn: null });
    await stageIs(fx, p, null);
  }),
  history('raised by the team, withdrawn', PRE, async (fx, p) => addFindingEvent(fx, (await addFinding(fx, p, { stage: PRE, source: 'team', riskArea: 'PP-01' })).id, { kind: 'withdrawn' })),
  // From before findings had types.
  before('older, open', { [Q.check]: 'not_yet', [Q.check2]: 'partly' }, async () => undefined),
  before('older, one question on a newer finding', { [Q.check]: 'not_yet', [Q.check2]: 'partly' }, (fx, p) => answer(fx, p, Q.check, NOT_YET)),
  before('older, all on newer findings', { [Q.check]: 'not_yet', [Q.check2]: 'partly' }, async (fx, p) => { await answer(fx, p, Q.check, NOT_YET); await answer(fx, p, Q.check2, NOT_YET); }),
  before('older, closed by work', { [Q.check]: 'not_yet' }, async (fx, p, f) => addMitigationVersion(fx, f, { status: 'done', owner: 'assessor', dueDate: '2026-12-20', evidenceIds: [(await addEvidence(fx, p, { kind: 'file' })).id] })),
  before('older, accepted with no day', { [Q.check]: 'not_yet', [Q.check2]: 'partly' }, (fx, _p, f) => addAcceptedRisk(fx, f, {})),
  before('older, accepted with a day that passed', { [Q.check]: 'not_yet' }, (fx, _p, f) => addAcceptedRisk(fx, f, { lookAgainOn: '2026-01-31' })),
  before('older, accepted, one question on a newer finding', { [Q.check]: 'not_yet', [Q.check2]: 'partly' }, async (fx, p, f) => { await addAcceptedRisk(fx, f, {}); await answer(fx, p, Q.check, PROBLEM); }),
  before('older, accepted and opened again', { [Q.check]: 'not_yet', [Q.check2]: 'partly' }, async (fx, _p, f) => { await addAcceptedRisk(fx, f, {}); await addFindingEvent(fx, f, { kind: 'reopened' }); }),
  before('older, accepted and accepted again', { [Q.check]: 'not_yet' }, async (fx, p, f) => { await addAcceptedRisk(fx, f, {}); await addFindingEvent(fx, f, { kind: 'reopened' }); await decideOnFinding(fx, p, f); }),
];
export const HISTORIES = historiesOf();
