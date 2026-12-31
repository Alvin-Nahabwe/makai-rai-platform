// node __tests__/fixtures/content/derive-parts.mjs && npx tsx __tests__/fixtures/content/sign-parts.ts
//
// Writes the six versions whose questions have answer parts, from the committed 0.0.3-fixture, which stays the version without any.
// A second run leaves `git status` clean.
//
//   0.0.4-fixture  an examination, a safeguard: every text part held back, each with the sentence a document prints in its place.
//   0.0.5-fixture  a question of each kind; Q-IP-04 with three parts; Q-PP-16 with five and a fourth result; Q-PP-18 with the
//                  groups; twelve examinations in pre-processing.
//   0.0.6-fixture  what a later version may change: Q-IP-04 also asks for the basis and has one result more, its concern is worded
//                  otherwise under the same code; Q-PO-02 no longer asks for its text; Q-IP-25 is new.
//   0.0.7-fixture  the code of Q-IP-04's concern is another one; Q-IP-08, which a document prints, is gone.
//   0.0.8-fixture  raises items by type: every question has its kind, its due point and its sentences; three questions have a rule
//                  behind them that a body can waive, Q-PP-13 with the fifth answer, and Q-PO-22 one that nobody can.
//   0.0.9-fixture  what a later version may change of that: Q-PO-03 is a record now, Q-PP-14 has no rule behind it, Q-PP-20 is in
//                  another risk area, and an examination (Q-IP-14), a safeguard (Q-PO-17) and a rule (Q-PO-22) are general.
//
// Each has document field maps of its own, made from the frozen ones of `data/fieldmaps/`: 0.0.4 the same, 0.0.5 and later with a field
// that prints one part (MC-20), a typed field of their own (MC-90), another label on a typed field (MC-12), one typed field fewer (MC-08)
// and two fields in the other order (MC-18, MC-19). Their hashes go into the index files.
//
// `content-parts-fixtures.test.ts` checks each of these lines and recomputes every sign-off.

import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const FROM = '0.0.3-fixture';
const read = (file) => JSON.parse(readFileSync(join(here, FROM, file), 'utf8'));
const write = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

const BASIS = { id: 'basis', type: 'choice', label: 'What does this answer rest on?', readingLabel: 'What this answer rests on', choices: [
  { code: 'statement', label: 'Our own statement', sentence: 'The team\'s own statement.' },
  { code: 'record', label: 'A record someone else can check', sentence: 'A record that someone else can check.', help: 'Add it, or a link to it, under Evidence below.' },
  { code: 'independent', label: 'A check by someone who did not do the work', sentence: 'A check by someone who did not do the work.' }] };
const NONE = { code: 'none', label: 'No difference that concerns us', sentence: 'The team saw no difference that concerns it.', meaning: 'none' };
const FIXED = { code: 'fixed', label: 'A difference, now fixed', sentence: 'The team saw a difference and reports that it is fixed.', meaning: 'fixed' };
const CONCERN = { code: 'concern', label: 'A difference that concerns us', sentence: 'The team saw a difference that concerns it.', meaning: 'concern' };
const TOO_LITTLE = { code: 'too_little', label: 'Too little information to say', sentence: 'The team had too little information to say.', meaning: 'too_little' };
const result = (...choices) => ({ id: 'result', type: 'choice', label: 'What did the comparison show?', readingLabel: 'What the comparison showed', choices });
const MISSING = { id: 'missing', type: 'text', label: 'What was missing for a firm answer?', hint: 'For example, too few people in one group.', readingLabel: 'What was missing', showsAfter: { part: 'result', meaning: 'too_little' } };
const THRESHOLD = { id: 'threshold', type: 'text', label: 'What size of difference would have concerned you?', hint: 'Give a figure where you have one.', readingLabel: 'What would have concerned the team' };
const BEFORE = { id: 'before', type: 'choice', label: 'Did you decide that before you saw the results?', readingLabel: 'Set before the results were seen', choices: [
  { code: 'yes', label: 'Yes', sentence: 'The team set this before it saw the results.' }, { code: 'no', label: 'No', sentence: 'The team set this after it saw the results.' }] };
