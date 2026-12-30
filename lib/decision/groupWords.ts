import { isCount, isSmall, readGroups, tidyGroups } from '@/lib/decision/groupRows';

/**
 * The groups of an answer in words, a line for each. `printed`: for a document, which leaves the organisation. There a figure prints
 * only beside a number of 10 or more, or beside none: a smaller group has neither its number nor its figure, and nor has one whose
 * number cannot be read. The team's own screens show what was typed. Empty where no row is filled.
 */
export function groupWords(text: string, printed: boolean): string {
  const filled = tidyGroups(text);
  return filled === '' ? '' : readGroups(filled).map(({ group, cases, figure }) => {
    const unread = printed && cases !== '' && !isCount(cases);
    const small = printed && isSmall(cases);
    const size = cases === '' ? 'number of cases not recorded' : unread ? 'number of cases cannot be read' : small ? 'fewer than 10 cases' : `${cases} ${cases === '1' ? 'case' : 'cases'}`;
    return `${group === '' ? 'Group not named' : group} (${size}): ${(small || unread) && figure !== '' ? 'figure not printed' : figure === '' ? 'no figure recorded' : figure}`;
  }).join('\n');
}

/** A typed part of an answer as a screen shows it. */
export const partText = (id: string, text: string): string => (id === 'groups' ? groupWords(text, false) : text);
