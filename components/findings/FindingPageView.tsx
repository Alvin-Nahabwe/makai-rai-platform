import type { ReactElement } from 'react';
import { ArchivedBanner } from '@/components/project/ArchivedBanner';
import { CloseByDecisionButton } from '@/components/findings/CloseByDecisionButton';
import { FindingActions } from '@/components/findings/FindingActions';
import { AcceptRiskForm } from '@/components/findings/AcceptRiskForm';
import { LocalTime } from '@/components/ui/LocalTime';
import { MitigationStatusWord } from '@/components/findings/MitigationForm';
import { MitigationFormToggle } from '@/components/findings/MitigationFormToggle';
import { VersionEvidenceList } from '@/components/evidence/VersionEvidenceList';
import { FindingSuggestions, findingSuggestionCount } from '@/components/suggestions/FindingSuggestions';
import { AreaCloseBox, AreaEarlier, AreaLines, UseControlLinks, usesControlLinks } from '@/components/findings/AreaFindingParts';
import { historyOf } from '@/components/findings/findingHistory';
import { FormRequestLine } from '@/components/findings/FormRequestLine';
import { FocusAcceptOnArrival } from '@/components/findings/FocusAcceptOnArrival';
import type { FormRequest } from '@/lib/findings/formRequest';
import { TierWord } from '@/components/findings/TierWord';
import { controlOptions } from '@/lib/findings/formRules';
import { SealMarker } from '@/components/review/SealMarker';
import { ListLink } from '@/components/ui/ListLink';
import { onlyRolesCanText } from '@/lib/findings/messages';
import { formatDay } from '@/lib/format/dates';
import { acceptedByName, cancelReasonText, overdueLabel, STAGE_NAMES } from '@/lib/findings/labels';
import { markTerms } from '@/components/review/markTerms';
import { TermList, termListId, type TermListItem } from '@/components/review/TermList';
import { STAGE_TERMS, STATUS_TERMS } from '@/lib/vocabulary/maps';
import {
  TERM_ACCEPTED_RISK, TERM_DOES_NOT_APPLY, TERM_FINDING, TERM_MITIGATION, TERM_PERSONAL_DATA_QUESTION_SCOPE_QUESTION, TERM_RISK_AREA, TERM_SEAL,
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
 * "Overdue" is the one red word (spec 7.1): its own span, never inside a status label; a finding's state and a mitigation's
 * status stay text in `.status-label` (register D-385: no kit mark exists for them).
 */

/** Between the parts of a line: a middle dot with a space each side, as the account pages write it. */
const SEP = FINDINGS_COPY.separator;
const F = FINDINGS_COPY.finding;
const M = FINDINGS_COPY.mitigation;

/** "<name> (<id>)", or the id alone when the content has no name for it. */
const named = (id: string, name: string | null): string => (name === null || name === '' ? id : F.namedId(name, id));

/** The mitigations section's heading: it stays on the page in every state, so a save that removes its toggle sends focus here (B1). */
const MITIGATIONS_HEADING = 'f-mitigations';

/**
 * The update form's control list (rulings T4-R2, T4-R7): the finding's list, plus the mitigation's stored control when it is
 * outside that list, labelled as no longer offered (named when running content still holds it, else shown by its id), so
 * the select shows the value an unchanged save sends, and choosing "none" is a real change.
 */
export function withStoredControl(d: FindingPageData, stored: string | null): FindingPageData['controls'] {
  return controlOptions(d.controls, stored, d.controlNames);
}

/** What every mitigation form needs from the page (the draft key's account and organisation, the owners who can act, the controls). */
function formProps(d: FindingPageData) {
  return {
    orgSlug: d.orgSlug, projectId: d.projectId, findingId: d.detail.id, owners: d.owners, controls: d.controls, controlNames: d.controlNames,
    userId: d.viewer.userId, orgId: d.orgId,
    // Where focus goes when a save removes the toggle that held it (Done closes the finding; Cancelled ends the card).
    leaveFocusTo: MITIGATIONS_HEADING,
  };
}

/**
 * F1 (the owner's decision, 14 Nov 2026): a mitigation written by "close by decision" stores no text. In the text's place
 * the card says why it closed, for those two kinds only and only when the text was never erased. An erased text, and an
 * action's null text, keep the empty line they had. Nothing stored changes.
 */
function decisionClosureText(v: MitigationOnPage['current']): string | null {
  if (v.erasedFields.includes('what')) return null;
  if (v.kind === 'decision_changed') return M.closedBecauseDecisionChanged;
  if (v.kind === 'decision_withdrawn') return M.closedBecauseDecisionWithdrawn;
  return null;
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
      {v.followsControl === null ? null : <p>{M.controlUsed} <bdi>{named(v.followsControl, controlName(v.followsControl))}</bdi></p>}
      {v.cancelReason === null ? null : <p>{M.cancelReason} <bdi>{cancelReasonText(v.cancelReason)}</bdi></p>}
      <VersionEvidenceList orgSlug={d.orgSlug} items={v.evidence} />
      {d.canMitigate && d.detail.state === 'open' && v.status !== 'cancelled' ? (
        <MitigationFormToggle label={F.updateMitigation} {...formProps(d)} controls={withStoredControl(d, v.followsControl)} base={v} />
      ) : null}
      <details className="finding-history">
        <summary>{M.historySummary(m.versions)}</summary>
        <ol>
          {m.history.map((h) => (
            <li key={h.id}>
              {M.historyVersion(h.versionNumber)} <LocalTime at={h.receivedAt} /> {M.by} <bdi>{h.enteredBy.name}</bdi>{M.assignedToClause} <bdi>{h.owner.name}</bdi>{M.dueClause(formatDay(h.dueDate))}
              {h.changeNote === null ? null : <> {M.changeNote} <bdi>{h.changeNote}</bdi></>}
            </li>
          ))}
        </ol>
      </details>
    </li>
  );
}

