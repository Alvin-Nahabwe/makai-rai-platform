import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canonicalManifestBytes, fingerprintHex, saltedDigestHex } from '@/lib/integrity/canonical.mjs';
import {
  FORMAT_V2, FORMAT_V3, checkSealRows, formatHasItems, manifestFromRows, manifestIds, planFromManifest, trustedManifest, type ManifestPlan, type SealSourceRows, type TombstoneRow,
} from '@/lib/integrity/sealCheck.mjs';
import type { SealManifestV3 } from '@/types/seal';

/**
 * The open items in the third seal format: what a seal holds of them, that the states in it come from its own rows, and that every value
 * they rest on is noticed when it changes. Rows in `row_to_json` form, from a `/1` vector's shapes; no database and no content.
 */

type Row = Record<string, unknown>;
type Rows = { -readonly [K in keyof SealSourceRows]: Row[] };
const v1 = JSON.parse(readFileSync('docs/formats/seal-1-vectors/04-reopened-finding.json', 'utf8')) as { rows: Record<string, Row[]> };
const SEAL = 'sl-9';
const SALT = Buffer.from('sixteen-byte-sal');
const salt = `\\x${SALT.toString('hex')}`;
const ORG = v1.rows.seals[0].orgId;
const PROJECT = v1.rows.stage_reviews[0].projectId;
const STAGE = v1.rows.stage_reviews[0].stage;
const day = (d: number, h = 8) => `2026-10-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00+00:00`;
const iso = (d: number, h = 8) => new Date(day(d, h)).toISOString();

const answer = (questionId: string, versionNumber: number, status: string, d: number, extra: Row = {}): Row => ({
  ...v1.rows.decision_versions[0], id: `${questionId}/${versionNumber}`, projectId: PROJECT, stage: STAGE, questionId, versionNumber, baseVersionNumber: versionNumber === 1 ? null : versionNumber - 1,
  status, scopeAnswer: null, optionsInPlace: [], reasonCode: null, contentVersionId: 'fv_fixture_0_0_1', receivedAt: day(d), partCodes: null, partTexts: null, partTextsSalt: salt, answerCode: null, ...extra,
});
const finding = (id: string, extra: Row = {}): Row => ({
  ...v1.rows.findings[0], id, projectId: PROJECT, stage: STAGE, source: 'item', questionId: null, decisionVersionId: null, riskArea: 'PP-01', title: null, titleSalt: salt, description: null, descriptionSalt: salt,
  type: 'unknown', reportedBy: null, reportedBySalt: salt, reportedHow: null, reportedHowSalt: salt, reportedOn: null, ...extra,
});
const item = (id: string, areaFindingId: string, questionId: string, raisedBy: number, d: number, extra: Row = {}): Row => ({
  id, orgId: ORG, projectId: PROJECT, stage: STAGE, areaFindingId, questionId, decisionVersionId: `${questionId}/${raisedBy}`, linkedAt: day(d),
  type: 'unknown', kind: 'examination', ruleBehind: null, due: 'before_data', number: 1, ...extra,
});
const decision = (id: string, extra: Row): Row => ({
  id, orgId: ORG, projectId: PROJECT, stage: STAGE, questionId: null, itemId: null, findingId: null, number: 1, kind: 'accepted', code: null, endsDecisionId: null, answerVersionId: null, stageFact: 1,
  bearer: null, covers: null, goOn: null, decidedByUserId: 'u-owner', decidedByRole: null, deciderRole: 'owner', decidedOn: '2026-10-06', lastDay: null, endsAt: null, lookAgainOn: null,
  texts: '{"reason":"Small."}', textsSalt: salt, evidenceId: null, enteredById: 'u-owner', enteredByRole: 'owner', findingSeq: null, receivedAt: day(6), ...extra,
});
const fact = (name: string, number: number, value: string | null, d: number): Row => ({ id: `${name}/${number}`, orgId: ORG, projectId: PROJECT, fact: name, number, value, byId: 'u-owner', at: day(d) });

const EVIDENCE: Row = { ...Object.fromEntries(Object.keys({ id: 1, kind: 1, sha256: 1, filename: 1, filenameSalt: 1, url: 1, urlSalt: 1, label: 1, labelSalt: 1 }).map((k) => [k, null])), id: 'ev-1', orgId: ORG, kind: 'link', url: 'x', urlSalt: salt, uploadedAt: day(1) };

/**
 * A stage with one of everything: an examination that found a problem which was accepted until 31 October, an exception on a rule-bound
 * question that a personal data answer governs, a safeguard that waits for the first use, an older area finding of which one question moved
 * on, one older finding of a single question that moved, and a finding raised by hand that is accepted.
 */
