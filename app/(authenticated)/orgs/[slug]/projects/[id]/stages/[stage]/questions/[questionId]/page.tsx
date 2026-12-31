import { cache, type ReactNode } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireIdentity } from '@/lib/auth/identity';
import { requireOrgContextFor } from '@/lib/auth/context';
import { NotFoundError } from '@/lib/data/tenant';
import { loadQuestionPanel, type QuestionPanelData } from '@/lib/question/panel';
import { reasonWords } from '@/lib/question/reasonWords';
import { loadQuestionOpenWork, type QuestionOpenWork } from '@/lib/question/openWork';
import { eatDate } from '@/lib/followup/overdue';
import { decisionFormNote } from '@/lib/authz/permissionNotes';
import { StillOpen } from '@/components/question/OpenWorkList';
import { ReadingDecision } from '@/components/question/ReadingDecision';
import { ReadingAside, type NextQuestion } from '@/components/question/ReadingAside';
import { STAGES, type Stage } from '@/types/record';
import { loadContent, runningContent } from '@/lib/content/loader';
import { riskAreasOfQuestion } from '@/lib/content/riskAreas';
import { ArchivedBanner } from '@/components/project/ArchivedBanner';
import { QuestionContent } from '@/components/question/QuestionContent';
import { MarkShape } from '@/components/ui/StatusMark';
import { QuestionTopStrip } from '@/components/question/QuestionTopStrip';
import { PositionStrip } from '@/components/question/PositionStrip';
import { InUseBeside, LimitBeside, StandingBeside } from '@/components/question/BesideAnswer';
import type { QuestionStanding } from '@/lib/data/questionItems';
import type { ItemDecisionView } from '@/types/api';
import { LimitRecord } from '@/components/question/LimitRecord';
import { DecisionSlot } from '@/components/question/DecisionSlot';
import { HeadingFocusCue } from '@/components/question/HeadingFocusCue';
import { neighbourOf } from '@/components/question/neighbour';
import { SealNote } from '@/components/review/SealNote';
import { FocusOnArrival } from '@/components/decision/FocusOnArrival';
import { QuestionFindingLink } from '@/components/findings/QuestionFindingLink';
import { TierWord } from '@/components/findings/TierWord';
import { noControlCovers, SuggestedControls, suggestionCount, type SuggestedControlsProps } from '@/components/suggestions/SuggestedControls';
import { isReworded } from '@/lib/question/reworded';
import { askedOtherwise, optionChanges, newPartsSince } from '@/lib/question/changedSince';
import { changeWords } from '@/lib/question/changeWords';
import { KeptDraft } from '@/components/decision/KeptDraft';
import { KEPT_DRAFT_COPY } from '@/lib/question/kept/copy';
import { keptDraftProps, switchedOff } from '@/lib/question/switchedOff';
import { DECISION_COPY } from '@/lib/decision/copy';
import { QUESTION_COPY } from '@/lib/question/copy';
import { PersonalDataDiffers } from '@/components/project/PersonalDataDiffers';
import { PROJECT_COPY } from '@/lib/project/copy';
import { SCOPE_COPY } from '@/lib/question/scope/copy';
import { PROJECT_FORM_COPY } from '@/lib/project/form/copy';
import { orNotFound } from '@/lib/auth/titleGate';
import { pageTitle } from '@/lib/ui/title';
import RememberProject from '@/components/layout/RememberProject';
import { RouteColumn } from '@/components/question/RouteColumn';
import { loadStagePage, type StagePageData } from '@/lib/question/stagePage';
import { SavedArrival, savedArrivalFor } from '@/components/question/SavedArrival';
import { loadSavedCurrent, savedParam } from '@/lib/question/savedArrival';
import { isStageFilter, STAGE_TITLE } from '@/lib/question/stageList';
import '@/components/question/workspaceStyles';

const Q = QUESTION_COPY;

