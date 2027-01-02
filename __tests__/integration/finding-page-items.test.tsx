import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { randomUUID } from 'node:crypto';
import { runningContent } from '@/lib/content/loader';
import type { OrgRole } from '@prisma/client';
import type { Identity } from '@/lib/auth/identity';
import { addMitigation, listFindings } from '@/lib/data/findings';
import { loadFindingPage, type FindingPageData } from '@/lib/findings/pageData';
import { offersOf } from '@/components/findings/FindingQuestions';
import { decode } from '@/__tests__/helpers/markup';
import { firstUseProblems } from '../helpers/firstUseMarkup';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent as publishFixtureContent } from '../helpers/content';
import { answer, BOXES, decide, decideOnFinding, end, stageIs } from '../helpers/itemSave';
import { addAcceptedRisk, addFinding, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/x',
}));
/** What the running content lists of a question as asked otherwise since a version: no fixture lists any. */
const listed = vi.hoisted(() => ({ entries: {} as Record<string, unknown> }));
vi.mock('@/lib/question/changedSince', async (original) => {
  const real = await original<typeof import('@/lib/question/changedSince')>();
  const askedOtherwise: typeof real.askedOtherwise = (now, ...rest) => real.askedOtherwise({ askedOtherwise: (listed.entries[(now as { id?: string }).id ?? ''] ?? now.askedOtherwise) as typeof now.askedOtherwise }, ...rest);
  return { ...real, askedOtherwise };
});
const { FindingPageView } = await import('@/components/findings/FindingPageView');

/** The page of one finding of open questions (FR-FND-01, FR-FND-05), from what the team saved. */
let fx: OrgFixture;
let p: string;
beforeAll(async () => { await resetDb(); fx = await buildOrg(); });
beforeEach(async () => { listed.entries = {}; await publishFixtureContent('0.0.8-fixture'); p = (await addProject(fx)).id; await stageIs(fx, p, 'testing'); });

const identity = (role: OrgRole): Identity => ({ userId: fx.members[role].userId, email: fx.members[role].email, name: fx.members[role].name, platformRole: 'assessor', mustChangePassword: false });
async function load(at: { q?: string; id?: string }, role: OrgRole = 'owner'): Promise<FindingPageData> {
  const findingId = at.id ?? (await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, questionId: at.q, type: { not: null } }, orderBy: { number: 'desc' } })).areaFindingId;
  return loadFindingPage(ctxFor(fx, role), identity(role), { projectId: p, findingId });
}
const markup = (d: FindingPageData) => renderToStaticMarkup(<FindingPageView data={d} />);
const text = (d: FindingPageData): string => decode(markup(d).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').replace(/ ([.,:])/g, '$1');
const offers = (d: FindingPageData) => offersOf(d.items!).map((o) => o.kind);
const mitigate = async (findingId: string, status: 'done' | 'planned') => {
  const b = { requestId: randomUUID(), what: 'Keep a log.', ownerUserId: fx.members.owner.userId, dueDate: '2099-01-01', status, followsControl: null, closureNote: status === 'done' ? 'Kept in the repository.' : null, cancelReason: null, evidenceIds: [] };
  await addMitigation(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId, role: 'owner' }, { ...b, projectId: p, findingId }, randomUUID());
};