const base = (): Rows => ({
  seals: v1.rows.seals.map((s) => ({ ...s, id: SEAL, sealedAt: day(20) })), stage_reviews: v1.rows.stage_reviews, framework_versions: v1.rows.framework_versions,
  decision_evidence: [], evidence: [EVIDENCE], mitigation_evidence: [], accepted_risks: [],
  decision_versions: [
    answer('Q-1', 1, 'not_yet', 1), answer('Q-1', 2, 'done', 2, { partCodes: { result: 'concern' }, partTexts: '{"threshold":"One in ten."}' }), answer('Q-1', 3, 'partly', 3, { partCodes: { result: 'concern' } }),
    answer('Q-2', 1, 'not_yet', 2, { answerCode: 'waived' }),
    answer('Q-3', 1, 'partly', 2),
    answer('Q-4', 1, 'partly', 1), answer('Q-5', 1, 'partly', 1), answer('Q-5', 2, 'partly', 9), answer('Q-6', 1, 'not_yet', 1), answer('Q-6', 2, 'not_yet', 9),
    answer('G', 1, null as never, 1, { scopeAnswer: 'yes' }),
  ],
  findings: [
    finding('f-unknown'), finding('f-concern', { type: 'concern', questionId: 'Q-1' }), finding('f-required', { type: 'required', riskArea: 'PP-06' }), finding('f-not', { type: 'not_in_place' }), finding('f-general', { type: 'general' }),
    finding('f-area', { source: 'area', type: null }), finding('f-one', { source: 'shortfall', type: null, riskArea: null, questionId: 'Q-6', decisionVersionId: 'Q-6/1' }),
    finding('f-hand', { source: 'team', type: null, riskArea: null, title: 'A complaint', reportedBy: 'A clinic lead', reportedHow: 'By phone', reportedOn: '2026-10-04' }),
  ],
  finding_lines: [
    item('i-1', 'f-unknown', 'Q-1', 1, 1), item('i-2', 'f-concern', 'Q-1', 2, 2, { type: 'concern', due: null }),
    item('i-3', 'f-required', 'Q-2', 1, 2, { type: 'required', kind: 'rule', ruleBehind: 'exception' }),
    item('i-4', 'f-not', 'Q-3', 1, 2, { type: 'not_in_place', kind: 'safeguard', due: 'in_use' }),
    item('i-5', 'f-general', 'Q-5', 2, 9, { type: 'general', kind: 'general', due: null }), item('i-6', 'f-general', 'Q-6', 2, 9, { type: 'general', kind: 'general', due: null }),
    item('l-4', 'f-area', 'Q-4', 1, 1, { type: null, kind: null, due: null, number: null }), item('l-5', 'f-area', 'Q-5', 1, 1, { type: null, kind: null, due: null, number: null }),
  ],
  finding_events: [], mitigation_versions: [{
    ...v1.rows.mitigation_versions[0], id: 'm-1/1', findingId: 'f-area', mitigationId: 'm-1', versionNumber: 1, findingSeq: 1, status: 'planned', receivedAt: day(4), heldBy: 'The ministry', heldBySalt: salt, askedOn: '2026-10-04',
  }, ...[1, 2].map((n) => ({
    ...v1.rows.mitigation_versions[0], id: `m-2/${n}`, findingId: 'f-general', mitigationId: 'm-2', versionNumber: n, findingSeq: n, status: 'done', receivedAt: day(9 + n), heldBy: null, heldBySalt: salt, askedOn: null,
  }))],
  // The first version was confirmed; the one after it was not.
  action_confirmations: [{ id: 'c-1', orgId: ORG, versionId: 'm-2/1', evidenceId: 'ev-1', confirmedById: 'u-admin', confirmedByRole: 'admin', receivedAt: day(10, 12) }],
  item_decisions: [
    decision('d-1', { itemId: 'i-2', questionId: 'Q-1', answerVersionId: 'Q-1/3', bearer: 'other_people', lastDay: '2026-10-31', endsAt: '2026-10-31T21:00:00+00:00' }),
    decision('d-2', { itemId: 'i-3', questionId: 'Q-2', answerVersionId: 'Q-2/1', kind: 'exception', covers: 'all', evidenceId: 'ev-1' }),
    decision('d-3', { findingId: 'f-hand', findingSeq: 1, bearer: 'project', lastDay: '2026-10-31', endsAt: '2026-10-31T21:00:00+00:00' }),
    decision('d-4', { questionId: 'Q-3', answerVersionId: 'Q-3/1', kind: 'cannot_establish', lookAgainOn: '2026-12-01', decidedOn: null }),
  ],
  project_facts: [fact('development_stage', 1, 'concept', 1), fact('development_stage', 2, 'development', 5), fact('data_collection_started', 1, 'false', 1), fact('data_collection_started', 2, 'true', 4), fact('uses_personal_data', 1, 'true', 1)],
});
const change = (rows: Rows, table: keyof Rows, id: string, over: Row): Rows => ({ ...rows, [table]: rows[table].map((r) => (r.id === id ? { ...r, ...over } : r)) });
const without = (rows: Rows, table: keyof Rows, id: string): Rows => ({ ...rows, [table]: rows[table].filter((r) => r.id !== id) });

const current = { 'Q-1': 'Q-1/3', 'Q-2': 'Q-2/1', 'Q-3': 'Q-3/1', 'Q-4': 'Q-4/1', 'Q-5': 'Q-5/2', 'Q-6': 'Q-6/2', G: 'G/1' } as const;
const KIND: Record<string, string> = { 'Q-1': 'examination', 'Q-2': 'rule', 'Q-3': 'safeguard', 'Q-5': 'general', 'Q-6': 'general' };
const HISTORY = ['Q-1/1', 'Q-1/2', 'Q-1/3', 'Q-2/1', 'Q-3/1', 'Q-5/2', 'Q-6/2'];
const plan = (): ManifestPlan => ({
  sealId: SEAL, format: FORMAT_V3,
  questions: Object.entries(current).map(([question, version]) => ({ question, derivedFrom: null, version })).sort((a, b) => (a.question < b.question ? -1 : 1)),
  lines: [{ id: 'l-4', current: 'Q-4/1', gate: null }, { id: 'l-5', current: 'Q-5/2', gate: null }],
  items: ['i-1', 'i-2', 'i-3', 'i-4', 'i-5', 'i-6'].map((id) => ({ id, gate: id === 'i-3' ? 'G/1' : null })),
  answers: HISTORY.map((id) => ({ id, kind: KIND[id.split('/')[0]] as never })),
  ids: {
    decisionVersions: ['G/1', 'Q-1/3', 'Q-2/1', 'Q-3/1', 'Q-4/1', 'Q-5/1', 'Q-5/2', 'Q-6/2'], evidence: ['ev-1'],
    findings: ['f-area', 'f-concern', 'f-general', 'f-hand', 'f-not', 'f-one', 'f-required', 'f-unknown'], findingEvents: [], mitigationVersions: ['m-1/1', 'm-2/2'], acceptedRisks: [], confirmations: ['c-1'],
    items: ['i-1', 'i-2', 'i-3', 'i-4', 'i-5', 'i-6'], history: [...HISTORY, 'Q-6/1'].sort(), itemDecisions: ['d-1', 'd-2', 'd-3', 'd-4'],
    facts: ['data_collection_started/2', 'development_stage/1', 'development_stage/2', 'uses_personal_data/1'],
  },
});
const build = (rows: Rows, p = plan(), t: TombstoneRow[] = []) => manifestFromRows(rows, p, t) as SealManifestV3;
const sealed = (m: SealManifestV3) => { const bytes = canonicalManifestBytes(m); return { sealId: SEAL, manifestBytes: bytes, fingerprint: fingerprintHex(bytes) }; };
const verdict = (rows: Rows, m = build(base()), tombstones: TombstoneRow[] = []) => checkSealRows({ ...sealed(m), rows, tombstones });
const states = (m: SealManifestV3) => Object.fromEntries(m.items.map((i) => [i.id, i.state.state]));
const findingStates = (m: SealManifestV3) => Object.fromEntries(m.findings.map((f) => [f.id, f.state]));

