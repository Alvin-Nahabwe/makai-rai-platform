import type { ReactElement } from 'react';
import { ArchivedBanner } from '@/components/project/ArchivedBanner';
import { CloseByDecisionButton } from '@/components/findings/CloseByDecisionButton';
import { FindingActions } from '@/components/findings/FindingActions';
import { AcceptRiskForm } from '@/components/findings/AcceptRiskForm';
import { LocalTime } from '@/components/ui/LocalTime';
import { MitigationStatusWord } from '@/components/findings/MitigationStatusWord';
import { ConfirmAction } from '@/components/findings/ConfirmAction';
import { MitigationFormToggle } from '@/components/findings/MitigationFormToggle';
import { VersionEvidenceList, evidenceDisplayName } from '@/components/evidence/VersionEvidenceList';
import { FindingSuggestions, findingSuggestionCount } from '@/components/suggestions/FindingSuggestions';
import { AreaCloseBox, AreaEarlier, AreaLines, UseControlLinks, usesControlLinks } from '@/components/findings/AreaFindingParts';
import { DecideOnItems } from '@/components/findings/DecideOnItems';
import { DecisionPanel, EndedSentence } from '@/components/findings/DecisionPanel';
import { DecideSection, FindingQuestions, formBase } from '@/components/findings/FindingQuestions';
import { ACTION_CARD_COPY as A } from '@/lib/findings/action/copy';
import { REPORT_CARD_COPY as RC } from '@/lib/findings/report/copy';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import { DECIDE_COPY } from '@/lib/findings/items/form/copy';
import { historyOf } from '@/components/findings/findingHistory';
import { FormRequestLine } from '@/components/findings/FormRequestLine';
import { KeptLine } from '@/components/findings/KeptLine';
import { FocusAcceptOnArrival } from '@/components/findings/FocusAcceptOnArrival';
import type { FormRequest } from '@/lib/findings/formRequest';
import { TierWord } from '@/components/findings/TierWord';
import { controlOptions } from '@/lib/findings/formRules';
import { SealMarker } from '@/components/review/SealMarker';
import { ListLink } from '@/components/ui/ListLink';
import { onlyRolesCanText } from '@/lib/findings/messages';
import { formatDay } from '@/lib/format/dates';
import { acceptedByName, accepterClause, cancelReasonText, overdueLabel, STAGE_NAMES } from '@/lib/findings/labels';
import { markTerms } from '@/components/review/markTerms';
import { TermList, termListId, type TermListItem } from '@/components/review/TermList';
import { STAGE_TERMS, STATUS_TERMS } from '@/lib/vocabulary/maps';
import {
  TERM_ACCEPTED_RISK, TERM_CONTROL, TERM_DOES_NOT_APPLY, TERM_EXCEPTION, TERM_FINDING, TERM_MITIGATION, TERM_PERSONAL_DATA_QUESTION_SCOPE_QUESTION, TERM_RISK_AREA, TERM_SEAL,
} from '@/lib/vocabulary/terms';
import type { DecisionStatus } from '@/types/record';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import type { FindingPageData, MitigationOnPage } from '@/lib/findings/pageData';
import type { ClosureCause } from '@/lib/findings/closure';
import '@/components/ui/pageHeaderStyles';
import './Findings.css';

/**
 * S-15, one finding (W-5, W-6; SRS 7.4.2 S-15 row; FR-FND-01, 03 to 07, FR-FUP-05). No hooks: the page loads `FindingPageData`
 * and this renders it, so a unit test renders the markup without the loader. Regions in W-5's order: the archived banner,
 * the header, the "decision now done" box, the mitigations, the ways to address it, the ways to close it, the history.
 * Every name and text a team typed is rendered as text (NFR-SEC-11). The words are `FINDINGS_COPY`'s (lib/findings/copy.ts).
 * "Overdue" is the one red word: its own span, never inside a status label; a finding's state and a mitigation's
 * status stay text in `.status-label` (no kit mark exists for them).
 */

/** Between the parts of a line: a middle dot with a space each side, as the account pages write it. */
const SEP = FINDINGS_COPY.separator;
const F = FINDINGS_COPY.finding;
const M = FINDINGS_COPY.mitigation;

/** "<name> (<id>)", or the id alone when the content has no name for it. */
const named = (id: string, name: string | null): string => (name === null || name === '' ? id : F.namedId(name, id));

