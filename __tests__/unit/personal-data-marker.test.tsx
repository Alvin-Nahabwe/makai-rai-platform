import { BESIDE_COPY } from '@/lib/question/beside/copy';
import { SCOPE_COPY } from '@/lib/question/scope/copy';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { OrgRole } from '@prisma/client';
import type { StageCounts } from '@/types/api';
import { STAGES, type Stage } from '@/types/record';
import type { QuestionPanelData } from '@/lib/question/panel';
import type { ProjectOverviewData } from '@/lib/data/projects';
import type { ProjectRoutes } from '@/lib/project/routes';
import { questionsInStage, runningContent } from '@/lib/content/loader';
import { projectActions, projectCanRecord } from '@/lib/projects/can';
import { tallyOf } from '@/lib/ui/marks';
import { firstUseProblems } from '../helpers/firstUseHtml';

/**
 * Step 0 R7: the marker on the two screens where the project form's "Does the system use personal data?" and the personal
 * data question's answer contradict each other. What the loaders decide is __tests__/integration/personal-data-marker.test.ts;
 * here the loader's answer is given, and the screen is what is checked.
 */
vi.mock('next/navigation', async (original) => ({ ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ refresh() {}, push() {} }), usePathname: () => '/x', useParams: () => ({ slug: 'o' }) }));
vi.mock('@/components/evidence/EvidenceBlock', () => ({ EvidenceBlock: () => null }));
vi.mock('@/components/suggestions/SuggestedControls', async (original) => ({
  ...(await original<typeof import('@/components/suggestions/SuggestedControls')>()),
  SuggestedControls: () => null,
}));
const loadQuestionPanel = vi.fn();
vi.mock('@/lib/auth/identity', () => ({ requireIdentity: async () => ({ userId: 'u1' }) }));
vi.mock('@/lib/auth/context', () => ({ requireOrgContextFor: async () => ({ orgId: 'o1', role: 'viewer' }) }));
vi.mock('@/lib/question/panel', () => ({ loadQuestionPanel: (...a: unknown[]) => loadQuestionPanel(...a) }));
vi.mock('@/lib/question/openWork', () => ({ loadQuestionOpenWork: async () => null }));
vi.mock('@/lib/question/stagePage', async () => {
  const { stageFixture } = await import('../helpers/stageFixture');
  return { loadStagePage: async () => stageFixture() };
});

const { default: QuestionPage, QuestionPanelRegions } = await import(
  '@/app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/questions/[questionId]/page'
);
const { ProjectPage } = await import('@/components/project/ProjectPage');

const GATE = 'Q-PP-GATE-SENSITIVE';
// Written out here, not read from the copy modules: a test that took its words from the code would accept any words.
const DIFFER = 'Two answers about personal data differ. Check both.';
const FORM_QUESTION = 'Does the system use personal data?';
const ON_QUESTION_PAGE = `The other is the project form's answer to "${FORM_QUESTION}" See the project page`;
const gateText = () => runningContent().questions.get(GATE)!.text;
const onProjectPage = () => `This page shows the project form's answer. The other is the answer to the question "${gateText()}" See the question`;

const text = (markup: string) => markup.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
/** The marker's own markup: from its wrapper to the end of the callout's two nested blocks. */
const marker = (html: string): string => {
  const found = /<div class="personal-data-differs" data-personal-data-differs="true">[\s\S]*?<\/div><\/div><\/div>/.exec(html);
  expect(found, 'the marker is drawn').not.toBeNull();
  return found![0];
};
const linksOf = (markup: string) => [...markup.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1], text(m[2])]);

