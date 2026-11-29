// node __tests__/fixtures/content/derive-0.0.3.mjs && npx tsx __tests__/fixtures/content/sign-risk-mapping.ts
//
// Writes 0.0.3-fixture (the findings release: content 5.3.0's rules) from the committed 0.0.2-fixture, and leaves 0.0.1 and 0.0.2 alone.
// generate.mjs cannot make this one: the committed 0.0.2 carries edits it no longer reproduces (per-question answer labels and prompts),
// and those are what a finding line shows, so 0.0.3 keeps them. A second run leaves `git status` clean.
//
// What differs from 0.0.2:
//   - `meta.version`.
//   - The wording of Q-PP-01, Q-PP-12 and Q-IP-05 is 0.0.1's again: 0.0.2 rewords three stems for FR-CNT-07, and the content check holds a
//     version to the 4.0.0 stems when no proposal is read, so 0.0.3 must keep them.
//   - On every non-gate question: `primaryArea` (the first area, by id, of the question's own stage that it maps to), `tier` (alternating
//     by position in the stage, starting with must-have), `gapSentence` (15 words on the first question of each stage, shorter elsewhere).
//   - `noControlCovers: true` on Q-PP-02 alone.
//   - Q-PP-07, Q-PP-08 and Q-PP-15 map only to a post-processing area, so each gains one pre-processing area in `gaps`, the nearest by
//     meaning: PP-01 Techno-solutionist Bias for Q-PP-07 (environmental cost), PP-05 Sampling & Generalization Bias for Q-PP-08 (data
//     sources and collection methods), PP-02 Data Scarcity & Availability Bias for Q-PP-15 (a datasheet's account of what data exists).
//   - projectConfig.json gains the G7 table and `controlSuggestionsApproved: true`.
//   - signoffs.json holds one `risk-mapping` record, written by sign-risk-mapping.ts (it needs the repo's own hash functions). This script
//     keeps the file if it exists.
// The unit test `content-finding-fields.test.ts` recomputes the record and fails when it is stale, so re-run the signing after any change here.

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const read = (version, file) => JSON.parse(readFileSync(join(here, version, file), 'utf8'));
const write = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

const FROM = '0.0.2-fixture';
const TO = '0.0.3-fixture';
const OWN_STAGE_AREA_ADDED = { 'Q-PP-07': 'PP-01', 'Q-PP-08': 'PP-05', 'Q-PP-15': 'PP-02' };
const NO_CONTROL_COVERS = 'Q-PP-02';
const FIFTEEN_WORDS = 'The team has not yet written down what it checks, who checks it and when.';
const G7_TABLE = {
  concept: ['pre-processing'],
  development: ['pre-processing', 'in-processing'],
  testing: ['pre-processing', 'in-processing', 'post-processing'],
  deployed: ['pre-processing', 'in-processing', 'post-processing'],
  retired: ['pre-processing', 'in-processing', 'post-processing'],
};

const bank = read(FROM, 'questionBank.json');
const original = new Map(Object.values(read('0.0.1-fixture', 'questionBank.json').stages).flatMap((s) => s.modules).flatMap((m) => m.questions).map((q) => [q.id, q]));
const areas = read(FROM, 'assessmentAreas.json');
const areaStage = new Map(areas.areas.map((a) => [a.id, a.stage]));
const areasOfQuestion = (q) => [...new Set([...(q.gaps ?? []), ...Object.values(q.optionGapMap ?? {}).flatMap((es) => es.map((e) => (typeof e === 'string' ? e : e.area)))])];

bank.meta.version = TO;
for (const [stage, { modules }] of Object.entries(bank.stages)) {
  let n = 0;
  for (const m of modules) {
    m.questions = m.questions.map((q) => {
      const first = original.get(q.id);
      if (first === undefined) throw new Error(`derive-0.0.3: ${q.id} is in ${FROM} but not in 0.0.1-fixture`);
      let out = { ...q };
      if (q.text !== first.text) out = { ...out, text: first.text, expectedPractice: first.expectedPractice };
      if (OWN_STAGE_AREA_ADDED[q.id] !== undefined) out.gaps = [...q.gaps, OWN_STAGE_AREA_ADDED[q.id]];
      if (q.type === 'gate') return out;
      const own = areasOfQuestion(out).filter((a) => areaStage.get(a) === stage).sort();
      if (own.length === 0) throw new Error(`derive-0.0.3: ${q.id} maps to no area of ${stage}`);
      const fields = {
        primaryArea: own[0],
        tier: n % 2 === 0 ? 'must-have' : 'good-practice',
        gapSentence: n === 0 ? FIFTEEN_WORDS : `Fixture gap for ${q.id}: the team has not recorded this practice.`,
        ...(q.id === NO_CONTROL_COVERS && { noControlCovers: true }),
      };
      n += 1;
      // The fields sit right after the mapping keys, so a diff against 0.0.2 shows them beside it.
      const entries = Object.entries(out);
      const at = entries.findLastIndex(([k]) => k === 'gaps' || k === 'optionGapMap') + 1;
      return Object.fromEntries([...entries.slice(0, at), ...Object.entries(fields), ...entries.slice(at)]);
    });
  }
}

const dir = join(here, TO);
mkdirSync(dir, { recursive: true });
write(join(dir, 'questionBank.json'), bank);
write(join(dir, 'assessmentAreas.json'), { ...areas, meta: { ...areas.meta, version: TO } });
write(join(dir, 'projectConfig.json'), { ...read(FROM, 'projectConfig.json'), stageApplicability: G7_TABLE, controlSuggestionsApproved: true });
for (const file of ['reasonCodes.json', 'documentHelp.json']) copyFileSync(join(here, FROM, file), join(dir, file));
if (!existsSync(join(dir, 'signoffs.json'))) write(join(dir, 'signoffs.json'), { records: [] });