/** The mitigations section's heading: it stays on the page in every state, so a save that removes its toggle sends focus here. */
const MITIGATIONS_HEADING = 'f-mitigations';

/**
 * The update form's control list: the finding's list, plus the mitigation's stored control when it is outside that list,
 * labelled as no longer offered (named when running content still holds it, else shown by its id), so the select shows the
 * value an unchanged save sends, and choosing "none" is a real change.
 */
export function withStoredControl(d: FindingPageData, stored: string | null): FindingPageData['controls'] {
  return controlOptions(d.controls, stored, d.controlNames);
}

/** Whether the finding's mitigations can be changed: those of open questions always, so that work can be ended; the others while it takes work, or once its questions moved. */
const canChange = (d: FindingPageData): boolean => d.items !== null || d.takesWork || d.detail.state === 'moved';
/** Its questions are over or have moved: what is left of the work can only be ended. */
const onlyEnding = (d: FindingPageData): boolean => !d.takesWork && (d.items !== null || d.detail.state === 'moved') && d.mitigations.some((m) => m.current.status === 'planned' || m.current.status === 'in_progress');

/** Whether findings have types under the content that runs: every page of one then has its items or how it stands as a whole. */
const hasTypes = (d: FindingPageData): boolean => d.items !== null || d.whole !== null;

/** What every mitigation form needs from the page (the draft key's account and organisation, the owners who can act, the controls). */
function formProps(d: FindingPageData) {
  return {
    orgSlug: d.orgSlug, projectId: d.projectId, findingId: d.detail.id, owners: d.owners, controls: d.controls, controlNames: d.controlNames,
    userId: d.viewer.userId, orgId: d.orgId, asksHeld: hasTypes(d),
    // Where focus goes when a save removes the toggle that held it (Done closes the finding; Cancelled ends the card).
    leaveFocusTo: MITIGATIONS_HEADING,
  };
}

/**
 * A mitigation written by "close by decision" stores no text. In the text's place the card says why it closed, for those
 * two kinds only and only when the text was never erased. An erased text, and an action's null text, keep the empty line
 * they had. Nothing stored changes.
 */
function decisionClosureText(v: MitigationOnPage['current']): string | null {
  if (v.erasedFields.includes('what')) return null;
  if (v.kind === 'decision_changed') return M.closedBecauseDecisionChanged;
  if (v.kind === 'decision_withdrawn') return M.closedBecauseDecisionWithdrawn;
  return null;
}

/** What a mitigation that is done leaves to say while its question is still open: whether the question was answered since. */
function DoneNote({ d, v }: { d: FindingPageData; v: MitigationOnPage['current'] }): ReactElement | null {
  const open = d.items?.list.filter((i) => i.state === 'open') ?? [];
  if (v.status !== 'done' || open.length === 0) return null;
  const P = FINDING_ITEMS_COPY.page;
  const one = open.length === 1 ? open[0] : null;
  const since = one?.latest != null && Date.parse(one.latest.at) > Date.parse(v.receivedAt) ? one.latest : null;
  return (
    <p>
      {P.done(formatDay(v.receivedAt))} {one === null ? P.doneSeveral : since === null ? P.doneNotAnswered : P.doneAnswered(since.word, formatDay(since.at))}
      {one === null || one.href === null ? null : <> <ListLink href={one.href}>{d.items?.canExcept ? FINDING_ITEMS_COPY.page.answerAgain : FINDING_ITEMS_COPY.page.openQuestion}<span className="visually-hidden">{DECIDE_COPY.about(one.sentence)}</span></ListLink></>}
    </p>
  );
}

/** Who outside the team reported the finding, how it arrived, and the day; a text that was erased says so. */
function Reported({ r }: { r: NonNullable<FindingPageData['detail']['reported']> }): ReactElement {
  return (
    <>
      <p>{RC.by} {r.by === null ? RC.byErased : <bdi>{r.by}</bdi>}</p>
      {r.how !== null ? <p>{RC.how} <bdi>{r.how}</bdi></p> : r.erasedFields.includes('reportedHow') ? <p>{RC.how} {RC.howErased}</p> : null}
      {r.on === null ? null : <p>{RC.on(formatDay(r.on))}</p>}
    </>
  );
}

