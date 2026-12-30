import type { ReactElement, ReactNode } from 'react';
import { keyedTermTips } from '@/components/question/termTips';
import { ButtonLink } from '@/components/ui/Button';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { ListLink } from '@/components/ui/ListLink';
import { Definition, Term } from '@/components/ui/Definition';
import { TermTip } from '@/components/ui/TermTip';
import { StageMeaning, stageTerm } from '@/components/question/StageMeaning';
import { StageTally } from '@/components/question/StageTally';
import { MustHaveList } from '@/components/question/MustHaveList';
import { SealStep } from '@/components/review/SealStep';
import { ArchivedBanner } from '@/components/project/ArchivedBanner';
import type { StatusMarkKind } from '@/components/ui/types';
import { draftLine, WORKING_REPORT_PAGE } from '@/lib/documents/copy';
import { endItems } from '@/lib/question/stageEnd';
import { CONFIRM_COPY, DUE_COPY } from '@/lib/question/confirm/copy';
import type { ToConfirm } from '@/lib/question/confirm/toConfirm';
import { STAGE_END_COPY } from '@/lib/question/end/copy';
import { STAGE_TITLE, type StageRow } from '@/lib/question/stageList';
import { nextStageThatApplies } from '@/lib/project/applicability';
import { PROJECT_COPY } from '@/lib/project/copy';
import type { SealStepState } from '@/lib/review/sealStep';
import { OPEN_HEADINGS } from '@/lib/documents/open/copy';
import { firstControlAt, groupKey, noteKey, startsSection, type OpenSectionKey, type ReportControl, type WorkingReportPageOne } from '@/lib/documents/workingReport';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { TERM_CONTROL, TERM_FINDING, TERM_RISK_AREA, TERM_STAGE_REVIEW, TERM_WORKING_REPORT } from '@/lib/vocabulary/terms';
import type { DefinedEntry, VocabularyEntry } from '@/lib/vocabulary/types';
import type { Stage, UtcInstant } from '@/types/record';
import './StageEnd.css';

const E = STAGE_END_COPY;

/**
 * `words` with the first occurrence of `name` marked as `term` (the vocabulary defines it at first use), or null when the words do
 * not hold the name (a copy change that dropped it): the caller then leaves the control out and nothing throws during the render.
 */
function marked(words: string, name: string, term: VocabularyEntry): ReactElement | null {
  const at = words.indexOf(name);
  if (at < 0) return null;
  // One element: inside a button (a flex box with a gap) loose text beside the term would be three flex items, the gap doubling the
  // spaces round the term ("Open the  working report").
  return <span className="stage-end__label">{words.slice(0, at)}<Term of={term}>{name}</Term>{words.slice(at + name.length)}</span>;
}

/** The (i) beside a term the screen defines at its first use. */
const tip = (term: DefinedEntry): ReactElement => <TermTip key={term.id} of={term} label={E.whatMeans(term.term)} />;

export type StageEndProps = {
  orgSlug: string; projectId: string; projectName: string; projectArchived?: boolean; stage: Stage; takenAt: UtcInstant;
  rows: readonly StageRow[]; marks: Readonly<Record<string, StatusMarkKind>>;
  /** Page 1 of the working report. It holds a list of must-have questions for each stage that has one; this screen draws its own stage's. */
  summary: WorkingReportPageOne;
  /** The stages that apply to this project. The next stage offered is the first that applies after this one. */
  applies: ReadonlySet<Stage>;
  /** Whether the viewer may record: "Go to <next stage>" for them, "View <next stage>" at the same address for everyone else. */
  canWrite: boolean;
  /** Whether the running content holds the question in the stage; an item on one it does not hold is text, as its page would be not-found. */
  hasQuestion: (stage: Stage, questionId: string) => boolean;
  sealStep: SealStepState;
  /** The stage's answers that the record does not back yet. */
  toConfirm?: readonly ToConfirm[];
  /** The "saved" line a clean Save leaves when it led here: above the heading, and it takes focus. */
  arrival?: ReactNode;
};

/**
 * The end of a stage, where the report leads. Saving the last
 * question of a stage lands here, and the stage page and the last question link back to it. It says where the project stands,
 * in this order: the draft line (so a screenshot never reads as sealed), the stage's tally in words, its must-have questions with
 * no decision, and the first three of this stage's open items under page 1's risk-area groups (with controls only when page 1 shows
 * them), the others that should be answered by now in a fold. When there is none, it says that nothing is open, or that the stage does not apply to the project yet. Then come the
 * primary action "Open the working report", the next stage and the seal step for the viewer's role. A role that cannot record sees "View" for the
 * next stage, so no control is offered that the role cannot use. The answers that the record does not back yet stand before the actions. It reads only; nothing here writes.
 */