/** What every marker must be: text with a decorative icon, one link, not an alert, and nothing that takes focus. */
function isQuietText(m: string) {
  expect(m).toContain('<svg class="ui-icon"');
  expect(m.match(/<svg [^>]*>/g)).toHaveLength(1);
  expect(m.match(/<svg [^>]*>/)![0]).toContain('aria-hidden="true"');
  expect(m).not.toMatch(/role="|aria-live|tabindex|autofocus|<button|<input/i);
  expect(m.match(/<a /g)).toHaveLength(1);
}

const panelFor = (questionId: string, role: OrgRole, over: Partial<QuestionPanelData> = {}): QuestionPanelData => {
  const content = runningContent();
  const question = content.questions.get(questionId)!;
  const inStage = questionsInStage(content, question.stage);
  return {
    orgSlug: 'acme-health', projectId: 'p1', projectArchived: false, stage: question.stage, question, runningQuestion: question,
    position: { index: inStage.findIndex((q) => q.id === questionId), total: inStage.length, previousId: null, nextId: null },
    current: null, historyCount: 0, seals: [], reasonCodes: [], members: [], viewer: { userId: 'u1', name: 'Amina N.', role },
    canWrite: role === 'owner' || role === 'admin' || role === 'assessor', canRaiseFinding: role !== 'viewer', lastOwnSaveDate: null,
    openFinding: null, consequence: { kind: 'none' }, gateAnswer: 'no', contentSemver: content.semver, orgId: 'o1', ...over,
  };
};

type Element = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
/** The question page's tree for one answer of the loader, and its markup. */
async function questionPage(differs: boolean, role: OrgRole = 'viewer', questionId = GATE, stillAsked = false, over: Partial<QuestionPanelData> = {}) {
  loadQuestionPanel.mockResolvedValue({ ...panelFor(questionId, role, over), projectName: 'P', personalDataDiffers: differs, stillAsked });
  const tree = await QuestionPage({
    params: Promise.resolve({ slug: 'acme-health', id: 'p1', stage: 'pre-processing', questionId }), searchParams: Promise.resolve({}),
  }) as Element;
  const regions = (Array.isArray(tree.props.children) ? tree.props.children : [tree.props.children])
    .find((c): c is Element => isValidElement(c) && (c as Element).type === QuestionPanelRegions)!;
  return { regions, html: renderToStaticMarkup(await QuestionPage({
    params: Promise.resolve({ slug: 'acme-health', id: 'p1', stage: 'pre-processing', questionId }), searchParams: Promise.resolve({}),
  })) };
}

beforeEach(() => loadQuestionPanel.mockReset());

describe('R7: the question page of the personal data question', () => {
  it.each(['viewer', 'assessor'] as const)('A0-32: for a %s, when the two differ: the sentence, the other statement by the form\'s own words, and a link to the project page', async (role) => {
    const { html } = await questionPage(true, role);
    const m = marker(html);
    expect(text(m)).toBe(`${DIFFER} ${ON_QUESTION_PAGE}`);
    expect(linksOf(m)).toEqual([['/orgs/acme-health/projects/p1', 'See the project page']]);
    isQuietText(m);
    expect(html.split(DIFFER)).toHaveLength(2);
  });

  it('says on its page that the questions that depend on it are asked meanwhile', async () => {
    const m = marker((await questionPage(true, 'assessor', GATE, true)).html);
    expect(text(m)).toBe(`${DIFFER} ${SCOPE_COPY.stillAsked} ${ON_QUESTION_PAGE}`);
    isQuietText(m);
  });
  it.each(['viewer', 'assessor'] as const)('on the page of a question that is asked although the answer is "No", a %s reads why, with links to both statements', async (role) => {
    const { html, regions } = await questionPage(false, role, 'Q-PP-13', true, { gateAnswer: null });
    const m = marker(html);
    expect(text(m)).toBe(`${DIFFER} ${SCOPE_COPY.askedAllTheSame} ${SCOPE_COPY.seePersonalDataQuestion} See the project page`);
    expect(linksOf(m)).toEqual([['/orgs/acme-health/projects/p1/stages/pre-processing/questions/Q-PP-GATE-SENSITIVE', SCOPE_COPY.seePersonalDataQuestion], ['/orgs/acme-health/projects/p1', 'See the project page']]);
    expect(Object.keys(regions.props.data as object)).not.toContain('stillAsked');
  });

  it('A0-32: it stands in the question\'s own section, after the question and its code line', async () => {
    const { html } = await questionPage(true);
    const start = html.indexOf('<section data-region="question"');
    const section = html.slice(start, html.indexOf('</section>', start));
    expect(section.indexOf('data-personal-data-differs')).toBeGreaterThan(section.indexOf('class="question-frame__code"'));
    expect(section.indexOf('class="question-frame__code"')).toBeGreaterThan(section.indexOf('<h1 id="question-heading"'));
  });

  it('A0-34: when they do not differ there is no marker, and the page is as it was', async () => {
    const { html } = await questionPage(false);
    expect(html).not.toContain('data-personal-data-differs');
    expect(html).not.toContain(DIFFER);
  });

  it('R7: the answer form, the one client component the panel is handed to, gets neither the project name nor the marker\'s boolean', async () => {
    const { regions } = await questionPage(true, 'assessor');
    const data = regions.props.data as Record<string, unknown>;
    expect(Object.keys(data)).not.toContain('personalDataDiffers');
    expect(Object.keys(data)).not.toContain('projectName');
  });
});

describe('an answer that the system will not be used beyond the study, while the form says that it is in use', () => {
  const page = async (role: OrgRole, inUseBeside: boolean, over: Partial<QuestionPanelData> = {}) => {
    loadQuestionPanel.mockResolvedValue({ ...panelFor('Q-PP-13', role, { gateAnswer: null, ...over }), projectName: 'P', personalDataDiffers: false, stillAsked: false, inUseBeside });
    return renderToStaticMarkup(await QuestionPage({ params: Promise.resolve({ slug: 'acme-health', id: 'p1', stage: 'pre-processing', questionId: 'Q-PP-13' }), searchParams: Promise.resolve({}) }));
  };
  const lineOf = (html: string) => /<p class="beside-answer" data-in-use="true">([^<]*)<\/p>/.exec(html)?.[1];
  it('is said once, after the answer, and only who may answer is told what to do', async () => {
    const writer = await page('assessor', true);
    expect(lineOf(writer)).toBe(`${BESIDE_COPY.systemInUse} ${BESIDE_COPY.sayInReason}`);
    expect(lineOf(await page('viewer', true))).toBe(BESIDE_COPY.systemInUse);
    expect(writer.split('data-in-use')).toHaveLength(2);
  });
  it('is not said where the two do not meet, nor on a question that is switched off', async () => {
    expect(await page('assessor', false)).not.toContain('data-in-use');
    expect(await page('assessor', true, { gateAnswer: 'no' })).not.toContain('data-in-use');
  });
});

const COUNTS: StageCounts = {
  questions: 24, noDecision: 24, byStatus: { done: 0, partly: 0, not_yet: 0, not_applicable: 0 }, doneWithoutEvidence: 0,
  openFindings: 0, openFindingsWithoutMitigation: 0, openMitigations: 0, overdueMitigations: 0, acceptedRisks: 0, documentsIssued: 0,
  notApplicableByGate: 0,
};
const perStage = <T,>(v: (s: Stage) => T): Record<Stage, T> => Object.fromEntries(STAGES.map((s) => [s, v(s)])) as Record<Stage, T>;
const overview = (differs: boolean, role: OrgRole = 'viewer', stillAsked = false): ProjectOverviewData => ({
  orgSlug: 'o', orgName: 'Org', project: { id: 'p1', name: 'Maternal-risk triage', descriptiveLine: 'Classification · Uses personal data', archived: false },
  counts: perStage(() => COUNTS), followUp: perStage(() => ({ items: [], cannotAct: [] })), reviews: perStage(() => []),
  can: projectActions(role, false), canRecord: projectCanRecord(role, false), personalDataDiffers: differs, ...(stillAsked && { stillAsked }),
});
const ROUTES: ProjectRoutes = perStage(() => ({ stops: [], tally: tallyOf([], 0), noDecision: [] })) as ProjectRoutes;
const projectPage = (differs: boolean, role: OrgRole = 'viewer') => renderToStaticMarkup(<ProjectPage data={overview(differs, role)} routes={ROUTES} />);

describe('R7: the project page', () => {
  it.each(['viewer', 'owner'] as const)('A0-33: for a %s, when the two differ: the sentence, the personal data question by its words, and a link to its page', (role) => {
    const m = marker(projectPage(true, role));
    expect(text(m)).toBe(`${DIFFER} ${onProjectPage()}`);
    expect(linksOf(m)).toEqual([[`/orgs/o/projects/p1/stages/${runningContent().questions.get(GATE)!.stage}/questions/${GATE}`, 'See the question']]);
    isQuietText(m);
  });

  it('says that the questions that depend on it are asked meanwhile', () => {
    const m = marker(renderToStaticMarkup(<ProjectPage data={overview(true, 'viewer', true)} routes={ROUTES} />));
    expect(text(m)).toBe(`${DIFFER} ${SCOPE_COPY.stillAsked} ${onProjectPage()}`);
    isQuietText(m);
  });

  it('A0-33: it stands in the header\'s lead, under the line of project facts, which is unchanged', () => {
    const html = projectPage(true);
    expect(html).toContain('<p class="project-page__facts">Classification · Uses personal data</p>');
    const lead = html.slice(html.indexOf('<div class="ui-page-header__lead">'), html.indexOf('</header>'));
    expect(lead.indexOf('data-personal-data-differs')).toBeGreaterThan(lead.indexOf('class="project-page__facts"'));
    expect(lead.indexOf('data-personal-data-differs')).toBeGreaterThan(lead.indexOf('class="project-page__order"'));
  });

  it('A0-34: when they do not differ there is no marker', () => {
    const html = projectPage(false);
    expect(html).not.toContain('data-personal-data-differs');
    expect(html).not.toContain(DIFFER);
  });

  it('A0-58: the marker adds no first use of a vocabulary term left undefined', () => {
    expect(firstUseProblems(projectPage(true))).toEqual(firstUseProblems(projectPage(false)));
  });
});

describe('R7: the marker is server markup', () => {
  it('its module declares no client boundary', () => {
    expect(readFileSync('components/project/PersonalDataDiffers.tsx', 'utf8')).not.toMatch(/^\s*['"]use client['"]/m);
  });
});
