import type { ReactElement } from 'react';
import { CloseByDecisionButton } from '@/components/findings/CloseByDecisionButton';
import { TierWord } from '@/components/findings/TierWord';
import { ListLink } from '@/components/ui/ListLink';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import { findingStateLabel } from '@/lib/findings/labels';
import type { FindingPageData, LineItem } from '@/lib/findings/pageData';

/**
 * S-15's parts for an area finding, split from FindingPageView so that file keeps its size: the close box when every line
 * is in place, the lines (gap sentence, answer, tier, the question's link, a checklist's unticked options, the "no control
 * covers" note), the area's controls with "Use this control", and the area's earlier findings. Server-rendered; the close
 * button is the one client island.
 */

const A = FINDINGS_COPY.areas;
const S = FINDINGS_COPY.separator;

/** Every line in place or withdrawn, no open work, no open earlier finding, and the person may close. */
export function AreaCloseBox({ d }: { d: FindingPageData }): ReactElement | null {
  if (d.closeArea === null) return null;
  return (
    <section aria-label={FINDINGS_COPY.finding.closeSection} className="finding-close-box">
      <p>{A.closeAreaNow}</p>
      <CloseByDecisionButton orgSlug={d.orgSlug} projectId={d.projectId} findingId={d.detail.id} lines={d.closeArea.lines} findingTitle={d.title} />
    </section>
  );
}

/**
 * A line's words: its gap sentence; for a live question with none (content without gap sentences), its
 * question text; "removed" only for a question running content no longer holds.
 */
export const lineWords = (l: Pick<LineItem, 'removed' | 'gapSentence' | 'questionText' | 'questionId'>): string =>
  l.removed ? A.removedLine : l.gapSentence ?? l.questionText ?? l.questionId;

export function AreaLines({ d }: { d: FindingPageData }): ReactElement | null {
  if (d.kind !== 'area' && d.kind !== 'item') return null;
  const base = `/orgs/${d.orgSlug}/projects/${d.projectId}/stages/${d.detail.stage}/questions`;
  return (
    <section aria-labelledby="f-lines" className="finding-section">
      <h2 id="f-lines">{A.lines}</h2>
      <ul className="finding-lines finding-lines--page">
        {d.lines.map((l) => (
          <li key={l.questionId} className="finding-line" data-line={l.questionId}>
            <p className="finding-line__gap">{lineWords(l)}</p>
            <p className="finding-row__meta">
              {l.answerWord === null ? null : <><span className="status-label">{l.answerWord}</span>{S}</>}
              {l.tier === null ? null : <><TierWord tier={l.tier} />{S}</>}
              {l.removed ? l.questionId : <ListLink href={`${base}/${l.questionId}`} aria-label={A.namedAction(A.lineQuestion, lineWords(l))}>{A.lineQuestion}</ListLink>}
            </p>
            {l.unticked === null || l.unticked.length === 0 ? null : (
              <div className="finding-line__unticked">
                <p>{A.unticked}</p>
                <ul>{l.unticked.map((o) => <li key={o}>{o}</li>)}</ul>
              </div>
            )}
            {l.movedTo === null ? null : (
              <p className="finding-line__note">{FINDING_ITEMS_COPY.movedTo} <ListLink href={`/orgs/${d.orgSlug}/projects/${d.projectId}/findings/${l.movedTo.id}`}><bdi>{l.movedTo.title}</bdi></ListLink></p>
            )}
            {l.noControlCovers ? <p className="finding-line__note">{A.noControlCovers}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The area's controls, each with "Use this control" for a person who may add a mitigation (it opens the form with the control chosen). */
export const usesControlLinks = (d: FindingPageData): boolean => d.kind !== 'team' && d.canMitigate && d.detail.state === 'open' && d.controls.length > 0;

export function UseControlLinks({ d }: { d: FindingPageData }): ReactElement | null {
  if (!usesControlLinks(d)) return null;
  const at = `/orgs/${d.orgSlug}/projects/${d.projectId}/findings/${d.detail.id}`;
  return (
    <ul className="finding-use-controls">
      {d.controls.map((c) => (
        <li key={c.id}>
          <span>{FINDINGS_COPY.finding.namedId(c.name, c.id)}</span>{' '}
          <ListLink href={`${at}?control=${encodeURIComponent(c.id)}#f-mitigations`} aria-label={A.namedAction(A.useControl, c.name)}>{A.useControl}</ListLink>
        </li>
      ))}
    </ul>
  );
}

export function AreaEarlier({ d }: { d: FindingPageData }): ReactElement | null {
  if (d.kind !== 'area' || d.areaEarlier.length === 0) return null;
  return (
    <section aria-labelledby="f-earlier" className="finding-section">
      <h2 id="f-earlier">{A.earlier}</h2>
      <ul className="finding-list">
        {d.areaEarlier.map((e) => (
          <li key={e.findingId} className="finding-row">
            <ListLink href={`/orgs/${d.orgSlug}/projects/${d.projectId}/findings/${e.findingId}`} className="finding-row__title"><bdi>{e.gapSentence ?? e.title}</bdi></ListLink>
            <p className="finding-row__meta"><bdi className="status-label">{findingStateLabel(e.state, null)}</bdi></p>
          </li>
        ))}
      </ul>
    </section>
  );
}