export function StageEnd(p: StageEndProps): ReactElement {
  const base = `/orgs/${p.orgSlug}/projects/${p.projectId}`;
  const stageAt = `${base}/stages/${p.stage}`;
  const next = nextStageThatApplies(p.applies, p.stage);
  const { groups, more } = endItems(p.summary, p.stage);
  const own = p.summary.mustHaves.find((m) => m.stage === p.stage);
  const [mustHaves, others] = [own?.questions ?? [], own?.others ?? []];
  const due = p.toConfirm !== undefined;
  const nextLink = next === null ? null : marked(p.canWrite ? E.start(STAGE_TITLE[next]) : E.view(STAGE_TITLE[next]), STAGE_TITLE[next], stageTerm(next));
  // First uses on this screen, in reading order, each defined beside it: a risk area at the first heading of items that have none,
  // a control at the first line that no control covers an item or the first "Suggested controls", whichever comes first, and the
  // working report at the "more" line when there is one and else at the action.
  const note = FINDINGS_COPY.areas.noControlCovers;
  const definesArea = groups.find((g) => g.areaId === null && g.section !== 'concern');
  // Where findings have types, the headings and the names of the questions can use a term first.
  const tips = keyedTermTips(p.summary.decided === undefined ? [] : groups.flatMap((g, n) => [
    ...(startsSection(groups, n) ? [{ key: `${g.section}`, text: OPEN_HEADINGS[g.section as OpenSectionKey].name }] : []),
    ...(g.section === 'concern' ? [] : [{ text: g.areaName }]), ...g.items.map((i) => ({ key: i.itemId, text: i.title })),
  ]));
  const firstControl = Object.values(tips).flat().some((t) => t.id === TERM_CONTROL.id) ? null : firstControlAt(groups, p.summary.controlsShown);
  const marks = (key: string, words: string): ReactNode => (tips[key] ?? []).reduceRight<ReactNode>((inner, t) => <Term of={t}>{inner}</Term>, words);
  const tipsAt = (key: string): ReactElement[] => (tips[key] ?? []).map(tip);
  // `ofArea`: the area's own list, after its items, in a block under its own heading. The words stand once: as that heading, or
  // as a line above an item's own list.
  const controlList = (key: string, controls: readonly ReportControl[], ofArea = false, level: 4 | 5 = 4) => {
    const Heading = `h${level}` as const;
    const words = ofArea ? FINDINGS_COPY.finding.ways : WORKING_REPORT_PAGE.controls;
    const label = key === firstControl ? <><Term of={TERM_CONTROL}>{words}</Term>{tip(TERM_CONTROL)}</> : words;
    return (
      <div className={ofArea ? 'stage-end__controls stage-end__controls--area' : 'stage-end__controls'}>
        {ofArea ? <Heading className="stage-end__ways">{label}</Heading> : <p>{label}</p>}
        <ul role="list">{controls.map((c) => <li key={c.id} data-control>{`${c.name} (${c.id})`}</li>)}</ul>
      </div>
    );
  };
  // Where findings have types, what the team found stands above what it has not answered yet.
  const typed = p.summary.decided !== undefined;
  const unanswered = (
    <MustHaveList base={base} stage={p.stage} questions={mustHaves} heading={due ? DUE_COPY.mustHaves : E.mustHaves} level={3} before={typed ? groups.flatMap((g, n) => [...(startsSection(groups, n) ? [OPEN_HEADINGS[g.section as OpenSectionKey].name] : []), g.areaName, ...g.items.map((i) => i.title)]) : []}
        others={others} othersLabel={DUE_COPY.others(others.length, mustHaves.length > 0)} />
  );
  const open = groups.map((g, n) => {
      const Area = g.section === undefined ? 'h3' : 'h4';
      return (
      <div key={groupKey(g)} className="stage-end__group">
        {startsSection(groups, n) ? <h3>{marks(`${g.section}`, OPEN_HEADINGS[g.section as OpenSectionKey].name)}{tipsAt(`${g.section}`)}</h3> : null}
        {/* The problems found stand under their section's heading alone. */}
        {g.section === 'concern' ? null : (
          <Area>{g.areaId === null ? <Term of={TERM_RISK_AREA}>{g.areaName}</Term> : g.areaName}{g === definesArea ? tip(TERM_RISK_AREA) : null}</Area>
        )}
        <ul className="stage-end__items" role="list">
          {g.items.map((i) => (
            <li key={i.itemId} className="stage-end__item" data-open-item>
              {/* An item with no question of its own (an area finding with no short line; a team finding about no
                  question) links to its finding's page; one on a question running content holds, to the question. */}
              {i.questionId === null
                ? <ListLink href={`${base}/findings/${i.findingId}`}>{marks(i.itemId, i.title)}</ListLink>
                : !p.hasQuestion(i.stage, i.questionId)
                  ? marks(i.itemId, i.title)
                  : <ListLink href={`${base}/stages/${i.stage}/questions/${i.questionId}`}>{marks(i.itemId, i.title)}</ListLink>}{tipsAt(i.itemId)}
              {i.noControlCovers ? <p className="stage-end__note">{noteKey(i) === firstControl ? <><Term of={TERM_CONTROL}>{note}</Term>{tip(TERM_CONTROL)}</> : note}</p> : null}
              {p.summary.controlsShown && i.controls.length > 0 ? controlList(i.itemId, i.controls) : null}
            </li>
          ))}
        </ul>
        {/* As page 1: with area findings, the area's controls once, after its items. */}
        {p.summary.controlsShown && g.controls.length > 0 ? controlList(groupKey(g), g.controls, true, g.section === undefined ? 4 : 5) : null}
      </div>
      );
    });
  const reportInMore = more > 0;
  const reportLabel = reportInMore ? null : marked(E.openReport, 'working report', TERM_WORKING_REPORT);
  return (
    <div className="page-content stage-end">
      <ArchivedBanner archived={p.projectArchived ?? false} />
      <Breadcrumb items={[{ label: p.projectName, href: base }, { label: STAGE_TITLE[p.stage], href: stageAt }, { label: E.title }]} />
      {p.arrival ?? null}
      <h1>{E.heading}</h1>
      <p className="stage-end__draft" data-report-draft>{draftLine(p.takenAt)}</p>
      {/* This stage's recorded answers the draft leaves out, as page 1 says the project's. */}
      {p.summary.omittedByStage[p.stage] > 0 ? <p>{WORKING_REPORT_PAGE.omitted(p.summary.omittedByStage[p.stage])}</p> : null}

      <section className="stage-end__stage" aria-labelledby="stage-end-stage">
        <h2 id="stage-end-stage"><Term of={stageTerm(p.stage)}>{STAGE_TITLE[p.stage]}</Term></h2>
        <StageMeaning stage={p.stage} />
        <StageTally rows={p.rows} marks={p.marks} />
      </section>

      <section className="stage-end__open" aria-labelledby="stage-end-open">
        <h2 id="stage-end-open">{E.openHeading}</h2>
        {typed ? null : unanswered}
        {groups.length === 0 && mustHaves.length + others.length === 0 ? (p.applies.has(p.stage)
          // With nothing to list, this sentence is the screen's first "finding".
          ? <p><Term of={TERM_FINDING}>{E.nothingOpen}</Term>{' '}{tip(TERM_FINDING)}</p>
          : <p>{PROJECT_COPY.overview.doesNotApply}</p>) : null}
        {open}
        {reportInMore ? <p className="stage-end__more"><Term of={TERM_WORKING_REPORT}>{E.more(more)}</Term>{tip(TERM_WORKING_REPORT)}</p> : null}
        {typed ? unanswered : null}
      </section>

      {p.toConfirm === undefined || p.toConfirm.length === 0 ? null : (
        <section aria-labelledby="stage-end-confirm">
          <h2 id="stage-end-confirm">{CONFIRM_COPY.heading}</h2>
          <p>{CONFIRM_COPY.lead}</p>
          <ul className="stage-end__items" role="list" aria-labelledby="stage-end-confirm">
            {p.toConfirm.map((c) => (
              <li key={c.questionId} className="stage-end__item">
                <ListLink href={`${stageAt}/questions/${c.questionId}`}>{c.text}</ListLink>
                <p className="stage-end__note">{CONFIRM_COPY.why[c.why]}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="stage-end__actions">
        <p className="stage-end__primary">
          <ButtonLink variant="primary" href={`${base}/report`}>{reportLabel ?? E.openReport}</ButtonLink>
          {reportLabel === null ? null : <>{' '}{tip(TERM_WORKING_REPORT)}</>}
        </p>
        {next === null || nextLink === null ? null : (
          <p className="stage-end__next">
            <ButtonLink variant="secondary" href={`${base}/stages/${next}`}>{nextLink}</ButtonLink>
            {' '}<Definition of={stageTerm(next)} />
          </p>
        )}
        <SealStep orgSlug={p.orgSlug} projectId={p.projectId} stage={p.stage} state={p.sealStep} reviewTerm={TERM_STAGE_REVIEW} />
      </div>
    </div>
  );
}