describe('a question on the page of its finding', () => {
  it('says how it stands, what the team answered, since when it counts, and what settles it', async () => {
    await stageIs(fx, p, 'concept');
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    await stageIs(fx, p, 'testing');
    const t = text(await load({ q: 'Q-IP-21' }));
    expect(t).toMatch(/What is in this finding .+ Open · Your team answered "[^"]+" on \d+ \w+ \d{4}\. Its moment came on \d+ \w+ \d{4}, when your project form gave the development status "Testing"\. This closes when the answer is "Yes" or "Not applicable"\./);
    expect(t).toContain('Answer again');
    const reader = text(await load({ q: 'Q-IP-21' }, 'viewer'));
    expect(reader).not.toContain('Answer again');
    expect(reader).toContain('Open the question');
    expect(text(await load({ q: 'Q-IP-21' }, 'assessor')), 'an Assessor may answer').toContain('Answer again');
  });
  it('offers the controls of its area for a check not made, on the page and in the form, and none for a problem that was found', async () => {
    const area = (id: string) => runningContent().areas.get(id)!.controls!;
    const plan = (findingId: string, followsControl: string) => {
      const b = { requestId: randomUUID(), what: 'Follow it.', ownerUserId: fx.members.owner.userId, dueDate: '2099-01-01', status: 'planned' as const, followsControl, closureNote: null, cancelReason: null, evidenceIds: [] };
      return addMitigation(ctxFor(fx, 'owner'), { userId: fx.members.owner.userId, role: 'owner' }, { ...b, projectId: p, findingId }, randomUUID());
    };
    await answer(fx, p, 'Q-PP-09', { status: 'not_yet' });
    const open = await load({ q: 'Q-PP-09' });
    const own = area(open.detail.riskArea!);
    expect(open.controls.map((c) => c.id).sort()).toEqual([...own].sort());
    expect(text(open)).toContain(open.controls[0].name);
    await expect(plan(open.detail.id, own[0])).resolves.toMatchObject({ value: { followsControl: own[0] } });

    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
    const problem = await load({ id: (await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, type: 'concern' } })).areaFindingId });
    expect(problem.controls).toEqual([]);
    await expect(plan(problem.detail.id, area(problem.detail.riskArea!)[0])).rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'followsControl' }] } });
  });
  it.each([['not_done_any_more', 'No longer applies'], ['recorded_by_mistake', 'Listed by mistake']] as const)('one that was decided over (%s) says so, and then what the team answered since', async (code, words) => {
    await answer(fx, p, 'Q-PP-09', { status: 'done', result: 'concern' });
    const { areaFindingId: id } = await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, type: 'concern' } });
    await decide(fx, p, 'Q-PP-09', 'no_longer_applies', { code });
    const said = async () => text(await load({ id })).split('What is in this finding')[1].slice(0, 400);
    expect(await said()).toContain(words);
    expect(await said()).not.toContain('Your team answered');
    await answer(fx, p, 'Q-PP-09', { status: 'not_yet' });
    expect(await said()).toMatch(new RegExp(`${words} · Your team answered "[^"]+" on \\d+ \\w+ \\d{4}, after this was recorded\\.`));
    await answer(fx, p, 'Q-PP-09', { status: 'withdrawn' });
    expect(await said()).toMatch(new RegExp(`${words} · The answer was withdrawn on `));
    // The answer that the decision was made about is not one given since, also where both have the same time.
    const d = await load({ id });
    const [i] = d.items!.list;
    const same = { ...d, items: { ...d.items!, list: [{ ...i, latest: { ...i.latest, word: 'Yes', at: i.decision!.receivedAt }, withdrawnAt: null }] } } as FindingPageData;
    expect(text(same).split('What is in this finding')[1].slice(0, 400)).not.toContain('after this was recorded');
  });
  it('a problem: names it once, says when it was found, and that a later answer did not check it', async () => {
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
    await answer(fx, p, 'Q-PP-04', { status: 'not_yet' });
    const d = await load({ id: (await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, type: 'concern' } })).areaFindingId });
    const t = text(d);
    expect(markup(d).split('finding-questions')[1].split('</ul>')[0]).not.toContain('<h3>');
    expect(t).toMatch(/Found on \d+ \w+ \d{4}\. Your team answered "[^"]+" on .+? Not checked again since\. This closes when the answer is "Yes" and the result is that nothing concerns your team/);
  });
  it('says what a later check showed, on the question and in the history', async () => {
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'too_little' });
    const id = (await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, type: 'concern' } })).areaFindingId;
    const label = (meaning: string) => runningContent().questions.get('Q-PP-04')!.answerParts!.find((x) => x.id === 'result')!.choices!.find((c) => c.meaning === meaning)!.label;
    const t = text(await load({ id }));
    expect(t).toMatch(/Found on \d+ \w+ \d{4}\. Your team answered "[^"]+" on \d+ \w+ \d{4}\. Result: "/);
    expect(t).toContain(`Result: "${label('too_little')}".`);
    const log = t.split(' History ')[1];
    expect(['concern', 'too_little'].map((x) => log.includes(`" with the result "${label(x)}":`))).toEqual([true, true]);
    // An answer with no result has none to say.
    await answer(fx, p, 'Q-PP-04', { status: 'not_yet' });
    expect(text(await load({ id })).split(' History ')[0]).not.toContain('Result: "');
  });
  it('says what a check showed beside the answer that settled the question, and beside one given after a decision', async () => {
    const label = (id: string, meaning: string) => runningContent().questions.get(id)!.answerParts!.find((x) => x.id === 'result')!.choices!.find((c) => c.meaning === meaning)!.label;
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'none' });
    const { areaFindingId: id } = await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, questionId: 'Q-PP-04', type: 'concern' } });
    expect(text(await load({ id })).split(' History ')[0]).toContain(`Result: "${label('Q-PP-04', 'none')}".`);
    await answer(fx, p, 'Q-PP-09', { status: 'done', result: 'concern' });
    const { areaFindingId: over } = await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, questionId: 'Q-PP-09', type: 'concern' } });
    await decide(fx, p, 'Q-PP-09', 'no_longer_applies', { code: 'recorded_by_mistake' });
    await answer(fx, p, 'Q-PP-09', { status: 'done', result: 'too_little' });
    expect(text(await load({ id: over })).split(' History ')[0]).toMatch(new RegExp(`after this was recorded\\. Result: "${label('Q-PP-09', 'too_little').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\.`));
  });
  it('says of an answer that its question changed after it, and nothing where it did not', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    const said = async () => text(await load({ q: 'Q-IP-21' })).includes('This question changed after your team answered it.');
    expect(await said()).toBe(false);
    const entry = { in: ['0.0.8-fixture'], changed: ['text'] };
    for (const [entries, expected] of [[[{ ...entry, answers: ['not_yet'] }], true], [[entry], true], [[{ ...entry, answers: ['done'] }], false], [[{ ...entry, in: ['0.0.7-fixture'] }], false]] as const) {
      listed.entries = { 'Q-IP-21': entries };
      expect(await said(), JSON.stringify(entries)).toBe(expected);
    }
    listed.entries = { 'Q-IP-21': [{ ...entry, answers: ['partly'] }] };
    await answer(fx, p, 'Q-IP-21', { status: 'partly' });
    expect(await said(), 'by the answer that was given').toBe(true);
    listed.entries = { 'Q-IP-18': [entry] };
    expect(await said(), 'another question').toBe(false);
  });
  it('a problem: a check with too little information is a check, whatever was answered after it', async () => {
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'too_little' });
    const page = async () => text(await load({ id: (await testDb.findingLine.findFirstOrThrow({ where: { projectId: p, type: 'concern' } })).areaFindingId }));
    expect(await page()).not.toContain('Not checked again since.');
    await answer(fx, p, 'Q-PP-04', { status: 'not_yet' });
    expect(await page()).not.toContain('Not checked again since.');
  });
  it('without a stage: says that every question counts as open, and where to give the stage', async () => {
    await stageIs(fx, p, null);
    await answer(fx, p, 'Q-PO-03', { status: 'not_yet' });
    expect(text(await load({ q: 'Q-PO-03' }))).toContain('Your project form gives no development status, so every question here counts as due now.');
  });
  it('has a place under the heading of the mitigations for the line of a save whose button left the page', async () => {
    await answer(fx, p, 'Q-PO-03', { status: 'not_yet' });
    expect(markup(await load({ q: 'Q-PO-03' }))).toMatch(/<h2 id="[^"]+" tabindex="-1">Mitigations<\/h2><div aria-live="polite"/i);
  });
  it('not examined: asks for a result only where the question asks for one', async () => {
    await answer(fx, p, 'Q-PP-09', { status: 'not_yet' });
    await answer(fx, p, 'Q-PP-01', { status: 'not_yet' });
    expect(text(await load({ q: 'Q-PP-09' }))).toContain('With no result, or with too little information to say, it stays open.');
    const t = text(await load({ q: 'Q-PP-01' }));
    expect(t).toContain('This closes when the check is finished and the answer is "Yes", or when the answer is "Not applicable".');
    expect(t).not.toContain('With no result');
  });
  it('that is not due says when it will count', async () => {
    await answer(fx, p, 'Q-PO-03', { status: 'not_yet' });
    expect(text(await load({ q: 'Q-PO-03' }))).toContain('Counts as open once the system is in use · Your team answered');
  });
  it('whose answer was withdrawn stays, and says so', async () => {
    await answer(fx, p, 'Q-PP-21', { status: 'not_yet' });
    await answer(fx, p, 'Q-PP-21', { status: 'withdrawn' });
    expect(text(await load({ q: 'Q-PP-21' }))).toContain('The answer was withdrawn. The question stays here until a new answer settles it.');
  });
});