describe('what a seal holds of the open items', () => {
  it('each item with its state, worked out from the rows that the seal names', () => {
    const m = build(base());
    expect(states(m)).toEqual({ 'i-1': 'settled', 'i-2': 'accepted', 'i-3': 'exception', 'i-4': 'later', 'i-5': 'open', 'i-6': 'open' });
    expect(m.items.find((i) => i.id === 'i-2')).toEqual({
      id: 'i-2', finding: 'f-concern', question: 'Q-1', type: 'concern', kind: 'examination', ruleBehind: null, due: null, number: 1, answer: { id: 'Q-1/2', number: 2 }, at: iso(2), gate: null,
      state: { state: 'accepted', by: { decision: 'd-1' }, after: null, beside: null },
    });
    expect(m.items.find((i) => i.id === 'i-3')!.gate).toEqual({ id: 'G/1', scopeAnswer: 'yes' });
    expect(m.items.find((i) => i.id === 'i-1')!.state).toEqual({ state: 'settled', by: { answer: 2 }, after: null, beside: null });
  });
  it('the state of each finding: by its items, by an acceptance that ends, and by where its questions went', () => {
    const m = build(base());
    expect(findingStates(m)).toEqual({ 'f-unknown': 'settled', 'f-concern': 'accepted', 'f-required': 'exception', 'f-not': 'later', 'f-general': 'open', 'f-area': 'open', 'f-one': 'moved', 'f-hand': 'accepted' });
    expect(m.findings.find((f) => f.id === 'f-area')!.moved).toEqual([{ question: 'Q-5', finding: 'f-general', at: iso(9) }]);
    expect(m.findings.find((f) => f.id === 'f-one')).toMatchObject({ raisingNumber: 1, moved: [{ question: 'Q-6', finding: 'f-general', at: iso(9) }] });
    expect(m.lines.map((l) => [l.id, l.status])).toEqual([['l-4', 'short'], ['l-5', 'moved']]);
  });
  it('a "No" to personal data switches an older question off, unless the project\'s form says that personal data is used', () => {
    const p = plan();
    const line = (used: string) => build(
      change(change(base(), 'decision_versions', 'G/1', { scopeAnswer: 'no' }), 'project_facts', 'uses_personal_data/1', { value: used }),
      { ...p, lines: [{ id: 'l-4', current: 'Q-4/1', gate: 'G/1' }, p.lines![1]!] },
    ).lines.find((l) => l.id === 'l-4')!.status;
    expect([line('true'), line('false')]).toEqual(['short', 'in_place']);
  });
  it('the answers with the kind of their question, the decisions, the facts, and no typed text', () => {
    const m = build(base());
    expect(m.answers.find((a) => a.id === 'Q-1/3')).toEqual({ id: 'Q-1/3', question: 'Q-1', number: 3, at: iso(3), status: 'partly', code: null, result: 'concern', parts: { codes: { result: 'concern' }, texts: null }, kind: 'examination', content: m.content });
    expect(m.answers.map((a) => a.id)).toEqual(HISTORY);
    expect(m.decisions.find((d) => d.question === 'Q-2')).toMatchObject({ code: 'waived' });
    expect(m.itemDecisions.find((d) => d.id === 'd-1')).toEqual({
      id: 'd-1', item: 'i-2', finding: null, question: 'Q-1', number: 1, findingSeq: null, kind: 'accepted', code: null, ends: null, answer: { id: 'Q-1/3', number: 3 }, stageFact: 1, bearer: 'other_people', covers: null, goOn: null,
      decidedBy: { userId: 'u-owner', outsideRole: null }, deciderRole: 'owner', decidedOn: '2026-10-06', lastDay: '2026-10-31', endsAt: '2026-10-31T21:00:00.000Z', lookAgainOn: null,
      texts: { d: saltedDigestHex(SALT, 'texts', '{"reason":"Small."}') }, evidence: [], enteredBy: 'u-owner', enteredByRole: 'owner', at: iso(6),
    });
    expect(m.itemDecisions.find((d) => d.id === 'd-2')!.evidence.map((e) => e.id)).toEqual(['ev-1']);
    expect(m.facts.map((f) => [f.id, f.value])).toEqual([['data_collection_started/2', 'true'], ['development_stage/1', 'concept'], ['development_stage/2', 'development'], ['uses_personal_data/1', 'true']]);
    expect(m.findings.find((f) => f.id === 'f-hand')).toMatchObject({ reportedBy: { d: saltedDigestHex(SALT, 'reportedBy', 'A clinic lead') }, reportedHow: { d: expect.any(String) }, reportedOn: '2026-10-04' });
    expect(m.findings.find((f) => f.id === 'f-area')!.mitigations[0]).toMatchObject({ at: iso(4), heldBy: { d: saltedDigestHex(SALT, 'heldBy', 'The ministry') }, askedOn: '2026-10-04' });
    expect(Buffer.from(canonicalManifestBytes(m)).toString('utf8')).not.toMatch(/Small|clinic|phone|ministry/);
  });
  it('names its rows, checks against them, and rows in any order give the same bytes', () => {
    const m = build(base());
    expect(manifestIds(m)).toEqual(plan().ids);
    expect(planFromManifest(m)).toEqual(plan());
    expect(verdict(base())).toEqual({ kind: 'valid', erasedFields: 0, erasedFiles: 0, erasedOn: null, clockWarnings: [] });
    const turned = Object.fromEntries(Object.entries(base()).map(([t, rows]) => [t, [...rows].reverse()])) as Rows;
    expect(sealed(build(turned)).fingerprint).toBe(sealed(m).fingerprint);
  });
  it('the time of the state is the seal\'s own: an acceptance that has ended by then does not count', () => {
    const later = change(base(), 'seals', SEAL, { sealedAt: '2026-11-02T08:00:00+00:00' });
    const m = build(later);
    expect([states(m)['i-2'], findingStates(m)['f-hand']]).toEqual(['open', 'open']);
    expect(m.items.find((i) => i.id === 'i-2')!.state.after).toEqual({ decision: 'd-1', how: 'last_day' });
  });
  it('a personal data answer of "No" settles the item, unless the project\'s form says otherwise', () => {
    const no = change(base(), 'decision_versions', 'G/1', { scopeAnswer: 'no' });
    expect(states(build(no))['i-3']).toBe('exception');
    expect(build(change(no, 'project_facts', 'uses_personal_data/1', { value: null })).items.find((i) => i.id === 'i-3')!.state).toEqual({ state: 'settled', by: { scope: true }, after: null, beside: null });
  });
});

