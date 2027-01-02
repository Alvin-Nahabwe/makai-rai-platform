import { Fragment, type ReactElement, type ReactNode } from 'react';
import { AreaBlocks } from '@/components/findings/AreaBlocks';
import { FindingItem } from '@/components/findings/FindingRow';
import { TierWord } from '@/components/findings/TierWord';
import { TermLeadLine, TermList } from '@/components/review/TermList';
import { Definition, Term } from '@/components/ui/Definition';
import { ListLink } from '@/components/ui/ListLink';
import { ShowMoreLink } from '@/components/ui/ShowMoreLink';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { FINDING_ITEMS_COPY } from '@/lib/findings/items/copy';
import type { DecisionToCheck } from '@/lib/findings/decisionEnds';
import { checkWords, decidedElsewhere, lineOrder, stateWords } from '@/lib/findings/itemWords';
import { STAGE_NAMES } from '@/lib/findings/labels';
import type { FindingListItem, FindingsPageData } from '@/lib/findings/pageData';
import { SECTION_ORDER, type SectionKey } from '@/lib/findings/sections';
import { formatDay } from '@/lib/format/dates';
import { LIST_PAGE_SIZE, pageOf } from '@/lib/ui/showMore';
import { STAGE_TERMS } from '@/lib/vocabulary/maps';
import { TERM_ACCEPTED_RISK, TERM_CONTROL, TERM_EXCEPTION, TERM_NOT_APPLICABLE } from '@/lib/vocabulary/terms';
import type { FindingItemView } from '@/types/api';
import { STAGES } from '@/types/record';

/**
 * The findings page once findings have types: its sections in their order (`lib/findings/sections.ts`), each with the one sentence that says
 * what it means. A finding of open items is a row with the questions it is about, how each stands and what was done; a finding from before
 * findings had types, or one raised by hand, keeps the look it had. No buttons beside the rows: each finding's own page has them.
 */

const C = FINDING_ITEMS_COPY;
const S = FINDINGS_COPY.separator;

const findingHref = (d: FindingsPageData, id: string) => `/orgs/${d.orgSlug}/projects/${d.projectId}/findings/${id}`;

/** "First on …, and again on …", by the latest check that found the problem. */
export function foundWords(found: FindingItemView['found']): string | null {
  if (found === null) return null;
  const [first, last] = [formatDay(found.first), formatDay(found.last)];
  return C.found(first, first === last ? null : last);
}

/** The questions of a finding, open ones first. How a question stands is said before its sentence, unless it says no more than the row does. */
function Lines({ items, shared }: { items: readonly FindingItemView[]; shared: string | null }): ReactElement {
  return (
    <ul className="finding-lines">
      {items.map((i) => {
        const words = stateWords(i);
        const said = words === shared || (i.state.state === 'open' && i.state.beside === undefined) ? null : words;
        return (
          <li key={i.id} className="finding-line" data-line={i.questionId}>
            <span className="finding-line__gap">{said === null ? null : <span className="finding-line__state">{said}{': '}</span>}{i.sentence}</span>
          </li>
        );
      })}
    </ul>
  );
}

function ItemRow({ d, f }: { d: FindingsPageData; f: FindingListItem }): ReactElement {
  if (f.items === null) throw new Error(`findings page: finding ${f.id} of open items came without them`);
  const items = lineOrder(f.items.list);
  const states = new Set(items.map(stateWords));
  const open = f.state === 'open';
  // One state for all of its questions is said once, on the row's last line.
  const shared = states.size === 1 && !open ? [...states][0] : null;
  const problem = f.items.type === 'concern';
  const latest = items.at(-1);
  const facts: ReactNode[] = [
    f.tier === null ? null : <TierWord key="tier" tier={f.tier} />,
    // A problem is called by its sentence, so its row names the risk area.
    problem && f.area !== null ? <bdi key="area">{f.area.name}</bdi> : null,
    STAGE_NAMES[f.stage], shared,
    problem && latest !== undefined ? foundWords(latest.found) : null,
    open ? C.mitigations(f.openMitigations) : null,
    f.overdueMitigations > 0 ? <span key="overdue" className="finding-overdue">{FINDINGS_COPY.labels.overdue}</span> : null,
  ].filter((x) => x !== null);
  return (
    <li className="finding-row">
      <ListLink href={findingHref(d, f.id)} className="finding-row__title"><bdi>{f.title}</bdi></ListLink>
      {problem ? null : <Lines items={items} shared={shared} />}
      <p className="finding-row__meta">{facts.map((x, i) => <Fragment key={i}>{i === 0 ? null : S}{x}</Fragment>)}</p>
      {f.doneNotAnswered ? <p className="finding-row__meta">{C.doneNotAnswered}</p> : null}
    </li>
  );
}