describe('a decision on the page', () => {
  it('that holds shows who carries it, for whom, why and until when, to a person who may decide nothing', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    await decide(fx, p, 'Q-IP-21', 'accepted', { reason: 'Checked by hand.', reference: 'M-7' });
    const d = await load({ q: 'Q-IP-21' }, 'viewer');
    const t = text(d);
    expect(t).toContain('Accepted as a risk until 30 Jun 2099');
    expect(t).toMatch(new RegExp(`Who is affected if it goes wrong Other people Accepted for them by Head of the clinic, on 1 Dec 2026 For whom The patients of the clinic Decided by ${fx.members.owner.name}, .*? on \\d+ \\w+ \\d{4} Why Checked by hand\\. Reference M-7`));
    expect(t).toContain('Only Owners and Admins can record a decision here.');
    expect(markup(d)).not.toContain('<button');
  });
  it('that ended says what it was and what ended it', async () => {
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
    await decide(fx, p, 'Q-PP-04', 'accepted');
    const standing = (await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p } })).id;
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' }, { by: 'assessor', extra: { standing: { decisionId: standing, reply: 'not_sure' } } });
    expect(text(await load({ q: 'Q-PP-04' }))).toMatch(new RegExp(`It was recorded as an accepted risk on .+?\\. That ended on .+?, when ${fx.members.assessor.name} answered that the problem is, or may be, worse than what was accepted\\.`));
  });
  it('that ended with the answer it came with says that the answer was withdrawn', async () => {
    await answer(fx, p, 'Q-PP-13', { status: 'not_yet', waived: true });
    await answer(fx, p, 'Q-PP-13', { status: 'withdrawn' });
    const t = text(await load({ q: 'Q-PP-13' }));
    expect(t).toMatch(/A waiver was recorded on .+?\. That ended on .+?, when the answer was withdrawn\./);
    expect(t).not.toContain('Withdrawn"');
  });
  it('that ended can still be read: who carried it, who decided, why and until when', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'partly' });
    await decide(fx, p, 'Q-IP-21', 'accepted', { reason: 'Checked by hand.' });
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    const html = markup(await load({ q: 'Q-IP-21' }));
    const earlier = html.split('1 earlier decision')[1]!.split('</details>')[0];
    expect(earlier).toContain('Checked by hand.');
    expect(earlier).toMatch(/Last day<\/dt><dd>30 Jun 2099/);
    expect(html.split('Checked by hand.')).toHaveLength(2);
  });
  it('whose texts were erased keeps the day on which the person in charge accepted it', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    await decide(fx, p, 'Q-IP-21', 'accepted');
    const d = await load({ q: 'Q-IP-21' });
    const i = d.items!.list[0];
    const erased = { ...i.decision!, texts: Object.fromEntries(Object.keys(i.decision!.texts!).map((k) => [k, null])), textsErased: { erasedOn: '2027-01-05T08:00:00.000Z' } } as unknown as typeof i.decision;
    expect(text({ ...d, items: { ...d.items!, list: [{ ...i, decision: erased }] } })).toContain('Accepted for them by (text erased), on 1 Dec 2026');
  });
  it('that somebody ended by hand gives the reason', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    await decide(fx, p, 'Q-IP-21', 'accepted');
    await end(fx, p, (await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p } })).id);
    expect(text(await load({ q: 'Q-IP-21' }))).toMatch(new RegExp(`${fx.members.owner.name} ended it on \\d+ \\w+ \\d{4}\\. It ends\\.`));
  });
  it('that waits for the stage says so, and can still be ended', async () => {
    await answer(fx, p, 'Q-PP-09', { status: 'not_yet' });
    await decide(fx, p, 'Q-PP-09', 'not_examining');
    await stageIs(fx, p, null);
    const d = await load({ q: 'Q-PP-09' });
    expect(text(d)).toContain('It does not count at the moment, because your project form gives no development status.');
    expect(text(d)).toContain('End this decision:');
    expect(markup(d).replace(/<details[\s\S]*?<\/details>/g, '')).toContain('What your team does while this is not examined');
  });
  it('an exception for a part stands beside the open question, and says that no letter is linked', async () => {
    await answer(fx, p, 'Q-PP-21', { status: 'partly' }, { extra: { exception: { ...BOXES, covers: 'part' } } });
    const t = text(await load({ q: 'Q-PP-21' }));
    expect(t).toContain('Still open. An exception does not, or may not, cover everything');
    expect(t).toContain('Covers everything still missing No, only a part');
    expect(t).toContain('No letter is linked. Only your team\'s word stands for this.');
  });
});