/** Who confirmed a version, in which role, when, and what they looked at. */
function Confirmed({ v }: { v: MitigationOnPage['current'] }): ReactElement | null {
  const c = v.confirmation;
  if (c === null) return null;
  const record = v.evidence.find((e) => e.id === c.evidenceId);
  return (
    <>
      {A.confirmedBy} <bdi>{c.by.name}</bdi>{accepterClause('member', c.byRole)}{A.confirmedOn(formatDay(c.receivedAt))}
      {c.evidenceId === null ? null : <> {A.lookedAt} {record === undefined ? A.anotherRecord : <bdi>{evidenceDisplayName(record)}</bdi>}.</>}
    </>
  );
}

function Mitigation({ d, m, controlName }: { d: FindingPageData; m: MitigationOnPage; controlName: (id: string) => string }): ReactElement {
  const v = m.current;
  const overdue = overdueLabel(v.dueDate);
  return (
    <li data-mitigation-id={v.mitigationId} className="finding-card">
      <p>{v.what === null ? decisionClosureText(v) : <bdi>{v.what}</bdi>}</p>
      <p className="finding-card__line">
        {M.assignedTo} <bdi>{v.owner.name}</bdi>{v.owner.formerMember ? M.formerMember : ''}{SEP}{M.due(formatDay(v.dueDate))}{SEP}
        {m.overdue ? <><span className="finding-overdue">{overdue.label}</span>{overdue.rest}{SEP}</> : null}
        <MitigationStatusWord status={v.status} noArtefactNote={v.evidence.length === 0 ? v.closureNote : null} />{SEP}{M.version(v.versionNumber)}
      </p>
      {d.ownerCannotAct.includes(v.mitigationId) ? <p>{M.cannotAct}</p> : null}
      {v.heldBy === null && v.askedOn === null && !v.erasedFields.includes('heldBy') ? null : (
        <p>{A.depends} {v.heldBy === null ? A.dependsErased : <bdi>{v.heldBy}</bdi>}{v.askedOn === null ? '' : A.asked(formatDay(v.askedOn))}</p>
      )}
      {v.followsControl === null ? null : <p>{M.controlUsed} <bdi>{named(v.followsControl, controlName(v.followsControl))}</bdi></p>}
      {v.cancelReason === null ? null : <p>{M.cancelReason} <bdi>{cancelReasonText(v.cancelReason)}</bdi></p>}
      <VersionEvidenceList orgSlug={d.orgSlug} items={v.evidence} />
      <DoneNote d={d} v={v} />
      {v.confirmation !== null ? <p><Confirmed v={v} /></p> : hasTypes(d) && v.status === 'done' ? <p>{A.notConfirmed}</p> : null}
      {!d.mayConfirm ? null : (
        <ConfirmAction url={`/api/v1/orgs/${encodeURIComponent(d.orgSlug)}/projects/${encodeURIComponent(d.projectId)}/findings/${encodeURIComponent(d.detail.id)}/mitigations/${encodeURIComponent(v.mitigationId)}/confirmation`}
          about={v.what ?? ''} versionNumber={v.versionNumber} offered={m.canConfirm} records={v.evidence.map((e) => ({ id: e.id, name: evidenceDisplayName(e) }))} />
      )}
      {d.canMitigate && canChange(d) && v.status !== 'cancelled' ? (
        <MitigationFormToggle label={F.updateMitigation} {...formProps(d)} controls={withStoredControl(d, v.followsControl)} base={v} />
      ) : null}
      <details className="finding-history">
        <summary>{M.historySummary(m.versions)}</summary>
        <ol>
          {m.history.map((h) => (
            <li key={h.id}>
              {M.historyVersion(h.versionNumber)} <LocalTime at={h.receivedAt} /> {M.by} <bdi>{h.enteredBy.name}</bdi>{M.assignedToClause} <bdi>{h.owner.name}</bdi>{M.dueClause(formatDay(h.dueDate))}
              {h.changeNote === null ? null : <> {M.changeNote} <bdi>{h.changeNote}</bdi></>}
              {h.confirmation === null || h.id === v.id ? null : <> <Confirmed v={h} /></>}
            </li>
          ))}
        </ol>
      </details>
    </li>
  );
}

/** The cause sentence of a closure line (decided in the loader). */
const CAUSE_TEXT: Record<ClosureCause, string> = {
  changed: M.closedBecauseDecisionChanged, withdrawn: M.closedBecauseDecisionWithdrawn, no_longer_applies: M.closedBecauseNoLongerApplies,
  closed_by_decision: M.closedByDecision,
};

