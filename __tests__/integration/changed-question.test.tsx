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
import { FindingPageView } from '@/components/findings/FindingPageView';
import { FindingsPageView } from '@/components/findings/FindingsPageView';
import { addMitigation, updateMitigation } from '@/lib/data/findings';
import { loadFindingPage, loadFindingsPage } from '@/lib/findings/pageData';
import { loadContent, runningContent } from '@/lib/content/loader';
import { QUESTION_COPY } from '@/lib/question/copy';
import { sealPreview } from '@/lib/data/reviews';
import { previewDocument, readDraftRecord } from '@/lib/data/documents';
import { withOrg } from '@/lib/data/tenant';
import { buildWorkingReportSummary } from '@/lib/documents/workingReport';
import { M11 } from '@/lib/decision/copy';
import { draftErrors, draftFromCurrent } from '@/lib/question/draft';
import { rowMatches } from '@/lib/question/stageList';
import { keptDraftProps } from '@/lib/question/switchedOff';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { sealFixture } from '../helpers/sealFixture';
import { addDecision, addFinding, addMitigationVersion, addProject, addStageReview, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

/**
 * Answers given under an earlier content version, read while the running version words the same question differently.
 * `change` sets what 0.0.3-fixture says of a question here, on top of its files, and `before` what 0.0.2-fixture said, so an answer
 * stored under 0.0.2-fixture is an answer given before the change.
 */
const changed = vi.hoisted(() => ({ questions: {} as Record<string, object>, earlier: {} as Record<string, object>, droppedReason: null as string | null }));
vi.mock('@/lib/content/loader', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/content/loader')>();
  const patch = (c: LoadedContent): LoadedContent => (c.semver !== '0.0.3-fixture' ? c
    : { ...c, questions: new Map([...c.questions].map(([id, q]) => [id, { ...q, ...changed.questions[id] }])), reasonCodes: c.reasonCodes.filter((r) => r.code !== changed.droppedReason) });
  const patchEarlier = (c: LoadedContent): LoadedContent => (c.semver !== '0.0.2-fixture' ? patch(c)
    : { ...c, questions: new Map([...c.questions].map(([id, q]) => [id, { ...q, ...changed.earlier[id] }])) });
  return {
    ...real,
    loadContent: (semver: Parameters<typeof real.loadContent>[0]) => patchEarlier(real.loadContent(semver)),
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
const before = (id: string, q: Partial<ContentQuestion>) => { changed.earlier[id] = q; };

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
  changed.earlier = {};
  changed.droppedReason = null;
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
    const options = ['Historical bias', 'Population bias', 'Sampling/generalization bias', 'Labeling bias', 'Survey bias', 'Survivorship bias', 'Measurement bias', 'Exclusion bias'];
    await decide('Q-PP-17', 'partly', ['Historical bias']);
    await answeredBefore('Q-PP-17', 'partly', ['Historical bias', 'Population bias']);
    change('Q-PP-17', { options: ['Bias from history', ...options.slice(1), 'A new kind of bias'] });
    expect((await line('PP-02', 'Q-PP-17')).unticked).toEqual(options.slice(2));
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

describe('a question that asks something else since, by its own list', () => {
  const Q = 'Q-PP-04';
  const NOW = { text: 'Did you check every group and say what you left out?', gapSentence: 'The team has not checked every group and said what it left out.' };
  const EVERY = { askedOtherwise: [{ in: ['0.0.2-fixture'], changed: ['text' as const] }] };
  const EARLIER_TEXT = /^Have you assessed how the AI system might affect protected or vulnerable groups/;
  const list = async () => loadFindingsPage(ctxFor(fx, 'owner'), identity(), { projectId: project.id, stage: null, raise: null });
  const earlierFinding = async (status: 'partly' | 'not_yet') => {
    const v = await answeredBefore(Q, status);
    return addFinding(fx, project.id, { stage, source: 'shortfall', questionId: Q, decisionVersionId: v.id });
  };

  it('a line keeps the question the answer was given to: that version\'s gap sentence, or its question where it had none', async () => {
    await decide(Q, 'partly');
    await answeredBefore(Q, 'partly');
    change(Q, { ...NOW, ...EVERY });
    expect(await line('PP-03', Q)).toMatchObject({ gapSentence: null, questionText: expect.stringMatching(EARLIER_TEXT) });
    before(Q, { gapSentence: 'The team has not assessed the effect on groups.' });
    expect((await line('PP-03', Q)).gapSentence).toBe('The team has not assessed the effect on groups.');
  });

  it('a line reads as today where no entry holds its answer, and once the question is answered again', async () => {
    await decide(Q, 'partly');
    await answeredBefore(Q, 'partly');
    change(Q, { ...NOW, askedOtherwise: [{ in: ['0.0.2-fixture'], answers: ['done'], changed: ['answerLabels.done'] }] });
    expect((await line('PP-03', Q)).gapSentence).toBe(NOW.gapSentence);
    change(Q, { ...NOW, ...EVERY });
    await decide(Q, 'not_yet');
    expect((await line('PP-03', Q)).gapSentence).toBe(NOW.gapSentence);
  });

  it('an earlier finding keeps it too: in the list, on its own page, and on the page of its area', async () => {
    const f = await earlierFinding('partly');
    await decide('Q-PP-11', 'partly');
    before(Q, { gapSentence: 'The team has not assessed the effect on groups.' });
    change(Q, { ...NOW, ...EVERY });
    const own = async () => loadFindingPage(ctxFor(fx, 'owner'), identity(), { projectId: project.id, findingId: f.id });
    const listed = async () => (await list()).stages.flatMap((g) => [...g.noMitigation, ...g.overdue, ...g.other]).find((i) => i.id === f.id);
    expect((await own()).gapSentence).toBe('The team has not assessed the effect on groups.');
    expect((await listed())!.gapSentence).toBe('The team has not assessed the effect on groups.');
    expect((await findingPage('PP-03')).areaEarlier.map((e) => e.gapSentence)).toEqual(['The team has not assessed the effect on groups.']);
    change(Q, NOW);
    expect((await own()).gapSentence).toBe(NOW.gapSentence);
    expect((await listed())!.gapSentence).toBe(NOW.gapSentence);
  });

  it('the working report titles both kinds of item the same way', async () => {
    await earlierFinding('partly');
    before(Q, { gapSentence: 'The team has not assessed the effect on groups.' });
    const titles = async () => {
      const record = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, project.id, actor('owner')), { isolationLevel: 'RepeatableRead' });
      return buildWorkingReportSummary(record, runningContent()).nextSteps.flatMap((g) => g.items).map((i) => i.title).join(' | ');
    };
    change(Q, { ...NOW, ...EVERY });
    expect(await titles()).toBe('Earlier finding: The team has not assessed the effect on groups.');
    change(Q, NOW);
    expect(await titles()).toBe(`Earlier finding: ${NOW.gapSentence}`);
  });

  it('a data card drafted from an older answer states the gap that answer left, not one nobody was asked about', async () => {
    await decide(Q, 'partly');
    await answeredBefore(Q, 'partly');
    before(Q, { gapSentence: 'The team has not assessed the effect on groups.' });
    const review = await addStageReview(fx, project.id, { stage });
    const seal = await sealFixture(fx, review.id, { projectId: project.id });
    const card = async () => (await previewDocument(ctxFor(fx, 'owner'), actor('owner'), { projectId: project.id, reviewId: review.id, sealId: seal.id, documentType: 'data_card', typedFields: {} })).text;
    change(Q, NOW);
    expect(await card()).toContain(NOW.gapSentence);
    change(Q, { ...NOW, ...EVERY });
    expect(await card()).toContain('The team has not assessed the effect on groups.');
    expect(await card()).not.toContain(NOW.gapSentence);
  });

  it('the question page says so, with each earlier text by its name, for an answer the list names and for no other', async () => {
    await answeredBefore(Q, 'partly');
    before(Q, { answerPrompts: { done: 'd', partly: 'p', not_yet: 'n', not_applicable: 'Say why no group is affected.' } });
    change(Q, { ...NOW, answerLabels: { done: 'Yes', partly: 'Some groups checked', not_yet: 'No', not_applicable: 'No groups' }, answerPrompts: { done: 'd', partly: 'p', not_yet: 'n', not_applicable: 'Say why no group could be affected.' },
      askedOtherwise: [{ in: ['0.0.2-fixture'], answers: ['partly'], changed: ['text', 'answerLabels.partly', 'answerPrompts.not_applicable'] }] });
    const mark = async (role: OrgRole) => /<div data-question-changed[^>]*>.*?<\/details><\/div>/.exec(await pageOf(role, Q))?.[0].replace(/<\/(p|summary)>/g, '\n').replace(/<[^>]+>/g, '').replaceAll('&#x27;', "'").replaceAll('&quot;', '"').trim().split('\n');
    expect(await mark('owner')).toEqual([
      "This question changed after your team's decision.",
      'Your answer stands until your team saves a new one. Check that it still fits. If it does, save it again to clear this note.', 'See what changed',
      expect.stringMatching(/^The question was: Have you assessed how/), 'The answer "Partly" said: Partly', 'It now says: Some groups checked',
      'The help for "Not applicable" said: Say why no group is affected.', 'It now says: Say why no group could be affected.',
    ]);
    // A person who may only read is not told to save.
    expect((await mark('viewer'))!.slice(0, 2)).toEqual(["This question changed after your team's decision.", 'See what changed']);
    await answeredBefore(Q, 'done');
    expect(await mark('owner')).toBeUndefined();
  });

  it('when only another answer changed, a person who may only read learns why the page names it', async () => {
    const NOTE = 'Your team&#x27;s answer stands. &quot;No groups&quot; (Not applicable) may now fit better.';
    const other = (id: string) => change(id, { answerLabels: { done: 'Yes', partly: 'Some', not_yet: 'No', not_applicable: 'No groups' }, askedOtherwise: [{ in: ['0.0.2-fixture'], changed: ['answerPrompts.not_applicable'] }] });
    await answeredBefore(Q, 'not_yet');
    other(Q);
    expect(await pageOf('viewer', Q)).toContain(NOTE);
    expect(await pageOf('owner', Q)).not.toContain(NOTE);
    // In an archived project nobody can answer, so an owner reads what a viewer reads.
    await testDb.project.update({ where: { id: project.id }, data: { archivedAt: new Date() } });
    expect(await pageOf('owner', Q)).toContain(NOTE);
    await testDb.project.update({ where: { id: project.id }, data: { archivedAt: null } });
    // On a question that does not apply no answer fits better.
    await answeredBefore('Q-PP-13', 'not_yet');
    other('Q-PP-13');
    expect(await pageOf('viewer', 'Q-PP-13')).toContain(NOTE);
    await addDecision(fx, project.id, { stage, questionId: 'Q-PP-GATE-SENSITIVE', contentVersionId: EARLIER, scopeAnswer: 'no' });
    expect(await pageOf('viewer', 'Q-PP-13')).toContain('data-question-changed');
    expect(await pageOf('viewer', 'Q-PP-13')).not.toContain(NOTE);
  });

  it('a changed good practice asks the same of a person who can answer, once, and nothing of a reader or on a switched-off question', async () => {
    const CHECK = 'Your answer stands until your team saves a new one. Check that it still fits. If it does, save it again to clear this note.';
    const times = async (role: OrgRole, id: string) => (await pageOf(role, id)).split(CHECK).length - 1;
    await answeredBefore(Q, 'partly');
    change(Q, { expectedPractice: 'Another practice.' });
    expect([await times('owner', Q), await times('viewer', Q)]).toEqual([1, 0]);
    change(Q, { ...NOW, ...EVERY, expectedPractice: 'Another practice.' });
    expect([await times('owner', Q), await times('viewer', Q)]).toEqual([1, 0]);
    // Q-PP-13 does not apply once the personal data question is answered No.
    await answeredBefore('Q-PP-13', 'partly');
    change('Q-PP-13', { ...EVERY, text: 'Another question?', expectedPractice: 'Another practice.' });
    expect(await times('owner', 'Q-PP-13')).toBe(1);
    await addDecision(fx, project.id, { stage, questionId: 'Q-PP-GATE-SENSITIVE', contentVersionId: EARLIER, scopeAnswer: 'no' });
    const html = await pageOf('owner', 'Q-PP-13');
    expect(html).toContain('data-does-not-apply');
    expect(html).toContain('data-question-changed');
    expect(html).not.toContain(CHECK);
    // Nor under the line of its good practice, when that alone changed.
    change('Q-PP-13', { expectedPractice: 'Another practice.' });
    expect(await pageOf('owner', 'Q-PP-13')).toContain('data-reworded');
    expect(await times('owner', 'Q-PP-13')).toBe(0);
  });

  it('a changed question, a changed good practice and new parts are one note, with the advice said once', async () => {
    const parts = { answerParts: loadContent('0.0.5-fixture').questions.get('Q-IP-04')!.answerParts };
    const times = (html: string, s: string) => html.split(s).length - 1;
    const asHtml = (s: string) => s.replaceAll('"', '&quot;');
    await answeredBefore(Q, 'partly');
    change(Q, { ...NOW, ...EVERY, expectedPractice: 'Another practice.', ...parts });
    for (const role of ['owner', 'viewer'] as const) {
      const html = await pageOf(role, Q);
      expect(times(html, 'data-since'), role).toBe(1);
      const block = html.slice(html.indexOf('data-since'));
      for (const mark of ['data-question-changed', 'data-reworded', 'data-new-parts']) expect(block, mark).toContain(mark);
      expect(times(html, asHtml(QUESTION_COPY.newParts.prints)), role).toBe(1);
      expect(times(html, 'again to clear this note'), role).toBe(role === 'owner' ? 1 : 0);
      expect(times(html, 'nswer stands'), role).toBe(1);
    }
    change(Q, parts);
    expect(await pageOf('owner', Q)).toContain(asHtml(QUESTION_COPY.newParts.writer));
    // Nothing is asked again on a question that does not apply, so nothing in it is new to the answer.
    await answeredBefore('Q-PP-13', 'partly');
    change('Q-PP-13', parts);
    expect(await pageOf('owner', 'Q-PP-13')).toContain('data-new-parts');
    await addDecision(fx, project.id, { stage, questionId: 'Q-PP-GATE-SENSITIVE', contentVersionId: EARLIER, scopeAnswer: 'no' });
    expect(await pageOf('owner', 'Q-PP-13')).not.toContain('data-new-parts');
  });

  it('the question page asks a team to look at its ticks when options were renamed or added since, and only then', async () => {
    const options = ['Historical bias', 'Population bias', 'Sampling/generalization bias', 'Labeling bias', 'Survey bias', 'Survivorship bias', 'Measurement bias', 'Exclusion bias'];
    const says = async (role: OrgRole) => /<div data-options-changed[^>]*>(.*?)<\/div>/.exec(await pageOf(role, 'Q-PP-17'))?.[1].replace(/<[^>]+>/g, '');
    await answeredBefore('Q-PP-17', 'partly', ['Historical bias']);
    expect(await says('owner')).toBeUndefined();
    change('Q-PP-17', { options: ['Bias from history', ...options.slice(1), 'A new kind of bias'], optionsBefore: { 'Bias from history': ['Historical bias'] } });
    expect(await says('owner')).toBe('Some options have new names, and one option is new. Check that your ticks are still right.');
    expect(await says('viewer')).toBeUndefined();
    await decide('Q-PP-17', 'partly', ['Bias from history']);
    expect(await says('owner')).toBeUndefined();
  });

  it('the stage list marks the question and its good practice apart, and one filter holds both', async () => {
    await answeredBefore(Q, 'partly');
    await answeredBefore('Q-PP-17', 'partly');
    change(Q, { ...NOW, ...EVERY });
    change('Q-PP-17', { expectedPractice: 'Another practice.' });
    const { rows } = await stagePage('viewer');
    const row = (id: string) => rows.find((r) => r.questionId === id)!;
    expect([row(Q).questionChanged, row(Q).reworded]).toEqual([true, false]);
    expect([row('Q-PP-17').questionChanged, row('Q-PP-17').reworded]).toEqual([undefined, true]);
    expect(rows.filter((r) => rowMatches(r, 'reworded', new Set())).map((r) => r.questionId)).toEqual([Q, 'Q-PP-17']);
  });

  it('the filter and the count before a seal agree on a question that was switched off after its answer', async () => {
    const review = await addStageReview(fx, project.id, { stage });
    const both = async () => [(await stagePage('owner')).rows.filter((r) => rowMatches(r, 'reworded', new Set())).length, (await sealPreview(ctxFor(fx, 'owner'), actor('owner'), review.id)).rewordedSinceDecision];
    await answeredBefore('Q-PP-13', 'partly');
    change('Q-PP-13', { ...EVERY, expectedPractice: 'Another practice.' });
    expect(await both()).toEqual([1, 1]);
    await addDecision(fx, project.id, { stage, questionId: 'Q-PP-GATE-SENSITIVE', contentVersionId: EARLIER, scopeAnswer: 'no' });
    expect(await both()).toEqual([0, 0]);
  });

  it('the count before a seal takes an answer once, whichever of the two changed', async () => {
    const review = await addStageReview(fx, project.id, { stage });
    const count = async () => (await sealPreview(ctxFor(fx, 'owner'), actor('owner'), review.id)).rewordedSinceDecision;
    await answeredBefore(Q, 'partly');
    expect(await count()).toBe(0);
    change(Q, { ...NOW, ...EVERY });
    expect(await count()).toBe(1);
    change(Q, { ...NOW, ...EVERY, expectedPractice: 'Another practice.' });
    expect(await count()).toBe(1);
  });
});

describe('a control the content does not suggest for one question', () => {
  // PP-03 lists C-03, C-04 and C-06; PP-04, the question's other area, lists C-03, C-05 and C-07.
  const Q = 'Q-PP-04';
  const cards = (html: string) => [...html.matchAll(/data-control="([^"]+)"/g)].map((m) => m[1]);
  const pageOfFinding = async (findingId: string) => {
    const data = await loadFindingPage(ctxFor(fx, 'owner'), identity(), { projectId: project.id, findingId });
    return { offered: data.controls.map((c) => c.id), cards: cards(renderToStaticMarkup(<FindingPageView data={data} />)) };
  };
  const both = (ids: string[]) => ({ offered: ids, cards: ids });
  const heading = async () => /Suggested controls \((\d+)/.exec(renderToStaticMarkup(
    <FindingsPageView data={await loadFindingsPage(ctxFor(fx, 'owner'), identity(), { projectId: project.id, stage: null, raise: null })} />))?.[1];
  const mitigate = (findingId: string, followsControl: string) => {
    const b = { requestId: randomUUID(), what: 'Check the groups', ownerUserId: fx.members.assessor.userId, dueDate: '2026-12-31', status: 'planned' as const, followsControl, closureNote: null, cancelReason: null, evidenceIds: [] };
    return addMitigation(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId: project.id, findingId }, requestDigest({ path: { id: project.id }, body: b }));
  };
  const reported = async () => {
    const record = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, project.id, actor('owner')), { isolationLevel: 'RepeatableRead' });
    return buildWorkingReportSummary(record, runningContent()).nextSteps.find((g) => g.areaId === 'PP-03')!.controls.map((c) => c.id);
  };
  const plan = async () => {
    const review = await addStageReview(fx, project.id, { stage });
    const seal = await sealFixture(fx, review.id, { projectId: project.id });
    const { text } = await previewDocument(ctxFor(fx, 'owner'), actor('owner'), { projectId: project.id, reviewId: review.id, sealId: seal.id, documentType: 'mitigation_plan', typedFields: {} });
    const mp04 = text.slice(text.indexOf('MP-04 '));
    return [...(/Controls: (.*)/.exec(mp04)?.[1] ?? '').matchAll(/\b(C-\d\d) /g)].map((m) => m[1]);
  };
  beforeEach(() => change(Q, { controlsNotSuggested: ['C-03', 'C-06'] }));

  it('the question page leaves it out under every area that lists it, and keeps it for another question', async () => {
    expect(cards(await pageOf('owner', Q)).sort()).toEqual(['C-04', 'C-05', 'C-07']);
    expect(cards(await pageOf('owner', 'Q-PP-05')).sort()).toEqual(['C-03', 'C-04', 'C-05', 'C-06', 'C-07']);
  });

  it('an area finding offers it only while an open line of another question does', async () => {
    await decide(Q, 'partly');
    const f = (await areaFinding('PP-03')).id;
    expect(await pageOfFinding(f)).toEqual(both(['C-04']));
    expect(await heading()).toBe('1');
    expect(await reported()).toEqual(['C-04']);
    expect(await plan()).toEqual(['C-04']);
    await expect(mitigate(f, 'C-06')).rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'followsControl', message: 'Choose a control from the suggested controls, or none.' }] } });
    expect((await mitigate(f, 'C-04')).value.followsControl).toBe('C-04');
    await decide('Q-PP-05', 'partly');
    expect(await pageOfFinding(f)).toEqual(both(['C-03', 'C-04', 'C-06']));
    expect(await heading()).toBe('3');
    expect(await reported()).toEqual(['C-03', 'C-04', 'C-06']);
    expect(await plan()).toEqual(['C-03', 'C-04', 'C-06']);
    await decide('Q-PP-05', 'done');
    expect(await pageOfFinding(f)).toEqual(both(['C-04']));
  });

  it('an earlier finding goes by its question, and a team finding on the area by none', async () => {
    const v = await answeredBefore(Q, 'partly');
    const f = await addFinding(fx, project.id, { stage, source: 'shortfall', questionId: Q, decisionVersionId: v.id });
    expect(await pageOfFinding(f.id)).toEqual(both(['C-04']));
    expect(await heading()).toBe('1');
    expect(await reported()).toEqual(['C-04']);
    expect(await plan()).toEqual(['C-04']);
    const team = await addFinding(fx, project.id, { stage, source: 'team', questionId: Q, riskArea: 'PP-03' });
    expect(await pageOfFinding(team.id)).toEqual(both(['C-03', 'C-04', 'C-06']));
    expect(await reported()).toEqual(['C-03', 'C-04', 'C-06']);
  });

  it('a mitigation that already follows it keeps it when it is edited', async () => {
    await decide(Q, 'partly');
    const f = (await areaFinding('PP-03')).id;
    const m = await addMitigationVersion(fx, f, { status: 'planned', owner: 'assessor', dueDate: '2026-12-01', followsControl: 'C-06' });
    const b = { requestId: randomUUID(), baseVersionNumber: 1, changeNote: 'Started', what: 'Check the groups', ownerUserId: fx.members.assessor.userId, dueDate: '2026-12-31', status: 'in_progress' as const, followsControl: 'C-06', closureNote: null, cancelReason: null, evidenceIds: [] };
    const out = await updateMitigation(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId: project.id, findingId: f, mitigationId: m.mitigationId }, requestDigest({ path: { id: project.id }, body: b }));
    expect(out.value.followsControl).toBe('C-06');
  });
});

