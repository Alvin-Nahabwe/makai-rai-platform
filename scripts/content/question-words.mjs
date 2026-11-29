// The length measure for per-question wording. The owner's rule of 25 November 2026 ("Never longer, read aloud"): no question
// is longer than its own 5.1.0 text. The medians are measured and shown at the sittings, not tested.
//
//   node scripts/content/question-words.mjs <versionDir> [--against <baseVersionDir>]
//
// Prints `median=<n>`, one `stage <stage> median=<n>` line per stage, then one `<id> words=<n> 5.1.0=<m>` line per question
// against the base version (default: the 5.1.0 directory beside <versionDir>; a question the base lacks prints `5.1.0=none`),
// and `longer than 5.1.0: none` or the longer ids. It exits 1 when a question is longer. A question's words are
// words(text) + words(expectedPractice) + words(whyAsked) + words(the longest answerPrompt, or the reasonPrompt for a
// question that has no answerPrompts, which is the gate). Words are split on single spaces, as in audit B section 8
// (jq `split(" ")`), whose figure for 5.1.0 is 121. The median is over the questions; an even count takes the mean of the
// two middle values.
import { readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Words of one text, split on single spaces; an empty or missing text has none. */
const words = (s) => (typeof s === 'string' && s !== '' ? s.split(' ').length : 0);

/** The words of the longest of a question's answerPrompts, or of its reasonPrompt when it has none. */
function promptWords(q) {
  if (q.answerPrompts && typeof q.answerPrompts === 'object') return Math.max(0, ...Object.values(q.answerPrompts).map(words));
  return words(q.reasonPrompt);
}

/** @param {{ text: string, expectedPractice: string, whyAsked: string, answerPrompts?: Record<string,string>, reasonPrompt?: string }} q */
export function questionWords(q) {
  return words(q.text) + words(q.expectedPractice) + words(q.whyAsked) + promptWords(q);
}

function median(values) {
  const s = [...values].sort((a, b) => a - b);
  if (s.length === 0) return 0;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** @param {{ questions: ReadonlyMap<string, any> }} c a loaded content version (only `questions` is read) */
export function medianQuestionWords(c) {
  return median([...c.questions.values()].map(questionWords));
}

/** The questions of a version directory, in the shape the measure reads: `{ questions: Map<id, question + stage> }`. */
export function loadContentFrom(versionDir) {
  const bank = JSON.parse(readFileSync(join(versionDir, 'questionBank.json'), 'utf8'));
  const questions = new Map();
  for (const [stage, s] of Object.entries(bank.stages))
    for (const m of s.modules) for (const q of m.questions) questions.set(q.id, { ...q, stage });
  return { questions };
}

/**
 * Each question of `c`, in its order, with its words and the words of the same id in `base` (`null` when `base` lacks it), and
 * whether it is longer than the base text (never, for a question the base lacks).
 * @param {{ questions: ReadonlyMap<string, any> }} c
 * @param {{ questions: ReadonlyMap<string, any> }} base
 * @returns {Array<{ id: string, words: number, baseWords: number | null, longer: boolean }>}
 */
export function compareWithBase(c, base) {
  return [...c.questions.entries()].map(([id, q]) => {
    const was = base.questions.get(id);
    const n = questionWords(q);
    const baseWords = was === undefined ? null : questionWords(was);
    return { id, words: n, baseWords, longer: baseWords !== null && n > baseWords };
  });
}

export function main(argv) {
  const usage = () => { console.error('usage: node scripts/content/question-words.mjs <versionDir> [--against <baseVersionDir>]'); return 2; };
  if (argv.length !== 1 && !(argv.length === 3 && argv[1] === '--against')) return usage();
  const c = loadContentFrom(argv[0]);
  const baseDir = argv[2] ?? join(dirname(argv[0]), '5.1.0');
  const baseName = basename(baseDir);
  console.log(`median=${medianQuestionWords(c)}`);
  const stages = [...new Set([...c.questions.values()].map((q) => q.stage))];
  for (const st of stages)
    console.log(`stage ${st} median=${median([...c.questions.values()].filter((q) => q.stage === st).map(questionWords))}`);
  const rows = compareWithBase(c, loadContentFrom(baseDir));
  for (const r of rows) console.log(`${r.id} words=${r.words} ${baseName}=${r.baseWords ?? 'none'}`);
  const longer = rows.filter((r) => r.longer).map((r) => r.id);
  console.log(`longer than ${baseName}: ${longer.length === 0 ? 'none' : longer.join(', ')}`);
  return longer.length === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
