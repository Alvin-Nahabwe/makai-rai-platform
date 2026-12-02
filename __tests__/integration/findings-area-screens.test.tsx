import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { OrgRole } from '@prisma/client';
import type { SaveDecisionRequest } from '@/types/api';
import type { Identity } from '@/lib/auth/identity';
import { requestDigest } from '@/lib/data/idempotency';
import { saveDecision } from '@/lib/data/decisions';
import { acceptRisk } from '@/lib/data/findings';
import { loadFindingPage, loadFindingsPage } from '@/lib/findings/pageData';
import { FindingsPageView } from '@/components/findings/FindingsPageView';
import { FindingPageView } from '@/components/findings/FindingPageView';
import { MitigationForm } from '@/components/findings/MitigationForm';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { formRequestOf } from '@/lib/findings/formRequest';
import { STAGE_NAMES } from '@/lib/findings/labels';
import { runningContent } from '@/lib/content/loader';
import { resetDb, testDb } from '../helpers/db';
import { useFixtureContent } from '../helpers/content';
import { decode } from '@/__tests__/helpers/markup';
import { addDecision, addFinding, addMitigationVersion, addProject, buildOrg, ctxFor, type OrgFixture } from '../helpers/recordFixture';

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

/**
 * Task 7 of the findings release: S-14 and S-15 with area findings, built to design §7's sketches (component markup from the
 * real loaders, on 0.0.3-fixture). 0.0.3-fixture: Q-PP-04 (good practice), Q-PP-05 (must-have) and Q-PP-06 (good practice) have
 * primary area PP-03; Q-PP-01 (must-have) and Q-PP-02 (good practice, noControlCovers) PP-01; Q-PP-10 PP-02; Q-PP-17 is a
 * must-have checklist of PP-02. An earlier finding is a shortfall row raised under 0.0.1-fixture (PR-1).
 */

const stage = 'pre-processing' as const;
const D = 'd'.repeat(64);
const A = FINDINGS_COPY.areas;
let fx: OrgFixture;
let project: { id: string };

const actor = (role: OrgRole) => ({ userId: fx.members[role].userId, role });
const identityOf = (role: OrgRole) => ({ userId: fx.members[role].userId } as Identity);

