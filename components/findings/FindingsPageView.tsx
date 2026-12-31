import type { ReactElement } from 'react';
import { ArchivedBanner } from '@/components/project/ArchivedBanner';
import { AreaBlocks } from '@/components/findings/AreaBlocks';
import { FindingSections } from '@/components/findings/FindingSections';
import { FindingItem } from '@/components/findings/FindingRow';
import { RaiseFindingForm } from '@/components/findings/RaiseFindingForm';
import { ListLink } from '@/components/ui/ListLink';
import { ShowMoreLink } from '@/components/ui/ShowMoreLink';
import { LIST_PAGE_SIZE, pageOf } from '@/lib/ui/showMore';
import { STAGE_NAMES } from '@/lib/findings/labels';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import { Definition, Term } from '@/components/ui/Definition';
import { TermList, termListId, type TermListItem } from '@/components/review/TermList';
import { STAGE_TERMS, STATUS_TERMS } from '@/lib/vocabulary/maps';
import { TERM_ACCEPTED_RISK, TERM_CONTROL, TERM_FINDING, TERM_MITIGATION } from '@/lib/vocabulary/terms';
import type { FindingListItem, FindingsPageData, StageGroupData } from '@/lib/findings/pageData';
import { STAGES, type DecisionStatus, type Stage } from '@/types/record';
import '@/components/ui/pageHeaderStyles';
import './Findings.css';

/**
 * S-14, the findings list of a project (SRS 7.4.2 S-14 row, UX-15, UX-07). No hooks: the page loads
 * `FindingsPageData` and this renders it, so a unit test renders the markup without the loader. Groups in UX-15's order:
 * the three "Ready to close" groups, the open findings of each stage under a heading that carries the count of what it
 * lists, "Accepted risks to check again", "Closed", "Withdrawn". An empty group is not shown. No element holds a number
 * summed across stages. Each list shows 50 items and "Show more" (UX-40); a stage heading still counts its whole group.
 * The words are `FINDINGS_COPY.list`'s (lib/findings/copy.ts).
 */

const L = FINDINGS_COPY.list;

const listUrl = (d: FindingsPageData, extra: Record<string, string>): string => {
  const q = new URLSearchParams();
  if (d.stageFilter !== null) q.set('stage', d.stageFilter);
  for (const [k, v] of Object.entries(extra)) q.set(k, v);
  const text = q.toString();
  return `/orgs/${d.orgSlug}/projects/${d.projectId}/findings${text === '' ? '' : `?${text}`}`;
};

/**
 * One list of at most one page of items, with its "Show more" (UX-40). Under content that uses area findings the items stand under
 * their area headings (AreaBlocks.tsx) at `level`; otherwise one plain list.
 */
function FindingList({ d, items, level, groupId, plain = false }: {
  d: FindingsPageData; items: readonly FindingListItem[]; level: 3 | 4; groupId: string; plain?: boolean;
}): ReactElement {
  const page = pageOf(items, d.shown, LIST_PAGE_SIZE);
  const row = (f: FindingListItem) => <FindingItem key={f.id} d={d} f={f} />;
  return (
    <>
      {d.usesAreas && !plain
        ? <AreaBlocks d={d} items={page.items} level={level} groupId={groupId} row={row} />
        : <ul className="finding-list">{page.items.map(row)}</ul>}
      {page.hasMore ? <ShowMoreLink href={listUrl(d, { shown: String(page.nextShown) })} label={L.showMore} /> : null}
    </>
  );
}

/** S-14: the stage does not apply to the project as described; its findings came from answers given before. */
function NotApplying({ stage }: { stage: Stage }): ReactElement {
  return <p className="finding-not-applying">{FINDINGS_COPY.areas.stageNotApplying(STAGE_NAMES[stage])}</p>;
}

/** A stage's team findings, once, after its subgroups. */
function StageTeam({ d, g }: { d: FindingsPageData; g: StageGroupData }): ReactElement | null {
  const team = [...g.noMitigation, ...g.overdue, ...g.other].filter((f) => f.kind === 'team');
  if (team.length === 0) return null;
  return (
    <div className="finding-team">
      <h3 className="finding-team__heading">{FINDINGS_COPY.areas.raisedByTeam}</h3>
      <FindingList d={d} items={team} level={4} groupId={`g-${g.stage}-team`} plain />
    </div>
  );
}