describe('what the project\'s facts and the order of things do to a state', () => {
  /** A seal of 2 November, when the last day of the acceptances has passed. */
  const late = (facts: Row[]): SealManifestV3 => {
    const r = change(base(), 'seals', SEAL, { sealedAt: '2026-11-02T08:00:00+00:00' });
    const p = plan();
    return build({ ...r, project_facts: [...r.project_facts, ...facts] }, { ...p, ids: { ...p.ids, facts: [...p.ids.facts!, ...facts.map((f) => f.id as string)].sort() } });
  };
  it('time stands still from the day the project was archived, and goes on when it is taken back', () => {
    expect(states(late([]))['i-2']).toBe('open');
    expect(states(late([fact('archived', 1, 'true', 15)]))['i-2']).toBe('accepted');
    expect(states(late([fact('archived', 1, 'true', 15), fact('archived', 2, 'false', 16)]))['i-2']).toBe('open');
    expect(findingStates(late([fact('archived', 1, 'false', 14), fact('archived', 2, 'true', 15)]))['f-hand']).toBe('accepted');
  });
  it('an ordinary "Not yet" after a waiver ends the exception', () => {
    const r = base();
    const p = plan();
    const m = build({ ...r, decision_versions: [...r.decision_versions, answer('Q-2', 2, 'not_yet', 8)] }, {
      ...p, questions: p.questions.map((q) => (q.question === 'Q-2' ? { ...q, version: 'Q-2/2' } : q)), answers: [...p.answers!, { id: 'Q-2/2', kind: 'rule' as never }],
      ids: { ...p.ids, decisionVersions: p.ids.decisionVersions.map((x) => (x === 'Q-2/1' ? 'Q-2/2' : x)), history: [...p.ids.history!, 'Q-2/2'].sort() },
    });
    expect(m.items.find((i) => i.id === 'i-3')!.state).toMatchObject({ state: 'open', after: { decision: 'd-2', how: 'answer', number: 2 } });
  });
  it('an older finding that was opened again after a question had moved stays open, by its latest reopening', () => {
    const r = change(base(), 'decision_versions', 'Q-4/1', { status: 'done' });
    const p = plan();
    const reopened = (...days: number[]) => {
      const finding_events = days.map((d, n) => ({ ...v1.rows.finding_events[0], id: `e-${n}`, findingId: 'f-area', kind: 'reopened', findingSeq: n + 2, at: day(d) }));
      return findingStates(build({ ...r, finding_events }, { ...p, ids: { ...p.ids, findingEvents: finding_events.map((e) => e.id) } }))['f-area'];
    };
    expect([reopened(), reopened(5), reopened(10), reopened(5, 10)]).toEqual(['moved', 'moved', 'open', 'open']);
  });
  it('the questions that moved stand in one order, whatever the order of the rows', () => {
    const r = base();
    const p = plan();
    const second = item('i-7', 'f-general', 'Q-4', 1, 9, { type: 'general', kind: 'general', due: null });
    const two = (rows: Row[]) => build({ ...r, finding_lines: rows }, {
      ...p, items: [...p.items!, { id: 'i-7', gate: null }], answers: [...p.answers!, { id: 'Q-4/1', kind: 'general' as never }],
      ids: { ...p.ids, items: [...p.ids.items!, 'i-7'].sort(), history: [...p.ids.history!, 'Q-4/1'].sort() },
    });
    const [there, back] = [two([...r.finding_lines, second]), two([...r.finding_lines, second].reverse())];
    expect(there.findings.find((f) => f.id === 'f-area')!.moved.map((x) => x.question).sort()).toEqual(['Q-4', 'Q-5']);
    expect(sealed(back).fingerprint).toBe(sealed(there).fingerprint);
  });
});

/** Each value that a state rests on, changed in the database after the seal: the check names where. */
describe('a value that changed after the seal', () => {
  it.each<[string, keyof Rows, string, Row, string]>([
    ['the type of an item', 'finding_lines', 'i-4', { type: 'general' }, 'findings[f-not].state'],
    ['its due point', 'finding_lines', 'i-4', { due: 'before_data' }, 'items[i-4].due'],
    ['its kind', 'finding_lines', 'i-4', { kind: 'record' }, 'findings[f-not].state'],
    ['its number', 'finding_lines', 'i-4', { number: 2 }, 'findings[f-not].state'],
    ['the day it was put on the list', 'finding_lines', 'i-4', { linkedAt: day(3) }, 'items[i-4].at'],
    ['the answer that raised it', 'finding_lines', 'i-2', { decisionVersionId: 'Q-1/3' }, 'items[i-2].answer'],
    ['the rule behind it', 'finding_lines', 'i-3', { ruleBehind: 'no_exception' }, 'items[i-3].ruleBehind'],
    ['the status of an earlier answer', 'decision_versions', 'Q-1/2', { status: 'partly' }, 'answers[Q-1/2].status'],
    ['its result', 'decision_versions', 'Q-1/2', { partCodes: { result: 'none' } }, 'answers[Q-1/2].result'],
    ['what else an earlier answer chose', 'decision_versions', 'Q-1/2', { partCodes: { result: 'concern', basis: 'record' } }, 'answers[Q-1/2].parts.codes'],
    ['what it said', 'decision_versions', 'Q-1/2', { partTexts: '{"threshold":"One in two."}' }, 'answers[Q-1/2].parts.texts'],
    ['its day', 'decision_versions', 'Q-1/2', { receivedAt: day(4) }, 'answers[Q-1/2].at'],
    ['a waiver', 'decision_versions', 'Q-2/1', { answerCode: null }, 'answers[Q-2/1].code'],
    ['the last day of an acceptance', 'item_decisions', 'd-1', { endsAt: '2026-11-30T21:00:00+00:00' }, 'itemDecisions[d-1].endsAt'],
    ['who bears it', 'item_decisions', 'd-1', { bearer: 'project' }, 'itemDecisions[d-1].bearer'],
    ['what an exception covers', 'item_decisions', 'd-2', { covers: 'part' }, 'itemDecisions[d-2].covers'],
    ['the answer that the person saw', 'item_decisions', 'd-1', { answerVersionId: 'Q-1/2' }, 'itemDecisions[d-1].answer.id'],
    ['the stage a decision was made under', 'item_decisions', 'd-1', { stageFact: 2 }, 'itemDecisions[d-1].stageFact'],
    ['the reason', 'item_decisions', 'd-1', { texts: '{"reason":"Large."}' }, 'itemDecisions[d-1].texts'],
    ['who decided', 'item_decisions', 'd-1', { decidedByUserId: 'u-admin' }, 'itemDecisions[d-1].decidedBy.userId'],
    ['the linked record', 'item_decisions', 'd-2', { evidenceId: null }, 'itemDecisions[d-2].evidence[ev-1]'],
    ['a stage of the project', 'project_facts', 'development_stage/2', { value: 'deployed' }, 'facts[development_stage/2].value'],
    ['when it was stated', 'project_facts', 'development_stage/2', { at: day(6) }, 'facts[development_stage/2].at'],
    ['who stated it', 'project_facts', 'development_stage/2', { byId: null }, 'facts[development_stage/2].by'],
    ['the day a finding was raised', 'findings', 'f-not', { raisedAt: day(2) }, 'findings[f-not].at'],
    ['why an action was closed', 'mitigation_versions', 'm-2/2', { closureDecisionVersionId: 'Q-5/2' }, 'findings[f-general].mitigations[m-2].closureDecision'],
    ['the number of the review', 'stage_reviews', v1.rows.stage_reviews[0].id as string, { numberInStage: 9 }, 'seal.reviewNumber'],
    ['the type of a finding', 'findings', 'f-not', { type: 'general' }, 'findings[f-not].type'],
    ['who reported it', 'findings', 'f-hand', { reportedBy: 'A nurse' }, 'findings[f-hand].reportedBy'],
    ['the day of the report', 'findings', 'f-hand', { reportedOn: '2026-10-05' }, 'findings[f-hand].reportedOn'],
    ['who holds an action', 'mitigation_versions', 'm-1/1', { heldBy: null }, 'findings[f-area].mitigations[m-1].heldBy'],
    ['the day it was asked of them', 'mitigation_versions', 'm-1/1', { askedOn: null }, 'findings[f-area].mitigations[m-1].askedOn'],
    ['the day of an action', 'mitigation_versions', 'm-1/1', { receivedAt: day(5) }, 'findings[f-area].mitigations[m-1].at'],
    ['who confirmed an action', 'action_confirmations', 'c-1', { confirmedById: 'u-rev' }, 'findings[f-general].mitigations[m-2].confirmations[c-1].by'],
    ['in which role', 'action_confirmations', 'c-1', { confirmedByRole: 'owner' }, 'findings[f-general].mitigations[m-2].confirmations[c-1].byRole'],
    ['when', 'action_confirmations', 'c-1', { receivedAt: day(11) }, 'findings[f-general].mitigations[m-2].confirmations[c-1].at'],
    ['which version was confirmed', 'action_confirmations', 'c-1', { versionId: 'm-2/2' }, 'findings[f-general].mitigations[m-2].confirmations[c-1].version.id'],
    ['the record that was looked at', 'action_confirmations', 'c-1', { evidenceId: null }, 'findings[f-general].mitigations[m-2].confirmations[c-1].evidence[ev-1]'],
    ['the number of the version that was confirmed', 'mitigation_versions', 'm-2/1', { versionNumber: 3 }, 'findings[f-general].mitigations[m-2].confirmations[c-1].version.number'],
  ])('%s', (_what, table, id, over, at) => {
    const got = verdict(change(base(), table, id, over)) as { kind: string; firstDifference: string };
    expect(got.kind).toBe('mismatch');
    // The check names one place. The walk goes by name, so a state that rests on the value may come before the value itself.
    expect(differences(change(base(), table, id, over))).toContain(at);
  });
  it.each<[string, keyof Rows, string]>([
    ['an item', 'finding_lines', 'i-4'], ['an answer', 'decision_versions', 'Q-1/2'], ['a decision', 'item_decisions', 'd-1'], ['a fact', 'project_facts', 'development_stage/1'],
    ['the first answer of an older finding', 'decision_versions', 'Q-6/1'], ['a confirmation', 'action_confirmations', 'c-1'], ['the version that was confirmed', 'mitigation_versions', 'm-2/1'],
  ])('%s that is gone breaks the seal, and the builder refuses to seal without it', (_what, table, id) => {
    expect(verdict(without(base(), table, id)).kind).toBe('mismatch');
    expect(() => build(without(base(), table, id))).toThrow(TypeError);
  });
});