async function decide(questionId: string, status: 'partly' | 'not_yet' | 'done', o: { options?: string[]; st?: typeof stage | 'in-processing'; projectId?: string } = {}) {
  const projectId = o.projectId ?? project.id;
  const base = await testDb.decisionVersion.count({ where: { projectId, questionId } });
  const b: SaveDecisionRequest = {
    requestId: randomUUID(), stage: o.st ?? stage, questionId, baseVersionNumber: base === 0 ? null : base, status, scopeAnswer: null, optionsInPlace: o.options ?? [],
    reasonCode: status === 'not_yet' ? 'ny_planned_later' : null, reason: `Fixture reason ${randomUUID().slice(0, 8)}`,
    decidedBy: { kind: 'member', userId: fx.members.owner.userId }, declaredDate: '2026-11-20', evidenceIds: [],
  };
  return saveDecision(ctxFor(fx, 'owner'), actor('owner'), { ...b, projectId }, requestDigest({ path: { id: projectId }, body: b }));
}
/** The fixture switch, by a name the hooks lint does not read as a React hook (a plain async test helper). */
const switchContent = useFixtureContent;
/** An earlier (shortfall) finding as a pilot project holds one: raised from a 0.0.1-fixture Not yet. */
async function earlier(questionId: string) {
  // The 0.0.1-fixture row must exist for the version to name it; 0.0.3-fixture stays running.
  await switchContent('0.0.1-fixture');
  await switchContent('0.0.3-fixture');
  const v = await addDecision(fx, project.id, { stage, questionId, contentVersionId: 'fv_fixture_0_0_1', status: 'not_yet' });
  return addFinding(fx, project.id, { stage, source: 'shortfall', questionId, decisionVersionId: v.id });
}
const areaFinding = (area = 'PP-03') => testDb.finding.findFirstOrThrow({ where: { projectId: project.id, source: 'area', riskArea: area }, orderBy: { raisedAt: 'desc' } });
const list = async (role: OrgRole = 'owner') => renderToStaticMarkup(
  <FindingsPageView data={await loadFindingsPage(ctxFor(fx, role), identityOf(role), { projectId: project.id, stage: null, raise: null })} />,
);
const findingPage = async (findingId: string, role: OrgRole = 'owner', sp: { control?: string; add?: string } = {}) => {
  const data = await loadFindingPage(ctxFor(fx, role), identityOf(role), { projectId: project.id, findingId });
  // As the route does (app/.../findings/[findingId]/page.tsx): the address's opener against the page's own list.
  const request = formRequestOf(sp, {
    controls: data.controls, canMitigate: data.canMitigate, open: data.detail.state === 'open', coverage: data.controlCoverage,
  });
  return renderToStaticMarkup(<FindingPageView data={data} request={request} />);
};
/** The add form as S-15 opens it (`formProps` in FindingPageView), as static markup: no effect runs, so no draft is read. */
const addForm = (d: Awaited<ReturnType<typeof loadFindingPage>>) => renderToStaticMarkup(
  <MitigationForm orgSlug={d.orgSlug} projectId={d.projectId} findingId={d.detail.id} base={null} owners={d.owners} controls={d.controls}
    controlNames={d.controlNames} userId={d.viewer.userId} orgId={d.orgId} />,
);
/** The markup of the one element whose opening tag carries `attr`, up to its matching close (for blocks with no nesting of the same tag). */
function block(html: string, attr: string, tag = 'section'): string {
  const at = html.indexOf(attr);
  if (at < 0) return '';
  const start = html.lastIndexOf(`<${tag}`, at);
  let depth = 0;
  const re = new RegExp(`<${tag}[\\s>]|</${tag}>`, 'g');
  re.lastIndex = start;
  for (let m = re.exec(html); m !== null; m = re.exec(html)) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return html.slice(start, m.index + m[0].length);
  }
  return html.slice(start);
}
const q = (id: string) => runningContent().questions.get(id)!;
/** An area's name as the markup prints it (HTML-escaped). */
const areaName = (id: string) => runningContent().areas.get(id)!.name.replace(/&/g, '&amp;');

beforeEach(async () => {
  await resetDb();
  await useFixtureContent('0.0.3-fixture');
  fx = await buildOrg();
  project = await addProject(fx);
});