/** This question's open findings in the stage's list; a list without its row is a defect. */
function openFindingsOf(stage: StagePageData, questionId: string): number {
  const row = stage.rows.find((r) => r.questionId === questionId);
  if (row === undefined) throw new Error(`QuestionPanelRegions: the stage's list has no row for ${questionId}`);
  return row.openFindings;
}

/** What the controls suggested for the question go by: the answer on record, and whether it names a problem. */
function suggestionsFor(data: QuestionPanelData): SuggestedControlsProps {
  const { contentSemver, current, question } = data;
  const named = question.answerParts?.find((p) => p.id === 'result')?.choices?.find((c) => c.code === current?.parts?.codes.result);
  return { contentSemver, questionId: question.id, tickedOptions: current?.optionsInPlace ?? [], ...(named?.meaning === 'concern' && { problem: true }) };
}

/** n in "Suggested controls (n)": `suggestionCount`. At 0 (the personal data question, or one no control covers) there is no list. */
function countFor(data: QuestionPanelData): number {
  return suggestionCount(suggestionsFor(data));
}

/**
 * What a person who may not record reads (a Reviewer, a Viewer, anyone in an archived
 * project): in the main column "What the team decided" as one card, then what is
 * still open on the question directly under it (only when something is); at the top of the guidance column the reader's
 * aside: the sealed copy, the one line that says why there is no form (none in an archived project, whose banner says
 * it) and the way on to the next question. No form, no evidence controls, no withdraw: no role without `decision:write`
 * holds `decision:withdraw`, and nobody withdraws in an archived project.
 */
function readingRegions(data: QuestionPanelData, openWork: QuestionOpenWork | null, historyHref: string, stageHref: string, next: NextQuestion | null) {
  return {
    decision: (
      <ReadingDecision orgSlug={data.orgSlug} current={data.current} historyCount={data.historyCount} historyHref={historyHref}
        seals={data.seals} isScopeQuestion={data.question.type === 'gate'} question={data.question} mainReason={reasonWords(data)(data.current?.reasonCode)} />
    ),
    openWork: <StillOpen work={openWork} orgSlug={data.orgSlug} projectId={data.projectId} />,
    aside: (
      <ReadingAside seals={data.seals} versionNumber={data.current === null ? null : data.current.versionNumber}
        note={decisionFormNote(data.viewer.role, data.projectArchived)} next={next} stageTitle={STAGE_TITLE[data.stage]} stageHref={stageHref} />
    ),
  };
}

/**
 * The question page's frame, in this DOM
 * order, which is also the reading order at every width (workspace.css places the columns; nothing is reordered):
 *  1. the archived banner, when the project is archived;
 *  2. the top strip (breadcrumb with the follow-up counts, then the stage's tally), shown from 1160px, and the position
 *     strip (previous, "Question n of N", next), shown under it; both read the stage's data, which is required;
 *  3. the "saved" line, only when a clean Save has just brought the person here (`arrival`; it takes focus, so the heading's
 *     own focus on arrival is left out then); the question: the running question's text as the page's one `h1` (FR-CNT-08), which takes focus on arrival (UX-42),
 *     its code line "{Q-ID} · {topic}" after it, the line for a question the personal data answer switched off, and the
 *     earlier-wording disclosure;
 *  4. a reader's reading regions; the seal note (only for a question in a seal); the decision slot (components/question/
 *     DecisionSlot.tsx: the decision card for a person who may record, nothing for a reader; on a switched-off question no
 *     form, only the stored answer and the way on); a reader's way on;
 *  5. the guidance aside (with the risk areas and the folded list of suggested controls, or, for a question no
 *     control covers, the sentence that says so); the finding link is no longer here: a writer's is in the decision card,
 *     a Reviewer's under the reading view's decision;
 *  6. the route column (`route`).
 * The page itself renders no part of the decision for a person who may record: no "Current decision", no answer form, no
 * withdraw, no way on. Exported so a unit test renders the markup without the loader.
 */
