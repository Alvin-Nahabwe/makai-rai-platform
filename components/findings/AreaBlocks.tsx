import type { ReactElement } from 'react';
import { CloseByDecisionButton } from '@/components/findings/CloseByDecisionButton';
import { TierWord } from '@/components/findings/TierWord';
import { lineWords } from '@/components/findings/AreaFindingParts';
import { ListLink } from '@/components/ui/ListLink';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import type { AreaHeading, FindingListItem, FindingsPageData, LineItem } from '@/lib/findings/pageData';
import '@/components/ui/buttonStyles';

/**
 * S-14's area blocks (design §7 sketch, §6.4, §6.5; Task 7). Within one of the page's groups, its items under their area
 * headings: an area finding with its lines (gap sentence and answer), the area's earlier findings each with their own link, a
 * closed earlier finding folded as history, then the team findings under "Raised by the team". Each finding is shown once, in
 * its group; a heading can show in two groups when its findings sit in both. Area-level buttons only beside an open area
 * finding, for a role that may use them, in a project not archived (`canMitigate`, `canAccept`); an area holding only earlier
 * findings has none (§6.4). Server-rendered: only the close button is a client island.
 */

const A = FINDINGS_COPY.areas;
const S = FINDINGS_COPY.separator;

type Block = { heading: AreaHeading | null; items: FindingListItem[] };

/** The items in their area blocks, in the order the group ranks them (an area's block where its first item stands), team findings last. */
export function blocksOf(items: readonly FindingListItem[], headings: readonly AreaHeading[]): { areas: Block[]; team: FindingListItem[]; other: FindingListItem[] } {
  const headingOf = new Map<string, AreaHeading>();
  for (const h of headings) for (const id of h.findingIds) headingOf.set(id, h);
  const areas = new Map<AreaHeading, Block>();
  const team: FindingListItem[] = [];
  const other: FindingListItem[] = [];
  for (const i of items) {
    const h = headingOf.get(i.id);
    if (h === undefined) { (i.kind === 'team' ? team : other).push(i); continue; }
    const b = areas.get(h) ?? { heading: h, items: [] };
    b.items.push(i);
    areas.set(h, b);
  }
  return { areas: [...areas.values()], team, other };
}

const findingHref = (d: FindingsPageData, id: string) => `/orgs/${d.orgSlug}/projects/${d.projectId}/findings/${id}`;

function Line({ l }: { l: LineItem }): ReactElement {
  return (
    <li className="finding-line" data-line={l.questionId}>
      <span className="finding-line__gap">{lineWords(l)}</span>
      {l.answerWord === null ? null : <span className="finding-line__answer">{l.answerWord}</span>}
      {l.noControlCovers ? <span className="finding-line__note">{A.noControlCovers}</span> : null}
    </li>
  );
}

/**
 * An area finding in its block: its lines, then the area's controls, then the buttons (the sketch's order). `single`: the block
 * holds this one area finding, so its name and state stand on the heading line and this part repeats neither; with two (a
 * closed one and a new one in one group) each says its own state and links to its own page.
 */
