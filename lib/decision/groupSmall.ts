import { isSmall, type GroupRow } from '@/lib/decision/groupRows';

/**
 * Whether a group may be a small one although its box for the number of cases is empty: a number under 10 stands beside it that can be that
 * number. It cannot be told apart from a part of the name ("Grade 3, 4"), so whoever uses this says "may", and a number in the box ends it.
 */

/** A whole number, as "1200", "1 200" or "1,200". */
const N = String.raw`\d{1,3}(?:[ ,]\d{3})+(?!\d|\.\d| ?%)|\d+`;
/** The number ends here. A comma and a digit behind it can be the next column of a file, but for three digits. */
const END = String.raw`(?!\d|\.\d|,\d{3}(?!\d|\.\d| ?%))`;
/** The ways in which a text says a number of cases: "3 of 4", "3/4", "n = 4", "fewer than 10". The last number is the one that counts. */
const SAID = new RegExp(String.raw`(?<!\d|\d\.)(?:${N}) ?(?:out of|of|kwa|/) ?(${N})${END}|\bn ?= ?(${N})${END}|\b((?:fewer|less) than (?:10|[1-9]))${END}`, 'gi');
const isSmallSaid = (m: RegExpMatchArray): boolean => isSmall(m[1] ?? m[2] ?? m[3]);
/** A number under 10 that stands alone between two marks, with or without a word for people or cases behind it. Behind a comma three digits are thousands, but not where a comma without a space stands on both sides. A dash behind one digit makes a range, "5 - 9". */
const ALONE = /(?:[,;:([] ?|(?<!(?<!\d)\d) [-–—] )([1-9])(?: (?:cases?|people|persons|patients|participants|adults|children|girls|boys|babies|women|men|users|farmers|speakers|students|records|images|recordings))?(?= ?(?:[;:)\]]|,(?!(?<=\d,)(?!100(?:\.0| ?%))\d{3}(?!\d))|$)|(?<=,[1-9]),\d)/i;
/** In a figure any number under 10 can be one of cases, but for a percentage, a part of a longer number and a part of a word. */
const DIGIT = /(?<![\p{L}\d./])(?<!(?<!\.\d{0,19})\d,)[1-9](?![\p{L}\d/]|\.\d|,\d{1,9}(?![\d.])| ?%)/u;
/** Behind such a word a decimal number is a dose, a size or an age, and no result. */
const UNIT = String.raw`(?!\d| ?(?:mg|mcg|g|kg|ml|l|cm|mm|m|km|years?|months?|weeks?|days?|hours?)\b)`;
/** A result behind a mark: a percentage, or a number with a decimal point or comma. "1,200", "2024,2025" and "18.5 - 25.5" are none. */
const RESULT = new RegExp(String.raw`(?:[,;:([] ?| [-–—] )\d+(?:[.,]\d+)? ?%|(?:[,;:([] ?|(?<!\d\.\d{1,9}) [-–—] )\d+(?:\.|(?<!\d{4}),(?!\d{3}(?!\d)))\d+${UNIT}`, 'i');
/** The first figure anywhere, a percentage or a decimal number. */
const FIGURE = new RegExp(String.raw`(?<![\p{L}\d.,])\d+(?:[.,]\d+)? ?%|(?<![\p{L}\d.,])\d+[.,]\d+${UNIT}`, 'iu');
const tidy = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** Such a number as it is written, and the box that it stands in; null where there is none. */
export function smallBeside(row: GroupRow): { at: 'group' | 'figure'; number: string } | null {
  if (row.cases.trim() !== '') return null;
  const [group, figure] = [tidy(row.group), tidy(row.figure)];
  const said = (s: string): string | undefined => [...s.matchAll(SAID)].find(isSmallSaid)?.[0];
  const named = said(group) ?? ALONE.exec(group)?.[1];
  if (named !== undefined) return { at: 'group', number: named };
  // One number is the figure itself.
  const beside = /^\d$/.test(figure) ? undefined : said(figure) ?? DIGIT.exec(figure.replace(SAID, ' '))?.[0];
  return beside === undefined ? null : { at: 'figure', number: beside };
}

/**
 * The name of a group up to the first small number of cases or the first figure in it. `cases` is what stands in the box for them: nothing,
 * or a small number, and then a number that stands alone counts only where it is the same, and a figure behind a mark is the group's result.
 */
export function beforeNumbers(name: string, cases: string): string {
  const text = tidy(name);
  const said = [...text.matchAll(SAID)].find(isSmallSaid)?.index;
  const typed = cases.trim();
  const alone = [...text.matchAll(new RegExp(ALONE, 'gi'))].find((m) => !/^\d$/.test(typed) || m[1] === typed)?.index;
  const result = RESULT.exec(text)?.index;
  const cuts = [said, alone, typed === '' ? undefined : result].filter((x) => x !== undefined);
  if (cuts.length === 0) return text;
  const kept = text.slice(0, Math.min(...cuts, FIGURE.exec(text)?.index ?? Infinity, result ?? Infinity)).replace(/(?<![\s,;:([–—-])[\s,;:([–—-]+$/, '');
  return kept.lastIndexOf('(') > kept.lastIndexOf(')') ? `${kept})` : kept;
}