const offeredIds = (d: FindingPageData): string[] => d.controls.map((c) => c.id);

/**
 * The area whose controls S-15's Ways section lists, or null for no section. The section exists only for a risk area that
 * has controls (S-12 does the same for its gate question), and only while the finding shows them: on an area finding while
 * an open line is a practice some control covers, on an earlier finding while its question is. An earlier finding's area is
 * the one S-14 places it in (its question's primary area in running content); its row keeps no risk area of its own, and
 * none is written to it (append-only).
 */
function waysAreaOf(d: FindingPageData): string | null {
  const areaOfFinding = d.kind === 'earlier' ? d.area?.id ?? null : d.detail.riskArea;
  return areaOfFinding !== null && findingSuggestionCount({ contentSemver: d.contentSemver, riskArea: areaOfFinding, offered: offeredIds(d) }) > 0
    && d.controlCoverage === 'covered' ? areaOfFinding : null;
}

/** The prefix of the ids of the definitions under the heading. */
const TERMS_ID = 'finding-term';

/**
 * The terms defined under the finding's heading, in the order the page uses them: "finding" (the back link holds its first
 * use and names this definition); "accepted risk" when the state says it or the accept form is offered; the decision
 * statuses the header names (the status it was raised from, the status that lets it close); the finding's stage and its
 * risk area (the line under the heading); "seal" when a seal holds the finding (its marker); "control" when the page has its
 * "Suggested controls" section; and "mitigation", which the page always uses. The seal marker on this page stays plain: the stage it names is defined here already.
 */
function findingTerms(d: FindingPageData): TermListItem[] {
  const f = d.detail;
  // The risk area: on the line under the heading when the finding has one; for an earlier finding, in its Ways section's line.
  const namesArea = f.riskArea !== null || (d.kind === 'earlier' && waysAreaOf(d) !== null);
  const items = d.items?.list ?? [];
  const accepted = f.state === 'closed_accepted_risk' || f.state === 'accepted' || (d.canAccept && f.state === 'open') || items.some((i) => i.state === 'accepted' || i.ended?.decision.kind === 'accepted')
    || (d.items?.canDecide === true && !['required', 'unknown'].includes(d.items.type));
  const excepted = d.items?.type === 'required' && items.some((i) => i.ruleBehind === 'exception');
  const used = new Set<string>([f.source === 'shortfall' ? d.version?.status : null, d.closeByDecision?.status,
    // What settles an open question names this answer.
    items.some((i) => i.state === 'open') ? 'not_applicable' : null].filter((x): x is DecisionStatus => x !== null && x !== undefined && x !== 'withdrawn'));
  const statuses = (Object.keys(STATUS_TERMS) as DecisionStatus[]).filter((s) => used.has(s)).map((s) => STATUS_TERMS[s]);
  // The gate's cause sentences. The header's closure line ("…no longer applies: the team answered No to the personal
  // data question.") comes before the line with the stage; the close box's ("…the personal data question, so this question
  // does not apply.") comes after the header. The box names no status: a gate's version has none.
  const closedByGate = d.closure?.cause === 'no_longer_applies';
  const gateBox = d.closeByDecision?.reason === 'gate_no';
  return [
    { of: TERM_FINDING, marked: false },
    ...[...(accepted ? [TERM_ACCEPTED_RISK] : []), ...(excepted ? [TERM_EXCEPTION] : []), ...(closedByGate ? [TERM_PERSONAL_DATA_QUESTION_SCOPE_QUESTION] : []), ...statuses,
      STAGE_TERMS[f.stage], ...(namesArea ? [TERM_RISK_AREA] : []), ...(f.seals.length === 0 ? [] : [TERM_SEAL]), ...(waysAreaOf(d) === null ? [] : [TERM_CONTROL]),
      ...(gateBox ? [TERM_PERSONAL_DATA_QUESTION_SCOPE_QUESTION, TERM_DOES_NOT_APPLY] : []), TERM_MITIGATION].map((of) => ({ of, marked: true })),
  ];
}