describe('S-14 with area findings (design §7 sketch, §6.4, §6.5)', () => {
  it('an area finding shows under its area heading with its tier, state, each line\'s gap sentence and answer, and the area\'s controls', async () => {
    await decide('Q-PP-04', 'partly');
    await decide('Q-PP-05', 'not_yet');
    const html = await list();
    const pp03 = block(html, `data-area=\"PP-03\"`, 'div');
    expect(pp03).toContain(areaName('PP-03'));
    expect(pp03).toContain(A.tierWord['must-have']);
    expect(pp03).toContain(FINDINGS_COPY.labels.open);
    expect(pp03).toContain(q('Q-PP-04').gapSentence);
    expect(pp03).toContain(q('Q-PP-05').gapSentence);
    // The answer word of each line, in the question's own words where it has them.
    expect(pp03.match(/data-line=/g)).toHaveLength(2);
    const controls = runningContent().areas.get('PP-03')!.controls?.length ?? 0;
    expect(controls).toBeGreaterThan(0);
    expect(decode(pp03)).toContain(A.ways(controls));
    // The question text is never repeated back as the finding's name (feedback line 5).
    expect(pp03).not.toContain(`>${q('Q-PP-04').text}<`);
  });

  it('must-have areas come before good-practice areas, and team findings close the stage\'s list under "Raised by the team"', async () => {
    await decide('Q-PP-10', 'partly');   // PP-02, good practice
    await decide('Q-PP-05', 'partly');   // PP-03, must-have
    await addFinding(fx, project.id, { stage, source: 'team', riskArea: 'PP-05' });
    const html = await list();
    const must = html.indexOf('data-area="PP-03"');
    const good = html.indexOf('data-area="PP-02"');
    const team = html.indexOf(A.raisedByTeam);
    expect(must).toBeGreaterThan(-1);
    expect(good).toBeGreaterThan(must);
    expect(team).toBeGreaterThan(good);
    // A team finding names its area after its title (sketch: "Consent wording unclear (Data governance)").
    expect(html.slice(team)).toContain(`(<bdi>${areaName('PP-05')}</bdi>)`);
  });

  it('an area holding only earlier findings shows its heading with the earlier finding and its own actions, and no area-level buttons (§6.4)', async () => {
    const e = await earlier('Q-PP-01');
    const html = await list();
    const pp01 = block(html, 'data-area=\"PP-01\"', 'div');
    expect(pp01).toContain(areaName('PP-01'));
    expect(pp01).toContain(A.earlierFinding);
    expect(pp01).toContain(`/findings/${e.id}`);
    expect(pp01).not.toContain(A.addMitigation);
    expect(pp01).not.toContain(A.acceptRisk);
  });

  it('a closed earlier finding shows under its area as history, folded by default', async () => {
    const e = await earlier('Q-PP-10');
    await addMitigationVersion(fx, e.id, { status: 'done', owner: 'assessor', dueDate: '2026-12-01' });
    const html = await list();
    const pp02 = block(html, 'data-area=\"PP-02\"', 'div');
    const history = block(pp02, 'data-earlier-history', 'details');
    expect(history).toContain(`/findings/${e.id}`);
    expect(history).not.toMatch(/<details[^>]*\sopen/);
  });

  it('area-level actions: Add a mitigation for a role with mitigation:write, Accept the risk for one with risk:accept; none for a reviewer or in an archived project', async () => {
    await decide('Q-PP-05', 'partly');
    const owner = block(await list('owner'), 'data-area=\"PP-03\"', 'div');
    expect(owner).toContain(A.addMitigation);
    expect(owner).toContain(A.acceptRisk);
    const assessor = block(await list('assessor'), 'data-area=\"PP-03\"', 'div');
    expect(assessor).toContain(A.addMitigation);
    expect(assessor).not.toContain(A.acceptRisk);
    const reviewer = block(await list('reviewer'), 'data-area=\"PP-03\"', 'div');
    expect(reviewer).not.toContain(A.addMitigation);
    expect(reviewer).not.toContain(A.acceptRisk);
    await testDb.project.update({ where: { id: project.id }, data: { archivedAt: new Date() } });
    const archived = block(await list('owner'), 'data-area=\"PP-03\"', 'div');
    expect(archived).not.toContain(A.addMitigation);
    expect(archived).not.toContain(A.acceptRisk);
  });

  it('AC 2 (screen): an area finding whose lines are all in place is under "Decision now done: close it" with a working close for a role that may close, none for a reviewer (Review Focus 4)', async () => {
    await decide('Q-PP-04', 'partly');
    await decide('Q-PP-04', 'done');
    const area = await areaFinding();
    const html = await list('assessor');
    const done = block(html, 'aria-labelledby="g-done"');
    expect(done).toContain(areaName('PP-03'));
    expect(done).toContain(FINDINGS_COPY.closeByDecision.ariaLabel(areaName('PP-03')));
    // The close names the line set it saw (route 11's body for an area finding).
    expect(done).toContain(`data-close-lines="1"`);
    expect(done).toContain(`data-finding-id="${area.id}"`);
    expect(block(await list('reviewer'), 'aria-labelledby="g-done"')).not.toContain(FINDINGS_COPY.closeByDecision.ariaLabel(areaName('PP-03')));
  });

  it('a stage that does not apply to the project but holds findings says so once, above its findings (design §7, G7)', async () => {
    await testDb.projectMetadata.create({ data: { orgId: fx.org.id, projectId: project.id, developmentStage: 'concept' } });
    await decide('Q-IP-01', 'partly', { st: 'in-processing' });
    const html = await list();
    expect(html).toContain(A.stageNotApplying(STAGE_NAMES['in-processing']));
    expect(html).not.toContain(A.stageNotApplying(STAGE_NAMES['pre-processing']));
    // Fix round 1, task M5: the line stands with the stage it explains, under its heading, once.
    expect(html.indexOf(A.stageNotApplying(STAGE_NAMES['in-processing']))).toBeGreaterThan(html.indexOf('id="g-in-processing"'));
    expect(html.split(A.stageNotApplying(STAGE_NAMES['in-processing']))).toHaveLength(2);
  });

  it('fix round 1, task M2: a not-applying stage holding only a team finding has no not-applying line', async () => {
    await testDb.projectMetadata.create({ data: { orgId: fx.org.id, projectId: project.id, developmentStage: 'concept' } });
    await addFinding(fx, project.id, { stage: 'in-processing', source: 'team', riskArea: 'IP-01' });
    expect(await list()).not.toContain(A.stageNotApplying(STAGE_NAMES['in-processing']));
  });

  it('fix round 1, task M1: the lead line stands under the heading when the content uses area findings', async () => {
    await decide('Q-PP-05', 'partly');
    const html = await list();
    expect(html.indexOf(A.lead)).toBeGreaterThan(html.indexOf('<h1'));
  });

  it('fix round 1, task M9: "Raised by the team" heads a stage\'s team findings once, after its subgroups', async () => {
    await decide('Q-PP-05', 'partly');
    await addFinding(fx, project.id, { stage, source: 'team', riskArea: 'PP-05' });
    const planned = await addFinding(fx, project.id, { stage, source: 'team', riskArea: 'PP-05' });
    await addMitigationVersion(fx, planned.id, { status: 'planned', owner: 'assessor', dueDate: '2099-01-01' });
    const html = await list();
    const pre = block(html, 'aria-labelledby="g-pre-processing"');
    // One heading (the rows' own source label also reads "Raised by the team"), after the area blocks.
    expect(pre.match(/class="finding-team__heading">/g)).toHaveLength(1);
    expect(pre.indexOf('finding-team__heading')).toBeGreaterThan(pre.lastIndexOf('data-area='));
    expect(pre).toContain(`/findings/${planned.id}`);
  });

  it('round 2 N3: under area content a team row still says it is overdue, or has no mitigation yet', async () => {
    await decide('Q-PP-05', 'partly');
    const none = await addFinding(fx, project.id, { stage, source: 'team', riskArea: 'PP-05' });
    const late = await addFinding(fx, project.id, { stage, source: 'team', riskArea: 'PP-05' });
    await addMitigationVersion(fx, late.id, { status: 'planned', owner: 'assessor', dueDate: '2020-01-01' });
    const team = block(await list(), 'class="finding-team"', 'div');
    const row = (id: string) => block(team, `/findings/${id}"`, 'li');
    expect(row(none.id)).toContain(A.teamNoMitigation);
    expect(row(late.id)).toContain(FINDINGS_COPY.labels.overdue);
    expect(row(late.id)).not.toContain(A.teamNoMitigation);
  });

  it('fix round 1, task M4: S-14\'s "Add a mitigation" opens the form on S-15', async () => {
    await decide('Q-PP-05', 'partly');
    const area = await areaFinding();
    expect(block(await list(), 'data-area="PP-03"', 'div')).toContain(`/findings/${area.id}?add=1#f-mitigations`);
  });

  it('fix round 1, react M3: an area block is not a named region; its heading stays', async () => {
    await decide('Q-PP-05', 'partly');
    const pp03 = block(await list(), 'data-area="PP-03"', 'div');
    expect(pp03.slice(0, pp03.indexOf('>'))).not.toContain('aria-labelledby');
    expect(pp03).toMatch(/<h[34] id="[^"]+" class="finding-area__name">/);
  });

  it('under content without area findings the page shows no area heading (0.0.1-fixture renders as before)', async () => {
    await useFixtureContent('0.0.1-fixture');
    await decide('Q-PP-01', 'partly');
    const html = await list();
    expect(html).not.toContain('data-area=');
    expect(html).not.toContain(A.raisedByTeam);
  });
});