describe('ticks given under an option\'s earlier name', () => {
  // The first option of Q-PP-17 maps to PP-03, the second to PP-04.
  const Q = 'Q-PP-17';
  const rename = () => {
    const q = runningContent().questions.get(Q)!;
    const { 'Historical bias': areas, ...rest } = q.optionGapMap!;
    change(Q, { options: ['Bias from the past', ...q.options!.slice(1)], optionGapMap: { 'Bias from the past': areas, ...rest }, optionsBefore: { 'Bias from the past': ['Historical bias'] } });
  };
  /** The risk areas the question page suggests controls for first, before the closed list of the ticked ones. */
  const suggestedFirst = async () => {
    const html = await pageOf('owner', Q);
    const slot = html.slice(html.indexOf('<div class="suggested-controls">'));
    return [...slot.slice(0, slot.indexOf('<details><summary>Show')).matchAll(/<section class="suggested-controls__group"><h3>([^<]+)</g)].map((m) => m[1]);
  };

  it('count as today\'s option on the question page and in the working report, so its area does not come first', async () => {
    const v = await answeredBefore(Q, 'partly', ['Historical bias']);
    await addFinding(fx, project.id, { stage, source: 'team', questionId: Q, decisionVersionId: v.id });
    const report = async () => {
      const record = await withOrg(ctxFor(fx, 'owner'), (tx) => readDraftRecord(tx, project.id, actor('owner')), { isolationLevel: 'RepeatableRead' });
      return buildWorkingReportSummary(record, runningContent()).nextSteps.map((g) => g.areaId);
    };
    const before = { page: await suggestedFirst(), report: await report() };
    expect(before.report).toEqual(['PP-04']);
    expect(before.page).not.toContain('Historical & Societal Bias');
    rename();
    expect({ page: await suggestedFirst(), report: await report() }).toEqual(before);
  });
});