/** How a finding stands that somebody accepted as a whole, where findings have types: the decision that holds, or an older acceptance to renew. */
function Acceptance({ d }: { d: FindingPageData }): ReactElement | null {
  const w = d.whole;
  if (w === null) return null;
  const O = FINDING_ITEMS_COPY.page.old;
  const shown = w.standing ?? w.waits;
  if (shown === null && w.renew === null && w.ended === null) return null;
  const next = w.refused === null ? (w.canDecide ? O.renewBoth : d.canReopen ? O.renewReopenAsk : O.renewAsk) : d.canReopen ? O.renewReopen : null;
  return (
    <section aria-label={FINDING_ITEMS_COPY.sections.accepted.name} className="finding-section">
      {w.renew === null ? null : <p className="finding-will">{w.renew.again === null ? O.renewNoDay(formatDay(w.renew.on)) : O.renewDue(formatDay(w.renew.on), formatDay(w.renew.again))}{next === null ? null : ` ${next}`}</p>}
      {w.waits === null ? null : <p>{O.waits}</p>}
      {w.ended === null ? null : <><EndedSentence e={w.ended} /><DecisionPanel d={w.ended.decision} orgSlug={d.orgSlug} /></>}
      {shown === null ? null : <DecisionPanel d={shown} orgSlug={d.orgSlug} />}
    </section>
  );
}

/** The forms of a decision about the whole finding. A function and not a component: `FindingActions` reads the element itself, to hand it the line that says what was saved. */
function wholeForms(d: FindingPageData, whole: NonNullable<FindingPageData['whole']>): ReactElement | null {
  if (!whole.canDecide) return null;
  const { state } = d.detail;
  const again = state === 'accepted' || state === 'closed_accepted_risk';
  return (
    <DecideOnItems {...formBase(d, whole.barred)} offers={[
      ...((state === 'open' || again) && whole.refused === null ? [{ kind: 'accepted' as const, label: again ? DECIDE_COPY.open.again : DECIDE_COPY.open.accepted, questions: null }] : []),
      ...(whole.waits === null ? [] : [{ kind: 'end' as const, label: DECIDE_COPY.open.end, questions: null, decisionId: whole.waits.id }]),
    ]} />
  );
}

/**
 * `request`: the opener in the address (`?control=` from "Use this control", `?add=1` from S-14's "Add a mitigation"),
 * worked out by `formRequestOf` in the page. A usable one opens the add form; a refused one is said in one status line in
 * the mitigations section, never dropped.
 */