function AreaFinding({ d, f, h, single, ways }: { d: FindingsPageData; f: FindingListItem; h: AreaHeading; single: boolean; ways: ReactElement | null }): ReactElement {
  const open = f.state === 'open';
  const actions = open && h.areaActions && h.areaFindingId === f.id && (d.canMitigate || d.canAccept);
  const href = findingHref(d, f.id);
  return (
    <div className="finding-area__finding">
      {single ? null : (
        <p className="finding-row__meta">
          <bdi className="status-label">{f.stateLabel}</bdi>{S}<ListLink href={href} aria-label={A.namedAction(A.openFinding, `${f.title}, ${f.stateLabel}`)}>{A.openFinding}</ListLink>
        </p>
      )}
      {f.lines.length === 0 ? null : <ul className="finding-lines">{f.lines.map((l) => <Line key={l.questionId} l={l} />)}</ul>}
      {ways}
      {d.canClose && open && f.closeReason === 'area_in_place' && f.closeLines !== null ? (
        <CloseByDecisionButton orgSlug={d.orgSlug} projectId={d.projectId} findingId={f.id} lines={f.closeLines} findingTitle={f.title} />
      ) : null}
      {actions ? (
        <p className="finding-area__actions">
          {d.canMitigate ? (
            <ListLink href={`${href}?add=1#f-mitigations`} className="ui-button ui-button--secondary ui-button--compact" aria-label={A.namedAction(A.addMitigation, f.title)}>{A.addMitigation}</ListLink>
          ) : null}
          {d.canAccept ? (
            <ListLink href={`${href}?accept=1#f-close`} className="ui-button ui-button--secondary ui-button--compact" aria-label={A.namedAction(A.acceptRisk, f.title)}>{A.acceptRisk}</ListLink>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

function AreaBlock({ d, b, level, groupId, row }: { d: FindingsPageData; b: Block; level: 3 | 4; groupId: string; row: (f: FindingListItem) => ReactElement }): ReactElement {
  const h = b.heading as AreaHeading;
  const Heading = level === 3 ? 'h3' : 'h4';
  const id = `${groupId}-${h.stage}-${h.areaId ?? 'removed'}`;
  const areaFindings = b.items.filter((i) => i.kind === 'area');
  const earlier = b.items.filter((i) => i.kind === 'earlier' && !i.folded);
  const folded = b.items.filter((i) => i.kind === 'earlier' && i.folded);
  const single = areaFindings.length === 1 ? areaFindings[0] : null;
  const name = <bdi>{h.retired ? FINDINGS_COPY.finding.areaRetired(h.name) : h.name}</bdi>;
  // The controls line: a link to the open area finding's controls where there is one in this block and S-15 shows them, else the
  // words alone. A finding shows them only while `controlCoverage` says so: an area finding while an open line is a practice some
  // control covers, an earlier finding while its question is (ruling T9-R3, design §5; the owner, 2 Dec 2026).
  const shows = (i: FindingListItem) => i.coverage === 'covered';
  // Else to the first open earlier finding in this block that shows them (screen review M-6; the owner, 2 Dec 2026, "Yes, show
  // them"): its S-15 lists its placed area's controls, so the words always lead to the controls they count.
  const waysFor = h.areaFindingId !== null && areaFindings.some((f) => f.id === h.areaFindingId && shows(f))
    ? h.areaFindingId : earlier.find((i) => i.state === 'open' && shows(i))?.id ?? null;
  // Closed history alone needs no controls line: it is shown only where something in the block is still open and shows them.
  const ways = h.controls.length === 0 || !b.items.some((i) => i.state === 'open' && shows(i)) ? null : (
    <p className="finding-area__ways">
      {waysFor === null ? A.ways(h.controls.length) : <ListLink href={`${findingHref(d, waysFor)}#f-ways`} aria-label={A.namedAction(A.ways(h.controls.length), h.name)}>{A.ways(h.controls.length)}</ListLink>}
    </p>
  );
  return (
    // Not a named region: a page lists many areas, and landmarks are for a few page-level regions (fix round 1, react M3;
    // modern-web-guidance `accessibility`: "avoid labeling a <section>"). The heading carries the navigation.
    <div className="finding-area" data-area={h.areaId ?? 'removed'}>
      <div className="finding-area__head">
        <Heading id={id} className="finding-area__name">{single === null ? name : <ListLink href={findingHref(d, single.id)}>{name}</ListLink>}</Heading>
        <TierWord tier={h.tier} />
        {single === null ? null : <bdi className="status-label">{single.stateLabel}</bdi>}
      </div>
      {areaFindings.map((f, i) => <AreaFinding key={f.id} d={d} f={f} h={h} single={single !== null} ways={i === areaFindings.length - 1 ? ways : null} />)}
      {earlier.length === 0 ? null : <ul className="finding-list finding-list--earlier">{earlier.map(row)}</ul>}
      {folded.length === 0 ? null : (
        <details className="finding-history" data-earlier-history="">
          <summary>{A.earlierHistory(folded.length)}</summary>
          <ul className="finding-list finding-list--earlier">{folded.map(row)}</ul>
        </details>
      )}
      {areaFindings.length === 0 ? ways : null}
    </div>
  );
}

/** One group's items as area blocks, then "Raised by the team" (design §7: team findings close each stage's list). */
export function AreaBlocks({ d, items, level, groupId, row }: {
  d: FindingsPageData; items: readonly FindingListItem[]; level: 3 | 4; groupId: string;
  row: (f: FindingListItem) => ReactElement;
}): ReactElement {
  const { areas, team, other } = blocksOf(items, d.areaHeadings);
  const Sub = level === 3 ? 'h3' : 'h4';
  return (
    <>
      {areas.map((b) => <AreaBlock key={`${b.heading?.stage}-${b.heading?.areaId}`} d={d} b={b} level={level} groupId={groupId} row={row} />)}
      {other.length === 0 ? null : <ul className="finding-list">{other.map(row)}</ul>}
      {team.length === 0 ? null : (
        <div className="finding-team">
          <Sub className="finding-team__heading">{A.raisedByTeam}</Sub>
          <ul className="finding-list">{team.map(row)}</ul>
        </div>
      )}
    </>
  );
}