/** The place that the check names, and every place where a manifest built from `rows` differs from the seal of `base()`, where one can be built. */
function differences(rows: Rows): string[] {
  const stored = build(base());
  const v = verdict(rows);
  const out: string[] = v.kind === 'mismatch' ? [v.firstDifference as string] : [];
  const again = (() => { try { return build(rows); } catch { return null; } })();
  const compare = (a: unknown, b: unknown, path: string, name: string): void => {
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    const key = ({ items: 'id', answers: 'id', itemDecisions: 'id', facts: 'id', findings: 'id', mitigations: 'mitigationId', confirmations: 'id', evidence: 'id', lines: 'id', decisions: 'question', moved: 'question' } as Record<string, string>)[name];
    if (key !== undefined && Array.isArray(a)) {
      for (const x of a as Row[]) compare(x, (b as Row[] | undefined)?.find((y) => y[key] === x[key]), `${path}[${String(x[key])}]`, '');
      return;
    }
    const obj = (x: unknown): x is Row => typeof x === 'object' && x !== null && !Array.isArray(x) && !('d' in x && Object.keys(x).length === 1);
    out.push(path);
    if (obj(a) && obj(b)) for (const k of Object.keys(a)) compare(a[k], b[k], path === '' ? k : `${path}.${k}`, k);
  };
  if (again !== null) compare(stored, again, '', '');
  return out;
}

