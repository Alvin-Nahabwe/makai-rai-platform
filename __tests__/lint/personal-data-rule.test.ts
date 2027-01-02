import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * FR-CNT-04: whether the personal data answer switches a question off is decided in one way (`questionApplies` over `scopeThatCounts`).
 * A file that asks `questionApplies` with the recorded answer, or reads a question's `condition` by itself, could let one page say
 * "does not apply" about a question that another page asks. Each file below was read for that; a new one is refused until it is.
 */
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'lib', 'components', 'app'], { encoding: 'utf8' }).split('\n').filter((f) => /\.(ts|tsx|mjs)$/.test(f));
const code = (f: string): string => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const naming = (re: RegExp): string[] => files.filter((f) => re.test(code(f)));

/** They hold the answer and the form's value, and pass the one that counts. */
const BY_SCOPE = ['lib/data/decisions.ts', 'lib/data/lostParts.ts', 'lib/data/projects.ts', 'lib/home/load.ts', 'lib/question/nextUnanswered.ts', 'lib/question/panel.ts', 'lib/shell/project.ts'];
/** They are handed the answer that counts. */
const HANDED = ['lib/question/switchedOff.ts', 'lib/question/unansweredMustHaves.ts'];
/** Open items, seals, the preview of a seal and the status of a document: the contradiction is tested there, for items under every content and for a seal by its format. */
const BY_FORMAT = ['lib/data/documentStatus.ts', 'lib/data/items.ts', 'lib/data/reviews.ts', 'lib/seal/manifest.ts'];

/** Every file that reads the condition itself or compares an answer with "no". Each was read: it decides by the answer that counts, decides nothing about a question, or is of the content. */
const READ = [
  'app/(authenticated)/orgs/[slug]/projects/[id]/stages/[stage]/questions/[questionId]/page.tsx',
  'lib/content/loader.ts', 'lib/content/signoffs.ts', 'lib/content/typedFindings.ts', 'lib/content/validate.ts',
  'lib/data/areaFindings.ts', 'lib/data/decisions.ts', 'lib/data/findings.ts', 'lib/data/formPreview.ts', 'lib/data/itemWrites.ts', 'lib/data/oldFindings.ts', 'lib/data/projects.ts', 'lib/data/reviews.ts',
  // The "no" there is the reply to another question of the request.
  'lib/decision/parse.ts',
  'lib/documents/resolve.ts', 'lib/documents/stageView.ts', 'lib/documents/workingReport.ts', 'lib/findings/closure.ts', 'lib/home/load.ts', 'lib/integrity/sealCheck.mjs',
  'lib/project/applicability.ts', 'lib/project/personalDataMismatch.ts', 'lib/project/routes.ts',
  'lib/question/nextUnanswered.ts', 'lib/question/panel.ts', 'lib/question/scopeThatCounts.ts', 'lib/question/stageList.ts', 'lib/question/stagePage.ts', 'lib/question/switchedOff.ts', 'lib/seal/manifest.ts',
].sort();

describe('the personal data answer is read by one rule', () => {
  it('no other file asks questionApplies', () => {
    expect(naming(/\bquestionApplies\(/).sort()).toEqual([...BY_SCOPE, ...HANDED, ...BY_FORMAT, 'lib/content/loader.ts'].sort());
  });
  it('no other file reads the question that a question depends on, or compares anything with "no"', () => {
    expect(naming(/\.condition\b|[{,]\s*condition\s*[,}:]|(===|!==) *'no'|'no' *(===|!==)/).sort()).toEqual(READ);
  });
  it.each(BY_SCOPE)('%s passes the answer that counts', (f) => { expect(code(f)).toMatch(/\bscopeThatCounts\(/); });
  it.each(BY_FORMAT)('%s tests the contradiction', (f) => { expect(code(f)).toMatch(/usesPersonalData !== true|processesPersonalData (===|!==) true|contradicted/); });
  it('the readers of the older findings do so too', () => { expect(code('lib/data/oldFindings.ts')).toMatch(/processesPersonalData: true/); });
});
