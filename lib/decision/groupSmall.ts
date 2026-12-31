import { isSmall, type GroupRow } from '@/lib/decision/groupRows';

/**
 * Whether a group may be a small one although its box for the number of cases is empty: a number under 10 stands beside it that can be that
 * number. It cannot be told apart from a part of the name ("Grade 3, 4"), so whoever uses this says "may", and a number in the box ends it.
 */

/** A whole number, as "1200", "1 200" or "1,200". */
const N = String.raw`\d{1,3}(?:[ ,]\d{3})+(?!\d)|\d+`;
/** The ways in which a text says a number of cases: "3 of 4", "3/4", "n = 4", "fewer than 10". The last number is the one that counts. */
const SAID = new RegExp(String.raw`(?<![\d.,])(?:${N}) ?(?:out of|of|kwa|/) ?(${N})(?![.,]?\d)|\bn ?= ?(${N})(?![.,]?\d)|\b((?:fewer|less) than (?:10|[1-9]))(?![.,]?\d)`, 'gi');
const isSmallSaid = (m: RegExpMatchArray): boolean => isSmall(m[1] ?? m[2] ?? m[3]);
/** A number under 10 that stands alone between two marks, with or without a word for people or cases behind it. */
const ALONE = /[,;:(] ?[1-9](?: (?:cases?|people|persons|patients|participants|children|women|men|records))?(?= ?(?:[;:)]|,(?!\d{3}(?!\d))|$))/i;
/** In a figure any number under 10 can be one of cases, but for a percentage, a part of a longer number and a part of a word. */
const DIGIT = /(?<![\p{L}\d.,/])[1-9](?![\p{L}\d/]|[.,]\d| ?%)/u;
const tidy = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** The box that such a number stands in, or null. */
export function smallBeside(row: GroupRow): 'group' | 'figure' | null {
  if (row.cases.trim() !== '') return null;
  const [group, figure] = [tidy(row.group), tidy(row.figure)];
  if ([...group.matchAll(SAID)].some(isSmallSaid) || ALONE.test(group)) return 'group';
  if (/^\d$/.test(figure)) return null;
  return [...figure.matchAll(SAID)].some(isSmallSaid) || DIGIT.test(figure.replace(SAID, (...m) => (isSmall(m[1] ?? m[2] ?? m[3]) ? m[0] : ' '))) ? 'figure' : null;
}

/** The name of a group up to the first small number of cases or the first figure in it; `alone`: also up to a number under 10 that stands alone. */
export function beforeNumbers(name: string, alone: boolean): string {
  const text = tidy(name);
  const said = [...text.matchAll(SAID)].find(isSmallSaid)?.index;
  const cuts = [said, alone ? ALONE.exec(text)?.index : undefined].filter((x) => x !== undefined);
  if (cuts.length === 0) return text;
  const figure = /(?<![\p{L}\d.,])\d+(?:[.,]\d+)? ?%|(?<![\p{L}\d.,])\d+[.,]\d+(?!\d)/u.exec(text)?.index;
  const kept = text.slice(0, Math.min(...cuts, figure ?? Infinity)).replace(/[\s,;:(–-]+$/, '');
  return kept.lastIndexOf('(') > kept.lastIndexOf(')') ? `${kept})` : kept;
}
