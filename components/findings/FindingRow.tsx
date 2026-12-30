import type { ReactElement } from 'react';
import { CloseByDecisionButton } from '@/components/findings/CloseByDecisionButton';
import { ListLink } from '@/components/ui/ListLink';
import { REPORT_CARD_COPY } from '@/lib/findings/report/copy';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import type { FindingListItem, FindingsPageData } from '@/lib/findings/pageData';

/**
 * One finding's row. Under content that uses area findings: an earlier finding reads "Earlier finding:" before its
 * name, and a team finding names its area after its title ("Consent wording unclear (Data governance)"). An area finding is
 * drawn by its area block (AreaBlocks.tsx), never here.
 */
export function FindingItem({ d, f }: { d: FindingsPageData; f: FindingListItem }): ReactElement {
  // A per-question finding's close names the decision version that closes it; an area finding's is in its area block.
  const closeReason = f.state === 'open' && f.decisionVersionId !== null && f.closeReason !== 'area_in_place' ? f.closeReason : null;
  const earlier = d.usesAreas && f.kind === 'earlier';
  const teamArea = d.usesAreas && f.kind === 'team' && f.area !== null && f.area.name !== null ? f.area.name : null;
  // Under area content team findings leave the stage's subgroups, so the row says what the
  // subgroup heading said: overdue, or no open mitigation ("Overdue" is the one red word).
  const teamDetail = d.usesAreas && f.kind === 'team' && f.state === 'open'
    ? (f.overdueMitigations > 0 ? 'overdue' : f.hasNoMitigation ? 'none' : null) : null;
  // An earlier finding reads as the line it stands for: its gap sentence, not its question repeated back.
  const name = earlier && f.gapSentence !== null ? f.gapSentence : f.title;
  const title = <ListLink href={`/orgs/${d.orgSlug}/projects/${d.projectId}/findings/${f.id}`} className="finding-row__title"><bdi>{name}</bdi></ListLink>;
  return (
    <li className="finding-row">
      {/* Without area findings the row is as it was: the title link alone on its line. */}
      {!earlier && teamArea === null ? title : (
        <p className="finding-row__name">
          {earlier ? <>{FINDINGS_COPY.areas.earlierFinding}{' '}</> : null}{title}
          {teamArea === null ? null : <>{' '}<span className="finding-row__area">(<bdi>{teamArea}</bdi>)</span></>}
        </p>
      )}
      {/* An earlier finding on a flagged question says so, as a flagged line does. */}
      {earlier && f.coverage === 'none_covered' ? <p className="finding-line__note">{FINDINGS_COPY.areas.noControlCovers}</p> : null}
      <p className="finding-row__meta">
        {f.sourceLabel}{FINDINGS_COPY.separator}<bdi className="status-label">{f.stateLabel}</bdi>
        {f.fromOutside === true ? <>{FINDINGS_COPY.separator}{REPORT_CARD_COPY.onRow}</> : null}
        {teamDetail === 'overdue' ? <>{FINDINGS_COPY.separator}<span className="finding-overdue">{FINDINGS_COPY.labels.overdue}</span></> : null}
        {teamDetail === 'none' ? <>{FINDINGS_COPY.separator}{FINDINGS_COPY.areas.teamNoMitigation}</> : null}
      </p>
      {d.canClose && closeReason !== null && f.decisionVersionId !== null ? (
        <CloseByDecisionButton
          orgSlug={d.orgSlug} projectId={d.projectId} findingId={f.id} decisionVersionId={f.decisionVersionId}
          reason={closeReason} findingTitle={f.title}
        />
      ) : null}
    </li>
  );
}