function Group({ id, heading, d, items }: { id: string; heading: string; d: FindingsPageData; items: readonly FindingListItem[] }): ReactElement | null {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id} className="finding-group">
      <h2 id={id}>{heading}</h2>
      <FindingList d={d} items={items} level={3} groupId={id} />
    </section>
  );
}

/** The prefix of the ids of the definitions under the heading. */
const TERMS_ID = 'findings-term';

/**
 * The terms defined under the heading: "finding", which the heading holds; "mitigation",
 * which the stage groups' headings use ("Open, with no open mitigation"); the decision statuses the rows name ("From a
 * decision: Partly") or, for a project with no finding, the empty line names; "accepted risk" when a row or a group
 * says it; and "control" when an area's "Suggested controls" line shows (AreaBlocks.tsx). Each is listed only when the page shows it.
 */
function listTerms(d: FindingsPageData): TermListItem[] {
  // Sorted by type, the page explains every other term at the section that uses it.
  if (d.sections !== null) return [{ of: TERM_FINDING, marked: false }, { of: TERM_MITIGATION, marked: true }];
  const rows = [
    ...d.decisionDone, ...d.decisionWithdrawn, ...d.gateNo, ...d.stages.flatMap((g) => [...g.noMitigation, ...g.overdue, ...g.other]),
    ...d.lookAgain, ...d.closed, ...d.withdrawn,
  ];
  const used = new Set<string>(rows.map((r) => r.sourceStatus).filter((x): x is DecisionStatus => x !== null && x !== 'withdrawn'));
  // The empty line (`emptyProject`) names Partly and Not yet, so both are marked as terms.
  if (d.empty) { used.add('partly'); used.add('not_yet'); }
  const statuses = (Object.keys(STATUS_TERMS) as DecisionStatus[]).filter((s) => used.has(s)).map((s) => ({ of: STATUS_TERMS[s], marked: true }));
  const accepted = d.lookAgain.length > 0 || rows.some((r) => r.state === 'closed_accepted_risk');
  const showsControls = new Set(rows.filter((r) => r.state === 'open' && r.coverage === 'covered' && r.controlCount > 0).map((r) => r.id));
  const controls = d.usesAreas && d.areaHeadings.some((h) => h.findingIds.some((id) => showsControls.has(id)));
  return [
    { of: TERM_FINDING, marked: false }, { of: TERM_MITIGATION, marked: true }, ...statuses,
    ...(accepted ? [{ of: TERM_ACCEPTED_RISK, marked: true }] : []), ...(controls ? [{ of: TERM_CONTROL, marked: true }] : []),
  ];
}

/** The groups of the page while findings have no types (UX-15's order). */
function ByStage({ d }: { d: FindingsPageData }): ReactElement {
  return (
    <>
      <Group id="g-done" heading={L.decisionDone} d={d} items={d.decisionDone} />
      <Group id="g-withdrawn-decision" heading={L.decisionWithdrawn} d={d} items={d.decisionWithdrawn} />
      <Group id="g-gate-no" heading={L.gateNo} d={d} items={d.gateNo} />
      {d.stages.map((g) => (
        <section key={g.stage} aria-labelledby={`g-${g.stage}`} className="finding-group">
          {/* The group's heading holds the page's first use of the stage's name: its meaning follows it. */}
          <h2 id={`g-${g.stage}`}><Term of={STAGE_TERMS[g.stage]}>{g.name}</Term>{FINDINGS_COPY.labels.stageCountRest(g.count)}</h2>
          <Definition of={STAGE_TERMS[g.stage]} as="p" />
          {d.notApplying.includes(g.stage) ? <NotApplying stage={g.stage} /> : null}
          {([[L.noMitigation, g.noMitigation], [L.overdue, g.overdue], [L.open, g.other]] as const).map(([name, all]) => {
            // With area findings, team findings leave the subgroups and close the stage's list once.
            const items = d.usesAreas ? all.filter((f) => f.kind !== 'team') : all;
            return items.length === 0 ? null : (
              <section key={name} aria-label={L.groupLabel(g.name, name)} className="finding-subgroup">
                <h3>{name}</h3>
                <FindingList d={d} items={items} level={4} groupId={`g-${g.stage}-${name === L.noMitigation ? 'none' : name === L.overdue ? 'overdue' : 'open'}`} />
              </section>
            );
          })}
          {d.usesAreas ? <StageTeam d={d} g={g} /> : null}
        </section>
      ))}
      <Group id="g-look-again" heading={L.lookAgain} d={d} items={d.lookAgain} />
      <Group id="g-closed" heading={L.closed} d={d} items={d.closed} />
      <Group id="g-withdrawn" heading={L.withdrawn} d={d} items={d.withdrawn} />
    </>
  );
}