/** R3: the cause sentence of a closure line (rule A decided it in the loader). */
const CAUSE_TEXT: Record<ClosureCause, string> = {
  changed: M.closedBecauseDecisionChanged, withdrawn: M.closedBecauseDecisionWithdrawn, no_longer_applies: M.closedBecauseNoLongerApplies,
  closed_by_decision: M.closedByDecision,
};

/**
 * The area whose controls S-15's Ways section lists, or null for no section. The section exists only for a risk area that has
 * controls (S-12 does the same for its gate question), and only while the finding shows them: on an area finding while an open
 * line is a practice some control covers, on an earlier finding while its question is (ruling T9-R3, design §5; the owner,
 * 2 Dec 2026, "Treat them the same"). An earlier finding's area is the one S-14 places it in (its question's primary area in
 * running content, design §6.6): the owner, 2 Dec 2026 ("Yes, show them"); its row keeps no risk area of its own, and none is
 * written to it (append-only).
 */
function waysAreaOf(d: FindingPageData): string | null {
  const areaOfFinding = d.kind === 'earlier' ? d.area?.id ?? null : d.detail.riskArea;
  return areaOfFinding !== null && findingSuggestionCount({ contentSemver: d.contentSemver, riskArea: areaOfFinding }) > 0
    && d.controlCoverage === 'covered' ? areaOfFinding : null;
}

/** The prefix of the ids of the definitions under the heading. */
const TERMS_ID = 'finding-term';

/**
 * The terms defined under the finding's heading (spec 6; the house pattern for several terms first used near the top), in
 * the order the page uses them: "finding" (the back link holds its first use and names this definition); "accepted risk"
 * when the state says it or the accept form is offered; the decision statuses the header names (the status it was raised
 * from, the status that lets it close); the finding's stage and its risk area (the line under the heading); "seal" when a
 * seal holds the finding (its marker); and "mitigation", which the page always uses. The seal marker on this page stays
 * plain: the stage it names is defined here already.
 */
