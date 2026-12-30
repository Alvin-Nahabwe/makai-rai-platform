import { isSmall, readGroups, tidyGroups } from '@/lib/decision/groupRows';

const FEWER = 'fewer than 10 cases';

/**
 * The groups of an answer in words, a line for each. `printed`: for a document, which leaves the organisation. There a group of fewer
 * than 10 has neither its number nor its figure; the team's own screens show what was typed. Empty where no row is filled.
 */
export function groupWords(text: string, printed: boolean): string {
  const filled = tidyGroups(text);
  return filled === '' ? '' : readGroups(filled).map(({ group, cases, figure }) => {
    const hide = printed && isSmall(cases);
    const size = cases === '' ? 'number of cases not recorded' : hide || cases === 'fewer than 10' ? FEWER : `${cases} ${cases === '1' ? 'case' : 'cases'}`;
    return `${group === '' ? 'Group not named' : group} (${size}): ${hide && figure !== '' ? 'figure not printed' : figure === '' ? 'no figure recorded' : figure}`;
  }).join('\n');
}

/** A typed part of an answer as a screen shows it. */
export const partText = (id: string, text: string): string => (id === 'groups' ? groupWords(text, false) : text);