export function QuestionPanelRegions({ data, openWork, route, stage, arrival, differs, inUseBeside = false, standing = null, limit = null }: {
  data: QuestionPanelData; openWork?: QuestionOpenWork | null; route?: ReactNode; stage: StagePageData; arrival?: ReactNode;
  /** The personal data question's marker (step 0, R7), drawn under the code line; the page gives one only when the two answers differ. */
  differs?: ReactNode;
  /** What stands beside the answer: the decision about the question's open finding, and the record that nobody can answer the question any more. */
  standing?: QuestionStanding | null; limit?: ItemDecisionView | null;
  /** The answer says that the system will not be used beyond the study, and the project's form that it is in use. */
  inUseBeside?: boolean;
}) {
  const question = data.question;
  const doesNotApply = switchedOff(data);
  // A question that does not apply has nothing to put in place: no suggested controls, for a writer or a reader.
  const count = doesNotApply ? 0 : countFor(data);
  // Read from the same content as the list (`countFor`), so the sentence and the missing list cannot disagree.
  const showNoControlSentence = !doesNotApply && noControlCovers({ contentSemver: data.contentSemver, questionId: data.question.id });
  const base = `/orgs/${data.orgSlug}/projects/${data.projectId}`;
  const stageHref = `${base}/stages/${data.stage}`;
  const reworded = data.current !== null && data.current.status !== 'withdrawn' && isReworded(question, data.current.content.semver, data.runningQuestion);
  const newParts = !doesNotApply && newPartsSince(data.current, question, data.runningQuestion);
  const changedTexts = data.current === null ? [] : askedOtherwise(data.runningQuestion, data.current.content.semver, data.current.status);
  const changedSince = changedTexts.length === 0 ? null : changeWords(question, data.runningQuestion, changedTexts, data.current?.status ?? null);
  // What asks for something is for a person who can answer the question now.
  const canAnswer = data.canWrite && !doesNotApply;
  const changeNote = changedSince === null || doesNotApply ? null : data.canWrite ? changedSince.check : changedSince.reader;
  // Whether a line above the new parts says already that the answer stands and, to a person who can answer, how to clear the note.
  const adviceSaid = canAnswer ? changedSince !== null || reworded : changeNote !== null;
  const options = canAnswer ? optionChanges(data.current?.optionsInPlace ?? [], question, data.runningQuestion) : { renamed: false, added: 0 };
  const { index, total, previousId, nextId } = data.position;
  const historyHref = `${stageHref}/questions/${question.id}/history`;
  const next = nextId === null ? null : neighbourOf(data, nextId);
  const previous = previousId === null ? null : neighbourOf(data, previousId);
  // This question's row of the stage list: its open findings, for the decision card's sentence. A stage list that lacks
  // this question is a defect, said by name, never "nothing open".
  const openFindingsOnQuestion = openFindingsOf(stage, question.id);
  // A reader's regions: the decision card and what is still open in the main column, the reader's aside
  // (sealed copy, the note, the way on) at the top of the guidance column. `next` is the frame's own (neighbourOf), so
  // the reader's "Next: question n" counts the way the position strip and the decision card do.
  const reading = data.canWrite ? null : readingRegions(data, openWork ?? null, historyHref, stageHref, next);
  const inUse = inUseBeside && !doesNotApply ? <InUseBeside canWrite={data.canWrite} /> : null;
  // Only a question in a seal has something to say here: SealNote renders nothing for one in none. It says what a save
  // does to the seal, so a switched-off question, which takes none, has no note: its answer's card names the seal.
  const sealNote = data.seals.length > 0 && !doesNotApply ? (
    <section data-region="seal-note" aria-labelledby="s12-seal-note">
      <h2 id="s12-seal-note">{Q.headings.seals}</h2>
      <SealNote seals={data.seals} nextVersionNumber={(data.current?.versionNumber ?? 0) + 1} />
    </section>
  ) : null;
  // Of a switched-off question a record can still be ended.
  const limitForm = (doesNotApply && limit === null) || data.items?.limit === undefined ? null : (
    <LimitRecord orgSlug={data.orgSlug} projectId={data.projectId} questionId={question.id} answerNumber={data.current?.versionNumber ?? null} inUse={data.items.limit.inUse} record={limit}
      members={data.members} viewer={data.viewer} />
  );
  return (
    <div className="question-page">
      <ArchivedBanner archived={data.projectArchived} />
      <QuestionTopStrip stage={stage} n={index + 1} total={total} />
      <PositionStrip previous={previous} next={next} n={index + 1} total={total} marks={stage.marks} currentId={question.id} scopeAnswer={stage.scopeAnswer} />
      <div className="question-workspace">
        <div className="question-workspace__main">
          {arrival ?? null}
          <section data-region="question" aria-labelledby="question-heading">
            <h1 id="question-heading" tabIndex={-1} className="question-frame__title">{data.runningQuestion.text}</h1>
            <HeadingFocusCue headingId="question-heading" />
            {/* The saved line, when shown, takes the focus on arrival; the heading does not also. The cue stays: the skip link needs it. */}
            {arrival ? null : <FocusOnArrival targetId="question-heading" />}
            {/* The practice's tier as a word on the code line, server markup only. */}
            <p className="question-frame__code">{DECISION_COPY.titles.question(question.id, question.moduleTitle)}{data.runningQuestion.tier === undefined ? null : <>{' '}<TierWord tier={data.runningQuestion.tier} /></>}</p>
            {differs}
            {/* A state the reader must notice: the switched-off mark and the sentence in ink, semibold. */}
            {doesNotApply ? <p data-does-not-apply className="question-frame__does-not-apply"><MarkShape kind="does_not_apply" size={16} />{Q.doesNotApply}</p> : null}
            {/* What is not as it was when the answer was given: one note, whose advice is said once. */}
            {changedSince !== null || reworded || newParts ? (
              <div data-since>
              {/* The question asks something else since the answer: what changed, as that version said it and as it is said now. */}
              {changedSince !== null ? (
                <div data-question-changed>
                  <p className="question-frame__changed">{changedSince.line}</p>
                  {changeNote !== null ? <p>{changeNote}</p> : null}
                  <details>
                    <summary>{Q.questionChanged.summary}</summary>
                    {changedSince.details.map((text, i) => <p key={i}>{text}</p>)}
                  </details>
                </div>
              ) : null}
              {/* FR-CNT-07: the disclosure holds the wording the current decision was answered against. */}
              {reworded ? (
                <div data-reworded>
                  <p className="question-frame__changed">{Q.reworded.line}</p>
                  {canAnswer && changedSince === null ? <p>{Q.questionChanged.check}</p> : null}
                  <details>
                    <summary>{Q.reworded.summary}</summary>
                    <p>{question.expectedPractice}</p>
                  </details>
                </div>
              ) : null}
              {newParts ? (
                <div data-new-parts>
                  <p className="question-frame__changed">{Q.newParts.line}</p>
                  <p>{adviceSaid ? Q.newParts.prints : canAnswer ? Q.newParts.writer : Q.newParts.reader}</p>
                </div>
              ) : null}
              </div>
            ) : null}
            {options.renamed || options.added > 0 ? <div data-options-changed className="question-frame__options-changed"><p>{Q.optionsChanged(options.renamed, options.added)}</p></div> : null}
          </section>
          {/* The one part that needs the browser: an answer it still holds for this question, which no form restores here. */}
          {doesNotApply ? (
            <KeptDraft key={question.id} {...keptDraftProps(data)} failed={<p>{KEPT_DRAFT_COPY.failed}</p>} unreadable={<p>{KEPT_DRAFT_COPY.unreadable}</p>} />
          ) : null}
          {reading === null ? null : reading.decision}
          {reading === null ? null : inUse}
          {reading === null ? null : reading.openWork}
          {/* A reader who may raise a finding (a Reviewer) finds the link in the
              decision area; a Viewer gets nothing. Open findings sit directly under the decision, so the order
              is the card, what is still open, then this link. The link is the raise link only (the
              reader's open findings are in "Still open"). Writers get it from the decision card. */}
          {reading !== null && data.canRaiseFinding ? (
            <section data-region="finding-link" aria-labelledby="s12-finding-link">
              <h2 id="s12-finding-link">{Q.headings.findings}</h2>
              <QuestionFindingLink orgSlug={data.orgSlug} projectId={data.projectId} stage={data.stage} questionId={question.id}
                currentVersionId={data.current?.id ?? null} openFinding={null} canRaise={data.canRaiseFinding} />
            </section>
          ) : null}
          {/* A reader's sealed copy is in the reader's aside; a writer's seal note stands above the decision card. */}
          {reading === null ? sealNote : null}
          {standing === null ? null : <StandingBeside orgSlug={data.orgSlug} projectId={data.projectId} s={standing} />}
          <DecisionSlot data={data} next={next} stageHref={stageHref} openFindingsOnQuestion={openFindingsOnQuestion} />
          {reading === null && (data.current?.status === 'done' || data.current?.status === 'partly') && data.runningQuestion.answerParts !== undefined ? <p className="question-workspace__on-paper">{Q.boxesOnPaper}</p> : null}
          {reading === null ? inUse : null}
          {/* After the answer's card, so that recording this is not taken for a way to save the answer. */}
          {limit === null && limitForm === null ? null : <LimitBeside orgSlug={data.orgSlug} d={limit}>{limitForm}</LimitBeside>}
        </div>
        <div className="question-workspace__guide">
          {reading === null ? null : reading.aside}
          {/* The guidance of the running wording (FR-CNT-08), as an aside; the list opens inside it. */}
          <QuestionContent question={data.runningQuestion} suggestionCount={count} showNoControlSentence={showNoControlSentence}
            riskAreas={riskAreasOfQuestion(data.runningQuestion.id, runningContent())}>
            {count > 0 ? (
              <SuggestedControls {...suggestionsFor(data)} />
            ) : null}
          </QuestionContent>
        </div>
        {/* The stage's questions (RouteColumn), last in the DOM at every width; workspace.css places it. */}
        {route === undefined ? null : <div className="question-workspace__route">{route}</div>}
      </div>
    </div>
  );
}