/** The rows of one section: findings of open items first, then those that keep the look they had, under their risk areas. */
function Rows({ d, sectionKey, items, level }: { d: FindingsPageData; sectionKey: SectionKey; items: readonly FindingListItem[]; level: 3 | 4 }): ReactElement {
  const typed = items.filter((f) => f.kind === 'item');
  const others = items.filter((f) => f.kind !== 'item');
  const row = (f: FindingListItem) => <FindingItem key={f.id} d={d} f={f} />;
  return (
    <>
      {typed.length === 0 ? null : <ul className="finding-list">{typed.map((f) => <ItemRow key={f.id} d={d} f={f} />)}</ul>}
      {others.length === 0 ? null : sectionKey === 'team'
        ? <ul className="finding-list">{others.map(row)}</ul>
        : <AreaBlocks d={{ ...d, canMitigate: false, canAccept: false }} items={others} level={level} groupId={`s-${sectionKey}-${level}`} row={row} />}
    </>
  );
}

/** Those of an earlier version that can be closed now stand first, with their button. */
function Before({ d, items }: { d: FindingsPageData; items: readonly FindingListItem[] }): ReactElement {
  const ready = items.filter((f) => f.closeReason !== null);
  if (ready.length === 0) return <Rows d={d} sectionKey="before" items={items} level={3} />;
  const others = items.filter((f) => f.closeReason === null);
  return (
    <>
      <div className="finding-subgroup"><h3>{C.list.ready}</h3><Rows d={d} sectionKey="before" items={ready} level={4} /></div>
      {others.length === 0 ? null : <div className="finding-subgroup"><h3>{C.list.others}</h3><Rows d={{ ...d }} sectionKey="before" items={others} level={4} /></div>}
    </>
  );
}

