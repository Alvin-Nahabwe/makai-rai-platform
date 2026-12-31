import type { ReactElement, ReactNode } from 'react';
import { Definition, Term } from '@/components/ui/Definition';
import { TermTip } from '@/components/ui/TermTip';
import { DUE_COPY } from '@/lib/question/confirm/copy';
import { keyedTermTips } from '@/components/question/termTips';
import { MustHaveList } from '@/components/question/MustHaveList';
import { stageTerm } from '@/components/question/StageMeaning';
import { ReportDraftLine } from '@/components/report/ReportDraftLine';
import '@/components/ui/buttonStyles';
import { draftSnapshot, type DraftRecord } from '@/lib/data/documents';
import { CONTROLS_AFTER_APPROVAL, DOCUMENT_TITLES, PART_MESSAGE, emptyFieldText, STAGE_TERMS, WORKING_REPORT_BUSY_MESSAGE, WORKING_REPORT_PAGE as W, WORKING_REPORT_RATE_LIMITED_MESSAGE, draftLine } from '@/lib/documents/copy';
import { Callout } from '@/components/ui/Callout';
import { API_COPY } from '@/lib/http/api/copy';
import type { ReportRefusal } from '@/lib/http/exportRefusal';
import { loadFieldMap } from '@/lib/documents/fieldMaps';
import { resolveFields } from '@/lib/documents/resolve';
import { CONFIRM_COPY } from '@/lib/question/confirm/copy';
import { OPEN_HEADINGS, PLAN_COPY } from '@/lib/documents/open/copy';
import { couldSuggest, firstControlAt, groupKey, noteKey, startsSection, workingReportPages, type OpenItem, type OpenSectionKey, type ReportControl, type ReportPageRef, type WorkingReportPageOne, type WorkingReportPart } from '@/lib/documents/workingReport';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { PROJECT_COPY } from '@/lib/project/copy';
import { TERM_CONTROL, TERM_FINDING, TERM_RISK_AREA, TERM_WORKING_REPORT } from '@/lib/vocabulary/terms';
import type { DefinedEntry } from '@/lib/vocabulary/types';
import type { Stage } from '@/types/record';
import './report.css';

const C = PROJECT_COPY.workingReport;

/** The (i) beside a term the page defines at its first use. */
const tip = (term: DefinedEntry): ReactElement => <TermTip key={term.id} of={term} label={PROJECT_COPY.whatMeans(term.term)} />;

type Refusal = { reason: ReportRefusal; reference: string | null };
type Props = { orgSlug: string; projectId: string; record: DraftRecord; summary: WorkingReportPageOne; refusal?: Refusal | null };

/**
 * Why a download opened as a page came back here (the route's redirect, lib/http/exportRefusal.ts), in the route's
 * own words: the sentence its JSON answer would have carried. Nothing when the page was opened any other way.
 */
export function DownloadRefusal({ refusal }: { refusal: Refusal | null }): ReactElement | null {
  if (refusal === null) return null;
  const text = refusal.reason === 'report_busy' ? WORKING_REPORT_BUSY_MESSAGE
    : refusal.reason === 'rate_limited' ? WORKING_REPORT_RATE_LIMITED_MESSAGE
    : refusal.reason === 'part' ? PART_MESSAGE
    : refusal.reason === 'not_found' ? API_COPY.notFound
    : API_COPY.internalError(refusal.reference ?? '');
  return <Callout kind="caution"><p role="alert">{text}</p></Callout>;
}

const stageName = (st: Stage): string => STAGE_TERMS[st].term;
const downloadHref = (orgSlug: string, projectId: string, part: WorkingReportPart): string =>
  `/api/v1/orgs/${orgSlug}/projects/${projectId}/working-report?part=${encodeURIComponent(part)}`;

/** The part of the report a page of it is, for its download link and its section's address. The order is workingReportPages's, not this file's. */
function partOf(ref: ReportPageRef): WorkingReportPart {
  if (ref.kind === 'summary') return 'summary';
  return ref.documentType === 'mitigation_plan' ? `mitigation_plan:${ref.reviewStage}` : ref.documentType;
}
/** A document's name for an address: the type, and for a mitigation plan its stage too (one plan per stage). */
const docKey = (ref: Extract<ReportPageRef, { kind: 'document' }>): string => (ref.documentType === 'mitigation_plan' ? `${ref.documentType}-${ref.reviewStage}` : ref.documentType);
const sectionId = (ref: ReportPageRef): string => (ref.kind === 'summary' ? 'report-summary' : `report-${docKey(ref)}`);