/** What the database's own checks keep out, and only damage puts there: it never reaches the rule, and never reads as a valid state. */
describe('a stored value that no correct row holds', () => {
  it.each<[string, keyof Rows, string, Row]>([
    ['a stage that is none', 'project_facts', 'development_stage/2', { value: 'piloted' }],
    ['a yes or no that is neither', 'project_facts', 'data_collection_started/2', { value: 'maybe' }],
    ['a due point that is none', 'finding_lines', 'i-4', { due: 'before_training' }],
    ['a type that is none', 'finding_lines', 'i-4', { type: 'shortfall' }],
    ['a status that is none', 'decision_versions', 'Q-1/2', { status: 'maybe' }],
    ['a code of an answer that is none', 'decision_versions', 'Q-1/2', { answerCode: 'later' }],
    ['a result that is no text', 'decision_versions', 'Q-1/2', { partCodes: { result: 1 } }],
    ['a kind of decision that is none', 'item_decisions', 'd-1', { kind: 'forgiven' }],
    ['a bearer that is none', 'item_decisions', 'd-1', { bearer: 'nobody' }],
    ['a last moment that is no time', 'item_decisions', 'd-1', { endsAt: 'infinity' }],
    ['a decision about an answer that the seal does not name', 'item_decisions', 'd-1', { answerVersionId: 'Q-9/1' }],
    ['a decision about an item that the seal does not name', 'item_decisions', 'd-1', { itemId: 'i-9' }],
    ['a decision that links a record that the seal does not name', 'item_decisions', 'd-1', { evidenceId: 'ev-9' }],
    ['a decision about an answer from before the question had an item', 'item_decisions', 'd-1', { questionId: 'Q-5', itemId: 'i-5', answerVersionId: 'Q-5/1' }],
    ['a decision on an item that names no answer', 'item_decisions', 'd-1', { answerVersionId: null }],
    ['a decision about an answer to another question', 'item_decisions', 'd-1', { answerVersionId: 'Q-3/1' }],
    ['an end of a decision that the seal does not name', 'item_decisions', 'd-1', { kind: 'ended', code: 'by_hand', endsDecisionId: 'd-9' }],
    ['a time of an answer that is no time', 'decision_versions', 'Q-1/2', { receivedAt: '-infinity' }],
    ['the number of an item left out', 'finding_lines', 'i-4', { number: null }],
    ['a confirmation of a version that is not there', 'action_confirmations', 'c-1', { versionId: 'm-9/1' }],
    ['a confirmation of a version of another finding, which the seal does not hold', 'mitigation_versions', 'm-2/1', { mitigationId: 'm-9' }],
    ['a confirmation that links a record that the seal does not name', 'action_confirmations', 'c-1', { evidenceId: 'ev-9' }],
    ['a confirmation that names nobody', 'action_confirmations', 'c-1', { confirmedById: null }],
    ['a time of a confirmation that is no time', 'action_confirmations', 'c-1', { receivedAt: 'infinity' }],
  ])('%s: the check says that the seal does not match, and the builder refuses to seal it', (_what, table, id, over) => {
    const bad = change(base(), table, id, over);
    expect(verdict(bad)).toMatchObject({ kind: 'mismatch' });
    expect(() => build(bad)).toThrow(TypeError);
  });
  it.each<[string, (r: Rows) => Rows, (p: ManifestPlan) => ManifestPlan]>([
    ['an answer', (r) => without(r, 'decision_versions', 'Q-1/2'), (p) => ({ ...p, answers: p.answers!.filter((a) => a.id !== 'Q-1/2') })],
    ['a stage of the project', (r) => without(r, 'project_facts', 'development_stage/1'), (p) => p],
    ['an earlier statement on use', (r) => ({ ...r, project_facts: [...r.project_facts, fact('use_of_system', 2, 'yes', 5)] }), (p) => ({ ...p, ids: { ...p.ids, facts: [...p.ids.facts!, 'use_of_system/2'] } })],
    ['the first item of its kind', (r) => change(r, 'finding_lines', 'i-4', { number: 2 }), (p) => p],
    ['the first decision on an item', (r) => change(r, 'item_decisions', 'd-1', { number: 2 }), (p) => p],
  ])('%s that was missing before the seal was taken: a gap in the numbers is refused', (_what, damage, narrow) => {
    const p = narrow(plan());
    const drop = (ids: readonly string[] | undefined, rows: Row[]) => ids!.filter((id) => rows.some((r) => r.id === id));
    const rows = damage(base());
    const ids = { ...p.ids, history: drop(p.ids.history, rows.decision_versions), facts: drop(p.ids.facts, rows.project_facts), decisionVersions: drop(p.ids.decisionVersions, rows.decision_versions) };
    const noFirst = _what === 'an answer' ? { ...rows, finding_lines: rows.finding_lines.filter((r) => r.id !== 'i-2'), findings: rows.findings.filter((r) => r.id !== 'f-concern'), item_decisions: rows.item_decisions.filter((r) => r.id !== 'd-1') } : rows;
    const q = _what === 'an answer' ? { ...p, items: p.items!.filter((i) => i.id !== 'i-2'), ids: { ...ids, items: ids.items!.filter((i) => i !== 'i-2'), findings: ids.findings.filter((f) => f !== 'f-concern'), itemDecisions: ids.itemDecisions!.filter((d) => d !== 'd-1') } } : { ...p, ids };
    expect(() => build(noFirst, q)).toThrow(/gap/);
  });
});