export function FindingsPageView({ data }: { data: FindingsPageData }): ReactElement {
  const d = data;
  const hasAny = (d.sections ?? []).length > 0 || d.decisionDone.length + d.decisionWithdrawn.length + d.gateNo.length + d.stages.length + d.lookAgain.length + d.closed.length + d.withdrawn.length > 0;
  const allStages = `/orgs/${d.orgSlug}/projects/${d.projectId}/findings`;
  return (
    <div className="page-content finding-page">
      <ArchivedBanner archived={d.archived} />
      <div className="ui-page-header">
        <div>
          <ListLink href={`/orgs/${d.orgSlug}/projects/${d.projectId}`} className="finding-back">{L.backTo} <bdi>{d.projectName}</bdi></ListLink>
          <h1 className="ui-page-header__title" aria-describedby={termListId(TERMS_ID, TERM_FINDING)}><Term of={TERM_FINDING}>{FINDINGS_COPY.titles.findings}</Term></h1>
          {/* The lead line, under content that uses area findings. */}
          {d.sections !== null ? (
            <>
              {d.openCount.findings === 0 ? null : <p className="finding-lead">{FINDING_ITEMS_COPY.list.lead(d.openCount.questions)}</p>}
              {d.empty ? null : <p className="finding-lead">{d.openCount.findings === 0 ? FINDING_ITEMS_COPY.list.nothingOpen : FINDING_ITEMS_COPY.list.count(d.openCount.findings, d.openCount.questions)}</p>}
            </>
          ) : d.usesAreas ? <p className="finding-lead">{FINDINGS_COPY.areas.lead}</p> : null}
        </div>
        <TermList idPrefix={TERMS_ID} items={listTerms(d)} />
      </div>
      <nav aria-label={L.filter} className="finding-filter">
        <ul>
          <li><ListLink href={allStages} aria-current={d.stageFilter === null ? 'page' : undefined}>{L.allStages}</ListLink></li>
          {STAGES.map((s: Stage) => (
            <li key={s}>
              <ListLink href={`${allStages}?stage=${s}`} aria-current={d.stageFilter === s ? 'page' : undefined}>{STAGE_NAMES[s]}</ListLink>
            </li>
          ))}
        </ul>
      </nav>
      {d.empty ? (
        <p className="finding-empty">{d.sections === null ? L.emptyProject : FINDING_ITEMS_COPY.list.empty}</p>
      ) : !hasAny ? (
        <p className="finding-empty">{L.emptyStage}</p>
      ) : null}
      {/* S-14: the not-applying line stands with its stage; here only for a stage whose
          findings are all in the cross-stage groups, so it has no section of its own. */}
      {d.notApplying.filter((st) => !d.stages.some((g) => g.stage === st)).map((st) => <NotApplying key={st} stage={st} />)}
      {d.sections !== null ? <FindingSections d={d} moreHref={(shown) => listUrl(d, { shown })} /> : <ByStage d={d} />}
      {/* The lists first, then the raise form (it keeps id="raise", where S-12's link lands). */}
      {d.raise === null ? null : <RaiseFindingForm orgSlug={d.orgSlug} projectId={d.projectId} data={d.raise} />}
    </div>
  );
}