/** Consecutive rows that share a key, in order, as [key, rows] runs. */
function groupRuns<T, K>(rows: readonly T[], keyOf: (row: T) => K): Array<[K, T[]]> {
  const out: Array<[K, T[]]> = [];
  for (const r of rows) {
    const key = keyOf(r);
    const last = out[out.length - 1];
    if (last !== undefined && last[0] === key) last[1].push(r);
    else out.push([key, [r]]);
  }
  return out;
}
const titleOf = (ref: ReportPageRef): string => {
  if (ref.kind === 'summary') return W.title;
  const name = DOCUMENT_TITLES[ref.documentType];
  return ref.documentType === 'mitigation_plan' ? C.planTitle(name, stageName(ref.reviewStage)) : name;
};

/**
 * `define`: this list is the page's first "Suggested controls", the first use of the term when page 1 shows controls. `ofGroup`:
 * the area's own list, after its items, set apart from the last of them as a block of its own. The words stand once: as the
 * heading of an area's list, as a line above an item's own.
 */
function Controls({ controls, define, ofGroup = false, level = 5 }: { controls: readonly ReportControl[]; define: boolean; ofGroup?: boolean; level?: 5 | 6 }): ReactElement {
  const Heading = `h${level}` as const;
  const words = ofGroup ? FINDINGS_COPY.finding.ways : W.controls;
  const label = define ? <><Term of={TERM_CONTROL}>{words}</Term>{tip(TERM_CONTROL)}</> : words;
  return (
    <div className={ofGroup ? 'report-item__controls report-group__controls' : 'report-item__controls'}>
      {ofGroup ? <Heading className="report-group__ways">{label}</Heading> : <p className="report-item__fact">{label}</p>}
      <ul>
        {controls.map((c) => (
          <li key={c.id} data-control>
            {c.notebookHref === null ? `${c.name} (${c.id})` : <><a href={c.notebookHref}>{`${c.name} (${c.id})`}</a> <span className="report-muted">{W.hasNotebook}</span></>}
          </li>
        ))}
      </ul>
    </div>
  );
}

const answerOf = (word: string): string => `${W.answer}: ${word}`;
/** The title of a question on the list names it already. */
const placeOf = (i: OpenItem): string => C.placeOf(stageName(i.stage), i.facts === undefined ? i.questionId : null);

/** `firstControl`: the key of the page's first use of "control" (firstControlAt), which may be a line of this item. */
function Item({ item, firstControl, tips }: { item: OpenItem; firstControl: string | null; tips: Tips }): ReactElement {
  const note = FINDINGS_COPY.areas.noControlCovers;
  return (
    <li className="report-item" data-open-item>
      <Said className="report-item__title" text={item.title} tips={tips[item.itemId]} />
      {item.questionText !== null && !item.title.includes(item.questionText) ? <p className="report-item__fact">{item.questionWhenAnswered ? W.questionWhenAnswered : W.question}: {item.questionText}</p> : null}
      {item.answer !== null ? <Said className="report-item__fact" text={answerOf(item.answer)} tips={tips[`${item.itemId} answer`]} /> : null}
      {item.result !== undefined ? <p className="report-item__fact">{item.result}</p> : null}
      {(item.facts ?? []).map((f, n) => <Said key={n} className="report-item__fact" text={f} tips={tips[`${item.itemId} ${n}`]} />)}
      {item.alsoAreas.length > 0 ? <p className="report-item__fact">{W.alsoTouches}: {item.alsoAreas.join(', ')}</p> : null}
      {/* A line no control covers says so. */}
      {item.noControlCovers ? <p className="report-item__fact">{noteKey(item) === firstControl ? <><Term of={TERM_CONTROL}>{note}</Term>{tip(TERM_CONTROL)}</> : note}</p> : null}
      {item.controls.length > 0 ? <Controls controls={item.controls} define={item.itemId === firstControl} /> : null}
      <Said className="report-item__place" text={placeOf(item)} tips={tips[`${item.itemId} place`]} />
    </li>
  );
}