describe('what the check says beside "valid"', () => {
  const valid = (rows: Rows, m?: SealManifestV3) => { const r = verdict(rows, m); return r.kind === 'valid' ? r.clockWarnings : r; };
  const plus = (table: keyof Rows, row: Row): Rows => { const r = base(); return { ...r, [table]: [...r[table], row] }; };
  const event = (findingSeq: number, at: string): Row => ({ id: 'e-9', orgId: ORG, findingId: 'f-hand', kind: 'withdrawn', eventCode: null, reason: null, reasonSalt: salt, byId: 'u-owner', at, findingSeq });
  const risk = (at: string): Row => ({ ...v1.rows.accepted_risks[0], id: 'ar-9', findingId: 'f-area', findingSeq: 2, receivedAt: at });
  it.each<[string, (at: string) => Rows, string]>([
    ['a later version of an action', (at) => plus('mitigation_versions', { ...base().mitigation_versions[2], id: 'm-2/3', versionNumber: 3, findingSeq: 3, status: 'planned', receivedAt: at }), 'mitigations[m-2/3]'],
    ['a new action', (at) => plus('mitigation_versions', { ...base().mitigation_versions[0], id: 'm-9/1', mitigationId: 'm-9', findingSeq: 2, receivedAt: at }), 'mitigations[m-9/1]'],
    ['an event of a finding', (at) => plus('finding_events', event(2, at)), 'events[e-9]'],
    ['an older acceptance', (at) => plus('accepted_risks', risk(at)), 'acceptedRisks[ar-9]'],
    ['a whole finding', (at) => plus('findings', finding('f-late', { source: 'area', type: null, raisedAt: at })), 'findings[f-late]'],
  ])('%s that came in before the seal and is not named', (_what, rows, at) => {
    expect(valid(rows(day(19)))).toEqual([at]);
    expect(valid(rows(day(21)))).toEqual([]);
  });
  it('a record linked to a sealed answer, or to a sealed action, that the seal does not name', () => {
    const late: Row = { ...EVIDENCE, id: 'ev-9' };
    const linked = (table: 'decision_evidence' | 'mitigation_evidence', versionId: string): Rows => ({ ...plus('evidence', late), [table]: [{ orgId: ORG, versionId, evidenceId: 'ev-9' }] });
    expect(valid(linked('decision_evidence', 'Q-1/3'))).toEqual(['decisions[Q-1].evidence[ev-9]']);
    expect(valid(linked('mitigation_evidence', 'm-2/2'))).toEqual(['findings[f-general].mitigations[m-2].evidence[ev-9]']);
    expect(valid(linked('mitigation_evidence', 'm-2/1'))).toEqual([]);   // of a version that the seal does not show
    const one = { ...linked('decision_evidence', 'Q-1/3'), decision_evidence: [{ orgId: ORG, versionId: 'Q-1/3', evidenceId: 'ev-1' }] };
    const two = { ...one, decision_evidence: [...one.decision_evidence, { orgId: ORG, versionId: 'Q-1/3', evidenceId: 'ev-9' }] };
    expect(valid(two, build(one))).toEqual(['decisions[Q-1].evidence[ev-9]']);   // beside one that it names
  });
  it('the day a record was attached is in the seal, because a document lists the records in that order', () => {
    const rows = { ...base(), decision_evidence: [{ orgId: ORG, versionId: 'Q-1/3', evidenceId: 'ev-1' }] };
    const m = build(rows);
    expect(m.decisions.find((d) => d.question === 'Q-1')).toMatchObject({ evidence: [{ id: 'ev-1', at: iso(1) }] });
    expect(m.itemDecisions.find((d) => d.id === 'd-2')).toMatchObject({ evidence: [{ id: 'ev-1', at: iso(1) }] });
    expect(verdict(change(rows, 'evidence', 'ev-1', { uploadedAt: day(2) }), m)).toMatchObject({ kind: 'mismatch' });
  });
  it('an answer to a question without an open item: a later one received before the seal, and an earlier one that is gone', () => {
    const p = plan();
    // G answered twice, Q-7 switched off by G, Q-8 withdrawn, Q-9 never answered.
    const rows: Rows = { ...base(), decision_versions: [...base().decision_versions, answer('G', 2, null as never, 3, { scopeAnswer: 'yes' }), answer('Q-7', 1, 'done', 2), answer('Q-8', 1, 'done', 2), answer('Q-8', 2, 'withdrawn' as never, 3)] };
    const m = build(rows, {
      ...p, questions: [...p.questions.map((q) => (q.question === 'G' ? { ...q, version: 'G/2' } : q)), { question: 'Q-7', derivedFrom: 'G/2', version: null }, { question: 'Q-8', derivedFrom: null, version: 'Q-8/2' }, { question: 'Q-9', derivedFrom: null, version: null }],
      items: p.items!.map((i) => ({ ...i, gate: i.gate === null ? null : 'G/2' })), ids: { ...p.ids, decisionVersions: [...p.ids.decisionVersions.filter((id) => id !== 'G/1'), 'G/2', 'Q-8/2'].sort() },
    });
    expect(valid(rows, m)).toEqual([]);
    const late = (d: number) => valid({ ...rows, decision_versions: [...rows.decision_versions, ...['G', 'Q-8', 'Q-9'].map((q) => answer(q, 3, 'done', d))] }, m);
    expect([late(19), late(21)]).toEqual([['answers[G/3]', 'answers[Q-8/3]', 'answers[Q-9/3]'], []]);
    const gone = without(without(rows, 'decision_versions', 'G/1'), 'decision_versions', 'Q-8/1');
    const ofAnother = { ...answer('G', 1, null as never, 1), id: 'of-another', projectId: 'another' };
    expect(valid({ ...gone, decision_versions: [...gone.decision_versions, ofAnother] }, m)).toEqual(['decisions[G].number[1]', 'decisions[Q-8].number[1]']);
  });
  it('a number missing among what was done to a finding, or among the values of a fact', () => {
    const noFirst = without(base(), 'mitigation_versions', 'm-2/1');
    const p = plan();
    const without1 = { ...noFirst, action_confirmations: [] };
    expect(valid(without1, build(without1, { ...p, ids: { ...p.ids, confirmations: [] } }))).toEqual(['findings[f-general].findingSeq[1]']);
    const gone = without(base(), 'project_facts', 'data_collection_started/1');
    expect(valid(gone)).toEqual(['facts[data_collection_started].number[1]']);
    expect(valid({ ...gone, project_facts: [...gone.project_facts, { ...fact('data_collection_started', 1, 'false', 1), id: 'of-another', projectId: 'another' }] })).toEqual(['facts[data_collection_started].number[1]']);
  });
  it.each<[string, (seq: number) => Partial<Rows>, Partial<ManifestPlan['ids']>]>([
    ['an event', (seq) => ({ finding_events: [{ ...event(seq, day(12)), findingId: 'f-one' }] }), { findingEvents: ['e-9'] }],
    ['an acceptance', (seq) => ({ accepted_risks: [{ ...risk(day(12)), findingId: 'f-one', findingSeq: seq }] }), { acceptedRisks: ['ar-9'] }],
    ['a decision', (seq) => ({ item_decisions: [...base().item_decisions, decision('d-9', { findingId: 'f-one', findingSeq: seq, bearer: 'project' })] }), { itemDecisions: ['d-1', 'd-2', 'd-3', 'd-4', 'd-9'] }],
    ['an action', (seq) => ({ mitigation_versions: [...base().mitigation_versions, { ...base().mitigation_versions[0], id: 'm-9/1', mitigationId: 'm-9', findingId: 'f-one', findingSeq: seq }] }), { mitigationVersions: ['m-1/1', 'm-2/2', 'm-9/1'] }],
  ])('%s counts among what was done to a finding, as the last and as one before it', (_what, rows, ids) => {
    const p = plan();
    const as = (seq: number): SealManifestV3 => build({ ...base(), ...rows(seq) }, { ...p, ids: { ...p.ids, ...ids } });
    expect([valid({ ...base(), ...rows(1) }, as(1)), valid({ ...base(), ...rows(2) }, as(2))]).toEqual([[], ['findings[f-one].findingSeq[1]']]);
    // Present, it fills its own place below a later act.
    const next = { ...base(), ...rows(1), mitigation_versions: [...(rows(1).mitigation_versions ?? base().mitigation_versions), { ...base().mitigation_versions[0], id: 'm-8/1', mitigationId: 'm-8', findingId: 'f-one', findingSeq: 2 }] };
    expect(valid(next, build(next, { ...p, ids: { ...p.ids, ...ids, mitigationVersions: [...(ids.mitigationVersions ?? p.ids.mitigationVersions), 'm-8/1'].sort() } }))).toEqual([]);
  });
  it('the day of an older acceptance is in the seal', () => {
    // Accepted twice: the seal names the last one, and the one before it is no news.
    const rows: Rows = { ...base(), accepted_risks: [{ ...risk(day(11)), id: 'ar-8' }, { ...risk(day(12)), findingSeq: 3 }] };
    const p = plan();
    const m = build(rows, { ...p, ids: { ...p.ids, acceptedRisks: ['ar-9'] } });
    expect(m.findings.find((f) => f.id === 'f-area')!.acceptedRisk).toMatchObject({ id: 'ar-9', at: iso(12) });
    expect(valid(rows, m)).toEqual([]);
    const again = { ...rows, accepted_risks: [...rows.accepted_risks, { ...risk(day(19)), id: 'ar-10', findingSeq: 4 }] };
    expect(valid(again, m)).toEqual(['acceptedRisks[ar-10]']);
    expect(verdict(change(rows, 'accepted_risks', 'ar-9', { receivedAt: day(13) }), m)).toMatchObject({ kind: 'mismatch' });
  });
});