const GROUPS = { id: 'groups', type: 'text', label: 'Which groups did you compare?', hint: 'Do not name people.', readingLabel: 'Groups compared' };
const IN_PLACE = { id: 'in_place', type: 'text', label: 'What is in place, and which role runs it?', hint: 'Do not name people.', readingLabel: 'What is in place' };
const HELD = {
  missing: 'This version does not ask what was missing.',
  threshold: 'This version does not ask what would have concerned the team.',
  groups: 'This version does not ask which groups were compared.',
  in_place: 'This version does not ask what is in place or who runs it.',
};
const held = (...parts) => ({ heldParts: parts.map((part) => ({ part, sentence: HELD[part] })) });

const examination = (answerParts, ...heldParts) => ({ kind: 'examination', source: 'Fixture source of an examination.', answerParts, ...held(...heldParts) });
const safeguard = (answerParts, ...heldParts) => ({ kind: 'safeguard', source: 'Fixture source of a safeguard.', answerParts, ...(heldParts.length > 0 && held(...heldParts)) });
const only = (kind) => ({ kind, source: `Fixture source of a ${kind}.`, answerParts: [BASIS] });

/** The other eleven of the twelve pre-processing examinations; Q-PP-16 is the twelfth. */
const EXAMINATIONS = ['Q-PP-07', 'Q-PP-09', 'Q-PP-10', 'Q-PP-11', 'Q-PP-12', 'Q-PP-17', 'Q-PP-18', 'Q-PP-19', 'Q-PP-20', 'Q-PP-22', 'Q-PP-23'];
const PARTS_4 = {
  'Q-IP-04': examination([result(NONE, CONCERN, TOO_LITTLE)], 'missing', 'threshold', 'groups'),
  'Q-PO-01': safeguard([BASIS], 'in_place'),
};
const PARTS_5 = {
  ...Object.fromEntries(EXAMINATIONS.map((id) => [id, examination([result(NONE, CONCERN, TOO_LITTLE), MISSING, BASIS], 'threshold', 'groups')])),
  'Q-PP-16': examination([result(NONE, FIXED, CONCERN, TOO_LITTLE), MISSING, THRESHOLD, BEFORE, BASIS], 'groups'),
  'Q-PP-18': examination([result(NONE, CONCERN, TOO_LITTLE), MISSING, GROUPS, BASIS], 'threshold'),
  'Q-IP-04': examination([result(NONE, CONCERN, TOO_LITTLE), MISSING, THRESHOLD], 'groups'),
  'Q-PO-01': safeguard([IN_PLACE, BASIS]),
  'Q-PO-02': safeguard([IN_PLACE, BASIS]),
  'Q-PP-21': only('record'),
  'Q-PP-13': only('duty'),
};
const REWORDED = { ...CONCERN, label: 'A gap that worries us', sentence: 'The team saw a gap that worries it.' };
const PARTS_6 = {
  ...PARTS_5,
  'Q-IP-04': examination([result(NONE, FIXED, REWORDED, TOO_LITTLE), MISSING, THRESHOLD, BASIS], 'groups'),
  'Q-PO-02': safeguard([BASIS], 'in_place'),
};
const PARTS_7 = {
  ...PARTS_6,
  'Q-IP-04': examination([result(NONE, FIXED, { ...REWORDED, code: 'gap' }, TOO_LITTLE), MISSING, THRESHOLD, BASIS], 'groups'),
};
/** The kind of each question in 0.0.8, but for those with parts. A question that no list names is `general`. */
const NO_RESULT = ['Q-PP-01'];
const EXAMINED = ['Q-PP-04', 'Q-PP-05', 'Q-IP-02', 'Q-IP-03', 'Q-IP-06', 'Q-IP-07', 'Q-IP-11', 'Q-IP-13', 'Q-IP-14', 'Q-IP-15', 'Q-IP-16', 'Q-IP-17', 'Q-IP-18', 'Q-IP-19', 'Q-IP-22', 'Q-IP-24', 'Q-PO-12', 'Q-PO-21', 'Q-PO-24'];
const SAFEGUARDS = ['Q-IP-21', 'Q-PO-03', 'Q-PO-05', 'Q-PO-08', 'Q-PO-09', 'Q-PO-11', 'Q-PO-13', 'Q-PO-14', 'Q-PO-16', 'Q-PO-17', 'Q-PO-18'];
const RECORDS = ['Q-PP-02', 'Q-PP-03', 'Q-PP-08', 'Q-IP-01', 'Q-IP-10', 'Q-IP-12', 'Q-IP-20', 'Q-PO-10'];
const kindOnly = (kind) => ({ kind, source: `Fixture source of a ${kind}.` });
const each = (ids, own) => Object.fromEntries(ids.map((id) => [id, own]));
const DUE = { 'pre-processing': 'before_data', 'in-processing': 'before_use', 'post-processing': 'in_use' };
// Due before the stage it stands in: a rule's approval has to be settled before data is collected.
const DUE_OF = { 'Q-PO-22': 'before_data' };
const ITEM = {
  unknown: (id) => `Not known yet: the outcome of ${id}.`, concern: (id) => `The check of ${id} found a problem.`, not_in_place: (id) => `Not in place: what ${id} asks for.`,
  required: (id) => `Not settled yet: what ${id} asks for.`, general: (id) => `Open: what ${id} asks for.`,
};
const typesOf = (q) => {
  if (q.ruleBehind !== undefined) return ['required'];
  if (q.kind === 'examination') return q.answerParts?.some((p) => p.id === 'result') ? ['unknown', 'concern'] : ['unknown'];
  return { safeguard: ['not_in_place'], record: [] }[q.kind] ?? ['general'];
};
/** What a version that raises items by type says of a question: its due point and a sentence for each type. */
function typed(q, stage, needUse) {
  if (q.type === 'gate') return q;
  const types = typesOf(q);
  return { ...q, ...(needUse.includes(q.id) && { needsUse: true }), ...(types.some((t) => t !== 'concern' && t !== 'general') && { due: DUE_OF[q.id] ?? DUE[stage] }), ...(types.length > 0 && { findingSentences: Object.fromEntries(types.map((t) => [t, ITEM[t](q.id)])) }) };
}
/** The questions that need somebody who uses the system: the eight of the real content, and in 0.0.9 one more. */
const NEED_USE = ['Q-PO-01', 'Q-PO-06', 'Q-PO-07', 'Q-PO-09', 'Q-PO-16', 'Q-PO-17', 'Q-PO-21', 'Q-PO-24'];
const PARTS_8 = {
  ...each(NO_RESULT, kindOnly('examination')),
  ...each(EXAMINED, examination([result(NONE, CONCERN, TOO_LITTLE), MISSING], 'threshold', 'groups')),
  ...each(SAFEGUARDS, kindOnly('safeguard')), ...each(RECORDS, kindOnly('record')),
  ...PARTS_7,
  'Q-PP-18': examination([result(NONE, CONCERN, TOO_LITTLE), MISSING, { ...GROUPS, besideForm: 'targetPopulation' }, BASIS], 'threshold'),
  // Where findings have types a result's code is its meaning (`checkTypedFindings`).
  'Q-IP-04': { ...PARTS_6['Q-IP-04'], controlsForProblem: ['C-15'] },
  'Q-PP-13': { ...only('duty'), ruleBehind: 'exception', waived: { label: 'No, a body waived it', prompt: 'Say for which data the body waived it.' } },
  'Q-PP-14': { ...safeguard([IN_PLACE, BASIS]), ruleBehind: 'exception' },
  'Q-PP-21': { ...safeguard([IN_PLACE, BASIS]), ruleBehind: 'exception' },
  'Q-PO-22': { ...kindOnly('duty'), ruleBehind: 'no_exception' },
};
const PARTS_9 = { ...PARTS_8, 'Q-PO-03': kindOnly('record'), 'Q-PP-14': safeguard([IN_PLACE, BASIS]), ...each(['Q-IP-14', 'Q-PO-17', 'Q-PO-22'], {}) };
const NEW_QUESTION = { after: 'Q-IP-24', id: 'Q-IP-25', text: 'Have you tested the model on data from a site that gave no training data?' };
const VERSIONS = [
  { version: '0.0.4-fixture', parts: PARTS_4 },
  { version: '0.0.5-fixture', parts: PARTS_5 },
  { version: '0.0.6-fixture', parts: PARTS_6, added: NEW_QUESTION },
  { version: '0.0.7-fixture', parts: PARTS_7, added: NEW_QUESTION, gone: 'Q-IP-08' },
  { version: '0.0.8-fixture', parts: PARTS_8, added: NEW_QUESTION, gone: 'Q-IP-08', byType: true },
  { version: '0.0.9-fixture', parts: PARTS_9, added: NEW_QUESTION, gone: 'Q-IP-08', byType: true, needUse: [...NEED_USE, 'Q-PO-02'], moved: 'Q-PP-20' },
];

