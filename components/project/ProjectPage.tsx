import './ProjectPage.css';
import type { ReactElement, ReactNode } from 'react';
import { STAGES } from '@/types/record';
import { PageHeader } from '@/components/ui/PageHeader';
import { Term } from '@/components/ui/Definition';
import { TermTip } from '@/components/ui/TermTip';
import { ArchivedBanner } from '@/components/project/ArchivedBanner';
import { StageLine } from '@/components/project/StageLine';
import { ProjectActions } from '@/components/project/ProjectActions';
import { firstUses } from '@/components/project/firstUse';
import type { ProjectOverviewData } from '@/lib/data/projects';
import type { ProjectRoutes } from '@/lib/project/routes';
import { ButtonLink } from '@/components/ui/Button';
import type { ContinueTarget } from '@/lib/home/types';
import { PROJECT_COPY } from '@/lib/project/copy';
import { ListLink } from '@/components/ui/ListLink';
import { DUE_COPY } from '@/lib/question/confirm/copy';
import { CountingNote } from '@/components/followup/CountNotes';
import { SCOPE_COPY } from '@/lib/question/scope/copy';
import { PersonalDataDiffers } from '@/components/project/PersonalDataDiffers';
import { runningContent } from '@/lib/content/loader';
import { gateQuestionId } from '@/lib/project/applicability';
import { SHELL_COPY } from '@/lib/shell/copy';
import { TERM_RISK_AREA, TERM_SEAL, TERM_STAGE_REVIEW, TERM_WORKING_REPORT } from '@/lib/vocabulary/terms';

const P = PROJECT_COPY;

/**
 * The marker for a project form and a personal data question that contradict each other (step 0, R7): it names the question
 * by its own words in the running content and links to its page. The loader says they differ only when that content holds
 * the question, so content without it here is a defect.
 */
function DiffersFromTheQuestion({ base, stillAsked }: { base: string; stillAsked: boolean }): ReactElement {
  const content = runningContent();
  const gateId = gateQuestionId(content);
  const question = gateId === null ? undefined : content.questions.get(gateId);
  if (question === undefined) throw new Error('ProjectPage: the two answers differ, but the running content holds no personal data question');
  return (
    <PersonalDataDiffers other={`${stillAsked ? `${SCOPE_COPY.stillAsked} ` : ''}${PROJECT_COPY.personalDataDiffers.otherIsQuestion(question.text)}`}
      href={`${base}/stages/${question.stage}/questions/${question.id}`} linkWords={PROJECT_COPY.personalDataDiffers.seeQuestion} />
  );
}

/**
 * S-10, the project page: the header (breadcrumb "Projects › name", the name, the descriptive line and "You can work on
 * the stages in any order."), then the three stages side by side, each a vertical line of stops (StageLine), the share
 * line, and the quiet "This project" row at the foot with Archive last. The page's one primary action is "Open the
 * working report", under the what-you-get line (the primary does not carry the next question; each stage's own "Next:
 * Question N" link does). A synchronous view of loaded data (the page file loads it), so it renders the same on the
 * server and in a test; ArchiveProjectControl is its only client island of its own.
 */
export function ProjectPage({ data, routes, continueTo, children }: {
  data: ProjectOverviewData;
  routes: ProjectRoutes;
  /**
   * Home's continue target for this person (`loadContinueTarget`; null or absent: none). In the stage it names, that stage's
   * "Next: Question N" link points at the target's question, so the page and Home name the same question; other stages
   * keep their first open question. No primary action reads it.
   */
  continueTo?: ContinueTarget | null;
  children?: ReactNode;
}): ReactElement {
  const { orgSlug, project, can } = data;
  const base = `/orgs/${orgSlug}/projects/${project.id}`;
  const tallies = { 'pre-processing': routes['pre-processing'].tally, 'in-processing': routes['in-processing'].tally, 'post-processing': routes['post-processing'].tally };
  const uses = firstUses({ counts: data.counts, reviews: data.reviews, canOpenReview: can.openReview, tallies });
  const shareSeal = uses.seal === 'share';
  const shareReview = uses.stageReview === 'share';
  let share: ReactNode = P.overview.shareLine;
  if (shareReview) share = <Term of={TERM_STAGE_REVIEW}>{share}</Term>;
  if (shareSeal) share = <Term of={TERM_SEAL}>{share}</Term>;
  return (
    <div className="page-content project-page">
      <PageHeader
        breadcrumb={[{ label: SHELL_COPY.items.projects, href: `/orgs/${orgSlug}/projects` }, { label: project.name }]}
        title={project.name}
        lead={(
          <>
            <div className="project-page__sub">
              {project.descriptiveLine !== '' ? <p className="project-page__facts">{project.descriptiveLine}</p> : null}
              <p className="project-page__order"><span className="project-page__glyph" aria-hidden="true" />{P.overview.anyOrder}</p>
            </div>
            {data.noStage !== true ? null : (
              <p>{DUE_COPY.noStage}{can.update ? <>{' '}<ListLink href={`${base}/edit`}>{DUE_COPY.chooseStage}</ListLink></> : null}</p>
            )}
            {data.personalDataDiffers ? <DiffersFromTheQuestion base={base} stillAsked={data.stillAsked === true} /> : null}
          </>
        )}
      />
      <ArchivedBanner archived={project.archived} />
      {/* What a person gets, then the one primary action, in the body (the header has no actions wrapper). Every role may read the report. */}
      <div className="project-page__gets">
        {/* The line's "working report" and "risk area" are the page's first uses of both: each is defined beside it. */}
        <p className="project-page__gets-line">
          <Term of={TERM_WORKING_REPORT}><Term of={TERM_RISK_AREA}>{P.overview.whatYouGet}</Term></Term>
          <TermTip of={TERM_WORKING_REPORT} label={P.whatMeans(TERM_WORKING_REPORT.term)} />
          <TermTip of={TERM_RISK_AREA} label={P.whatMeans(TERM_RISK_AREA.term)} />
        </p>
        <p className="project-page__primary"><ButtonLink variant="primary" href={`${base}/report`}>{P.overview.openReport}</ButtonLink></p>
      </div>
      <div className="project-lines-frame">
        <nav className="stage-list__jump" aria-label={P.overview.jumpTo}>
          {STAGES.map((s) => <a key={s} href={`#${s}`}>{P.stageNames[s]}</a>)}
        </nav>
        <div className="project-lines">
          {STAGES.map((s) => (
            <StageLine
              key={s} stage={s} base={base} counts={data.counts[s]} route={routes[s]} followUp={data.followUp[s]} reviews={data.reviews[s]}
              canOpenReview={can.openReview} uses={uses} applies={data.applies?.[s] ?? true} canRecord={data.canRecord ?? true}
              continueId={continueTo?.stage === s ? continueTo.questionId : null} due={data.due?.[s]}
            />
          ))}
        </div>
      </div>
      <CountingNote counts={STAGES.map((s) => data.counts[s])} />
      <p className="project-page__share">
        {share}
        {shareSeal ? <TermTip of={TERM_SEAL} label={P.whatMeans(TERM_SEAL.term)} /> : null}
        {shareReview ? <TermTip of={TERM_STAGE_REVIEW} label={P.whatMeans(TERM_STAGE_REVIEW.term)} /> : null}
      </p>
      <ProjectActions base={base} can={can} orgSlug={orgSlug} projectId={project.id} projectName={project.name} archived={project.archived} />
      {children}
    </div>
  );
}