describe('rows that the seal does not name', () => {
  const extra = (at: string): Rows => {
    const r = base();
    return {
      ...r, decision_versions: [...r.decision_versions, answer('Q-1', 4, 'done', 4, { partCodes: { result: 'none' }, receivedAt: at })],
      finding_lines: [...r.finding_lines, item('i-9', 'f-not', 'Q-9', 1, 1, { linkedAt: at, type: 'not_in_place', kind: 'safeguard' })],
      item_decisions: [...r.item_decisions, decision('d-9', { itemId: 'i-2', questionId: 'Q-1', number: 2, answerVersionId: 'Q-1/3', receivedAt: at })],
      project_facts: [...r.project_facts, { ...fact('development_stage', 3, 'testing', 1), at }],
      action_confirmations: [...r.action_confirmations, { ...r.action_confirmations[0], id: 'c-9', versionId: 'm-2/2', receivedAt: at }],
    };
  };
  it('are normal when they came after it', () => {
    expect(verdict(extra(day(21)))).toMatchObject({ kind: 'valid', clockWarnings: [] });
  });
  it('are a warning, and no broken seal, when they were received before it', () => {
    expect(verdict(extra(day(19)))).toMatchObject({ kind: 'valid', clockWarnings: ['answers[Q-1/4]', 'confirmations[c-9]', 'facts[development_stage/3]', 'itemDecisions[d-9]', 'items[i-9]'] });
  });
  it('are a warning when their time cannot be read, and none when it is the seal\'s own moment', () => {
    expect(verdict(extra(null as never)).kind === 'valid' ? (verdict(extra(null as never)) as { clockWarnings: string[] }).clockWarnings : verdict(extra(null as never)))
      .toEqual(['answers[Q-1/4]', 'confirmations[c-9]', 'facts[development_stage/3]', 'itemDecisions[d-9]', 'items[i-9]']);
    expect(verdict(extra(day(20)))).toMatchObject({ kind: 'valid', clockWarnings: [] });
  });
  it('of another project or stage are no matter of this seal', () => {
    const r = extra(day(19));
    const away = { ...r, action_confirmations: r.action_confirmations.map((x) => (x.id === 'c-9' ? { ...x, versionId: 'of-another-project' } : x)), finding_lines: r.finding_lines.map((x) => (x.id === 'i-9' ? { ...x, projectId: 'another' } : x)), item_decisions: r.item_decisions.map((x) => (x.id === 'd-9' ? { ...x, projectId: 'another' } : x)),
      project_facts: r.project_facts.map((x) => (x.number === 3 ? { ...x, projectId: 'another' } : x)), decision_versions: r.decision_versions.map((x) => (x.id === 'Q-1/4' ? { ...x, projectId: 'another' } : x)) };
    expect(verdict(away)).toMatchObject({ kind: 'valid', clockWarnings: [] });
  });
});

describe('an erased text', () => {
  const T: Array<[string, keyof Rows, string, string, string]> = [
    ['item_decisions', 'item_decisions', 'd-1', 'texts', '{"reason":"Small."}'], ['findings', 'findings', 'f-hand', 'reportedBy', 'A clinic lead'],
    ['findings', 'findings', 'f-hand', 'reportedHow', 'By phone'], ['mitigation_versions', 'mitigation_versions', 'm-1/1', 'heldBy', 'The ministry'],
    ['decision_versions', 'decision_versions', 'Q-1/2', 'partTexts', '{"threshold":"One in ten."}'],
  ];
  it.each(T)('%s: after the seal it reads as erased and changes no state; before it, the seal holds its fingerprint', (target, table, id, field, text) => {
    const gone = change(base(), table, id, { [field]: null, [`${field}Salt`]: null });
    const t: TombstoneRow[] = [{ id: 't-1', targetTable: target, targetId: id, field, digest: saltedDigestHex(SALT, field, text), at: day(25) }];
    expect(verdict(gone, build(base()), t)).toMatchObject({ kind: 'valid', erasedFields: 1, erasedOn: '2026-10-25' });
    expect(verdict(gone)).toMatchObject({ kind: 'mismatch' });
    expect(sealed(build(gone, plan(), t)).fingerprint).toBe(sealed(build(base())).fingerprint);
  });
});

describe('the formats beside it', () => {
  it('only the third holds items, and a manifest that lacks them or holds them oddly is not of it', () => {
    expect(['makrai.seal/1', FORMAT_V2, FORMAT_V3].map((f) => formatHasItems(f as never))).toEqual([false, false, true]);
    const outcome = (alter: (m: Row) => void) => {
      const copy = structuredClone(build(base())) as unknown as Row; alter(copy);
      const bytes = canonicalManifestBytes(copy as never);
      return trustedManifest({ sealId: SEAL, manifestBytes: bytes, fingerprint: fingerprintHex(bytes) }).kind;
    };
    expect(outcome(() => {})).toBe('trusted');
    for (const k of ['items', 'answers', 'itemDecisions', 'facts']) {
      expect(outcome((m) => { delete m[k]; }), k).toBe('mismatch');
      expect(outcome((m) => { m[k] = [{ id: 'x' }]; }), `${k}: bare`).toBe(k === 'facts' ? 'trusted' : 'mismatch');
    }
    expect(outcome((m) => { (m.answers as Row[])[0]!.kind = 'guess'; })).toBe('mismatch');
    const action = (m: Row) => ((m.findings as Row[]).find((f) => f.id === 'f-general')!.mitigations as Row[])[0]!;
    expect(outcome((m) => { delete action(m).confirmations; })).toBe('mismatch');
    expect(outcome((m) => { action(m).confirmations = [{ id: 'c-1', evidence: [] }]; })).toBe('mismatch');
    expect(outcome((m) => { m.format = FORMAT_V2; })).toBe('mismatch');
  });
  it('a check of the second format reads none of the new tables and columns', () => {
    const r = base();
    const old = { ...r, finding_lines: r.finding_lines.filter((x) => x.type === null).map((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !['type', 'kind', 'due', 'ruleBehind', 'number'].includes(k)))),
      findings: r.findings.filter((f) => f.id === 'f-area').map((f) => Object.fromEntries(Object.entries(f).filter(([k]) => !/^(type|reported)/.test(k)))),
      mitigation_versions: r.mitigation_versions.map((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !/^(heldBy|askedOn)/.test(k)))),
      decision_versions: r.decision_versions.map((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !/^(answerCode|part)/.test(k)))) } as Row;
    delete old.item_decisions; delete old.project_facts; delete old.action_confirmations;
    const p = plan();
    const two: ManifestPlan = { sealId: SEAL, format: FORMAT_V2, questions: p.questions, lines: p.lines,
      ids: { decisionVersions: p.ids.decisionVersions.filter((x) => x !== 'x'), evidence: [], findings: ['f-area'], findingEvents: [], mitigationVersions: ['m-1/1'], acceptedRisks: [] } };
    const m = manifestFromRows(old as never, two);
    const bytes = canonicalManifestBytes(m);
    expect(checkSealRows({ sealId: SEAL, manifestBytes: bytes, fingerprint: fingerprintHex(bytes), rows: old as never, tombstones: [] })).toMatchObject({ kind: 'valid' });
    expect(Object.keys(m).sort()).toEqual(['content', 'decisions', 'findings', 'format', 'lines', 'organisation', 'project', 'seal']);
    // And one that has their lists is not of the second format.
    const kind = (x: unknown) => { const b = canonicalManifestBytes(x as never); return trustedManifest({ sealId: SEAL, manifestBytes: b, fingerprint: fingerprintHex(b) }).kind; };
    expect(kind(m)).toBe('trusted');
    for (const k of ['items', 'answers', 'itemDecisions', 'facts']) expect(kind({ ...m, [k]: [] }), k).toBe('mismatch');
  });
});