describe('what may be recorded instead', () => {
  it('follows the type of the finding', async () => {
    for (const [q, status] of [['Q-IP-21', 'not_yet'], ['Q-PP-09', 'not_yet'], ['Q-PP-21', 'not_yet'], ['Q-PO-22', 'not_yet']] as const) await answer(fx, p, q, { status });
    expect(offers(await load({ q: 'Q-IP-21' }))).toEqual(['accepted', 'no_longer_applies']);
    expect(offers(await load({ q: 'Q-PP-09' }))).toEqual(['not_examining', 'no_longer_applies']);
    expect(offers(await load({ q: 'Q-PP-21' }))).toEqual(['exception', 'no_longer_applies']);
    expect(offers(await load({ q: 'Q-PO-22' }))).toEqual(['no_longer_applies']);
    const says = async (q: string, role: OrgRole = 'owner') => text(await load({ q }, role)).split('Record a decision instead')[1];
    expect(await says('Q-PO-22')).not.toContain('record it here');
    // Only where such a decision exists: nobody can record why the work on a rule is not done.
    expect(await says('Q-IP-21')).toContain('an Owner or Admin can record why');
    expect(await says('Q-PP-09')).toContain('an Owner or Admin can record why');
    expect(await says('Q-PO-22')).not.toContain('can record why');
    expect(await says('Q-PP-21')).not.toContain('can record why');
    expect(await says('Q-PP-21', 'viewer')).toContain('Owners, Admins and Assessors can record an exception here.');
    expect(await says('Q-PP-21', 'viewer')).not.toContain('record it here');
    expect(await says('Q-PP-21', 'viewer')).not.toContain('Only Owners and Admins can record a decision here.');
  });
  it('an assessor may record an exception and nothing else', async () => {
    await answer(fx, p, 'Q-PP-21', { status: 'not_yet' });
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    const d = await load({ q: 'Q-PP-21' }, 'assessor');
    expect(offers(d)).toEqual(['exception']);
    expect(text(d)).toContain('You can record an exception. Only Owners and Admins can record that a question no longer applies.');
    expect(offers(await load({ q: 'Q-IP-21' }, 'assessor'))).toEqual([]);
  });
  it('says before anybody types that a system in use cannot be left unexamined', async () => {
    await answer(fx, p, 'Q-PP-09', { status: 'not_yet' });
    await stageIs(fx, p, 'deployed');
    const d = await load({ q: 'Q-PP-09' });
    expect(offers(d)).toEqual(['no_longer_applies']);
    expect(text(d)).toContain('You cannot decide to go on without examining this, because your project form says that the system is in use.');
    expect(text(d)).not.toContain('can record why');
  });
  it('offers nothing once everything is over, and keeps the settled question with its answer', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    await answer(fx, p, 'Q-IP-21', { status: 'done' });
    const d = await load({ q: 'Q-IP-21' });
    expect(offers(d)).toEqual([]);
    expect(d.takesWork).toBe(false);
    const t = text(d);
    expect(t).toContain('Closed by an answer · Your team answered');
    expect(t).not.toContain('Record a decision instead');
    expect(t).not.toContain('Add a mitigation');
  });
  it('an archived project offers nothing and says that the days stand still', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    await testDb.project.update({ where: { id: p }, data: { archivedAt: new Date() } });
    const d = await load({ q: 'Q-IP-21' });
    expect(offers(d)).toEqual([]);
    expect(text(d)).toContain('While the project is archived, no decision can be recorded and none ends.');
  });
});