const MAPS = join(here, '..', '..', '..', 'data', 'fieldmaps');
const TYPES = ['data_card', 'model_card', 'mitigation_plan'];
const LATER = new Set(['0.0.5-fixture', '0.0.6-fixture', '0.0.7-fixture', '0.0.8-fixture', '0.0.9-fixture']);
/** The mitigation plan of a version whose questions stand on the list one by one: what each field shows of the stage. */
const PLAN = [
  ['Scope', 'MP-01', 'Stage and review', { kind: 'meta', item: 'review' }, 'facts'],
  ['Scope', 'MP-02', 'In numbers', 'numbers', { kind: 'mitigations', stage: 'review', filter: 'counts' }],
  ['What is open', 'MP-03', 'Open findings and their mitigations', 'open'],
  ['What is open', 'MP-14', 'Questions that should be answered by now', 'due'],
  ['What the team decided', 'MP-06', 'Accepted risks', 'accepted'],
  ['What the team decided', 'MP-12', 'Exceptions and waivers', 'exceptions'],
  ['What the team decided', 'MP-16', 'Checks that the team decided not to make', 'not_examining'],
  ['What the team decided', 'MP-13', 'What cannot be found out any more', 'limits'],
  ['What the team decided', 'MP-15', 'To confirm', 'to_confirm'],
  ['Not due yet, closed or not applicable', 'MP-11', 'Answered, but not due yet', 'later'],
  ['Not due yet, closed or not applicable', 'MP-05', 'Closed findings', 'closed'],
  ['Not due yet, closed or not applicable', 'MP-07', 'Other questions of this stage with no answer', 'unanswered'],
  ['Not due yet, closed or not applicable', 'MP-08', 'Questions recorded as not applicable, and why', 'not_applicable'],
  ['Notes and stage seal', 'MP-09', 'Team note to the reader', { kind: 'typed' }],
  ['Notes and stage seal', 'MP-10', 'Sealed by, seal number and date', { kind: 'meta', item: 'seals' }],
];
const planFields = () => PLAN.map(([section, fieldId, label, ...sources]) => ({ fieldId, label, section, sources: sources.map((s) => (typeof s === 'string' ? { kind: 'stage', stage: 'review', show: s } : s)), typedAddition: false }));
const BY_TYPE = new Set(['0.0.8-fixture', '0.0.9-fixture']);
const OPEN_SECTION = 'What is open, and what the team decided';
/** The cards of such a version: the lists of findings by risk area go, and one field says what is open in the whole stage. */
function cardByType(type, map) {
  const own = type === 'data_card' ? 'pre-processing' : 'in-processing';
  const show = (what) => ({ kind: 'stage', stage: own, show: what });
  const field = (id) => map.fields.find((f) => f.fieldId === id);
  const added = type === 'data_card'
    ? [['DC-36', 'What is open in the pre-processing stage, and what the team decided', 'card'], ['DC-37', 'Risks accepted on findings of the pre-processing stage', 'accepted']]
    : [['MC-34', 'What is open about how this model was built and tested, and what the team decided', 'card']];
  if (type === 'data_card') field('DC-23').sources = field('DC-23').sources.filter((s) => s.kind !== 'findings');
  else {
    field('MC-23').sources = [{ kind: 'results', questionIds: ['Q-IP-04', 'Q-IP-06', 'Q-IP-15'], preface: 'What the team reported from its fairness evaluations, one question at a time.' }];
    field('MC-25').sources = [show('accepted')];
  }
  const end = map.fields.findIndex((f) => f.section === 'Stage record and seal');
  map.fields.splice(end, 0, ...added.map(([fieldId, label, what]) => ({ fieldId, label, section: OPEN_SECTION, sources: [show(what)], typedAddition: false })));
  return map;
}
function mapOf(type, version, gone) {
  const map = JSON.parse(readFileSync(join(MAPS, `${type}.json`), 'utf8'));
  if (gone !== undefined) for (const f of map.fields) f.sources = f.sources.filter((s) => s.questionId !== gone);
  if (type === 'mitigation_plan' && BY_TYPE.has(version)) return { ...map, fields: planFields() };
  if (type !== 'model_card' || !LATER.has(version)) return BY_TYPE.has(version) ? cardByType(type, map) : map;
  const at = (id) => map.fields.findIndex((f) => f.fieldId === id);
  map.fields[at('MC-12')].label = 'Name of the training dataset';
  map.fields[at('MC-20')].sources.push({ kind: 'record_part', questionId: 'Q-IP-04', part: 'threshold' });
  const [overall, groups] = [at('MC-18'), at('MC-19')];
  [map.fields[overall], map.fields[groups]] = [map.fields[groups], map.fields[overall]];
  const licence = at('MC-08');
  map.fields.splice(licence, 1, { fieldId: 'MC-90', label: 'Where the model can be used', section: map.fields[licence].section, sources: [{ kind: 'typed' }], typedAddition: false });
  return BY_TYPE.has(version) ? cardByType(type, map) : map;
}
const hashes = {};
/** `hashFieldMaps` of lib/content/fieldMapHash.ts, which this plain module cannot import; the loader refuses a map whose hash differs. */
const sha256 = (s) => createHash('sha256').update(s).digest('hex');

