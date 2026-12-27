import { randomUUID } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgRole } from '@prisma/client';
import type { SaveDecisionRequest } from '@/types/api';
import type { ContentQuestion, LoadedContent } from '@/types/content';
import type { Identity } from '@/lib/auth/identity';
import { requestDigest } from '@/lib/data/idempotency';
import { saveDecision } from '@/lib/data/decisions';
import { parseSaveDecisionRequest } from '@/lib/decision/parse';
import { loadFindingPage, loadFindingsPage } from '@/lib/findings/pageData';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { addDecision, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * Answers given under an earlier content version, read while the running version words the same question differently.
 * `changed` holds what 0.0.3-fixture says of a question here, on top of its files; 0.0.2-fixture stays as its files say, so an
 * answer stored under it is an answer given before the change.
 */
const changed = vi.hoisted(() => ({ questions: {} as Record<string, object> }));
vi.mock('@/lib/content/loader', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/content/loader')>();
  const patch = (c: LoadedContent): LoadedContent => (c.semver !== '0.0.3-fixture' ? c
    : { ...c, questions: new Map([...c.questions].map(([id, q]) => [id, { ...q, ...changed.questions[id] }])) });
  return {
    ...real,
    loadContent: (semver: Parameters<typeof real.loadContent>[0]) => patch(real.loadContent(semver)),
    runningContent: () => patch(real.runningContent()),
  };
});

vi.mock('next/navigation', async (original) => ({ ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ refresh() {} }), usePathname: () => '/x' }));
const { loadQuestionPanel } = await import('@/lib/question/panel');
const { loadStagePage } = await import('@/lib/question/stagePage');
const { QuestionPanelRegions } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/questions/[questionId]/page');

const stage = 'pre-processing' as const;
/** The fixture switch, by a name the hooks lint does not read as a React hook (a plain async test helper). */
const switchContent = useFixtureContent;
const EARLIER = 'fv_fixture_0_0_2';
let fx: OrgFixture;
let project: { id: string };
const actor = (role: OrgRole) => ({ userId: fx.members[role].userId, role });
const identity = () => ({ userId: fx.members.owner.userId } as Identity);
const change = (id: string, q: Partial<ContentQuestion>) => { changed.questions[id] = q; };

async function decide(questionId: string, status: 'partly' | 'not_yet' | 'done', options: string[] = []) {
  const base = await testDb.decisionVersion.count({ where: { projectId: project.id, questionId } });
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage, questionId, baseVersionNumber: base === 0 ? null : base, status, scopeAnswer: null, optionsInPlace: options,
    reasonCode: status === 'not_yet' ? 'ny_planned_later' : null, reason: 'A reason',
    decidedBy: { kind: 'member', userId: fx.members.owner.userId }, declaredDate: '2026-11-20', evidenceIds: [],
  };
  return saveDecision(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId: project.id }, requestDigest({ path: { id: project.id }, body: b }));
}
/** The question's current answer becomes one given under the earlier version. */
const answeredBefore = (questionId: string, status: 'partly' | 'not_yet' | 'done', optionsInPlace: string[] = []) =>
  addDecision(fx, project.id, { stage, questionId, contentVersionId: EARLIER, status, optionsInPlace });
const areaFinding = (area: string) => testDb.finding.findFirstOrThrow({ where: { projectId: project.id, source: 'area', riskArea: area } });
const findingPage = async (area: string) => loadFindingPage(ctxFor(fx, 'owner'), identity(), { projectId: project.id, findingId: (await areaFinding(area)).id });
const line = async (area: string, questionId: string) => (await findingPage(area)).lines.find((l) => l.questionId === questionId)!;
const panel = (role: OrgRole, questionId: string) => loadQuestionPanel(ctxFor(fx, role), { ...identity(), userId: fx.members[role].userId, name: fx.members[role].name } as Identity, { projectId: project.id, stage, questionId });
const stagePage = async (role: OrgRole) => (await loadStagePage(ctxFor(fx, role), fx.members[role].userId, project.id, stage))!;
/** The question page as this role sees it, without the loader's request. */
const pageOf = async (role: OrgRole, questionId: string) => renderToStaticMarkup(<QuestionPanelRegions data={await panel(role, questionId)} stage={await stagePage(role)} />);

beforeEach(async () => {
  changed.questions = {};
  await resetDb();
  await switchContent('0.0.2-fixture');
  await switchContent('0.0.3-fixture');
  fx = await buildOrg();
  project = await addProject(fx);
});