// CONTROLS_AFTER_APPROVAL around its two terms. A wording without either word fails here, when the module loads.
const [, LATER_1, LATER_CONTROLS, LATER_2, LATER_AREAS, LATER_3] = /^(.*?)(controls)(.*?)(risk areas)(.*)$/.exec(CONTROLS_AFTER_APPROVAL) as RegExpExecArray;

/** The line that says controls appear later: the page's first use of both its terms, each defined straight after its own word. */
function ControlsLater(): ReactElement {
  return (
    <p className="report-muted">
      {LATER_1}<Term of={TERM_CONTROL}>{LATER_CONTROLS}</Term>{tip(TERM_CONTROL)}
      {LATER_2}<Term of={TERM_RISK_AREA}>{LATER_AREAS}</Term>{tip(TERM_RISK_AREA)}{LATER_3}
    </p>
  );
}

/** The name of a risk area over its questions; `under`: below the heading of a section. */
const GroupHead = ({ under, children }: { under: boolean; children: ReactNode }): ReactElement => (under ? <h5 className="report-open__area">{children}</h5> : <h4>{children}</h4>);

type Tips = Readonly<Record<string, readonly DefinedEntry[]>>;
/** One text of a list of open or decided questions, with the (i) of each term that the page uses here first. */
function Said({ text, tips = [], className }: { text: string; tips?: readonly DefinedEntry[]; className?: string }): ReactElement {
  return <p className={className}>{tips.reduceRight<ReactNode>((words, t) => <Term of={t}>{words}</Term>, text)}{tips.map(tip)}</p>;
}
type Keyed = { text: string; key?: string };
/** What page 1 says of the open questions where findings have types, in reading order. `later`: the line on controls that are not approved yet stands above them. */
const openTexts = (s: WorkingReportPageOne, later: boolean): Keyed[] => [
  ...(later ? [{ text: CONTROLS_AFTER_APPROVAL }] : []),
  ...s.nextSteps.flatMap((g, n): Keyed[] => [
    ...(startsSection(s.nextSteps, n) ? [{ key: `${g.section}`, text: OPEN_HEADINGS[g.section as OpenSectionKey].name }, { key: `${g.section} what`, text: OPEN_HEADINGS[g.section as OpenSectionKey].what }] : []),
    ...(g.section === 'concern' ? [] : [{ text: g.areaName }]),
    ...g.items.flatMap((i): Keyed[] => [
      { key: i.itemId, text: i.title }, ...(i.answer === null ? [] : [{ key: `${i.itemId} answer`, text: answerOf(i.answer) }]), ...(i.facts ?? []).map((text, k) => ({ key: `${i.itemId} ${k}`, text })),
      ...(i.noControlCovers ? [{ text: FINDINGS_COPY.areas.noControlCovers }] : []), { key: `${i.itemId} place`, text: placeOf(i) },
    ]),
    ...(s.controlsShown && g.controls.length > 0 ? [{ text: FINDINGS_COPY.finding.ways }] : []),
  ]),
];
/** The terms that page 1 uses first in a list of open or decided questions, by the text that does; none before findings have types. */
function tipsOf(s: WorkingReportPageOne, later: boolean): Tips {
  if (s.decided === undefined) return {};
  return keyedTermTips([
    ...openTexts(s, later),
    ...s.mustHaves.flatMap((m): Keyed[] => [{ key: `due ${m.stage}`, text: stageName(m.stage) }, ...[...m.questions, ...(m.others ?? [])].map(({ text }) => ({ text }))]),
    ...s.decided.flatMap((d): Keyed[] => [{ key: d.key, text: d.heading }, ...d.rows.flatMap((x) => [{ key: x.id, text: x.title }, ...x.facts.map((text, k) => ({ key: `${x.id} ${k}`, text })), { key: `${x.id} place`, text: stageName(x.stage) }])]),
    ...(s.toConfirm ?? []).flatMap((c) => [{ key: `confirm ${c.questionId}`, text: c.text }, { key: `why ${c.questionId}`, text: CONFIRM_COPY.why[c.why] }, { key: `place ${c.questionId}`, text: stageName(c.stage) }]),
  ]);
}