describe('S-15 for an area finding (design §7 sketch)', () => {
  it('shows the tier, each line with its gap sentence, answer, tier and a link to its question', async () => {
    await decide('Q-PP-04', 'partly');
    await decide('Q-PP-05', 'not_yet');
    const area = await areaFinding();
    const html = await findingPage(area.id);
    const lines = block(html, 'aria-labelledby="f-lines"');
    expect(html).toContain(A.tierWord['must-have']);
    expect(lines).toContain(q('Q-PP-04').gapSentence);
    expect(lines).toContain(A.tierWord['good-practice']);
    expect(lines).toContain(`/stages/pre-processing/questions/Q-PP-05`);
  });

  it('Review Focus 2 (screen): a checklist line names the options still unticked', async () => {
    await decide('Q-PP-17', 'partly', { options: ['Historical bias', 'Population bias'] });
    const area = await areaFinding('PP-02');
    const lines = block(await findingPage(area.id), 'aria-labelledby="f-lines"');
    expect(lines).toContain(A.unticked);
    expect(lines).toContain('Labeling bias');
    expect(lines).not.toContain('>Historical bias<');
  });

  it('fix round 1, sfh M2: a checklist line in place lists no unticked options', async () => {
    await decide('Q-PP-17', 'partly', { options: ['Historical bias'] });
    await decide('Q-PP-16', 'partly');
    await decide('Q-PP-17', 'done', { options: ['Historical bias'] });
    const area = await areaFinding('PP-02');
    const lines = block(await findingPage(area.id), 'aria-labelledby="f-lines"');
    const q17 = block(lines, 'data-line="Q-PP-17"', 'li');
    expect(q17).toContain('data-line="Q-PP-17"');
    expect(q17).not.toContain(A.unticked);
  });

  it('fix round 1, task M7: an earlier finding\'s S-15 heading is its gap sentence, as S-14\'s link reads', async () => {
    const e = await earlier('Q-PP-01');
    const html = await findingPage(e.id);
    expect(html).toContain(`<bdi>${q('Q-PP-01').gapSentence}</bdi></h1>`);
    expect(block(await list(), 'data-area="PP-01"', 'div')).toContain(q('Q-PP-01').gapSentence);
  });

  it('a line no control covers says so instead of offering the area\'s controls (G4)', async () => {
    await decide('Q-PP-02', 'partly');
    const area = await areaFinding('PP-01');
    const lines = block(await findingPage(area.id), 'aria-labelledby="f-lines"');
    expect(lines).toContain(A.noControlCovers);
  });

  it('the area\'s controls each offer "Use this control" for a role that may add a mitigation', async () => {
    await decide('Q-PP-05', 'partly');
    const area = await areaFinding();
    expect(await findingPage(area.id, 'assessor')).toContain(A.useControl);
    expect(await findingPage(area.id, 'reviewer')).not.toContain(A.useControl);
  });

  it('lists the area\'s earlier findings, each linking to its own page', async () => {
    const e = await earlier('Q-PP-06');
    await decide('Q-PP-05', 'partly');
    const area = await areaFinding();
    const earlierBlock = block(await findingPage(area.id), 'aria-labelledby="f-earlier"');
    expect(earlierBlock).toContain(`/findings/${e.id}`);
  });

  it('AC 2 (S-15): every line in place gives the close box with a close for the role that may, and none for a reviewer', async () => {
    await decide('Q-PP-04', 'partly');
    await decide('Q-PP-04', 'done');
    const area = await areaFinding();
    const html = await findingPage(area.id, 'assessor');
    expect(decode(html)).toContain(A.closeAreaNow);
    expect(html).toContain('data-close-lines="1"');
    expect(await findingPage(area.id, 'reviewer')).not.toContain('data-close-lines="1"');
  });

  it('AC 3 (screen): after an acceptance, the new area finding does not show the acceptance against it', async () => {
    await decide('Q-PP-04', 'partly');
    const first = await areaFinding();
    await acceptRisk(ctxFor(fx, 'owner'), actor('owner'), {
      requestId: randomUUID(), mode: 'accept', acceptedBy: { kind: 'outside_role', role: 'ethics_committee' }, reason: 'Out of budget this year',
      lookAgainOn: null, lookAgainNote: null, projectId: project.id, findingId: first.id,
    }, D);
    await decide('Q-PP-05', 'not_yet');
    const second = await areaFinding();
    expect(second.id).not.toBe(first.id);
    const html = await findingPage(second.id);
    expect(html).not.toContain('Out of budget this year');
    expect(html).not.toContain(FINDINGS_COPY.finding.acceptedHeaderStart);
  });
});