type Params = Promise<{ slug: string; id: string; stage: string; questionId: string }>;

/**
 * The gates and the loader, once per request: the page and its title both read through this (React `cache()`), so an
 * unknown stage, question or project is the same `notFound()` for both and the title names nothing.
 */
const gate = cache(async (slug: string, stage: string) => {
  const identity = await requireIdentity();
  const ctx = await requireOrgContextFor(identity.userId, slug, 'record:read');
  if (!(STAGES as readonly string[]).includes(stage)) notFound();
  return { identity, ctx };
});

const load = cache(async (slug: string, id: string, stage: string, questionId: string) => {
  const { identity, ctx } = await gate(slug, stage);

  try {
    const panel = await loadQuestionPanel(ctx, identity, { projectId: id, stage: stage as Stage, questionId });
    // Only a reader sees what is still open: read after the panel, which has already refused another
    // organisation's project or a question outside the stage.
    const openWork = panel.canWrite ? null
      : await loadQuestionOpenWork(ctx, { projectId: id, stage: stage as Stage, questionId, today: eatDate(new Date()) });
    return { panel, openWork };
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
});

/** The question's own heading, then the project. */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug, id, stage, questionId } = await params;
  const { panel: data } = await orNotFound(load(slug, id, stage, questionId));
  return { title: pageTitle(DECISION_COPY.titles.question(data.question.id, data.question.moduleTitle), data.projectName) };
}