describe('work and history', () => {
  it('a mitigation that is done says what the answer is now, also where it says "Done" or changed since', async () => {
    await answer(fx, p, 'Q-PP-04', { status: 'done', result: 'concern' });
    const { id } = (await load({ q: 'Q-PP-04' })).detail;
    await mitigate(id, 'done');
    const t = text(await load({ id }));
    expect(t).toMatch(/Done on \d+ \w+ \d{4}\. The question has not been answered again since\. Answer again/);
    expect(text(await load({ id }, 'assessor'))).toMatch(/not been answered again since\. Answer again/);
    expect(text(await load({ id }, 'viewer'))).toMatch(/not been answered again since\. Open the question/);
    expect(t).not.toContain('still says');
    await answer(fx, p, 'Q-PP-04', { status: 'partly' });
    expect(text(await load({ id }))).toMatch(/Done on \d+ \w+ \d{4}\. Your team answered "[^"]+" on \d+ \w+ \d{4}, and the question is still open\./);
  });
  it('a mitigation that is done says that the answer has not changed', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    await mitigate((await load({ q: 'Q-IP-21' })).detail.id, 'done');
    expect(text(await load({ q: 'Q-IP-21' }))).toMatch(/Done on \d+ \w+ \d{4}\. The question has not been answered again since\. Answer again/);
  });
  it('work goes on while a risk is accepted, and can only be ended once nothing is open', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' });
    const { id } = (await load({ q: 'Q-IP-21' })).detail;
    await mitigate(id, 'planned');
    await decide(fx, p, 'Q-IP-21', 'accepted');
    expect(text(await load({ id }))).toContain('Add a mitigation');
    await answer(fx, p, 'Q-IP-21', { status: 'done' });
    const t = text(await load({ id }));
    expect(t).toContain('No question of this finding is open any more. Mark the mitigation done, or cancel it.');
    expect(t).toContain('Update this mitigation');
    expect(t).not.toContain('Add a mitigation');
  });
  it('the history names who answered and who decided, in the order of time', async () => {
    await answer(fx, p, 'Q-IP-21', { status: 'not_yet' }, { by: 'assessor' });
    await decide(fx, p, 'Q-IP-21', 'accepted');
    await answer(fx, p, 'Q-IP-21', { status: 'done' }, { by: 'admin' });
    const t = text(await load({ q: 'Q-IP-21' })).split(' History ')[1];
    const at = [`${fx.members.assessor.name} answered`, `${fx.members.owner.name} accepted it as a risk until 30 Jun 2099:`, `${fx.members.admin.name} answered`].map((x) => t.indexOf(x));
    expect(at.every((x) => x >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
  it('the history tells the kinds of a decision apart, and names the last day of one', async () => {
    const log = async (q: string) => text(await load({ q })).split(' History ')[1];
    await answer(fx, p, 'Q-IP-18', { status: 'not_yet' });
    await decide(fx, p, 'Q-IP-18', 'not_examining', { lastDay: '2099-06-30' });
    expect(await log('Q-IP-18')).toContain('recorded the decision not to examine it until 30 Jun 2099:');
    for (const [q, code, words, other] of [['Q-PP-04', 'recorded_by_mistake', 'recorded that it was listed by mistake:', 'no longer applies'], ['Q-PP-09', 'not_done_any_more', 'recorded that it no longer applies:', 'by mistake']]) {
      await answer(fx, p, q, { status: 'done', result: 'concern' });
      await decide(fx, p, q, 'no_longer_applies', { code });
      const t = await log(q);
      expect(t).toContain(words);
      expect(t).not.toContain(other);
    }
  });
  it('explains each term where it is first used', async () => {
    for (const q of ['Q-IP-21', 'Q-PP-09', 'Q-PP-21']) await answer(fx, p, q, { status: 'not_yet' });
    // The team's own answer is quoted in its question's words, and a control has a name of its own: neither is the page's use of a term.
    const quoted = (x: string) => x.includes('Your team answered') || /\(C-\d+\)$/.test(x);
    for (const q of ['Q-IP-21', 'Q-PP-09', 'Q-PP-21']) expect([q, firstUseProblems(markup(await load({ q }))).filter((x) => !quoted(x.text))]).toEqual([q, []]);
  });
});

describe('a finding from before findings had types', () => {
  const old = async (q: string, status: 'partly' | 'not_yet') => {
    await publishFixtureContent('0.0.3-fixture');
    await answer(fx, p, q, { status });
    await publishFixtureContent('0.0.8-fixture');
    return (await listFindings(ctxFor(fx, 'owner'), p)).find((f) => f.source === 'area')!.id;
  };
  it('says before the work what closing it does to a question that is still short', async () => {
    const id = await old('Q-PP-15', 'not_yet');
    const t = text(await load({ id }));
    expect(t).toContain('A question that is still answered "Not yet" or "Partly" can then be listed again in a new finding.');
    expect(t).toContain('Accept as a risk');
  });
  it('cannot be accepted while it holds a rule-bound question, and says why', async () => {
    const id = await old('Q-PP-21', 'not_yet');
    const t = text(await load({ id }));
    expect(t).toContain('cannot be accepted as a risk while it is not settled');
    expect(t).toContain(`It is about this question: "${runningContent().questions.get('Q-PP-21')!.text}"`);
    expect(t).not.toContain('Accept as a risk');
  });
  it('that is accepted until a day shows the decision, takes work, and can be opened again', async () => {
    const id = await old('Q-PP-15', 'not_yet');
    await decideOnFinding(fx, p, id);
    const t = text(await load({ id }));
    expect(t).toContain('Accepted for them by Head of the clinic');
    expect(t).toContain('Accept it again');
    expect(t).toContain('Reopen this finding');
    expect(t).toContain('Add a mitigation');
    expect(t).toContain('accepted it as a risk until 30 Jun 2099: this finding');
  });
  it('says that it is from before, beside a newer finding of the same area', async () => {
    expect(text(await load({ id: await old('Q-PP-15', 'not_yet') }))).toContain('An older finding, from before findings were grouped by kind');
  });
  it('whose acceptance came to its end says so, and shows the decision', async () => {
    const id = await old('Q-PP-15', 'not_yet');
    await decideOnFinding(fx, p, id);
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2099-07-02T09:00:00Z') });
    try {
      const t = text(await load({ id }));
      expect(t).toMatch(/It was recorded as an accepted risk on .+?\. That ended after 30 Jun 2099, its last day\./);
      expect(t).toContain('Accepted for them by');
      expect(t).not.toContain('does not count at the moment');
    } finally { vi.useRealTimers(); }
    await end(fx, p, (await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p } })).id);
    await stageIs(fx, p, null);
    const d = await load({ id });
    expect(d.whole).toMatchObject({ waits: null, ended: { how: 'ended' } });
    expect(text(d)).toMatch(new RegExp(`${fx.members.owner.name} ended it on`));
  });
  it('borne by the project itself ended when the system came into use', async () => {
    const id = await old('Q-PP-15', 'not_yet');
    await decideOnFinding(fx, p, id, { bearer: 'project', inCharge: null, onBehalfOf: null, decidedOn: null });
    await stageIs(fx, p, 'deployed');
    expect(text(await load({ id }))).toMatch(/That ended on .+?, when your project form said that the system is in use\./);
  });
  it('borne by the project itself and ended by hand does not read as waiting once the form gives no stage', async () => {
    const id = await old('Q-PP-15', 'not_yet');
    await decideOnFinding(fx, p, id, { bearer: 'project', inCharge: null, onBehalfOf: null, decidedOn: null });
    await stageIs(fx, p, null);
    expect((await load({ id })).whole).toMatchObject({ waits: { kind: 'accepted' }, ended: null });
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2099-07-02T09:00:00Z') });
    try { expect((await load({ id })).whole, 'its last day has passed').toMatchObject({ waits: null, ended: { how: 'last_day' } }); } finally { vi.useRealTimers(); }
    await end(fx, p, (await testDb.itemDecision.findFirstOrThrow({ where: { projectId: p } })).id);
    expect((await load({ id })).whole).toMatchObject({ waits: null, ended: { how: 'ended' } });
  });
  it('accepted before findings had types: tells each person what they can do, and why a rule bars it', async () => {
    const accepted = async (q: string, again: string | null) => {
      const id = await old(q, 'not_yet');
      await addAcceptedRisk(fx, id, again === null ? {} : { lookAgainOn: again });
      return id;
    };
    const free = await accepted('Q-PP-15', null);
    expect(text(await load({ id: free }))).toContain('It still counts as closed. Accept it again with a last day, or reopen it.');
    expect(text(await load({ id: free }, 'assessor'))).toContain('It still counts as closed. You can reopen it. An Owner or Admin can also accept it again with a last day.');
    expect(text(await load({ id: free }, 'viewer'))).toContain('It still counts as closed. An Owner or Admin can accept it again with a last day. An Owner, Admin or Assessor can reopen it.');
    p = (await addProject(fx)).id;
    const bound = text(await load({ id: await accepted('Q-PP-21', null) }));
    expect(bound).toContain('It still counts as closed. You can reopen it.');
    expect(bound).not.toContain('Accept it again');
    expect(bound).toContain('cannot be accepted as a risk while it is not settled');
    p = (await addProject(fx)).id;
    const due = await accepted('Q-PP-15', '2026-12-01');
    expect(text(await load({ id: due }))).toContain('to be checked again on 1 Dec 2026');
    p = (await addProject(fx)).id;
    const later = await accepted('Q-PP-15', '2098-12-01');
    expect((await load({ id: later })).whole!.renew).toBeNull();
  });
  it('in an archived project says why nothing is offered', async () => {
    const id = await old('Q-PP-15', 'not_yet');
    await testDb.project.update({ where: { id: p }, data: { archivedAt: new Date() } });
    expect(text(await load({ id })).split('Other ways to change this finding')[1]).toMatch(/^ While the project is archived, no decision can be recorded/);
  });
  it('whose questions have moved names the newer finding and offers nothing', async () => {
    const id = await old('Q-PP-15', 'not_yet');
    await answer(fx, p, 'Q-PP-15', { status: 'partly' });
    const d = await load({ id });
    expect(d.detail.state).toBe('moved');
    expect(markup(d)).toContain(`/findings/${d.movedTo[0].id}"`);
    expect(text(d)).not.toContain('Other ways to change this finding');
  });
  it('one raised by hand can be accepted in the same way', async () => {
    const f = await addFinding(fx, p, { stage: 'pre-processing', source: 'team', riskArea: 'PP-05' });
    expect(text(await load({ id: f.id }))).toContain('Accept as a risk');
    expect(text(await load({ id: f.id }))).not.toContain('is then listed again');
  });
});

describe('a finding that a member raised in a risk area', () => {
  it('names the area in words', async () => {
    const team = await addFinding(fx, p, { stage: 'pre-processing', source: 'team', riskArea: 'PP-05' });
    const d = await load({ id: team.id });
    const name = runningContent().areas.get('PP-05')!.name;
    expect(d.riskAreaName).toBe(name);
    expect(text(d)).toContain(name);
  });
});