function findingTerms(d: FindingPageData): TermListItem[] {
  const f = d.detail;
  // The risk area: on the line under the heading when the finding has one; for an earlier finding, in its Ways section's line.
  const namesArea = f.riskArea !== null || (d.kind === 'earlier' && waysAreaOf(d) !== null);
  const accepted = f.state === 'closed_accepted_risk' || (d.canAccept && f.state === 'open');
  const used = new Set<string>([f.source === 'shortfall' ? d.version?.status : null, d.closeByDecision?.status].filter((x): x is DecisionStatus => x !== null && x !== undefined && x !== 'withdrawn'));
  const statuses = (Object.keys(STATUS_TERMS) as DecisionStatus[]).filter((s) => used.has(s)).map((s) => STATUS_TERMS[s]);
  // B4 I2: the gate's cause sentences. The header's closure line ("…no longer applies: the team answered No to the personal
  // data question.") comes before the line with the stage; the close box's ("…the personal data question, so this question
  // does not apply.") comes after the header. The box names no status: a gate's version has none.
  const closedByGate = d.closure?.cause === 'no_longer_applies';
  const gateBox = d.closeByDecision?.reason === 'gate_no';
  return [
    { of: TERM_FINDING, marked: false },
    ...[...(accepted ? [TERM_ACCEPTED_RISK] : []), ...(closedByGate ? [TERM_PERSONAL_DATA_QUESTION_SCOPE_QUESTION] : []), ...statuses,
      STAGE_TERMS[f.stage], ...(namesArea ? [TERM_RISK_AREA] : []), ...(f.seals.length === 0 ? [] : [TERM_SEAL]),
      ...(gateBox ? [TERM_PERSONAL_DATA_QUESTION_SCOPE_QUESTION, TERM_DOES_NOT_APPLY] : []), TERM_MITIGATION].map((of) => ({ of, marked: true })),
  ];
}

/**
 * `request`: the opener in the address (`?control=` from "Use this control", `?add=1` from S-14's "Add a mitigation"; design §7
 * S-15, fix round 1), worked out by `formRequestOf` in the page. A usable one opens the add form; a refused one is said in one
 * status line in the mitigations section (sfh C1), never dropped.
 */