/**
 * S-12, the question panel. The gate is `record:read`, every role's, so this refuses only a person who is
 * not a member (404, ADR-0001); the page and the loader decide what the person may then do. `requireIdentity`
 * and `requireOrgContextFor` are the page pair every `/orgs/[slug]` page uses (the app/(authenticated)/orgs/[slug]/layout.tsx
 * comment says why `requireOrgContext` is for route handlers): an unauthenticated visitor is redirected, not shown an error.
 */
export default async function QuestionPage({
  params, searchParams,
}: {
  params: Params;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { slug, id, stage, questionId } = await params;
  const sp = await searchParams;
  const show = isStageFilter(sp.show) ? sp.show : 'all';
  // The gate first (load reads the same one, cache()); then the stage's list for the column, with that context and
  // identity, in parallel with the panel; the panel and the open work come from that one call.
  const { identity, ctx } = await gate(slug, stage);
  const stagePage = loadStagePage(ctx, identity.userId, id, stage as Stage);
  // Observed at once: if the panel refuses (notFound) the page never awaits the list, and its failure must not escape
  // as an unhandled rejection. The await below still sees a failure when the panel loads.
  stagePage.catch(() => {});
  const { panel, openWork } = await load(slug, id, stage, questionId);
  const stageData = await stagePage;
  // The project's name is for the title only, and the marker is drawn here on the server; the regions (and the client
  // form inside them) get the panel as before.
  const { projectName: _projectName, personalDataDiffers, stillAsked, inUseBeside, standing, limit, ...data } = panel;
  // The project and stage the panel just found: the stage's load answers null only for a project it cannot see, which the
  // panel has already refused (notFound). A null here is a defect, not a page to show without its strips.
  if (stageData === null) throw new Error(`QuestionPage: the stage list of ${stage} was not found for a project the panel found`);
  // The line a clean Save leaves: only from this project's own current answer to one of this stage's questions.
  const saved = savedParam(sp.saved);
  // The arrival line names the saved answer in its own question's words, at that answer's content version.
  const arrivalData = savedArrivalFor({
    ...stageData, viewerId: data.viewer.userId, current: await loadSavedCurrent(ctx, id, stage as Stage, stageData.rows, saved),
    questionOf: (semver, qid) => loadContent(semver).questions.get(qid),
  }, saved);
  const arrival = arrivalData === null ? undefined : <SavedArrival key={arrivalData.version.id} {...arrivalData} viewerId={data.viewer.userId} />;
  const route = <RouteColumn data={stageData} currentQuestionId={data.question.id} nextQuestionId={data.position.nextId} show={show} />;
  const projectHref = `/orgs/${data.orgSlug}/projects/${data.projectId}`;
  const dependsOn = stillAsked && !personalDataDiffers ? data.runningQuestion.condition : undefined;
  const differs = personalDataDiffers ? (
    <PersonalDataDiffers other={`${stillAsked ? `${SCOPE_COPY.stillAsked} ` : ''}${PROJECT_COPY.personalDataDiffers.otherIsForm(PROJECT_FORM_COPY.labels.processesPersonalData)}`}
      href={projectHref} linkWords={PROJECT_COPY.personalDataDiffers.seeProjectPage} />
  ) : dependsOn !== undefined ? (
    <PersonalDataDiffers other={SCOPE_COPY.askedAllTheSame} first={{ href: `${projectHref}/stages/pre-processing/questions/${dependsOn.questionId}`, words: SCOPE_COPY.seePersonalDataQuestion }}
      href={projectHref} linkWords={PROJECT_COPY.personalDataDiffers.seeProjectPage} />
  ) : undefined;
  return (
    <>
      <QuestionPanelRegions data={data} openWork={openWork} route={route} stage={stageData} arrival={arrival} differs={differs} inUseBeside={inUseBeside} standing={standing} limit={limit} />
      <RememberProject userId={data.viewer.userId} orgSlug={slug} projectId={data.projectId} />
    </>
  );
}