describe('a main reason the running version no longer offers', () => {
  const Q = 'Q-PP-08';
  const CODE = 'na_answered_elsewhere';
  const LABEL = 'Answered under another question';
  beforeEach(async () => {
    await addDecision(fx, project.id, { stage, questionId: Q, contentVersionId: EARLIER, status: 'not_applicable', reasonCode: CODE, reason: 'See Q-PP-03' });
    changed.droppedReason = CODE;
  });

  it('is asked for again when a team saves the answer anew, by the form and by the server, and is not among the reasons offered', async () => {
    const data = await panel('owner', Q);
    expect(data.reasonCodes.map((c) => c.code)).not.toContain(CODE);
    expect(draftErrors(draftFromCurrent(data, { day: '27', month: '12', year: '2026' }), data, new Date('2026-12-27T09:00:00Z'))).toEqual([{ field: 'reasonCode', message: M11.reasonCodeNotAllowed }]);
    const b: SaveDecisionRequest = {
      requestId: randomUUID(), stage, questionId: Q, baseVersionNumber: 1, status: 'not_applicable', scopeAnswer: null, optionsInPlace: [], reasonCode: CODE, reason: 'See Q-PP-03',
      decidedBy: { kind: 'member', userId: fx.members.owner.userId }, declaredDate: '2026-11-20', evidenceIds: [],
    };
    await expect(saveDecision(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId: project.id }, requestDigest({ path: { id: project.id }, body: b })))
      .rejects.toMatchObject({ status: 422, extra: { fields: [{ field: 'reasonCode', message: M11.reasonCodeNotAllowed }] } });
    expect(await testDb.decisionVersion.count({ where: { projectId: project.id, questionId: Q } })).toBe(1);
  });

  it('is named for the form, which says that it is gone; a page has no such list while every reason is still offered', async () => {
    expect((await panel('owner', Q)).droppedReasons).toEqual({ [CODE]: LABEL });
    changed.droppedReason = null;
    expect(await panel('owner', Q)).not.toHaveProperty('droppedReasons');
  });

  it('keeps its words in a document made from a seal', async () => {
    const review = await addStageReview(fx, project.id, { stage });
    const seal = await sealFixture(fx, review.id, { projectId: project.id });
    const { text } = await previewDocument(ctxFor(fx, 'owner'), actor('owner'), { projectId: project.id, reviewId: review.id, sealId: seal.id, documentType: 'data_card', typedFields: {} });
    expect(text).toContain(LABEL);
    expect(text).not.toContain(CODE);
  });

  it('keeps its words for an answer only a browser still holds', async () => {
    expect(keptDraftProps(await panel('owner', Q)).labels.reasonCode[CODE]).toBe(LABEL);
  });
});