for (const { version, parts, added, gone, byType, moved, needUse = NEED_USE } of VERSIONS) {
  const bank = read('questionBank.json');
  const left = new Set(Object.keys(parts));
  for (const m of Object.values(bank.stages).flatMap((s) => s.modules)) {
    m.questions = m.questions.filter((q) => q.id !== gone).flatMap((q) => {
      const own = left.delete(q.id) ? { ...q, ...parts[q.id] } : q;
      if (q.id === moved) own.primaryArea = q.gaps.find((g) => g !== q.primaryArea);
      return q.id === added?.after ? [own, { ...JSON.parse(JSON.stringify(q).replaceAll(q.id, added.id)), text: added.text }] : [own];
    });
  }
  if (byType) for (const [stage, s] of Object.entries(bank.stages)) for (const m of s.modules) m.questions = m.questions.map((q) => typed(q, stage, needUse));
  if (left.size > 0) throw new Error(`derive-parts: ${version} has no ${[...left].join(', ')}`);
  bank.meta = { ...bank.meta, version, totalQuestions: Object.values(bank.stages).flatMap((s) => s.modules).flatMap((m) => m.questions).length };
  const areas = read('assessmentAreas.json');
  const dir = join(here, version);
  mkdirSync(dir, { recursive: true });
  write(join(dir, 'questionBank.json'), bank);
  write(join(dir, 'assessmentAreas.json'), { ...areas, meta: { ...areas.meta, version } });
  for (const file of ['projectConfig.json', 'reasonCodes.json', 'documentHelp.json']) copyFileSync(join(here, FROM, file), join(dir, file));
  mkdirSync(join(dir, 'fieldmaps'), { recursive: true });
  for (const type of TYPES) write(join(dir, 'fieldmaps', `${type}.json`), mapOf(type, version, gone));
  hashes[version] = sha256(TYPES.map((t) => `fieldmaps/${t}.json:${sha256(readFileSync(join(dir, 'fieldmaps', `${t}.json`)))}`).join('\n'));
}
for (const file of ['', 'running-0.0.5', 'running-0.0.8'].map((dir) => join(here, dir, 'index.json'))) {
  const index = JSON.parse(readFileSync(file, 'utf8'));
  write(file, { running: index.running, versions: index.versions, fieldMaps: Object.fromEntries(index.versions.filter((v) => hashes[v] !== undefined).map((v) => [v, hashes[v]])) });
}
