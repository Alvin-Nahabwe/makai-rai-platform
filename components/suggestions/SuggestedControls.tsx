import type { ReactElement } from 'react';
import { loadContent } from '@/lib/content/loader';
import { loadResources } from '@/lib/content/resources';
import { controlsForQuestion, withoutControls, type ControlGroup } from '@/lib/content/suggestions';
import type { LoadedContent, ResourcesFile } from '@/types/content';
import { untilFound } from '@/lib/findings/lines';
import { SUGGESTIONS_COPY } from '@/lib/suggestions/copy';
import { ControlCard } from './ControlCard';

export type SuggestedControlsProps = { contentSemver: string; questionId: string; tickedOptions: readonly string[]; /** The answer on record says that the check found a problem. */ problem?: boolean };

function Groups({ groups, c, resources }: { groups: ControlGroup[]; c: LoadedContent; resources: ResourcesFile }): ReactElement {
  return (
    <>
      {groups.map((g) => (
        <section key={g.area.id} className="suggested-controls__group">
          <h3>{g.area.name}</h3>
          <p>{g.area.description}</p>
          {g.controls.map((x) => (
            <ControlCard
              key={x.control.id}
              control={x.control}
              resources={resources}
              alsoAddresses={x.alsoAddresses.flatMap((id) => c.areas.get(id) ?? [])}
              usuallyAppliedIn={x.usuallyAppliedIn}
              headingLevel={4}
            />
          ))}
        </section>
      ))}
    </>
  );
}

/**
 * Distinct control cards in the groups: a control reached through two risk areas is shown once.
 * `controlsForQuestion` already places each control once, so the Set only guards a caller that hands in groups that overlap.
 */
const countOf = (...lists: ControlGroup[][]): number =>
  new Set(lists.flatMap((groups) => groups.flatMap((g) => g.controls.map((x) => x.control.id)))).size;

/**
 * Whether the content says no control covers this question's practice (`noControlCovers`). The page then lists none and says so.
 */
export function noControlCovers({ contentSemver, questionId }: Pick<SuggestedControlsProps, 'contentSemver' | 'questionId'>): boolean {
  return loadContent(contentSemver).questions.get(questionId)?.noControlCovers === true;
}

/**
 * The groups the question page lists: those of `controlsForQuestion` without the controls the question leaves out
 * (`controlsNotSuggested`, and those for a problem until the answer names one), and none when no control covers the practice. The rules are here and not in that function: the
 * mitigation plan calls it too, and lists them all for a team's own finding.
 */
function listedGroups(props: SuggestedControlsProps): ReturnType<typeof controlsForQuestion> {
  if (noControlCovers(props)) return { first: [], rest: [] };
  const c = loadContent(props.contentSemver);
  const q = c.questions.get(props.questionId);
  const leftOut = new Set(props.problem ? q?.controlsNotSuggested : untilFound(q));
  const { first, rest } = controlsForQuestion(c, props.questionId, props.tickedOptions);
  return { first: withoutControls(first, leftOut), rest: withoutControls(rest, leftOut) };
}

/**
 * The number n of cards `SuggestedControls` shows for these props. The S-12 page calls it for the in-page link "Suggested
 * controls (n)" and to leave the section out at 0 (the gate). The slot itself shows no count line: the link carries the number.
 */
export function suggestionCount(props: SuggestedControlsProps): number {
  const { first, rest } = listedGroups(props);
  return countOf(first, rest);
}

/**
 * "Suggested controls" on S-12 (UX-08, UX-13): the controls mapped to the question, shown before any answer. A
 * slot of its screen: the screen's owner renders it. A server component
 * with no script. The gate shows none (FR-SUG-02), nor does a question no control covers. The shell names its region with its own heading, "Suggested
 * controls", with no count (the "(8)" beside it in the wireframe is a note marker), so the slot starts with its one line of
 * introduction; the number of cards is in the content region's link "Suggested controls (n)".
 */
export function SuggestedControls(props: SuggestedControlsProps): ReactElement | null {
  const c = loadContent(props.contentSemver);
  const { first, rest } = listedGroups(props);
  const total = countOf(first, rest);
  if (total === 0) return null;
  const resources = loadResources();
  return (
    <div className="suggested-controls">
      <p>{SUGGESTIONS_COPY.intro}</p>
      <Groups groups={first} c={c} resources={resources} />
      {rest.length > 0 && (
        <details>
          <summary>{SUGGESTIONS_COPY.more(countOf(rest))}</summary>
          <Groups groups={rest} c={c} resources={resources} />
        </details>
      )}
    </div>
  );
}