/** The heading of what is the matter with the open questions under it, and its sentence. */
function SectionHead({ of, tips }: { of: OpenSectionKey; tips: Tips }): ReactElement {
  const { name, what } = OPEN_HEADINGS[of];
  const own = tips[of] ?? [];
  return (
    <>
      <h4 className="report-open__heading">{own.reduceRight<ReactNode>((words, t) => <Term of={t}>{words}</Term>, name)}{own.map(tip)}</h4>
      <Said className="report-open__what" text={what} tips={tips[`${of} what`]} />
    </>
  );
}

/** Page 1 on screen: the same blocks, in the same order, as the PDF's page 1 (lib/documents/render/summaryPage.tsx). */
export function Summary({ summary: s, base, headingId }: { summary: WorkingReportPageOne; base: string; headingId: string }): ReactElement {
  const byStage = <T extends { stage: Stage }>(rows: readonly T[]) => groupRuns(rows, (r) => r.stage);
  // While controls are hidden, the line above the groups defines "control".
  const later = !s.controlsShown && s.nextSteps.length > 0 && couldSuggest(s.nextSteps);
  const tips = tipsOf(s, later);
  const said = Object.values(tips).flat().some((t) => t.id === TERM_CONTROL.id);
  const firstControl = later || said ? null : firstControlAt(s.nextSteps, s.controlsShown);
  // Only the headings of groups with no area say "risk area". The first of them defines it, unless the line above the groups has.
  const definesArea = later ? undefined : s.nextSteps.find((g) => g.areaId === null && g.section !== 'concern');
  // Where findings have types, what the team found stands above what it has not answered yet.
  const typed = s.decided !== undefined;
  const due = s.mustHaves.map(({ stage, questions, others }, at) => {
    const name = stageName(stage);
    const [before, after] = (others === undefined ? W.mustHaves(name) : DUE_COPY.mustHavesOf(name)).split(name);
    return (
      <MustHaveList key={stage} base={base} stage={stage} questions={questions} level={4} before={[...(typed ? openTexts(s, later).map((x) => x.text) : []), ...s.mustHaves.slice(0, at).flatMap((m) => m.questions.map((q) => q.text))]}
        heading={<>{before}<Term of={stageTerm(stage)}>{name}</Term>{after}</>} headingTip={typed && !(tips[`due ${stage}`] ?? []).some((t) => t.id === stageTerm(stage).id) ? undefined : tip(stageTerm(stage))}
        others={others} othersLabel={DUE_COPY.othersOf(others?.length ?? 0, questions.length > 0, name)} othersHeading={questions.length > 0 ? undefined : { heading: <Term of={stageTerm(stage)}>{name}</Term>, label: DUE_COPY.others(others?.length ?? 0, false) }} />
    );
  });
  const open = (
    <>
      {s.nextSteps.length === 0 ? (s.mustHaves.length === 0 ? <p><Term of={TERM_FINDING}>{W.nothingOpen}</Term>{tip(TERM_FINDING)}</p> : null) : later ? <ControlsLater /> : null}
      {s.nextSteps.map((g, n) => (
        <div key={groupKey(g)} className="report-group">
          {startsSection(s.nextSteps, n) ? <SectionHead of={g.section as OpenSectionKey} tips={tips} /> : null}
          {/* The problems found are one group and stand under their section's heading alone. */}
          {g.section === 'concern' ? null : <GroupHead under={g.section !== undefined}>{g.areaId === null ? <Term of={TERM_RISK_AREA}>{g.areaName}</Term> : g.areaName}{g === definesArea ? tip(TERM_RISK_AREA) : null}</GroupHead>}
          <ul className="report-items">{g.items.map((i) => <Item key={i.itemId} item={i} firstControl={firstControl} tips={tips} />)}</ul>
          {/* With area findings, the area's controls once, after its items, as S-14 lists them. */}
          {s.controlsShown && g.controls.length > 0 ? <Controls controls={g.controls} define={groupKey(g) === firstControl} ofGroup level={g.section === undefined ? 5 : 6} /> : null}
        </div>
      ))}
    </>
  );
  return (
    <section id="report-summary" className="report-section" aria-labelledby={headingId}>
      <h2 id={headingId}>{W.title}</h2>
      {s.omittedAnswers > 0 ? <p className="report-note">{W.omitted(s.omittedAnswers)}</p> : null}

      <h3>{W.nextSteps}</h3>
      {typed ? <>{open}{due}</> : <>{due}{open}</>}
      {s.notDue === undefined || s.notDue === 0 ? null : <p>{PLAN_COPY.notDue(s.notDue)}</p>}

      {s.riskAccepted.length > 0 ? (
        <>
          <h3>{W.riskAccepted}</h3>
          <ul className="report-items">
            {s.riskAccepted.map((a) => (
              <li key={a.findingId} className="report-item">
                <p className="report-item__title">{a.title}</p>
                <p className="report-item__fact">{W.reason}: {a.reason}</p>
                {a.areaName !== null ? <p className="report-item__place">{a.areaName}</p> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {(s.decided ?? []).map((d) => (
        <div key={d.key} className="report-group">
          <h3>{(tips[d.key] ?? []).reduceRight<ReactNode>((words, t) => <Term of={t}>{words}</Term>, d.heading)}{(tips[d.key] ?? []).map(tip)}</h3>
          <ul className="report-items">
            {d.rows.map((x) => (
              <li key={x.id} className="report-item">
                <Said className="report-item__title" text={x.title} tips={tips[x.id]} />
                {x.facts.map((f, n) => <Said key={n} className="report-item__fact" text={f} tips={tips[`${x.id} ${n}`]} />)}
                <Said className="report-item__place" text={stageName(x.stage)} tips={tips[`${x.id} place`]} />
              </li>
            ))}
          </ul>
        </div>
      ))}
      {s.toConfirm === undefined || s.toConfirm.length === 0 ? null : (
        <>
          <h3>{CONFIRM_COPY.heading}</h3>
          <p>{CONFIRM_COPY.lead}</p>
          <ul className="report-items">
            {s.toConfirm.map((c) => (
              <li key={c.questionId} className="report-item">
                <Said className="report-item__title" text={PLAN_COPY.question(c.questionId, c.text)} tips={tips[`confirm ${c.questionId}`]} />
                <Said className="report-item__fact" text={CONFIRM_COPY.why[c.why]} tips={tips[`why ${c.questionId}`]} />
                <Said className="report-item__place" text={stageName(c.stage)} tips={tips[`place ${c.questionId}`]} />
              </li>
            ))}
          </ul>
        </>
      )}

      <h3>{W.inPlace}</h3>
      {s.inPlace.length === 0 ? <p>{W.nothingInPlace}</p> : null}
      {byStage(s.inPlace).map(([stage, rows]) => (
        <div key={stage} className="report-group">
          <h4>{stageName(stage)}</h4>
          <ul className="report-items">
            {rows.map((q) => (
              <li key={q.questionId} className="report-item">
                <p className="report-item__title"><span className="report-code">{q.questionId}</span> {q.questionWhenAnswered ? `${W.questionWhenAnswered}: ` : null}{q.questionText}</p>
                <p className="report-item__fact">{W.answer}: {q.answer}</p>
                {q.result === undefined ? null : <p className="report-item__fact">{q.result}</p>}
                {q.toConfirm === undefined ? null : <p className="report-item__fact">{W.toConfirm(q.toConfirm)}</p>}
                {q.notes?.map((line, n) => <p key={n} className="report-item__fact">{line}</p>)}
              </li>
            ))}
          </ul>
        </div>
      ))}

      <h3>{W.doesNotApply}</h3>
      {s.doesNotApply.length === 0 ? <p>{W.nothingNotApplicable}</p> : null}
      {byStage(s.doesNotApply).map(([stage, rows]) => (
        <div key={stage} className="report-group">
          <h4>{stageName(stage)}</h4>
          <ul className="report-items">
            {rows.map((q) => (
              <li key={q.questionId} className="report-item">
                <p className="report-item__title"><span className="report-code">{q.questionId}</span> {q.questionWhenAnswered ? `${W.questionWhenAnswered}: ` : null}{q.questionText}</p>
                {q.answer !== null ? <p className="report-item__fact">{W.answer}: {q.answer}</p> : null}
                {q.why.split('\n').map((line, n) => <p key={n} className="report-item__fact">{line}</p>)}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** One draft document on screen: its fields in map order under the map's section headings, resolved as the PDF resolves them. */
function DraftDocument({ record, ref_, headingId }: { record: DraftRecord; ref_: Extract<ReportPageRef, { kind: 'document' }>; headingId: string }): ReactElement {
  const map = loadFieldMap(ref_.documentType);
  const { fields } = resolveFields(map, draftSnapshot(record, ref_.documentType, ref_.reviewStage), {});
  const idOf = (fieldId: string): string => `field-${docKey(ref_)}-${fieldId}`;
  const groups = groupRuns(fields, (f) => f.section).map(([section, rows]) => ({ section, rows }));
  return (
    <section id={sectionId(ref_)} className="report-section" aria-labelledby={headingId}>
      <h2 id={headingId}>{titleOf(ref_)}</h2>
      {groups.map((g) => (
        <div key={g.section} className="report-group">
          <h3>{g.section}</h3>
          <dl className="report-fields">
            {g.rows.map((f) => (
              <div key={f.fieldId} id={idOf(f.fieldId)} className="report-field">
                <dt><span className="report-code">{f.fieldId}</span> {f.label}</dt>
                <dd>
                  <p className="report-field__text">{f.text ?? emptyFieldText('draft')}</p>
                  {f.provenance === '' ? null : <p className="report-field__provenance">{f.provenance}</p>}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </section>
  );
}

/**
 * The working report on screen: the draft line, a download for the whole report and for each part,
 * page 1, then each draft document. The parts and their order are `workingReportPages`'s, the one definition the PDF uses too.
 * It renders no PDF and imports no renderer (__tests__/unit/working-report-imports.test.ts). It holds links only, no button
 * and no field: everything on it is readable and downloadable by every role that can read the record.
 */
export function WorkingReportView({ orgSlug, projectId, record, summary, refusal = null }: Props): ReactElement {
  const pages = workingReportPages(record, 'all');
  return (
    <div className="page-content report">
      {/* The draft line, sticky on screen and repeated on every printed page (report.css): a screenshot or a printout never reads as sealed. */}
      <ReportDraftLine>{draftLine(record.takenAt)}</ReportDraftLine>
      {/*
        * A frame around the report's content, for printing only: on screen every part of it is a block and the table's semantics are
        * removed. In print its header group is an empty spacer, which the browser repeats on every page, so the text of each page starts
        * below the fixed draft line instead of under it (report.css).
        */}
      <table className="report-frame" role="presentation">
        <thead className="report-frame__space" aria-hidden="true"><tr><td /></tr></thead>
        <tbody><tr><td>
      <header className="report-head">
        <h1><Term of={TERM_WORKING_REPORT}>{PROJECT_COPY.titles.workingReport}</Term></h1>
        <p className="report-lead"><Definition of={TERM_WORKING_REPORT} /></p>
      </header>
      <section className="report-downloads" aria-labelledby="report-downloads">
        <h2 id="report-downloads">{C.downloadHeading}</h2>
        <DownloadRefusal refusal={refusal} />
        <p><a className="ui-button ui-button--primary" href={downloadHref(orgSlug, projectId, 'all')}>{C.downloadAll}</a></p>
        <p id="report-parts" className="report-muted">{C.partsHeading}</p>
        <ul aria-labelledby="report-parts" className="report-parts">
          {pages.map((ref) => (
            <li key={partOf(ref)}><a href={downloadHref(orgSlug, projectId, partOf(ref))}>{C.partLink(titleOf(ref))}</a></li>
          ))}
        </ul>
      </section>
      {pages.map((ref) => {
        const headingId = `${sectionId(ref)}-heading`;
        return ref.kind === 'summary'
          ? <Summary key="summary" summary={summary} base={`/orgs/${orgSlug}/projects/${projectId}`} headingId={headingId} />
          : <DraftDocument key={partOf(ref)} record={record} ref_={ref} headingId={headingId} />;
      })}
        </td></tr></tbody>
      </table>
    </div>
  );
}