/** What ends soon or has just ended, each with the finding it is about; then the older acceptances that have to be renewed. */
function Again({ d, items }: { d: FindingsPageData; items: readonly FindingListItem[] }): ReactElement {
  const { ending, undated } = C.check;
  return (
    <>
      {d.toCheck.length === 0 ? null : (
        <div className="finding-subgroup">
          <h3>{ending.name}</h3>
          <p className="finding-group__what">{ending.what}</p>
          <ul className="finding-list">
            {d.toCheck.map((x) => (
              <li key={x.itemId ?? x.findingId} className="finding-row">
                <ListLink href={findingHref(d, x.findingId)} className="finding-row__title"><bdi>{x.words}</bdi></ListLink>
                <p className="finding-row__meta">{STAGE_NAMES[x.stage]}{S}{checkWords(x)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      {items.length === 0 ? null : (
        <div className="finding-subgroup"><h3>{undated.name}</h3><p className="finding-group__what">{undated.what}</p><Rows d={d} sectionKey="again" items={items} level={4} /></div>
      )}
    </>
  );
}

function Elsewhere({ d, found }: { d: FindingsPageData; found: ReturnType<typeof decidedElsewhere> }): ReactElement | null {
  if (found.questions === 0) return null;
  return (
    <p className="finding-elsewhere">
      {C.list.elsewhere(found.questions)}{' '}
      {found.findings.map((f, i) => <Fragment key={f.id}>{i === 0 ? null : ', '}<ListLink href={findingHref(d, f.id)}><bdi>{f.title}</bdi></ListLink></Fragment>)}
    </p>
  );
}

/** Its row links to the suggested controls, or says that there is none. */
const namesControls = (f: FindingListItem): boolean => f.lines.some((l) => l.noControlCovers) || f.coverage === 'none_covered' || (f.coverage === 'covered' && f.controlCount > 0);

const NONE = { questions: 0, findings: [] };

export function FindingSections({ d, moreHref }: { d: FindingsPageData; moreHref: (shown: string) => string }): ReactElement {
  if (d.sections === null) throw new Error('findings page: the sections were asked for under content without types');
  const by = new Map(d.sections.map((s) => [s.key, s.items]));
  const all = d.sections.flatMap((s) => s.items);
  const shown = SECTION_ORDER.map((key) => ({
    key, items: by.get(key) ?? [], elsewhere: key === 'accepted' || key === 'exception' || key === 'not_examining' ? decidedElsewhere(all, key) : NONE,
  })).filter((s) => s.items.length > 0 || s.elsewhere.questions > 0 || (s.key === 'again' && d.toCheck.length > 0));
  // Each of the two terms is explained where the page first uses it.
  const checks = (kind: DecisionToCheck['kind']): boolean => d.toCheck.some((x) => x.kind === kind);
  const risk = shown.find((s) => (s.key === 'again' && (s.items.length > 0 || checks('accepted'))) || s.key === 'accepted')?.key;
  const exception = shown.find((s) => s.key === 'required' || (s.key === 'again' && checks('exception')) || s.key === 'exception')?.key;
  const stages = STAGES.filter((st) => all.some((f) => f.stage === st));
  return (
    <>
      {stages.length === 0 ? null : (
        <details className="finding-history">
          <summary>{C.list.stages}</summary>
          <TermList idPrefix="findings-stage" items={stages.map((st) => ({ of: STAGE_TERMS[st], marked: true }))} />
        </details>
      )}
      {shown.map(({ key, items, elsewhere }) => {
        const { name, what } = C.sections[key];
        const page = pageOf(items, d.shown, LIST_PAGE_SIZE);
        const heading = items.length === 0 || key === 'again' ? name : C.list.heading(name, items.length);
        const rows = (
          <>
            {key === 'before' ? <Before d={d} items={page.items} /> : key === 'again' ? <Again d={d} items={page.items} /> : <Rows d={d} sectionKey={key} items={page.items} level={3} />}
            <Elsewhere d={d} found={elsewhere} />
            {page.hasMore ? <ShowMoreLink href={moreHref(String(page.nextShown))} label={FINDINGS_COPY.list.showMore} /> : null}
          </>
        );
        if (key === 'closed') {
          return (
            <details key={key} className="finding-group finding-closed" open={d.shown !== null}>
              <summary><h2 id={`s-${key}`}>{heading}</h2></summary>
              {rows}
            </details>
          );
        }
        return (
          <section key={key} aria-labelledby={`s-${key}`} className="finding-group">
            <h2 id={`s-${key}`}>{key === risk && key === 'accepted' ? <Term of={TERM_ACCEPTED_RISK}>{heading}</Term> : heading}</h2>
            {key !== risk ? null : key === 'accepted' ? <Definition of={TERM_ACCEPTED_RISK} as="p" /> : <TermLeadLine of={TERM_ACCEPTED_RISK} />}
            {key === exception ? <TermLeadLine of={TERM_EXCEPTION} /> : null}
            {key === 'required' ? <TermLeadLine of={TERM_NOT_APPLICABLE} /> : null}
            {key === 'before' && items.some(namesControls) ? <TermLeadLine of={TERM_CONTROL} /> : null}
            {what === null ? null : <p className="finding-group__what">{what}</p>}
            {rows}
          </section>
        );
      })}
      {all.every((f) => f.kind === 'item' || f.kind === 'team') ? null : <p className="finding-counting">{C.list.counting}</p>}
    </>
  );
}