describe('a save says which version the person saw', () => {
  const body = (over: object = {}) => ({
    requestId: randomUUID(), stage, questionId: 'Q-PP-04', baseVersionNumber: null, status: 'partly' as const, scopeAnswer: null, optionsInPlace: [], reasonCode: null,
    reason: 'A reason', decidedBy: { kind: 'member' as const, userId: fx.members.owner.userId }, declaredDate: '2026-11-20', evidenceIds: [], contentSemver: '0.0.3-fixture', ...over,
  });
  const save = (b: ReturnType<typeof body>) =>
    saveDecision(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId: project.id }, requestDigest({ path: { id: project.id }, body: b }));
  const OUT_OF_DATE = { status: 422, extra: { fields: [{ field: 'contentSemver', message: 'This page is out of date. Reload it and try again.' }] } };

  it('an answer to an earlier version of the questions is refused, and nothing is stored', async () => {
    await expect(save(body({ contentSemver: '0.0.2-fixture' }))).rejects.toMatchObject(OUT_OF_DATE);
    expect(await testDb.decisionVersion.count({ where: { projectId: project.id } })).toBe(0);
  });

  it('a request that does not say its version is refused where it arrives', () => {
    const { contentSemver: _none, ...old } = body();
    expect(() => parseSaveDecisionRequest(old)).toThrow(expect.objectContaining(OUT_OF_DATE));
    expect(parseSaveDecisionRequest(body()).contentSemver).toBe('0.0.3-fixture');
  });

  it('a save already stored still gets its answer when the same request comes again after the switch', async () => {
    await switchContent('0.0.2-fixture');
    const b = body({ contentSemver: '0.0.2-fixture' });
    const first = await save(b);
    await switchContent('0.0.3-fixture');
    const again = await save(b);
    expect(again.replayed).toBe(true);
    expect(again.value.id).toBe(first.value.id);
  });
});

describe('a finding says an earlier answer in the words it was given in', () => {
  const NEW = { done: 'Yes, all of them', partly: 'Partly, more to compare', not_yet: 'Nothing yet', not_applicable: 'No groups' };

  it('an area line shows the label of the version its answer was saved under, on the finding page and in the list', async () => {
    await decide('Q-PP-04', 'partly');
    await answeredBefore('Q-PP-04', 'partly');
    change('Q-PP-04', { answerLabels: NEW });
    expect((await line('PP-03', 'Q-PP-04')).answerWord).toBe('Partly');
    const list = await loadFindingsPage(ctxFor(fx, 'owner'), identity(), { projectId: project.id, stage: null, raise: null });
    expect(JSON.stringify(list)).toContain('"answerWord":"Partly"');
    expect(JSON.stringify(list)).not.toContain(NEW.partly);
  });

  it('an answer saved under the running version shows the running label', async () => {
    change('Q-PP-04', { answerLabels: NEW });
    await decide('Q-PP-04', 'partly');
    expect((await line('PP-03', 'Q-PP-04')).answerWord).toBe(NEW.partly);
  });

  it('what is not ticked is what the earlier version listed: no later option, no later name', async () => {
    const before = ['Historical bias', 'Population bias', 'Sampling/generalization bias', 'Labeling bias', 'Survey bias', 'Survivorship bias', 'Measurement bias', 'Exclusion bias'];
    await decide('Q-PP-17', 'partly', ['Historical bias']);
    await answeredBefore('Q-PP-17', 'partly', ['Historical bias', 'Population bias']);
    change('Q-PP-17', { options: ['Bias from history', ...before.slice(1), 'A new kind of bias'] });
    expect((await line('PP-02', 'Q-PP-17')).unticked).toEqual(before.slice(2));
  });

  it('a person who may only read the question sees the label the answer was given under', async () => {
    await answeredBefore('Q-PP-04', 'partly');
    change('Q-PP-04', { answerLabels: NEW });
    const card = /<p class="reading-decision__state">.*?<\/p>/.exec(await pageOf('viewer', 'Q-PP-04'))![0];
    expect(card.replace(/<[^>]+>/g, '')).toBe('Partly');
  });

  it('the stage list counts the ticks against the options the earlier version listed', async () => {
    await answeredBefore('Q-PP-17', 'partly', ['Historical bias', 'Population bias']);
    change('Q-PP-17', { options: ['Bias from history', 'Population bias', 'A new kind of bias'] });
    expect((await stagePage('viewer')).rows.find((r) => r.questionId === 'Q-PP-17')!.inPlace).toEqual({ n: 2, of: 8 });
  });
});