describe('T9-R3: an area\'s controls only while an open line is a practice some control covers (design §5)', () => {
  // 0.0.3-fixture: Q-PP-02 carries noControlCovers; Q-PP-07 and Q-PP-01 do not; all three have primary area PP-01 (C-01, C-02, C-20).
  const pp01Controls = () => runningContent().areas.get('PP-01')!.controls?.length ?? 0;
  const ways = (html: string) => block(html, 'aria-labelledby="f-ways"');

  it('S-15: every open line flagged hides the controls section and "Use this control"; the line still says no control covers it', async () => {
    await decide('Q-PP-02', 'partly');
    const html = await findingPage((await areaFinding('PP-01')).id);
    expect(ways(html)).toBe('');
    expect(html).not.toContain('id="f-ways"');
    expect(html).not.toContain(A.useControl);
    expect(block(html, 'aria-labelledby="f-lines"')).toContain(A.noControlCovers);
  });

  it('S-15: one unflagged open line beside a flagged one shows the controls once, with "Use this control"', async () => {
    await decide('Q-PP-02', 'partly');
    await decide('Q-PP-07', 'partly');
    const html = await findingPage((await areaFinding('PP-01')).id);
    expect(html.match(/id="f-ways"/g)).toHaveLength(1);
    expect(ways(html)).toContain(A.useControl);
  });

  it('S-15: when the only unflagged line is in place, the flagged open line hides the controls', async () => {
    await decide('Q-PP-07', 'partly');
    await decide('Q-PP-02', 'partly');
    await decide('Q-PP-07', 'done');
    const html = await findingPage((await areaFinding('PP-01')).id);
    expect(html).not.toContain('id="f-ways"');
    expect(html).not.toContain(A.useControl);
  });

  it('the mitigation form (owner, 1 Dec 2026, "Hide them in the form too"): every open line flagged offers no control and no control picker', async () => {
    await decide('Q-PP-02', 'partly');
    const area = await areaFinding('PP-01');
    const data = await loadFindingPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, findingId: area.id });
    expect(data.controls).toEqual([]);
    const html = addForm(data);
    expect(html).toContain('name="what"');
    expect(html).not.toContain('name="followsControl"');
    expect(html).not.toContain(FINDINGS_COPY.mitigationForm.follows);
  });

  it('the mitigation form: a control chosen before the finding stopped offering any stays in view, named as no longer suggested, so it can be set back to none', async () => {
    await decide('Q-PP-02', 'partly');
    const d = await loadFindingPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, findingId: (await areaFinding('PP-01')).id });
    const html = renderToStaticMarkup(
      <MitigationForm orgSlug={d.orgSlug} projectId={d.projectId} findingId={d.detail.id} base={null} owners={d.owners} controls={d.controls}
        controlNames={d.controlNames} userId={d.viewer.userId} orgId={d.orgId} initialControl="C-01" />,
    );
    expect(html).toContain('name="followsControl"');
    expect(decode(html)).toContain(FINDINGS_COPY.mitigation.noLongerSuggested(runningContent().controls.get('C-01')!.name));
  });

  it('the mitigation form: "Use this control" arriving for an area control while every open line is flagged is refused with the words that point to writing one (owner, 1 Dec 2026)', async () => {
    await decide('Q-PP-02', 'partly');
    const area = await areaFinding('PP-01');
    const line = block(await findingPage(area.id, 'owner', { control: 'C-01' }), 'id="f-form-request"', 'p');
    expect(decode(line)).toContain(A.controlRefusedStart);
    expect(line).toContain('<bdi>C-01</bdi>');
    expect(decode(line)).toContain(A.formRefused.none_covered);
    expect(decode(line)).not.toContain(A.formRefused.not_offered);
  });

  it('the mitigation form: with a covered open line beside the flagged one, the area\'s controls are offered and "Use this control" opens the form', async () => {
    await decide('Q-PP-02', 'partly');
    await decide('Q-PP-07', 'partly');
    const area = await areaFinding('PP-01');
    const data = await loadFindingPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, findingId: area.id });
    expect(data.controls.map((c) => c.id)).toEqual(runningContent().areas.get('PP-01')!.controls);
    expect(addForm(data)).toContain('name="followsControl"');
    expect(await findingPage(area.id, 'owner', { control: 'C-01' })).not.toContain(A.formRefused.not_offered);
  });

  it('S-14: the area block names no controls when every open line is flagged, and names them once an unflagged line is open', async () => {
    await decide('Q-PP-02', 'partly');
    expect(pp01Controls()).toBeGreaterThan(0);
    const before = decode(block(await list(), 'data-area="PP-01"', 'div'));
    expect(before).toContain(A.noControlCovers);
    expect(before).not.toContain(A.ways(pp01Controls()));
    await decide('Q-PP-07', 'partly');
    expect(decode(block(await list(), 'data-area="PP-01"', 'div'))).toContain(A.ways(pp01Controls()));
  });

  it('the owner, 2 Dec 2026 ("Treat them the same"): an earlier finding on a flagged question: no controls on S-15 or in its form, the design\'s sentence, and "Use this control" refused in the none-covered words', async () => {
    const f = await earlier('Q-PP-02');            // placed in PP-01; Q-PP-02 carries noControlCovers
    const html = await findingPage(f.id);
    expect(html).not.toContain('id="f-ways"');
    expect(html).not.toContain(A.useControl);
    expect(decode(html)).toContain(A.noControlCovers);
    const data = await loadFindingPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, findingId: f.id });
    expect(data.controls).toEqual([]);
    expect(addForm(data)).not.toContain('name="followsControl"');
    const line = block(await findingPage(f.id, 'owner', { control: 'C-01' }), 'id="f-form-request"', 'p');
    expect(decode(line)).toContain(A.formRefused.none_covered);
  });

  it('the owner, 2 Dec 2026: S-14 names no controls beside an earlier finding on a flagged question, and its row says no control covers it', async () => {
    await earlier('Q-PP-02');
    const pp01 = decode(block(await list(), 'data-area="PP-01"', 'div'));
    expect(pp01).not.toContain(A.ways(pp01Controls()));
    expect(pp01).toContain(A.noControlCovers);
  });

  it('the owner, 2 Dec 2026 ("Own sentence"): "Use this control" on an open area finding with no open line left is refused in the no-open-line words', async () => {
    await decide('Q-PP-07', 'partly');
    await decide('Q-PP-07', 'done');
    const line = decode(block(await findingPage((await areaFinding('PP-01')).id, 'owner', { control: 'C-01' }), 'id="f-form-request"', 'p'));
    expect(line).toContain(A.formRefused.no_open_line);
    expect(line).not.toContain(A.formRefused.none_covered);
  });

  it('S-14: beside an open earlier finding, the block names the controls and links them to the earlier finding\'s, not the area finding\'s hidden section (T13 M-6, owner 2 Dec)', async () => {
    const e = await earlier('Q-PP-01');
    await decide('Q-PP-02', 'partly');
    const area = await areaFinding('PP-01');
    const pp01 = block(await list(), 'data-area="PP-01"', 'div');
    expect(decode(pp01)).toContain(A.ways(pp01Controls()));
    expect(pp01).toContain(`/findings/${e.id}#f-ways`);
    expect(pp01).not.toContain(`/findings/${area.id}#f-ways`);
  });

  it('the owner, 2 Dec 2026 ("Yes, show them"): an unflagged earlier finding\'s S-15 shows its placed area\'s controls with "Use this control", before the mitigations, and S-14 links there', async () => {
    const e = await earlier('Q-PP-01');               // placed in PP-01 (C-01, C-02, C-20); Q-PP-01 is not flagged
    const html = await findingPage(e.id);
    const ways = block(html, 'aria-labelledby="f-ways"');
    expect(ways).not.toBe('');
    for (const c of runningContent().areas.get('PP-01')!.controls ?? []) expect(ways).toContain(`?control=${c}#f-mitigations`);
    expect(html.indexOf('id="f-ways"')).toBeLessThan(html.indexOf('aria-labelledby="f-mitigations"'));
    // The form, the opener and the server read the same list: "Use this control" opens the form with the control chosen.
    const data = await loadFindingPage(ctxFor(fx, 'owner'), identityOf('owner'), { projectId: project.id, findingId: e.id });
    expect(data.controls.map((c) => c.id)).toEqual(runningContent().areas.get('PP-01')!.controls);
    expect(await findingPage(e.id, 'owner', { control: 'C-01' })).not.toContain('id="f-form-request"');
    expect(block(await list(), 'data-area="PP-01"', 'div')).toContain(`/findings/${e.id}#f-ways`);
  });

  // Task 13 re-review m5: on an area finding's page the area is the title and the header's "Risk area:" line; an earlier finding's
  // page names it nowhere else, so its Ways section says which area these controls are, in the area finding's own words.
  it('an unflagged earlier finding\'s Ways section names its placed area as an area finding\'s page does ("Risk area:")', async () => {
    const e = await earlier('Q-PP-01');               // placed in PP-01
    await decide('Q-PP-07', 'partly');                // an area finding in PP-01, for its page's words
    const words = `${FINDINGS_COPY.finding.riskArea} <bdi>${FINDINGS_COPY.finding.namedId(areaName('PP-01'), 'PP-01')}</bdi>`;
    expect(await findingPage((await areaFinding('PP-01')).id)).toContain(words);
    const html = await findingPage(e.id);
    const ways = block(html, 'aria-labelledby="f-ways"');
    expect(ways).toContain(words);
    expect(ways.indexOf(words)).toBeLessThan(ways.indexOf('?control='));
    // "risk area" is a defined term: the page's term list defines it, as on an area finding's page.
    expect(html).toContain('data-definition="risk-area"');
  });

  it('a closed earlier finding\'s S-15 lists its area\'s controls by name, without "Use this control"', async () => {
    const e = await earlier('Q-PP-01');
    await acceptRisk(ctxFor(fx, 'owner'), actor('owner'), {
      requestId: randomUUID(), mode: 'accept', acceptedBy: { kind: 'outside_role', role: 'ethics_committee' }, reason: 'Out of budget.', lookAgainOn: null, lookAgainNote: null,
      projectId: project.id, findingId: e.id,
    }, D);
    const ways = block(await findingPage(e.id), 'aria-labelledby="f-ways"');
    expect(ways).not.toBe('');
    expect(ways).not.toContain(A.useControl);
  });
});