export function FindingPageView({ data, request = { kind: 'none' } }: { data: FindingPageData; request?: FormRequest }): ReactElement {
  const d = data;
  const opener = request.kind === 'add' ? request : null;
  const f = d.detail;
  const base = `/orgs/${d.orgSlug}/projects/${d.projectId}`;
  const controlName = (id: string) => d.controlNames.find((c) => c.id === id)?.name ?? '';
  const waysArea = waysAreaOf(d);
  const closed = f.state === 'closed_mitigation' || f.state === 'closed_accepted_risk';
  const closing = d.closeByDecision;
  const acceptedLine = f.state === 'closed_accepted_risk' && f.acceptedRisk !== null
    ? <>{F.acceptedHeaderStart}<bdi>{acceptedByName(f.acceptedRisk.acceptedBy)}</bdi>{F.acceptedHeaderOn(formatDay(f.acceptedRisk.receivedAt))}{f.acceptedRisk.lookAgainOn === null ? '' : F.checkAgainOn(formatDay(f.acceptedRisk.lookAgainOn))}</>
    : null;
  // The area's controls: before the mitigations on an area or earlier finding, with "Use this control" (design §7 S-15; the
  // owner, 2 Dec 2026, for an earlier finding), after them on a team finding.
  const ways = waysArea === null ? null : (
    <section aria-labelledby="f-ways" className="finding-section">
      <h2 id="f-ways">{F.ways}</h2>
      {/* Task 13 re-review m5: the area these controls belong to, which an earlier finding's page names nowhere else; in the words of
          an area finding's header line ("Risk area: <name> (<id>)"). */}
      {d.kind === 'earlier' && d.area !== null ? <p>{F.riskArea} <bdi>{named(d.area.id, d.area.name)}</bdi></p> : null}
      <UseControlLinks d={d} />
      <FindingSuggestions contentSemver={d.contentSemver} riskArea={waysArea} names={!usesControlLinks(d)} />
    </section>
  );
  return (
    <div className="page-content finding-page">
      <ArchivedBanner archived={d.archived} />
      {/* The link holds the page's first use of "finding": it names the definition under the heading (spec 6). */}
      <p className="finding-back-line">
        <ListLink href={`${base}/findings`} className="finding-back" aria-describedby={termListId(TERMS_ID, TERM_FINDING)}>{markTerms(F.backToFindings, [TERM_FINDING])}</ListLink>
      </p>
      <header className="ui-page-header finding-header">
        {/* Fix round 1, task M7: an earlier finding is headed by its gap sentence, as S-14's link reads, its question beneath. */}
        <h1 className="ui-page-header__title"><bdi>{d.kind === 'earlier' && d.gapSentence !== null ? d.gapSentence : d.title}</bdi></h1>
        {d.kind === 'earlier' && d.gapSentence !== null ? <p className="finding-header__question"><bdi>{d.title}</bdi></p> : null}
        {/* The owner, 2 Dec 2026 ("Treat them the same"): an earlier finding stands for one line, so a flagged question says so, as its line would (design §5). */}
        {d.kind === 'earlier' && d.controlCoverage === 'none_covered' ? <p className="finding-line__note">{FINDINGS_COPY.areas.noControlCovers}</p> : null}
        <TermList idPrefix={TERMS_ID} items={findingTerms(d)} />
        <p><bdi className="status-label">{d.stateLabel}</bdi>{d.tier === null ? null : <>{SEP}<TierWord tier={d.tier} /></>}</p>
        {acceptedLine === null ? null : <p>{acceptedLine}</p>}
        {d.closure === null ? null : d.closure.closedBy !== null ? (
          <p>{F.closedBy} <bdi>{d.closure.closedBy.by}</bdi> {F.on} <LocalTime at={d.closure.closedBy.at} dateOnly />.{d.closure.cause === null ? null : ` ${CAUSE_TEXT[d.closure.cause]}`}</p>
        ) : d.closure.cause === null ? null : <p>{CAUSE_TEXT[d.closure.cause]}</p>}
        <p>
          {d.sourceLabel}{SEP}{STAGE_NAMES[f.stage]}
          {f.riskArea === null ? null : <>{SEP}{F.riskArea} <bdi>{named(f.riskArea, d.riskAreaName)}</bdi></>}
        </p>
        {d.questionHref === null ? null : <p><ListLink href={d.questionHref}>{F.openQuestion}</ListLink></p>}
        {d.questionText === null ? null : <p>{F.aboutQuestion} <bdi>{d.questionText}</bdi></p>}
        {f.source === 'shortfall' && d.version !== null
          ? <p>{F.raisedByPlatformOn} <LocalTime at={f.raisedAt} dateOnly />{F.raisedByPlatformWhen} <bdi>{f.raisedBy.name}</bdi> {F.savedDecisionAs(d.version.statusWord)}</p> : null}
        {f.source === 'team' ? <p>{F.raisedBy} <bdi>{f.raisedBy.name}</bdi> {F.on} <LocalTime at={f.raisedAt} dateOnly />.</p> : null}
        {f.description === null ? null : <p className="finding-description"><bdi>{f.description}</bdi></p>}
        <SealMarker seals={f.seals} />
      </header>
      <AreaLines d={d} />
      <AreaCloseBox d={d} />
      {d.closeBlocked ? (
        // B2 (ruling R1): the finding stays open while a mitigation is Planned or In progress, so no button; the cause, when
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
        <FormRequestLine refusal={request.kind === 'refused' ? { control: request.control, reason: request.reason } : null}
          opener={request.kind === 'none' ? null : `${request.kind}:${request.control ?? ''}`} />
        {d.mitigations.length === 0 ? (
          <p>{F.noMitigations}</p>
        ) : (
          <ul className="finding-cards">{d.mitigations.map((m) => <Mitigation key={m.current.mitigationId} d={d} m={m} controlName={controlName} />)}</ul>
        )}
        {d.canMitigate && f.state === 'open' ? <MitigationFormToggle label={F.addMitigation} {...formProps(d)} base={null}
          openOnArrival={opener !== null} initialControl={opener?.control ?? null} /> : null}
      </section>
      {d.kind === 'team' ? ways : null}
      <section aria-labelledby="f-close" className="finding-section">
        <h2 id="f-close">{F.otherWays}</h2>
        <FocusAcceptOnArrival acceptFormShown={d.canAccept && f.state === 'open'} />
        <FindingActions
          orgSlug={d.orgSlug} projectId={d.projectId} findingId={f.id} findingTitle={d.title}
          closed={closed} withdrawn={f.state === 'withdrawn'} canReopen={d.canReopen} canWithdraw={d.canWithdraw}
          cannotAccept={d.canAccept ? null : d.archived ? null : onlyRolesCanText('risk:accept')}
          cannotReopen={d.archived ? null : onlyRolesCanText('finding:reopen')}
          acceptForm={d.canAccept && (f.state === 'open' || f.state === 'closed_accepted_risk') ? (
            <AcceptRiskForm key={`${f.state}:${f.acceptedRisk?.id ?? 'none'}`} orgSlug={d.orgSlug} projectId={d.projectId} findingId={f.id} members={d.members} viewer={d.viewer}
              mode={f.state === 'open' ? 'accept' : 'keep_accepted'} />
          ) : null}
        />
      </section>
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
