import { Fragment, type ReactElement } from 'react';
import { SealMarker } from '@/components/review/SealMarker';
import { PLATFORM_ZONE } from '@/components/decision/zone';
import { DecisionPanel } from '@/components/findings/DecisionPanel';
import { VersionEvidenceList } from '@/components/evidence/VersionEvidenceList';
import { StatusMark } from '@/components/ui/StatusMark';
import { WITHDRAWAL_CODE_LABELS, deciderLabel } from '@/lib/decision/copy';
import { textErasedLine } from '@/lib/documents/copy';
import { formatDay, formatDeclaredDate, formatTime } from '@/lib/format/dates';
import { answerLabel, type AnswerNames } from '@/lib/question/answerWords';
import { QUESTION_COPY } from '@/lib/question/copy';
import type { PanelPart } from '@/lib/question/panelQuestion';
import { choiceRows, partRows } from '@/lib/question/partRows';
import { markKindOf } from '@/lib/ui/marks';
import type { DecisionVersionView, ItemDecisionView } from '@/types/api';
import type { AnswerKey } from '@/types/content';
import type { SealRef } from '@/types/seal';
import '@/components/decision/DecisionHistoryList.css';

/** East Africa time, the zone "Entered by" is written in (components/decision/zone.ts). */
const ZONE = PLATFORM_ZONE;

export type HistoryEntry = {
  version: DecisionVersionView;
  /**
   * The question's wording in that version's content version (FR-CNT-07), or null when that version no longer lists it.
   * `answerLabels` are that version's own words for the answers (null before content 5.2.0): each entry names its answer in
   * the voice of the question printed beside it. `answerParts` are the parts that version asked for, whose words the answer's own are.
   */
  wording: { text: string; expectedPractice: string; answerLabels: Readonly<Record<AnswerKey, string>> | null; waived?: AnswerNames['waived']; answerParts?: readonly PanelPart[]; options?: readonly string[] } | null;
  /** The words of the version's main reason, when it has one. */
  mainReason?: string;
  /** The exceptions recorded with that version, or for it on the page of its finding. */
  exceptions?: readonly ItemDecisionView[];
  seals: SealRef[];
};

/**
 * S-13's list (FR-DEC-04, FR-DEC-08, FR-CNT-07; 7.5.6, 7.5.8): every version newest first, each with its status (or
 * "Withdrawn: <code>"), reason or the erased line, the parts of the answer, who decided with the declared date at its precision, who entered
 * it with the received time in East Africa time, its zone named (a `<time>` carrying the exact instant), the question as worded in that version, its
 * evidence and its seals. A server component: every record text is a React child, so it
 * is shown as text and never as markup (NFR-SEC-11). Each entry carries `data-version-number`, and its version line
 * `data-decision-version`.
 */
export function DecisionHistoryList({ orgSlug, entries, isScopeQuestion = false }: {
  orgSlug: string; entries: HistoryEntry[];
  /** Whether the question is the personal data question, whose versions show the answer mark (as CurrentDecision). */
  isScopeQuestion?: boolean;
}): ReactElement {
  const H = QUESTION_COPY.history;
  // SealMarker `defineTerms`: the page's first seal marker defines "seal" beside its first use.
  const firstSealed = entries.findIndex((e) => e.seals.length > 0);
  return (
    <ol className="decision-history" style={{ listStyle: 'none', padding: 0 }}>
      {entries.map(({ version: v, wording, seals, mainReason, exceptions = [] }, i) => (
        <li key={v.id} data-version-number={v.versionNumber} className="card" style={{ marginBottom: '0.75rem' }}>
          <h2 style={{ fontSize: '1.1rem' }} data-decision-version={v.versionNumber}>{H.version(v.versionNumber)}</h2>
          <SealMarker seals={seals} defineTerms={i === firstSealed} />
          <dl>
            <dt>{H.status}</dt>
            {/* A withdrawn version keeps its words and no mark; any other shows the kit's mark with its words. */}
            <dd>{v.status === 'withdrawn'
              ? <span className="status-label">{H.withdrawn(v.withdrawalCode === null ? '' : WITHDRAWAL_CODE_LABELS[v.withdrawalCode])}</span>
              : <StatusMark kind={markKindOf({ status: v.status, scopeAnswer: v.scopeAnswer, gated: false, isScopeQuestion })} scopeAnswer={v.scopeAnswer ?? undefined}
                  label={wording?.answerLabels != null && v.status !== null ? answerLabel({ answerLabels: wording.answerLabels, waived: wording.waived }, v.status, v.waived) : undefined} />}</dd>
            {v.reasonErased !== null || v.reason !== null ? (<>
              <dt>{H.reason}</dt>
              <dd>{v.reasonErased !== null ? textErasedLine(v.reasonErased.erasedOn) : v.reason}</dd>
            </>) : null}
            {[...choiceRows(v, wording ?? undefined, () => mainReason), ...partRows(v, wording ?? undefined)].map((r) => <Fragment key={r.id}><dt>{r.label}</dt><dd className="decision-history__text">{r.value}</dd></Fragment>)}
            {v.decidedBy !== null ? (<><dt>{H.decidedBy}</dt><dd>{`${deciderLabel(v.decidedBy, '', 'record')}${v.declaredDate === null ? '' : `, ${formatDeclaredDate(v.declaredDate)}`}`}</dd></>) : null}
            {exceptions.map((x) => <Fragment key={x.id}><dt>{H.exception}</dt><dd><DecisionPanel d={x} orgSlug={orgSlug} /></dd></Fragment>)}
            <dt>{H.enteredBy}</dt>
            <dd>
              {`${v.enteredBy.formerMember ? QUESTION_COPY.current.formerMember(v.enteredBy.name) : v.enteredBy.name}, `}
              <time dateTime={v.receivedAt}>{`${formatDay(v.receivedAt, ZONE)} ${formatTime(v.receivedAt, ZONE)}`}</time>
            </dd>
            {wording !== null ? (<><dt>{H.questionThen}</dt><dd>{wording.text}</dd><dt>{H.goodPracticeThen}</dt><dd>{wording.expectedPractice}</dd></>) : null}
            <dt>{H.evidence}</dt>
            <dd>{v.evidence.length === 0 ? H.noEvidence : <VersionEvidenceList orgSlug={orgSlug} items={v.evidence} />}</dd>
          </dl>
        </li>
      ))}
    </ol>
  );
}