export function FindingPageView({ data, request = { kind: 'none' } }: { data: FindingPageData; request?: FormRequest }): ReactElement {
  const d = data;
  const opener = request.kind === 'add' ? request : null;
  const f = d.detail;
  const base = `/orgs/${d.orgSlug}/projects/${d.projectId}`;
  const controlName = (id: string) => d.controlNames.find((c) => c.id === id)?.name ?? '';
  const waysArea = waysAreaOf(d);
  const closed = f.state === 'closed_mitigation' || f.state === 'closed_accepted_risk' || f.state === 'accepted';
  const closing = d.closeByDecision;
  const acceptedLine = f.state === 'closed_accepted_risk' && f.acceptedRisk !== null
    ? <>{F.acceptedHeaderStart}<bdi>{acceptedByName(f.acceptedRisk.acceptedBy)}</bdi>{accepterClause(f.acceptedRisk.acceptedBy.kind, f.acceptedRisk.accepterRole)}{F.acceptedHeaderOn(formatDay(f.acceptedRisk.receivedAt))}{f.acceptedRisk.lookAgainOn === null ? '' : F.checkAgainOn(formatDay(f.acceptedRisk.lookAgainOn))}</>
    : null;
  // The area's controls: before the mitigations on an area or earlier finding, with "Use this control", after them on a team finding.
  const ways = waysArea === null ? null : (
    <section aria-labelledby="f-ways" className="finding-section">
      <h2 id="f-ways">{F.ways}</h2>
      {/* The area these controls belong to, which an earlier finding's page names nowhere else; in the words of
          an area finding's header line ("Risk area: <name> (<id>)"). */}
      {d.kind === 'earlier' && d.area !== null ? <p>{F.riskArea} <bdi>{named(d.area.id, d.area.name)}</bdi></p> : null}
      <UseControlLinks d={d} />
      <FindingSuggestions contentSemver={d.contentSemver} riskArea={waysArea} offered={offeredIds(d)} names={!usesControlLinks(d)} />
    </section>
  );
  return (
    <div className="page-content finding-page">
      <ArchivedBanner archived={d.archived} />
      {/* The link holds the page's first use of "finding": it names the definition under the heading. */}
      <p className="finding-back-line">
        <ListLink href={`${base}/findings`} className="finding-back" aria-describedby={termListId(TERMS_ID, TERM_FINDING)}>{markTerms(F.backToFindings, [TERM_FINDING])}</ListLink>
      </p>
      <header className="ui-page-header finding-header">
        {/* An earlier finding is headed by its gap sentence, as S-14's link reads, its question beneath. */}
        <h1 className="ui-page-header__title"><bdi>{d.kind === 'earlier' && d.gapSentence !== null ? d.gapSentence : d.title}</bdi></h1>
        {d.kind === 'earlier' && d.gapSentence !== null ? <p className="finding-header__question"><bdi>{d.title}</bdi></p> : null}
        {/* An earlier finding stands for one line, so a flagged question says so, as its line would. */}
        {d.kind === 'earlier' && d.controlCoverage === 'none_covered' ? <p className="finding-line__note">{FINDINGS_COPY.areas.noControlCovers}</p> : null}
        {/* A finding of open questions uses up to nine terms: folded, so that how it stands is in view on a phone. */}
        {d.items === null ? <TermList idPrefix={TERMS_ID} items={findingTerms(d)} /> : (
          <details className="finding-history">
            <summary>{FINDING_ITEMS_COPY.page.terms}</summary>
            <TermList idPrefix={TERMS_ID} items={findingTerms(d)} />
          </details>
        )}
        <p><bdi className="status-label">{d.stateLabel}</bdi>{d.tier === null ? null : <>{SEP}<TierWord tier={d.tier} /></>}</p>
        {acceptedLine === null ? null : <p>{acceptedLine}</p>}
        {d.closure === null ? null : d.closure.closedBy !== null ? (
          <p>{F.closedBy} <bdi>{d.closure.closedBy.by}</bdi> {F.on} <LocalTime at={d.closure.closedBy.at} dateOnly />.{d.closure.cause === null ? null : ` ${CAUSE_TEXT[d.closure.cause]}`}</p>
        ) : d.closure.cause === null ? null : <p>{CAUSE_TEXT[d.closure.cause]}</p>}
        <p>
          {d.sourceLabel}{SEP}{STAGE_NAMES[f.stage]}
          {d.whole === null || f.source === 'team' ? null : <>{SEP}{FINDING_ITEMS_COPY.page.old.before}</>}
          {f.riskArea === null ? null : <>{SEP}{F.riskArea} <bdi>{named(f.riskArea, d.riskAreaName)}</bdi></>}
        </p>
        {d.kind !== 'earlier' || d.movedTo.length === 0 ? null : (
          <p>{FINDING_ITEMS_COPY.movedTo} {d.movedTo.map((x) => <ListLink key={x.id} href={`${base}/findings/${x.id}`}><bdi>{x.title}</bdi></ListLink>)}</p>
        )}
        {d.questionHref === null ? null : <p><ListLink href={d.questionHref}>{F.openQuestion}</ListLink></p>}
        {d.questionText === null ? null : <p>{F.aboutQuestion} <bdi>{d.questionText}</bdi></p>}
        {f.source === 'shortfall' && d.version !== null
          ? <p>{F.raisedByPlatformOn} <LocalTime at={f.raisedAt} dateOnly />{F.raisedByPlatformWhen} <bdi>{f.raisedBy.name}</bdi> {F.savedDecisionAs(d.version.statusWord)}</p> : null}
        {f.source === 'team' ? <p>{F.raisedBy} <bdi>{f.raisedBy.name}</bdi> {F.on} <LocalTime at={f.raisedAt} dateOnly />.</p> : null}
        {f.reported === undefined ? null : <Reported r={f.reported} />}
        {f.description === null ? null : <p className="finding-description"><bdi>{f.description}</bdi></p>}
        <SealMarker seals={f.seals} />
      </header>
      {d.items === null ? <AreaLines d={d} /> : <FindingQuestions d={d} items={d.items} />}
      <Acceptance d={d} />
      <AreaCloseBox d={d} />
      {d.closeBlocked ? (
        // The finding stays open while a mitigation is Planned or In progress, so no button; the cause, when
        // a closure is available, then the way on. Not named "Can be closed now": it cannot be.
        <section className="finding-close-box">
          {closing === null ? null : (
            <p>
              {closing.reason === 'decision_withdrawn' ? F.closeWithdrawnCause
                : closing.reason === 'gate_no' ? F.closeGateCause
                  : F.closeChangedCause(closing.statusWord, closing.countsAs ?? null)}
            </p>
          )}
          <p>{F.closeBlocked}</p>
        </section>
      ) : closing === null ? null : (
        <section aria-label={F.closeSection} className="finding-close-box">
          <p>
            {closing.reason === 'decision_withdrawn' ? F.closeWithdrawn
              : closing.reason === 'gate_no' ? F.closeGate
                : F.closeChanged(closing.statusWord, closing.countsAs ?? null)}
          </p>
          <CloseByDecisionButton orgSlug={d.orgSlug} projectId={d.projectId} findingId={f.id} decisionVersionId={closing.decisionVersionId} reason={closing.reason} findingTitle={d.title} />
        </section>
      )}
      {d.kind === 'team' ? null : ways}
      <section aria-labelledby={MITIGATIONS_HEADING} className="finding-section">
        <h2 id={MITIGATIONS_HEADING} tabIndex={-1}>{F.mitigations}</h2>
        <KeptLine>
        <FormRequestLine refusal={request.kind === 'refused' ? { control: request.control, reason: request.reason } : null}
          opener={request.kind === 'none' ? null : `${request.kind}:${request.control ?? ''}`} />
        {d.whole === null || f.state !== 'open' || f.source === 'team' ? null : <p>{FINDING_ITEMS_COPY.page.old.closes}</p>}
        {onlyEnding(d) ? <p>{f.state === 'moved' ? FINDINGS_COPY.fields.allMoved : FINDINGS_COPY.fields.nothingOpen}</p> : null}
        {d.mitigations.length === 0 ? (
          <p>{F.noMitigations}</p>
        ) : (
          <ul className="finding-cards">{d.mitigations.map((m) => <Mitigation key={m.current.mitigationId} d={d} m={m} controlName={controlName} />)}</ul>
        )}
        {d.canMitigate && d.takesWork ? <MitigationFormToggle label={F.addMitigation} {...formProps(d)} base={null}
          openOnArrival={opener !== null} initialControl={opener?.control ?? null} /> : null}
        </KeptLine>
      </section>
      {d.kind === 'team' ? ways : null}
      {/* No person closes a finding of open items or opens it again: its answers do. */}
      {d.items === null ? null : <DecideSection d={d} items={d.items} />}
      {/* Of a finding whose questions moved only an open form is left here, so that it keeps its text. */}
      {f.source === 'item' ? null : <section aria-labelledby={f.state === 'moved' ? undefined : 'f-close'} className="finding-section">
        {f.state === 'moved' ? null : <h2 id="f-close">{F.otherWays}</h2>}
        {d.whole !== null && d.archived && f.state !== 'moved' ? <p>{FINDING_ITEMS_COPY.page.decide.archived}</p> : null}
        <FocusAcceptOnArrival acceptFormShown={d.whole === null && d.canAccept && f.state === 'open'} />
        <FindingActions
          orgSlug={d.orgSlug} projectId={d.projectId} findingId={f.id} findingTitle={d.title}
          closed={closed} withdrawn={f.state === 'withdrawn'} moved={f.state === 'moved'} canReopen={d.canReopen} canWithdraw={d.canWithdraw}
          cannotAccept={d.canAccept ? d.whole?.refused ?? null : d.archived ? null : onlyRolesCanText('risk:accept')}
          cannotAcceptAgain={d.canAccept && closed ? d.whole?.refused ?? null : null}
          cannotReopen={d.archived ? null : onlyRolesCanText('finding:reopen')}
          acceptForm={d.whole !== null ? wholeForms(d, d.whole) : d.canAccept && (f.state === 'open' || f.state === 'closed_accepted_risk') ? (
            <AcceptRiskForm key={`${f.state}:${f.acceptedRisk?.id ?? 'none'}:${f.acceptedRisks.length}`} orgSlug={d.orgSlug} projectId={d.projectId} findingId={f.id} members={d.members} viewer={d.viewer}
              mode={f.state === 'open' ? 'accept' : 'keep_accepted'} />
          ) : null}
        />
      </section>}
      <section aria-labelledby="f-history" className="finding-section">
        <h2 id="f-history">{F.history}</h2>
        <ol className="finding-timeline">
          {historyOf(d).map((h, i) => <li key={i}><LocalTime at={h.at} /> {h.text}{h.by === null ? null : <> <bdi>{h.by}</bdi></>}</li>)}
        </ol>
      </section>
      <AreaEarlier d={d} />
    </div>
  );
}