describe('the question page (design §7 Question page, §3 budgets, AC 13)', () => {
  const panel = async (questionId: string, role: OrgRole = 'owner') => {
    const { loadQuestionPanel } = await import('@/lib/question/panel');
    return loadQuestionPanel(ctxFor(fx, role), identityOf(role), { projectId: project.id, stage, questionId });
  };
  const render = async (questionId: string) => {
    const { QuestionPanelRegions } = await import('@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/questions/[questionId]/page');
    const { loadStagePage } = await import('@/lib/question/stagePage');
    const { projectName: _n, ...data } = await panel(questionId);
    const stagePage = await loadStagePage(ctxFor(fx, 'owner'), fx.members.owner.userId, project.id, stage);
    return renderToStaticMarkup(<QuestionPanelRegions data={data} stage={stagePage!} />);
  };

  it('no gap sentence reaches the page: the panel\'s question objects carry none, and the markup holds none', async () => {
    await decide('Q-PP-01', 'partly');
    const p = await panel('Q-PP-01');
    expect(q('Q-PP-01').gapSentence?.split(' ').length).toBe(15);
    expect(p.question).not.toHaveProperty('gapSentence');
    expect(p.runningQuestion).not.toHaveProperty('gapSentence');
    expect(JSON.stringify(p)).not.toContain(q('Q-PP-01').gapSentence);
    expect(await render('Q-PP-01')).not.toContain(q('Q-PP-01').gapSentence);
  });

  it('the tier word stands next to the question, in server markup', async () => {
    const html = await render('Q-PP-01');
    const heading = html.slice(html.indexOf('id="question-heading"'), html.indexOf('</section>', html.indexOf('id="question-heading"')));
    expect(heading).toContain(`data-tier="must-have"`);
    expect(heading).toContain(A.tierWord['must-have']);
    expect(await render('Q-PP-02')).toContain(A.tierWord['good-practice']);
  });

  it('the link to the open finding goes to the area finding holding the question\'s line', async () => {
    await decide('Q-PP-05', 'partly');
    const area = await areaFinding();
    expect((await panel('Q-PP-05')).openFinding?.findingId).toBe(area.id);
  });
});
