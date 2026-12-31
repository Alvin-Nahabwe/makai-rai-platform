import { isSmall, type GroupRow } from '@/lib/decision/groupRows';

/**
 * What a document may print of a group without a number of cases of 10 or more in its box: its name, without a figure or a number of cases
 * that was typed beside it. A figure prints only beside such a number, so nothing here has to tell how large a group is.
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
/** Behind such a word a decimal number is a dose, a size or an age, and no result. */
const UNIT = String.raw`(?!\d| ?(?:mg|mcg|g|kg|ml|l|cm|mm|m|km|years?|months?|weeks?|days?|hours?)\b)`;
/** A result behind a mark: a percentage, or a number with a decimal point or comma. "1,200", "2024,2025" and "18.5 - 25.5" are none. */
const RESULT = new RegExp(String.raw`(?:[,;:([] ?| [-–—] )\d+(?:[.,]\d+)? ?%|(?:[,;:([] ?|(?<!\d\.\d{1,9}) [-–—] )\d+(?:\.|(?<!\d{4}),(?!\d{3}(?!\d)))\d+${UNIT}`, 'i');
const PERCENT = String.raw`(?:%|per ?cent\b)`;
/** The first figure anywhere, a percentage or a decimal number. */
const FIGURE = new RegExp(String.raw`(?<![\p{L}\d.,])\d+(?:[.,]\d+)? ?${PERCENT}|(?<![\p{L}\d.,])\d*[.,]\d+${UNIT}`, 'iu');
/** A result that a mark parts from the name, whatever words stand before it ("Women, over 75% correct"), and a range that can only be one ("75-80%", "0.75-0.87"). */
const RESULT_IN_WORDS = new RegExp(String.raw`[,;:(][^,;:()\d]*(?:\d+(?:[.,]\d+)? ?${PERCENT}|0?[.,]\d)|(?<![\d.,])(?:\d+(?:[.,]\d+)?(?: ?${PERCENT} ?(?:to|[–—-]) ?| to |[–—-])\d+(?:[.,]\d+)? ?${PERCENT}|0?[.,]\d+ ?(?:to|[–—-]) ?0?[.,]\d)`, 'i');
const tidy = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** A figure that no mark parts from the name. "18.5 - 25.5", "18.5 to 25" and "over 18.5" are bounds, and part of it; "1,200" is a number of thousands. */
const FIGURE_IN_NAME = new RegExp(String.raw`(?<!(?:over|under|above|below|than|least|most|to|[<>≤≥]|\d ?[–—-]) ?)(?![1-9]\d{0,2}(?:,\d{3})+(?!\d)|\d{4},\d{4})(?:${FIGURE.source})(?! ?(?:to|[–—-]) ?\d)`, 'iu');

/** Whether the row holds a figure, in its box or in the name, that a document leaves out until the number of cases is typed. */
export const withholdsFigure = (row: GroupRow): boolean =>
  row.cases.trim() === '' && (row.figure.trim() !== '' || beforeNumbers(row.group, '').length < tidy(row.group).length);

/**
 * The name of a group up to the first number of cases or figure in it. `cases` is what stands in the box for them: nothing, or a small
 * number, and then a number that stands alone counts only where it is the same.
 */
export function beforeNumbers(name: string, cases: string): string {
  const text = tidy(name);
  const typed = cases.trim();
  const said = [...text.matchAll(SAID)].find((m) => typed === '' || isSmallSaid(m))?.index;
  const alone = [...text.matchAll(new RegExp(ALONE, 'gi'))].find((m) => !/^\d$/.test(typed) || m[1] === typed)?.index;
  const cuts = [said, alone, RESULT.exec(text)?.index, FIGURE_IN_NAME.exec(text)?.index, RESULT_IN_WORDS.exec(text)?.index].filter((x) => x !== undefined);
  if (cuts.length === 0) return text;
  const kept = text.slice(0, Math.min(...cuts, FIGURE.exec(text)?.index ?? Infinity)).replace(/(?<![\s,;:=([–—-])[\s,;:=([–—-]+$/, '');
  return kept.lastIndexOf('(') > kept.lastIndexOf(')') ? `${kept})` : kept;
}
