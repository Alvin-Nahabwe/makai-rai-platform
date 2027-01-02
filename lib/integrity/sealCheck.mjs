/**
 * The seal check over rows (FR-REV-06, ADR-C3), shared by the application and
 * the restore-test script: from rows exactly as PostgreSQL's `row_to_json`
 * writes them in a session whose TimeZone is UTC, build the manifest (SRS 5.4)
 * of the rows a plan names, and check a stored seal by rebuilding its manifest
 * from the rows it names. Three formats: `makrai.seal/1`, which every seal made
 * before the findings release holds and which still verifies byte for byte;
 * `makrai.seal/2` (findings release design §6.8, ruling PR-3), `/1`'s manifest
 * plus `lines`: each area-finding line of the stage with its area finding,
 * question and raising decision version, the raising version named among the
 * decision versions so a line's status at seal time is derivable from named rows;
 * and `makrai.seal/3`, `/2`'s manifest plus the parts of each answer and the
 * open items of the stage, with every answer, decision and project fact that
 * their states rest on.
 *
 * It imports only `./canonical.mjs`, `../findings/state.mjs` and
 * `../findings/itemState.mjs`, which have no static import at all, so it runs under plain `node` in the restore-test image
 * with no TypeScript and no package (obligation A10).
 *
 * Every function here throws a TypeError, naming the table and column, on a row
 * that lacks a column it reads or holds a value of the wrong type: a missing
 * column is a schema or caller defect, and writing a default instead would
 * seal, or pass, a value the database never held. A value PostgreSQL can hold
 * once a constraint is dropped, or that the format cannot write, throws in the
 * builder and, in the check, reads as a mismatch at its path, since only
 * tampering puts it in a sealed row (threat A7): a text whose salt is gone; a
 * NULL in a NOT NULL column or in a text array; an instant or date text that
 * does not parse to a year from 1 to 9999 (`infinity`, BC, a five-digit year);
 * a declared date without a known precision; a second row with a named id.
 */
import { saltedDigestHex, fingerprintHex, canonicalManifestBytes } from './canonical.mjs';
import { deriveFindingState, deriveLineStatus, movedTo, questionsMoved } from '../findings/state.mjs';
import { acceptanceEnd, itemState, stateOfItems, typesOf } from '../findings/itemState.mjs';

export const SEAL_SOURCE_TABLES = Object.freeze(/** @type {const} */ ([
  'seals', 'stage_reviews', 'framework_versions', 'decision_versions', 'decision_evidence', 'evidence',
  'findings', 'finding_events', 'mitigation_versions', 'mitigation_evidence', 'accepted_risks', 'finding_lines',
  'item_decisions', 'project_facts', 'action_confirmations',
]));

/**
 * One query per source table and for `tombstones`, `$1` the organisation id.
 * `framework_versions` has no organisation column; its `$1::text` keeps the
 * parameter typed so the statement prepares (contract row). Both callers run
 * these after `SET LOCAL TIME ZONE 'UTC'` in the same transaction.
 */
export const SEAL_SOURCE_SQL = Object.freeze(Object.fromEntries(
  [...SEAL_SOURCE_TABLES, 'tombstones'].map((t) => [
    t,
    t === 'framework_versions'
      ? 'SELECT row_to_json(t) AS r FROM framework_versions t WHERE $1::text IS NOT NULL'
      : `SELECT row_to_json(t) AS r FROM ${t} t WHERE t."orgId" = $1`,
  ]),
));

export const FORMAT_V1 = 'makrai.seal/1';
export const FORMAT_V2 = 'makrai.seal/2';
/** `/2` plus the parts of each answer and the open items. `sealFormatFor` (lib/seal/manifest.ts) says when a seal takes it. */
export const FORMAT_V3 = 'makrai.seal/3';
const FORMATS = [FORMAT_V1, FORMAT_V2, FORMAT_V3];
/** Whether a manifest of this format carries the stage's lines. Ask this, never whether the format is one by name. */
export const formatHasLines = (format) => format === FORMAT_V2 || format === FORMAT_V3;
/** Whether a manifest of this format carries the parts of an answer. */
export const formatHasParts = (format) => format === FORMAT_V3;
/** Whether a manifest of this format carries the open items of the stage and what their states rest on. */
export const formatHasItems = (format) => format === FORMAT_V3;
/** The format a plan builds: the one it names, `/1` when it names none (the frozen `/1` vectors' plans name none). */
function formatOf(plan) {
  const f = plan.format === undefined ? FORMAT_V1 : plan.format;
  if (!FORMATS.includes(f)) throw new TypeError(`sealCheck: unknown manifest format ${JSON.stringify(f)}`);
  return f;
}

// ---------------------------------------------------------------------------
// Column readers.

function col(table, row, name) {
  if (row === null || typeof row !== 'object' || !Object.prototype.hasOwnProperty.call(row, name)) {
    throw new TypeError(`sealCheck: a row of ${table} has no column "${name}"`);
  }
  return row[name];
}

/** A text column that may be null. */
function textOrNull(table, row, name) {
  const v = col(table, row, name);
  if (v !== null && typeof v !== 'string') throw new TypeError(`sealCheck: ${table}.${name} is not text`);
  return v;
}

function int(table, row, name) {
  const v = col(table, row, name);
  if (!Number.isInteger(v)) throw new TypeError(`sealCheck: ${table}.${name} is not an integer`);
  return v;
}

const INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}(?::\d{2}(?::\d{2})?)?)$/;

/**
 * Milliseconds since the epoch of a `timestamptz` as `row_to_json` writes it
 * (`2026-11-02T09:00:00.12+00:00`, any offset), or undefined for a text the
 * format cannot write. Parsed here rather than by `Date`, whose reading of a
 * form outside ECMAScript's own is implementation-defined. Undefined: a text
 * that names no real instant (30 February, hour 25, an offset past 15:59),
 * `infinity`, a BC instant, a year past 9999, and a fraction finer than
 * milliseconds that is not zeros (the columns are `timestamptz(3)`).
 */
function parseInstantMs(v) {
  const m = INSTANT.exec(v);
  if (!m) return undefined;
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map(Number);
  const frac = m[7] ?? '';
  const zone = m[8];
  if (/[1-9]/.test(frac.slice(3)) || !realDay(y, mo, d) || h > 23 || mi > 59 || s > 59) return undefined;
  let offset = 0;
  if (zone !== 'Z') {
    const [oh, om, os] = [...zone.slice(1).split(':').map(Number), 0, 0];
    if (oh > 15 || om > 59 || os > 59) return undefined;
    offset = (zone[0] === '-' ? -1 : 1) * ((oh * 60 + om) * 60 + os) * 1000;
  }
  // setUTCFullYear, not Date.UTC, which reads years 0 to 99 as 1900 to 1999.
  const t = new Date(0);
  t.setUTCFullYear(y, mo - 1, d);
  t.setUTCHours(h, mi, s, Number(frac.slice(0, 3).padEnd(3, '0')));
  const ms = t.getTime() - offset;
  // The format writes four-digit years only (YYYY-MM-DDTHH:MM:SS.sssZ); an offset can move an instant past either end.
  const year = new Date(ms).getUTCFullYear();
  return year >= 1 && year <= 9999 ? ms : undefined;
}

/** A `date` as `row_to_json` writes it (`YYYY-MM-DD`), or undefined for `infinity`, a BC date or a year past 9999. */
function parseDate(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m && Number(m[1]) >= 1 && realDay(Number(m[1]), Number(m[2]), Number(m[3])) ? v : undefined;
}

/** The text of a time column, which `row_to_json` always writes as a string: anything else is a caller defect. */
function timeText(table, name, v) {
  if (typeof v !== 'string') throw new TypeError(`sealCheck: ${table}.${name} is not a timestamp`);
  return v;
}

function realDay(y, mo, d) {
  const t = new Date(0);
  t.setUTCFullYear(y, mo - 1, d);
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/** The values that the database's checks allow. Any other in a row is damage: it never reaches the rule of states. */
const CODES = Object.freeze({
  type: ['unknown', 'concern', 'not_in_place', 'required', 'general'],
  kind: ['examination', 'examination_without_result', 'safeguard', 'rule', 'record', 'general'],
  ruleBehind: ['exception', 'no_exception'],
  due: ['before_data', 'before_use', 'in_use'],
  status: ['done', 'partly', 'not_yet', 'not_applicable', 'withdrawn'],
  answerCode: ['waived'],
  decision: ['accepted', 'exception', 'not_examining', 'no_longer_applies', 'cannot_establish', 'ended'],
  decisionCode: ['worse', 'not_all', 'by_hand', 'not_done_any_more', 'recorded_by_mistake'],
  bearer: ['project', 'other_people'],
  covers: ['all', 'part', 'not_sure'],
  goOn: ['gap_stated', 'replace', 'retire'],
});
const YES_NO = ['true', 'false'];
const FACTS = Object.freeze({ development_stage: ['concept', 'development', 'testing', 'deployed', 'retired'], data_collection_started: YES_NO, uses_personal_data: YES_NO, use_of_system: ['yes', 'nobody', 'undecided'], archived: YES_NO });
/** The facts of which a seal names every row; of the other two it names the latest. */
const FACTS_IN_FULL = ['development_stage', 'use_of_system', 'archived'];

const DECLARED_LENGTH = { year: 4, month: 7, day: 10 };

/** The bytes of a `bytea` as `row_to_json` writes it: `\x` and lower- or upper-case hex. */
function hexBytes(table, name, v) {
  if (typeof v !== 'string' || !/^\\x(?:[0-9a-fA-F]{2})*$/.test(v)) throw new TypeError(`sealCheck: ${table}.${name} is not bytea hex`);
  const out = new Uint8Array((v.length - 2) / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(v.slice(2 + 2 * i, 4 + 2 * i), 16);
  return out;
}

const own = (o, k) => o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isStr = (x) => typeof x === 'string';
const isCodes = (x) => isObj(x) && Object.values(x).every(isStr);
const isDigest = (x) => isObj(x) && Object.keys(x).length === 1 && isStr(x.d);
const tombKey = (table, id, field) => `${table}\u0000${id}\u0000${field}`;

// ---------------------------------------------------------------------------
// Rows to manifest.

/**
 * The manifest of the rows `plan` names, in the format the plan names (`/1`
 * when it names none), in canonical order
 * (the seal builder's call). Only the named rows are read, so any superset of
 * them (every row of the organisation) gives the same manifest.
 *
 * It refuses, with a TypeError, to write an absence it was not asked for: a
 * planned id, the seal, its stage review or a content version with no row, two
 * named versions of one question or two named accepted risks of one finding,
 * and a result that does not name exactly `plan.ids` (`manifestIds`).
 *
 * A field whose text is gone (erased before sealing) is sealed with the digest
 * its tombstone holds, so the seal still covers it and the check reads it as
 * erased (ruling b); with no such tombstone it is sealed as null. Two
 * tombstones with different digests for one field are refused: the builder
 * cannot know which one is true. The caller reads `tombstones` in the same
 * snapshot as `rows`.
 *
 * @param {import('./sealCheck.d.mts').SealSourceRows} rows
 * @param {import('./sealCheck.d.mts').ManifestPlan} plan
 * @param {import('./sealCheck.d.mts').TombstoneRow[]} [tombstones]
 */
export function manifestFromRows(rows, plan, tombstones) {
  const fields = tombstones === undefined ? new Map() : indexTombstones(tombstones).fields;
  const { manifest } = build(rows, plan, null, fields);
  // sameValue, not canonicalJson: canonicalJson writes NFC, so a plan id in another form would compare equal.
  if (!sameValue(manifestIds(manifest), plan.ids)) {
    throw new TypeError(`manifestFromRows: the manifest does not name exactly the plan's ids (${JSON.stringify(manifestIds(manifest))})`);
  }
  return manifest;
}

/**
 * Builds the manifest. `check` is null for the builder, which is strict (see
 * `manifestFromRows`). For the seal check it is `{ stored, fields }`: the
 * stored manifest's values by path and the field tombstones by target. The
 * check is lenient: a missing row is written as its absence, two rows where
 * one is named as an `ambiguous` entry, and a value the format cannot write
 * (see the module comment) as an `unreadable` marker, so each reads as a
 * difference at its path instead of a throw. A free-text field whose text is gone takes the stored
 * manifest's digest at its path only when a tombstone for that table, row and
 * digest field name carries exactly that digest (obligation A8); each such
 * field is recorded in `erased`.
 */
function build(rows, plan, check, builderFields = new Map()) {
  const strict = check === null;
  const format = formatOf(plan);
  const hasLines = formatHasLines(format);
  const hasItems = formatHasItems(format);
  if (hasItems && !(Array.isArray(plan.items) && plan.items.every((i) => isObj(i) && isStr(i.id) && (i.gate === null || isStr(i.gate)))
    && Array.isArray(plan.answers) && plan.answers.every((a) => isObj(a) && isStr(a.id) && CODES.kind.includes(a.kind))
    && ['items', 'history', 'itemDecisions', 'facts', 'confirmations'].every((k) => Array.isArray(plan.ids[k])))) {
    throw new TypeError(`sealCheck: a ${format} plan names its items, the answers that they rest on, their decisions, the project's facts and the confirmations of its actions`);
  }
  const planLineOk = (l) => isObj(l) && isStr(l.id) && isStr(l.current) && (l.gate === null || isStr(l.gate));
  if (hasLines && (!Array.isArray(plan.lines) || !plan.lines.every(planLineOk)
    || !plan.questions.every((q) => q.derivedFrom !== null || q.version === null || isStr(q.version)))) {
    throw new TypeError(`sealCheck: a ${format} plan names its lines and each question's version`);
  }
  const lacking = (what) => {
    if (strict) throw new TypeError(`manifestFromRows: ${what}`);
  };
  // Never equal to a sealed value, so the walk names the path; the builder throws instead.
  const unreadable = (what) => {
    if (strict) throw new TypeError(`sealCheck: ${what}`);
    return { unreadable: true };
  };
  // NOT NULL columns: a null is tampering (unreadable); any other non-text value is a caller defect (throw).
  const text = (tbl, row, name) => {
    const v = col(tbl, row, name);
    if (v === null) return unreadable(`${tbl}.${name} is not text`);
    if (typeof v !== 'string') throw new TypeError(`sealCheck: ${tbl}.${name} is not text`);
    return v;
  };
  const int = (tbl, row, name) => {
    const v = col(tbl, row, name);
    if (v === null) return unreadable(`${tbl}.${name} is not an integer`);
    if (!Number.isInteger(v)) throw new TypeError(`sealCheck: ${tbl}.${name} is not an integer`);
    return v;
  };
  const code = (tbl, row, name, allowed, nullable) => {
    const v = textOrNull(tbl, row, name);
    return (v === null && nullable) || allowed.includes(v) ? v : unreadable(`${tbl}.${name} is none of its values`);
  };
  const instant = (tbl, row, name, nullable = false) => {
    const v = col(tbl, row, name);
    if (v === null) return nullable ? null : unreadable(`${tbl}.${name} is not a timestamp`);
    const ms = parseInstantMs(timeText(tbl, name, v));
    return ms === undefined ? unreadable(`${tbl}.${name} is not a timestamp`) : new Date(ms).toISOString();
  };
  const calendarDate = (tbl, row, name, nullable) => {
    const v = col(tbl, row, name);
    if (v === null) return nullable ? null : unreadable(`${tbl}.${name} is not a date`);
    if (typeof v !== 'string') throw new TypeError(`sealCheck: ${tbl}.${name} is not a date`);
    return parseDate(v) ?? unreadable(`${tbl}.${name} is not a date`);
  };
  /** `declaredOn` cut to 4, 7 or 10 characters by `declaredPrecision`. */
  const declaredDate = (row) => {
    const on = calendarDate('decision_versions', row, 'declaredOn', true);
    const precision = textOrNull('decision_versions', row, 'declaredPrecision');
    if (on === null && precision === null) return null;
    if (isObj(on)) return on;
    const n = Object.prototype.hasOwnProperty.call(DECLARED_LENGTH, precision) ? DECLARED_LENGTH[precision] : undefined;
    if (on === null || n === undefined) return unreadable('decision_versions has a declared date without its precision');
    return on.slice(0, n);
  };
  const table = (name) => {
    const list = rows?.[name];
    if (!Array.isArray(list)) throw new TypeError(`sealCheck: the rows hold no list for ${name}`);
    return list;
  };
  const erased = new Map();
  // Ids with two rows (possible only with a primary key dropped): the builder throws, the check marks the entry.
  const doubled = new Set();
  const byIds = (name, wanted) => {
    const byId = new Map();
    for (const r of table(name)) {
      const id = col(name, r, 'id');
      if (!wanted(id)) continue;
      if (byId.has(id)) {
        lacking(`${name} holds two rows with id ${id}`);
        doubled.add(id);
      }
      byId.set(id, r);
    }
    return byId;
  };
  const named = (name, ids) => {
    const wanted = new Set(ids);
    const byId = byIds(name, (id) => wanted.has(id));
    for (const id of wanted) if (!byId.has(id)) lacking(`the plan names ${name} ${id}, which the rows lack`);
    return byId;
  };
  const twice = (id) => doubled.has(id);
  const ids = plan.ids;
  const decisions = named('decision_versions', hasItems ? [...ids.decisionVersions, ...ids.history] : ids.decisionVersions);
  const evidence = named('evidence', ids.evidence);
  const findings = named('findings', ids.findings);
  const events = [...named('finding_events', ids.findingEvents).values()];
  const mitigations = [...named('mitigation_versions', ids.mitigationVersions).values()];
  const risks = [...named('accepted_risks', ids.acceptedRisks).values()];
  const confirmations = hasItems ? [...named('action_confirmations', ids.confirmations).values()] : [];
  // A confirmation can stand on an earlier version than the one that the seal shows.
  const confirmedVersions = named('mitigation_versions', confirmations.map((c) => col('action_confirmations', c, 'versionId')));
  const frameworks = byIds('framework_versions', () => true);

  const digest = (tbl, row, key, textCol, saltCol, path) => {
    const value = textOrNull(tbl, row, textCol);
    if (value === null) {
      if (strict) {
        const digests = builderFields.get(tombKey(tbl, row.id, key));
        if (digests === undefined) return null;
        if (digests.size > 1) throw new TypeError(`manifestFromRows: two tombstone digests for ${tbl} ${row.id} ${key}`);
        return { d: [...digests.keys()][0] };
      }
      const sealedValue = check.stored.get(path);
      const at = isDigest(sealedValue) ? check.fields.get(tombKey(tbl, row.id, key))?.get(sealedValue.d) : undefined;
      if (at === undefined) return null;
      erased.set(tombKey(tbl, row.id, key), at);
      return { d: sealedValue.d };
    }
    const salt = col(tbl, row, saltCol);
    if (salt === null) return unreadable(`${tbl}.${textCol} of ${row.id} has text but no salt`);
    return { d: saltedDigestHex(hexBytes(tbl, saltCol, salt), key, value) };
  };
  const content = (id) => {
    const r = frameworks.get(id);
    if (r === undefined) {
      lacking(`no framework_versions ${id}`);
      return unreadable(`no framework_versions ${id}`);
    }
    if (twice(id)) return unreadable(`two framework_versions rows ${id}`);
    return { semver: text('framework_versions', r, 'semver'), contentHash: text('framework_versions', r, 'contentHash') };
  };
  const evidenceItem = (r, path) => (twice(r.id) ? { id: r.id, ambiguous: true } : {
    id: r.id,
    kind: text('evidence', r, 'kind'),
    sha256: textOrNull('evidence', r, 'sha256'),
    fileName: digest('evidence', r, 'fileName', 'filename', 'filenameSalt', `${path}.fileName`),
    url: digest('evidence', r, 'url', 'url', 'urlSalt', `${path}.url`),
    label: digest('evidence', r, 'label', 'label', 'labelSalt', `${path}.label`),
    ...(hasItems ? { at: instant('evidence', r, 'uploadedAt') } : {}),
  });
  const evidenceOf = (links, versionId, path) => {
    const seen = new Set();
    for (const l of table(links)) {
      if (col(links, l, 'versionId') === versionId && evidence.has(col(links, l, 'evidenceId'))) seen.add(l.evidenceId);
    }
    return [...seen].map((id) => evidenceItem(evidence.get(id), `${path}.evidence[${id}]`));
  };
  const decider = (tbl, row, userCol, roleCol) => ({ userId: textOrNull(tbl, row, userCol), outsideRole: textOrNull(tbl, row, roleCol) });
  const ambiguous = (what, rowsFound) => {
    lacking(`the plan names ${rowsFound.length} ${what}`);
    return { ambiguous: rowsFound.map((r) => r.id).sort() };
  };

  const decisionEntry = ({ question, derivedFrom }) => {
    const t = 'decision_versions';
    if (derivedFrom !== null) {
      const gate = decisions.get(derivedFrom);
      return {
        question, derived: 'not_applicable_gate', from: derivedFrom,
        content: gate === undefined || twice(derivedFrom) ? unreadable(`no single decision_versions ${derivedFrom}`)
          : content(col(t, gate, 'contentVersionId')),
      };
    }
    const matches = [...decisions.values()].filter((r) => col(t, r, 'questionId') === question);
    if (matches.length > 1 || matches.some((r) => twice(r.id))) return { question, ...ambiguous(`versions of ${question}`, matches) };
    if (matches.length === 0) return { question, none: true, withdrawal: null };
    return decisionOfRow(question, matches[0]);
  };

  /**
   * `/2`: the entry of a question from the version its plan names (`version`), never by scanning the named versions, which
   * also hold the lines' raising versions. A named version of another question, or one the rows lack or hold twice, cannot
   * be this question's entry: the builder throws, the check writes a marker so the path reads as a difference.
   */
  const decisionEntryByVersion = ({ question, derivedFrom, version }) => {
    if (derivedFrom !== null) return decisionEntry({ question, derivedFrom });
    if (version === null) return { question, none: true, withdrawal: null };
    const r = decisions.get(version);
    if (r === undefined || twice(version)) return { question, version: unreadable(`no single decision_versions ${version} for ${question}`) };
    if (col('decision_versions', r, 'questionId') !== question) return { question, version: unreadable(`decision_versions ${version} is not of ${question}`) };
    return decisionOfRow(question, r);
  };

  /** A question's entry from the one version row that is its current version: a withdrawal is "no decision", naming it. */
  const decisionOfRow = (question, r) => {
    const t = 'decision_versions';
    if (col(t, r, 'status') === 'withdrawn') return { question, none: true, withdrawal: r.id };
    const options = col(t, r, 'optionsInPlace');
    if (options !== null && (!Array.isArray(options) || options.some((o) => o !== null && typeof o !== 'string'))) {
      throw new TypeError(`sealCheck: ${t}.optionsInPlace is not a text array`);
    }
    // NULL for the column, or inside it: only a dropped NOT NULL or tampering puts it there.
    const optionsInPlace = options === null || options.includes(null) ? unreadable(`${t}.optionsInPlace is not a text array`) : [...options];
    const path = `decisions[${question}]`;
    return {
      question,
      id: r.id,
      number: int(t, r, 'versionNumber'),
      content: content(col(t, r, 'contentVersionId')),
      status: textOrNull(t, r, 'status'),
      scopeAnswer: textOrNull(t, r, 'scopeAnswer'),
      optionsInPlace,
      decidedBy: decider(t, r, 'decidedByUserId', 'decidedByRole'),
      declaredDate: declaredDate(r),
      declaredPrecision: textOrNull(t, r, 'declaredPrecision'),
      reasonCode: textOrNull(t, r, 'reasonCode'),
      enteredBy: text(t, r, 'enteredById'),
      enteredByRole: text(t, r, 'enteredByRole'),
      receivedAt: instant(t, r, 'receivedAt'),
      reason: digest(t, r, 'reason', 'reason', 'reasonSalt', `${path}.reason`),
      ...(hasItems ? { code: code(t, r, 'answerCode', CODES.answerCode, true) } : {}),
      ...(formatHasParts(format) ? { parts: partsOf(t, r, `${path}.parts`) } : {}),
      evidence: evidenceOf('decision_evidence', r.id, path),
    };
  };

  /**
   * The parts of an answer: its codes as they are and its texts as one salted digest; null for an answer that has none. Read from
   * the row alone, never from the question, so a check needs no content. The columns are read for this format only: a backup from
   * before it does not have them.
   */
  const partsOf = (t, r, path) => {
    const codes = col(t, r, 'partCodes');
    // Texts beside no codes are no answer the platform writes (the table refuses them): never read as an answer without parts.
    if (codes === null) return col(t, r, 'partTexts') === null ? null : unreadable(`${t} holds partTexts and no partCodes`);
    return {
      codes: isCodes(codes) ? { ...codes } : unreadable(`${t}.partCodes is not an object of texts`),
      texts: digest(t, r, 'partTexts', 'partTexts', 'partTextsSalt', `${path}.texts`),
    };
  };

  /** `/3`: who confirmed a version of this action, which version, and the record that they looked at. */
  const confirmationsOf = (current, path) => confirmations.flatMap((c) => {
    const t = 'action_confirmations';
    const v = confirmedVersions.get(col(t, c, 'versionId'));
    if (v === undefined || col('mitigation_versions', v, 'mitigationId') !== current.mitigationId) return [];
    if (twice(c.id) || twice(v.id)) return [{ id: c.id, ambiguous: true }];
    const link = textOrNull(t, c, 'evidenceId');
    return [{
      id: c.id, version: { id: v.id, number: int('mitigation_versions', v, 'versionNumber') }, by: text(t, c, 'confirmedById'), byRole: text(t, c, 'confirmedByRole'), at: instant(t, c, 'receivedAt'),
      evidence: link === null ? [] : evidence.has(link) ? [evidenceItem(evidence.get(link), `${path}.confirmations[${c.id}].evidence[${link}]`)] : unreadable(`${t} ${c.id} names evidence ${link}, which the seal does not`),
    }];
  });

  const findingEntry = (f) => {
    if (twice(f.id)) return { id: f.id, ambiguous: true };
    const fp = `findings[${f.id}]`;
    const of = (list, tbl) => list.filter((r) => col(tbl, r, 'findingId') === f.id);
    const ev = of(events, 'finding_events').map((r) => (twice(r.id) ? { id: r.id, ambiguous: true } : {
      id: r.id,
      kind: text('finding_events', r, 'kind'),
      findingSeq: int('finding_events', r, 'findingSeq'),
      by: text('finding_events', r, 'byId'),
      ...(hasItems ? { at: instant('finding_events', r, 'at') } : {}),
      reason: digest('finding_events', r, 'reason', 'reason', 'reasonSalt', `${fp}.events[${r.id}].reason`),
    }));
    const t = 'mitigation_versions';
    const mit = of(mitigations, t).map((r) => {
      if (twice(r.id)) return { versionId: r.id, mitigationId: col(t, r, 'mitigationId'), ambiguous: true };
      const mp = `${fp}.mitigations[${text(t, r, 'mitigationId')}]`;
      return {
        versionId: r.id,
        mitigationId: text(t, r, 'mitigationId'),
        number: int(t, r, 'versionNumber'),
        findingSeq: int(t, r, 'findingSeq'),
        kind: text(t, r, 'kind'),
        status: text(t, r, 'status'),
        owner: text(t, r, 'ownerUserId'),
        dueDate: calendarDate(t, r, 'dueDate', false),
        followsControl: textOrNull(t, r, 'followsControl'),
        what: digest(t, r, 'what', 'what', 'whatSalt', `${mp}.what`),
        changeNote: digest(t, r, 'changeNote', 'changeNote', 'changeNoteSalt', `${mp}.changeNote`),
        closureNote: digest(t, r, 'closureNote', 'closureNote', 'closureNoteSalt', `${mp}.closureNote`),
        cancelReason: digest(t, r, 'cancelReason', 'cancelReason', 'cancelReasonSalt', `${mp}.cancelReason`),
        enteredBy: text(t, r, 'enteredById'),
        enteredByRole: text(t, r, 'enteredByRole'),
        ...(hasItems ? {
          at: instant(t, r, 'receivedAt'), closureDecision: textOrNull(t, r, 'closureDecisionVersionId'), heldBy: digest(t, r, 'heldBy', 'heldBy', 'heldBySalt', `${mp}.heldBy`), askedOn: calendarDate(t, r, 'askedOn', true),
          confirmations: confirmationsOf(r, mp),
        } : {}),
        evidence: evidenceOf('mitigation_evidence', r.id, mp),
      };
    });
    // Compared as canonicalManifestBytes sorts them, after NFC, so two that collide there are caught here.
    const nfc = (x) => (typeof x === 'string' ? x.normalize('NFC') : x);
    const sharing = mit.filter((x, i) => mit.some((y, j) => j !== i && nfc(y.mitigationId) === nfc(x.mitigationId)));
    const ar = of(risks, 'accepted_risks');
    const a = 'accepted_risks';
    const ap = `${fp}.acceptedRisk`;
    const acceptedRisk = ar.length > 1 || ar.some((r) => twice(r.id)) ? ambiguous(`accepted risks of finding ${f.id}`, ar) : ar.length === 0 ? null : {
      id: ar[0].id,
      findingSeq: int(a, ar[0], 'findingSeq'),
      acceptedBy: decider(a, ar[0], 'acceptedByUserId', 'acceptedByRole'),
      accepterRole: textOrNull(a, ar[0], 'accepterRole'),
      enteredBy: text(a, ar[0], 'enteredById'),
      enteredByRole: text(a, ar[0], 'enteredByRole'),
      reason: digest(a, ar[0], 'reason', 'reason', 'reasonSalt', `${ap}.reason`),
      lookAgainNote: digest(a, ar[0], 'lookAgainNote', 'lookAgainNote', 'lookAgainNoteSalt', `${ap}.lookAgainNote`),
      lookAgainDate: calendarDate(a, ar[0], 'lookAgainOn', true),
      ...(hasItems ? { at: instant(a, ar[0], 'receivedAt') } : {}),
    };
    const source = text('findings', f, 'source');
    const risksNow = isObj(acceptedRisk) && own(acceptedRisk, 'id') ? [acceptedRisk] : [];
    const more = hasItems ? itemSide.ofFinding(f, source, ev, mit, risksNow, fp) : undefined;
    return {
      id: f.id,
      source,
      question: textOrNull('findings', f, 'questionId'),
      decisionVersion: textOrNull('findings', f, 'decisionVersionId'),
      riskArea: textOrNull('findings', f, 'riskArea'),
      title: digest('findings', f, 'title', 'title', 'titleSalt', `${fp}.title`),
      description: digest('findings', f, 'description', 'description', 'descriptionSalt', `${fp}.description`),
      // SRS 5.3 item 11: computed from exactly the rows this entry names.
      state: hasItems ? more.state : deriveFindingState({ source, events: ev, currentMitigations: mit, acceptedRisks: risksNow }),
      ...(hasItems ? { at: instant('findings', f, 'raisedAt'), ...more.fields } : {}),
      events: ev,
      mitigations: mit.some((x) => !isStr(x.mitigationId)) ? unreadable(`${t}.mitigationId is not text`)
        : sharing.length > 0 ? ambiguous(`versions of one mitigation of finding ${f.id}`, sharing.map((x) => ({ id: x.versionId }))) : mit,
      acceptedRisk,
    };
  };

  /**
   * `/2`'s lines (design §6.8; rulings PR-3, T6-R1): each named `finding_lines` row as it stands, by id, never by its area
   * finding (a line added later is not named, so it is not read), with its status at sealing and every input of that status
   * the manifest does not seal elsewhere: the raising version's number and content (T6-R4), the question's current version (id, status, base)
   * and its gate's version and answer, each read from the version the plan names. The status is derived here by the one rule
   * (`deriveLineStatus`), so the check fails on any change to an input. A raising or current version that is not a named row
   * of the line's own question, an area finding that is not a named finding, or inputs no correct row gives: the builder
   * throws, the check writes a marker at that path (S1: such a seal never reads as valid).
   */
  const t = 'decision_versions';
  const ownVersion = (id, questionId, what) => {
    const r = isStr(id) ? decisions.get(id) : undefined;
    return r !== undefined && !twice(id) && col(t, r, 'questionId') === questionId ? r : unreadable(`${what} ${id} is not a named version of ${questionId}`);
  };
  const intOrNull = (tbl, row, name) => {
    const v = col(tbl, row, name);
    if (v !== null && !Number.isInteger(v)) throw new TypeError(`sealCheck: ${tbl}.${name} is not an integer`);
    return v;
  };
  /**
   * `/3`: the open items of the stage at `sealedAt`, with every row that their states rest on, and what they say about the findings. The
   * states are worked out here by the application's own rule (`itemState`), from the entries as they will stand in the manifest. An entry
   * that holds an unreadable value never reaches the rule: the state that rests on it is unreadable too. The kind of the question that an
   * answer was given to, and which question has a gate, come from the plan: only the content knows them.
   */
  const itemsOf = (sealedAt) => {
    const [l, d, p] = ['finding_lines', 'item_decisions', 'project_facts'];
    const ok = (...xs) => !xs.some(holdsMarker);
    /** The numbers of a series run on without a gap from its first; an entry after a gap has an unreadable one. */
    const series = (entries, keyOf, firstOf, what) => {
      for (const own of Map.groupBy(entries.filter((e) => ok(e)), keyOf).values()) {
        const sorted = [...own].sort((x, y) => x.number - y.number);
        const first = firstOf(sorted);
        sorted.forEach((e, n) => { if (e.number !== first + n) e.number = unreadable(`a gap in the numbers of ${what}, before ${e.id}`); });
      }
    };
    const one = (rowsById, entry) => [...rowsById.values()].map((r) => (twice(r.id) ? { id: r.id, ambiguous: true } : entry(r)));
    const answerRef = (id, questionId) => {
      const r = ownVersion(id, questionId, 'answer');
      return isObj(r) && !own(r, 'unreadable') ? { id, number: int(t, r, 'versionNumber') } : r;
    };

    const facts = one(named(p, ids.facts), (r) => {
      const fact = code(p, r, 'fact', Object.keys(FACTS), false);
      return { id: r.id, fact, number: int(p, r, 'number'), value: isStr(fact) ? code(p, r, 'value', FACTS[fact], fact !== 'archived') : fact, by: textOrNull(p, r, 'byId'), at: instant(p, r, 'at') };
    });
    series(facts.filter((f) => FACTS_IN_FULL.includes(f.fact)), (f) => f.fact, () => 1, 'a project fact');

    const kinds = new Map(plan.answers.map((a) => [a.id, a.kind]));
    const answers = plan.answers.map((a) => decisions.get(a.id)).filter((r) => r !== undefined).map((r) => {
      if (twice(r.id)) return { id: r.id, ambiguous: true };
      const codes = col(t, r, 'partCodes');
      return {
        id: r.id, question: text(t, r, 'questionId'), number: int(t, r, 'versionNumber'), at: instant(t, r, 'receivedAt'), status: code(t, r, 'status', CODES.status, false),
        code: code(t, r, 'answerCode', CODES.answerCode, true), result: codes === null ? null : isCodes(codes) ? codes.result ?? null : unreadable(`${t}.partCodes is not an object of texts`),
        // Documents print what an earlier answer chose and said, so the seal holds it as it does for a current one.
        parts: partsOf(t, r, `answers[${r.id}].parts`), kind: kinds.get(r.id),
        content: content(col(t, r, 'contentVersionId')),
      };
    });

    const gates = new Map(plan.items.map((i) => [i.id, i.gate]));
    const items = one(named(l, ids.items), (r) => {
      const questionId = text(l, r, 'questionId');
      const areaFindingId = text(l, r, 'areaFindingId');
      const gate = gates.get(r.id) ?? null;
      const gateRow = gate === null || twice(gate) ? undefined : decisions.get(gate);
      return {
        id: r.id, finding: isStr(areaFindingId) && findings.has(areaFindingId) ? areaFindingId : unreadable(`finding_lines ${r.id} names no sealed finding`), question: questionId,
        type: code(l, r, 'type', CODES.type, false), kind: code(l, r, 'kind', CODES.kind, false), ruleBehind: code(l, r, 'ruleBehind', CODES.ruleBehind, true), due: code(l, r, 'due', CODES.due, true),
        number: int(l, r, 'number'), answer: answerRef(text(l, r, 'decisionVersionId'), questionId), at: instant(l, r, 'linkedAt'),
        gate: gate === null ? null : gateRow === undefined ? unreadable(`no single gate version ${gate}`) : { id: gate, scopeAnswer: code(t, gateRow, 'scopeAnswer', ['yes', 'no', 'not_sure'], true) },
      };
    });
    series(items, (i) => `${i.question}\u0000${i.type}`, () => 1, 'the items of a question');

    const itemDecisions = one(named(d, ids.itemDecisions), (r) => {
      const [item, finding, question, ends, seen, link] = ['itemId', 'findingId', 'questionId', 'endsDecisionId', 'answerVersionId', 'evidenceId'].map((c) => textOrNull(d, r, c));
      const known = (id, among, what) => (id === null || among.has(id) ? id : unreadable(`item_decisions ${r.id} names ${what} ${id}, which the seal does not`));
      const path = `itemDecisions[${r.id}]`;
      return {
        id: r.id, item: known(item, new Set(ids.items), 'item'), finding: known(finding, findings, 'finding'), question, number: int(d, r, 'number'), findingSeq: intOrNull(d, r, 'findingSeq'),
        kind: code(d, r, 'kind', CODES.decision, false), code: code(d, r, 'code', CODES.decisionCode, true), ends: known(ends, new Set(ids.itemDecisions), 'decision'),
        answer: seen === null ? null : answerRef(seen, question), stageFact: int(d, r, 'stageFact'),
        bearer: code(d, r, 'bearer', CODES.bearer, true), covers: code(d, r, 'covers', CODES.covers, true), goOn: code(d, r, 'goOn', CODES.goOn, true),
        decidedBy: decider(d, r, 'decidedByUserId', 'decidedByRole'), deciderRole: textOrNull(d, r, 'deciderRole'), decidedOn: calendarDate(d, r, 'decidedOn', true),
        lastDay: calendarDate(d, r, 'lastDay', true), endsAt: instant(d, r, 'endsAt', true), lookAgainOn: calendarDate(d, r, 'lookAgainOn', true),
        texts: digest(d, r, 'texts', 'texts', 'textsSalt', `${path}.texts`),
        evidence: link === null ? [] : evidence.has(link) ? [evidenceItem(evidence.get(link), `${path}.evidence[${link}]`)] : unreadable(`item_decisions ${r.id} names evidence ${link}, which the seal does not`),
        enteredBy: text(d, r, 'enteredById'), enteredByRole: text(d, r, 'enteredByRole'), at: instant(d, r, 'receivedAt'),
      };
    });
    const target = (x) => (x.item !== null ? `i:${x.item}` : x.finding !== null ? `f:${x.finding}` : `q:${x.question}`);
    series(itemDecisions, target, () => 1, 'the decisions on one thing');
    // The answers run from the one that raised the question's first item, or that a person saw who recorded that it cannot be found out.
    const firsts = Map.groupBy([...items.map((i) => ({ question: i.question, number: i.answer?.number })), ...itemDecisions.filter((x) => x.kind === 'cannot_establish').map((x) => ({ question: x.question, number: x.answer === null ? 1 : x.answer?.number }))]
      .filter((x) => isStr(x.question) && Number.isInteger(x.number)), (x) => x.question);
    series(answers.filter((a) => firsts.has(a.question)), (a) => a.question, (own) => Math.min(...firsts.get(own[0].question).map((x) => x.number)), 'the answers to a question');
    // They run to the current one, which the plan names for the question's own entry. Without them a record that an answer ended would stand.
    const current = new Map(plan.questions.map((q) => [q.question, q.version]));
    for (const question of firsts.keys()) {
      const named = current.get(question) ?? null;
      const given = answers.filter((a) => a.question === question);
      if (named === null || given.some((a) => a.id === named)) continue;
      const missing = `the answers to ${question} do not run to its current one, ${named}`;
      if (given.length > 0) given[0].number = unreadable(missing);
      else for (const x of itemDecisions) if (x.question === question && x.kind === 'cannot_establish') x.answer = unreadable(missing);
    }

    // What the rule takes from the project: its stages, and the latest of each other fact.
    const latest = (fact) => facts.filter((f) => f.fact === fact).reduce((last, f) => (last === null || f.number > last.number ? f : last), null);
    const yes = (fact) => { const v = latest(fact)?.value ?? null; return v === null ? null : v === 'true'; };
    const project = ok(facts, sealedAt) ? {
      stages: facts.filter((f) => f.fact === 'development_stage').map(({ number, value, at }) => ({ number, value, at })), dataCollectionStarted: yes('data_collection_started'),
      usesPersonalData: yes('uses_personal_data'), archivedAt: yes('archived') === true ? latest('archived').at : null,
    } : null;
    const ruleDecision = (x) => ({ id: x.id, number: x.number, at: x.at, item: x.item, kind: x.kind, answerSeen: x.answer?.number ?? 0, bearer: x.bearer, covers: x.covers, endsAt: x.endsAt, stageFact: x.stageFact, endsDecision: x.ends });
    const stateOf = (item) => {
      const [own, given] = [items, answers].map((list) => list.filter((x) => x.question === item.question));
      const taken = itemDecisions.filter((x) => own.some((i) => i.id === x.item) || !ok(x.item));
      // A type that the kind never raises, or a decision about an answer from before the item's question had one: no correct row.
      const seen = taken.every((x) => x.answer !== null && given.some((a) => a.id === x.answer?.id));
      if (project === null || !ok(own, given, taken, answers.filter((a) => !isStr(a.question))) || !typesOf(item.kind).includes(item.type) || !seen) return unreadable(`item ${item.id} has no state from its rows`);
      const ruleItem = (i) => ({ id: i.id, number: i.number, type: i.type, due: i.due, raisedBy: i.answer.number });
      const s = itemState({
        item: ruleItem(item), items: own.map(ruleItem), decisions: taken.map(ruleDecision),
        answers: given.map((a) => ({ number: a.number, at: a.at, status: a.status, waived: a.code === 'waived', result: a.result, kind: a.kind })),
        stages: project.stages, dataCollectionStarted: project.dataCollectionStarted, switchedOff: item.gate?.scopeAnswer === 'no' && project.usesPersonalData !== true, at: sealedAt, archivedAt: project.archivedAt,
      });
      return { state: s.state, by: s.by ?? null, after: s.after ?? null, beside: s.beside ?? null };
    };
    // All states before any is written: an item's own entry is among the inputs of its question's other items.
    const states = items.map(stateOf);
    items.forEach((i, n) => { i.state = states[n]; });

    const moves = (questionId, raisingNumber) => {
      const of = items.filter((i) => i.question === questionId || !ok(i.question));
      if (!Number.isInteger(raisingNumber) || !of.every((i) => ok(i.question, i.finding, i.answer, i.at))) return of.length === 0 ? null : unreadable(`the items of ${questionId} cannot be read`);
      return movedTo(raisingNumber, of.map((i) => ({ id: i.id, finding: i.finding, raisedBy: i.answer.number, at: i.at })));
    };
    return {
      manifest: { items, answers, itemDecisions, facts },
      moveOf: moves,
      // A "No" that the project's form contradicts switches nothing off: the rule of `switchedOff` above.
      gateNo: (gate) => gate !== null && gate.scopeAnswer === 'no' && project?.usesPersonalData !== true,
      ofFinding: (f, source, ev, mit, acceptedRisks, fp) => {
        const alone = source === 'shortfall' && ids.history.includes(textOrNull('findings', f, 'decisionVersionId')) ? answerRef(textOrNull('findings', f, 'decisionVersionId'), textOrNull('findings', f, 'questionId')) : null;
        const own = source === 'shortfall' ? alone === null ? [] : [{ question: f.questionId, raisingNumber: alone.number, status: null }]
          : (lines ?? []).filter((x) => x.areaFindingId === f.id).map((x) => ({ question: x.questionId, raisingNumber: x.raisingNumber, status: x.status }));
        const moved = own.map((x) => ({ ...x, to: moves(x.question, x.raisingNumber) }));
        const fields = {
          type: code('findings', f, 'type', CODES.type, true), raisingNumber: alone === null ? null : alone.number ?? alone,
          moved: moved.filter((x) => x.to !== null).map((x) => ({ question: x.question, ...x.to })),
          reportedBy: digest('findings', f, 'reportedBy', 'reportedBy', 'reportedBySalt', `${fp}.reportedBy`), reportedHow: digest('findings', f, 'reportedHow', 'reportedHow', 'reportedHowSalt', `${fp}.reportedHow`),
          reportedOn: calendarDate('findings', f, 'reportedOn', true),
        };
        if (source === 'item') {
          const mine = items.filter((i) => i.finding === f.id);
          return { fields, state: mine.length > 0 && ok(mine, items.map((i) => i.finding)) ? stateOfItems(mine.map((i) => i.state.state)) : unreadable(`finding ${f.id} has no state from its items`) };
        }
        const taken = itemDecisions.filter((x) => x.finding === f.id);
        if (project === null || !ok(taken, itemDecisions.map((x) => x.finding), ev, mit, moved, alone)) return { fields, state: unreadable(`finding ${f.id} has no state from its rows`) };
        const reopened = ev.filter((e) => e.kind === 'reopened').map((e) => e.at).sort().at(-1) ?? null;
        const endings = taken.filter((x) => x.kind === 'ended').map(ruleDecision);
        return { fields, state: deriveFindingState({
          source, events: ev, currentMitigations: mit, acceptedRisks,
          acceptances: taken.filter((x) => x.kind === 'accepted').map((x) => ({
            findingSeq: x.findingSeq, endedAt: acceptanceEnd({ decision: ruleDecision(x), ends: endings, stages: project.stages, at: sealedAt, archivedAt: project.archivedAt })?.at ?? null,
          })),
          moved: questionsMoved({ lines: moved.map((x) => ({ status: x.status, movedAt: x.to?.at ?? null })), reopenedAt: reopened }),
        }) };
      },
    };
  };

  const lineEntry = (r, planned) => {
    const l = 'finding_lines';
    if (twice(r.id)) return { id: r.id, ambiguous: true };
    const questionId = text(l, r, 'questionId');
    const raisingId = text(l, r, 'decisionVersionId');
    const areaFindingId = text(l, r, 'areaFindingId');
    const raising = ownVersion(raisingId, questionId, 'raising version');
    const current = ownVersion(planned.current, questionId, 'current version');
    const gateRow = planned.gate === null ? null : decisions.get(planned.gate);
    const gateOk = gateRow === null || (gateRow !== undefined && !twice(planned.gate));
    const raisingRow = isObj(raising) && !own(raising, 'unreadable');
    const raisingNumber = raisingRow ? int(t, raising, 'versionNumber') : raising;
    // Ruling T6-R4: the content the raising version was saved under can word the line, so it is sealed as decision entries seal theirs.
    const raisingContent = raisingRow ? content(col(t, raising, 'contentVersionId')) : raising;
    const cur = isObj(current) && !own(current, 'unreadable')
      ? { id: current.id, status: textOrNull(t, current, 'status'), baseNumber: intOrNull(t, current, 'baseVersionNumber') } : current;
    const gate = gateRow === null ? null : gateOk ? { id: gateRow.id, scopeAnswer: textOrNull(t, gateRow, 'scopeAnswer') } : unreadable(`no single gate version ${planned.gate}`);
    const known = Number.isInteger(raisingNumber) && own(cur, 'status') && (gate === null || own(gate, 'scopeAnswer'));
    const status = known ? deriveLineStatus({ raisingNumber, currentStatus: cur.status, currentBaseNumber: cur.baseNumber, gateNo: hasItems ? itemSide.gateNo(gate) : gate !== null && gate.scopeAnswer === 'no' }) : null;
    return {
      id: r.id,
      areaFindingId: isStr(areaFindingId) && findings.has(areaFindingId) ? areaFindingId : unreadable(`finding_lines ${r.id} names no sealed finding`),
      questionId,
      decisionVersionId: isObj(raising) && !own(raising, 'unreadable') ? raisingId : raising,
      raisingNumber,
      raisingContent,
      current: cur,
      gate,
      status: status === null ? unreadable(`finding_lines ${r.id} has no status from its versions`)
        : hasItems && itemSide.moveOf(questionId, raisingNumber) !== null ? 'moved' : status,
    };
  };
  const s = 'seals';
  const sealRow = byIds(s, (id) => id === plan.sealId).get(plan.sealId);
  if (sealRow === undefined) lacking(`no seal ${plan.sealId} in the rows`);
  const reviewId = sealRow === undefined ? undefined : col(s, sealRow, 'stageReviewId');
  const review = reviewId === undefined ? undefined : byIds('stage_reviews', (id) => id === reviewId).get(reviewId);
  if (sealRow !== undefined && review === undefined) lacking(`no stage review ${reviewId} in the rows`);
  const header = sealRow !== undefined && review !== undefined && !twice(plan.sealId) && !twice(reviewId);
  const sealedAt = header ? instant(s, sealRow, 'sealedAt') : unreadable('no seal');
  const itemSide = hasItems ? itemsOf(sealedAt) : null;
  const plannedLines = hasLines ? new Map(plan.lines.map((x) => [x.id, x])) : new Map();
  const lines = hasLines ? [...named('finding_lines', plan.lines.map((x) => x.id)).values()].map((r) => lineEntry(r, plannedLines.get(r.id))) : undefined;

  const manifest = {
    format,
    seal: !header ? unreadable(`no single seal ${plan.sealId} with its stage review`) : {
      id: sealRow.id,
      number: int(s, sealRow, 'sealNumber'),
      stageReviewId: text(s, sealRow, 'stageReviewId'),
      stage: text('stage_reviews', review, 'stage'),
      preparedFor: digest('stage_reviews', review, 'preparedFor', 'preparedFor', 'preparedForSalt', 'seal.preparedFor'),
      sealedBy: text(s, sealRow, 'sealedById'),
      sealedByRole: text(s, sealRow, 'sealedByRole'),
      sealedAt,
      ...(hasItems ? { reviewNumber: int('stage_reviews', review, 'numberInStage') } : {}),
    },
    project: !header ? unreadable('no stage review') : text('stage_reviews', review, 'projectId'),
    organisation: !header ? unreadable('no seal') : text(s, sealRow, 'orgId'),
    content: !header ? unreadable('no seal') : content(col(s, sealRow, 'contentVersionId')),
    decisions: plan.questions.map(hasLines ? decisionEntryByVersion : decisionEntry),
    findings: [...findings.values()].map(findingEntry),
    ...(hasLines ? { lines } : {}),
    ...(hasItems ? itemSide.manifest : {}),
  };
  // Read back from the canonical bytes, so the result is exactly what they encode (sorted, NFC).
  const bytes = canonicalManifestBytes(manifest);
  return { manifest: JSON.parse(new TextDecoder().decode(bytes)), bytes, erased };
}

// ---------------------------------------------------------------------------
// Ids and the plan of a stored manifest.

const sortedUnique = (xs) => [...new Set(xs)].sort();

/**
 * The ids a manifest names (FR-REV-05), each array sorted and free of
 * duplicates. `decisionVersions` holds each entry's id, each withdrawal id and
 * each gate-derived `from` id, and in `/2` each line's raising version (PR-3).
 *
 * @param {import('../../types/seal').SealManifest} m
 */
export function manifestIds(m) {
  const dv = [];
  const ev = [];
  for (const d of m.decisions) {
    if ('derived' in d) dv.push(d.from);
    else if ('none' in d) { if (d.withdrawal !== null) dv.push(d.withdrawal); }
    else { dv.push(d.id); for (const e of d.evidence) ev.push(e.id); }
  }
  // `/2`: each line's raising version, its question's current version and its gate's version (PR-3, T6-R1).
  if (formatHasLines(m.format)) for (const l of m.lines) dv.push(l.decisionVersionId, l.current.id, ...(l.gate === null ? [] : [l.gate.id]));
  const fe = [];
  const mv = [];
  const ar = [];
  for (const f of m.findings) {
    for (const e of f.events) fe.push(e.id);
    for (const x of f.mitigations) {
      mv.push(x.versionId); for (const e of x.evidence) ev.push(e.id);
      if (formatHasItems(m.format)) for (const c of x.confirmations) for (const e of c.evidence) ev.push(e.id);
    }
    if (f.acceptedRisk !== null) ar.push(f.acceptedRisk.id);
  }
  // `/3`: the versions named only for a state's sake are a set of their own (`history`), so that nobody reads them as answers that the seal shows.
  const more = !formatHasItems(m.format) ? {} : {
    items: sortedUnique(m.items.map((i) => i.id)),
    history: sortedUnique([...m.answers.map((a) => a.id), ...m.itemDecisions.flatMap((d) => (d.answer === null ? [] : [d.answer.id])), ...m.findings.flatMap((f) => (f.raisingNumber === null ? [] : [f.decisionVersion]))]),
    itemDecisions: sortedUnique(m.itemDecisions.map((d) => d.id)),
    facts: sortedUnique(m.facts.map((f) => f.id)),
    confirmations: sortedUnique(m.findings.flatMap((f) => f.mitigations.flatMap((x) => x.confirmations.map((c) => c.id)))),
  };
  if (formatHasItems(m.format)) {
    for (const i of m.items) if (i.gate !== null) dv.push(i.gate.id);
    for (const d of m.itemDecisions) for (const e of d.evidence) ev.push(e.id);
  }
  return {
    ...more,
    decisionVersions: sortedUnique(dv),
    evidence: sortedUnique(ev),
    findings: sortedUnique(m.findings.map((f) => f.id)),
    findingEvents: sortedUnique(fe),
    mitigationVersions: sortedUnique(mv),
    acceptedRisks: sortedUnique(ar),
  };
}

/**
 * The plan that rebuilds `m` from rows: its seal, its questions in order, and the ids it names; from `/2` on also its format,
 * each question's version (its entry's id, its withdrawal's id, or null) and its line ids.
 */
export function planFromManifest(m) {
  if (!formatHasLines(m.format)) {
    return {
      sealId: m.seal.id,
      questions: m.decisions.map((d) => ({ question: d.question, derivedFrom: 'derived' in d ? d.from : null })),
      ids: manifestIds(m),
    };
  }
  return {
    sealId: m.seal.id,
    format: m.format,
    questions: m.decisions.map((d) => ({
      question: d.question, derivedFrom: 'derived' in d ? d.from : null,
      version: 'derived' in d ? null : 'none' in d ? d.withdrawal : d.id,
    })),
    lines: m.lines.map((l) => ({ id: l.id, current: l.current.id, gate: l.gate === null ? null : l.gate.id })),
    ...(formatHasItems(m.format) ? {
      items: m.items.map((i) => ({ id: i.id, gate: i.gate === null ? null : i.gate.id })), answers: m.answers.map((a) => ({ id: a.id, kind: a.kind })),
    } : {}),
    ids: manifestIds(m),
  };
}

// ---------------------------------------------------------------------------
// The check.

const unique = (xs) => new Set(xs).size === xs.length;
const hasIds = (list) => Array.isArray(list) && list.every((e) => isObj(e) && isStr(e.id)) && unique(list.map((e) => e.id));

/** The keys of the check's own markers (`build`), which the format never writes. */
const MARKER_KEYS = ['unreadable', 'ambiguous'];
const holdsMarker = (node) => (Array.isArray(node) ? node.some(holdsMarker)
  : isObj(node) && (MARKER_KEYS.some((k) => own(node, k)) || Object.values(node).some(holdsMarker)));

/**
 * Enough of the format's shape for `planFromManifest` and the walk to read
 * without throwing, and none of the check's markers, which would otherwise
 * equal the marker a rebuild writes for the same unreadable row.
 */
function readableManifest(m) {
  if (!isObj(m) || !FORMATS.includes(m.format) || !isObj(m.seal) || !isStr(m.seal.id) || holdsMarker(m)) return false;
  // `/2` carries its lines, each with its texts, current version and gate, ids unique; `/1` carries none (a `lines` key is not a `/1` this module wrote).
  const lineOk = (l) => isObj(l) && isStr(l.id) && isStr(l.areaFindingId) && isStr(l.questionId) && isStr(l.decisionVersionId)
    && isObj(l.current) && isStr(l.current.id) && (l.gate === null || (isObj(l.gate) && isStr(l.gate.id)));
  if (formatHasLines(m.format) ? !(Array.isArray(m.lines) && m.lines.every(lineOk) && unique(m.lines.map((l) => l.id))) : own(m, 'lines')) return false;
  const refOk = (x) => x === null || (isObj(x) && isStr(x.id));
  if (formatHasItems(m.format)
    ? !(hasIds(m.items) && m.items.every((i) => isObj(i.answer) && isStr(i.answer.id) && refOk(i.gate)) && hasIds(m.answers) && m.answers.every((a) => CODES.kind.includes(a.kind))
      && hasIds(m.itemDecisions) && m.itemDecisions.every((d) => refOk(d.answer) && hasIds(d.evidence)) && hasIds(m.facts)
      && Array.isArray(m.findings) && m.findings.every((f) => isObj(f) && (f.raisingNumber === null || isStr(f.decisionVersion)) && Array.isArray(f.moved)))
    : ['items', 'answers', 'itemDecisions', 'facts'].some((k) => own(m, k))) return false;
  // Keys the builder never writes as null, so a forged null cannot equal a rebuilt absence.
  if (!isStr(m.project) || !isStr(m.organisation) || !isObj(m.content)) return false;
  if (!Array.isArray(m.decisions) || !Array.isArray(m.findings)) return false;
  // The parts belong to an answer's own entry of a format that has them, always there, null for an answer without any; nowhere else.
  const partsOk = (d) => (formatHasParts(m.format) && isStr(d.id)
    ? own(d, 'parts') && (d.parts === null || (isObj(d.parts) && Object.keys(d.parts).length === 2 && isCodes(d.parts.codes) && own(d.parts, 'texts')
      && (d.parts.texts === null || isDigest(d.parts.texts))))
    : !own(d, 'parts'));
  const decisionOk = (d) => isObj(d) && isStr(d.question) && partsOk(d) && (
    (d.none === true && (d.withdrawal === null || isStr(d.withdrawal)) && !own(d, 'derived') && !own(d, 'id'))
    || (d.derived === 'not_applicable_gate' && isStr(d.from) && isObj(d.content) && !own(d, 'none') && !own(d, 'id'))
    || (isStr(d.id) && isObj(d.content) && hasIds(d.evidence) && !own(d, 'none') && !own(d, 'derived')));
  const findingOk = (f) => isObj(f) && isStr(f.id) && hasIds(f.events)
    && Array.isArray(f.mitigations) && f.mitigations.every((x) => isObj(x) && isStr(x.versionId) && isStr(x.mitigationId) && hasIds(x.evidence)
      && (formatHasItems(m.format) ? hasIds(x.confirmations) && x.confirmations.every((c) => isObj(c.version) && isStr(c.version.id) && hasIds(c.evidence)) : !own(x, 'confirmations')))
    && (f.acceptedRisk === null || (isObj(f.acceptedRisk) && isStr(f.acceptedRisk.id)));
  return m.decisions.every(decisionOk) && m.findings.every(findingOk)
    && unique(m.decisions.map((d) => d.question)) && unique(m.findings.map((f) => f.id))
    && m.findings.every((f) => unique(f.mitigations.map((x) => x.mitigationId)));
}

/**
 * The tombstones that can stand for an erasure. Field tombstones (field and
 * digest set) by table, row and digest field name, then by digest, each with
 * the latest `at`; evidence-bytes tombstones (table `evidence`, no field) by
 * evidence id. A field counts as erased only where one of its tombstones
 * carries the sealed digest, so neither the order of the rows nor an extra
 * tombstone with another digest changes the result. A tombstone of any other
 * form, or with an `at` the format cannot write, stands for nothing: the field
 * it names then reads as a mismatch.
 */
function indexTombstones(tombstones) {
  if (!Array.isArray(tombstones)) throw new TypeError('sealCheck: tombstones must be a list');
  const fields = new Map();
  const files = new Map();
  const later = (map, k, at) => { if (!map.has(k) || map.get(k) < at) map.set(k, at); };
  for (const t of tombstones) {
    const table = textOrNull('tombstones', t, 'targetTable');
    const id = textOrNull('tombstones', t, 'targetId');
    const field = textOrNull('tombstones', t, 'field');
    const digest = textOrNull('tombstones', t, 'digest');
    const raw = col('tombstones', t, 'at');
    const at = raw === null ? undefined : parseInstantMs(timeText('tombstones', 'at', raw));
    // A NULL or unwritable time, or no target: the tombstone stands for nothing (the organisation's other checks go on).
    if (at === undefined || table === null || id === null) continue;
    if (field !== null && digest !== null) {
      const k = tombKey(table, id, field);
      if (!fields.has(k)) fields.set(k, new Map());
      later(fields.get(k), digest, at);
    } else if (field === null && table === 'evidence') {
      later(files, id, at);
    }
  }
  return { fields, files };
}

/** Every value of a manifest by its path (the paths `firstDifference` names). */
function valuesByPath(node, path = '', name = '', out = new Map()) {
  out.set(path, node);
  const key = ENTRY_KEY[name];
  if (key !== undefined && Array.isArray(node)) {
    for (const item of node) valuesByPath(item, `${path}[${item?.[key]}]`, '', out);
  } else if (isObj(node) && !isDigest(node)) {
    for (const [k, v] of Object.entries(node)) valuesByPath(v, join(path, k), k, out);
  }
  return out;
}

/** The evidence ids a manifest lists as files. */
function fileEvidence(m) {
  const out = new Set();
  const add = (list) => { for (const e of list) if (e.kind === 'file') out.add(e.id); };
  for (const d of m.decisions) if (Array.isArray(d.evidence)) add(d.evidence);
  for (const f of m.findings) for (const x of f.mitigations) { add(x.evidence); for (const c of x.confirmations ?? []) add(c.evidence); }
  if (formatHasItems(m.format)) for (const d of m.itemDecisions) add(d.evidence);
  return out;
}

function sameValue(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => sameValue(x, b[i]));
  }
  if (!isObj(a) || !isObj(b)) return false;
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return sameValue(ka, kb) && ka.every((k) => sameValue(a[k], b[k]));
}

/** The arrays whose entries the paths name by key, and that key (SRS 5.4 sort keys). */
const ENTRY_KEY = {
  decisions: 'question', findings: 'id', events: 'id', evidence: 'id', mitigations: 'mitigationId', confirmations: 'id', lines: 'id',
  items: 'id', answers: 'id', itemDecisions: 'id', facts: 'id', moved: 'question',
};
const join = (path, key) => (path === '' ? key : `${path}.${key}`);

/**
 * The first difference of `stored` from `rebuilt`, walking `stored` depth
 * first in canonical key order: an entry of a keyed array by its key, a salted
 * digest as one value, and an object whose keys differ as a whole.
 */
function firstDifference(stored, rebuilt, path, name) {
  const key = ENTRY_KEY[name];
  if (key !== undefined && Array.isArray(stored) && Array.isArray(rebuilt)) {
    for (const s of stored) {
      const here = `${path}[${s?.[key]}]`;
      const r = rebuilt.find((x) => x?.[key] === s?.[key]);
      if (r === undefined) return here;
      const d = firstDifference(s, r, here, '');
      if (d !== null) return d;
    }
    return null;
  }
  if (isObj(stored) && isObj(rebuilt) && !isDigest(stored) && !isDigest(rebuilt)) {
    const keys = Object.keys(stored).sort();
    if (!sameValue(keys, Object.keys(rebuilt).sort())) return path;
    for (const k of keys) {
      const d = firstDifference(stored[k], rebuilt[k], join(path, k), k);
      if (d !== null) return d;
    }
    return null;
  }
  return sameValue(stored, rebuilt) ? null : path;
}

/** The first entry of a keyed array in `rebuilt` that `stored` lacks, in the same walk order. */
function firstAddition(stored, rebuilt, path, name) {
  const key = ENTRY_KEY[name];
  if (key !== undefined && Array.isArray(stored) && Array.isArray(rebuilt)) {
    for (const r of rebuilt) {
      const here = `${path}[${r?.[key]}]`;
      const s = stored.find((x) => x?.[key] === r?.[key]);
      if (s === undefined) return here;
      const d = firstAddition(s, r, here, '');
      if (d !== null) return d;
    }
    return null;
  }
  if (isObj(stored) && isObj(rebuilt)) {
    for (const k of Object.keys(rebuilt).sort()) {
      if (!own(stored, k)) continue;
      const d = firstAddition(stored[k], rebuilt[k], join(path, k), k);
      if (d !== null) return d;
    }
  }
  return null;
}

function equalBytes(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * Parses stored manifest bytes, or answers null when they are not UTF-8 JSON.
 * Both decoders throw on bad input, and that throw is the answer: such bytes
 * are a seal that does not match, reported as `format`, never a crash of the
 * check and never "valid".
 */
function parseStored(bytes) {
  try {
    return { value: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) };
  } catch (e) {
    if (e instanceof SyntaxError || e instanceof TypeError) return null;
    throw e;
  }
}

/**
 * Whether a seal row's stored bytes vouch for that row (FR-REV-05, FR-REV-06):
 * SHA-256 of the bytes is the stored fingerprint, the bytes are a readable
 * manifest of a known format, and that manifest names this row's id as its seal
 * (RE-3: bytes copied, with their fingerprint, from another seal name that
 * seal). It never throws on stored bytes. The one gate the check and the seal
 * lookups share: `checkSealRows` starts with it, and `sealsIncludingRows` uses
 * it alone; a `trusted` manifest is safe for `manifestIds` and the walk.
 *
 * @param {{ sealId: string, manifestBytes: Uint8Array, fingerprint: string }} input
 * @returns {{ kind: 'trusted', manifest: import('../../types/seal').SealManifest }
 *   | { kind: 'fingerprint_mismatch' } | { kind: 'mismatch', firstDifference: 'format' | 'seal.id' }}
 */
export function trustedManifest({ sealId, manifestBytes, fingerprint }) {
  if (typeof sealId !== 'string' || sealId === '') throw new TypeError('sealCheck: the sealId of the checked row is required');
  if (fingerprintHex(manifestBytes) !== fingerprint) return { kind: 'fingerprint_mismatch' };
  const parsed = parseStored(manifestBytes);
  if (parsed === null || !readableManifest(parsed.value)) return { kind: 'mismatch', firstDifference: 'format' };
  if (parsed.value.seal.id !== sealId) return { kind: 'mismatch', firstDifference: 'seal.id' };
  return { kind: 'trusted', manifest: parsed.value };
}

/**
 * Checks a stored seal against rows (FR-REV-06), in this order: the stored
 * fingerprint against SHA-256 of the stored bytes; the bytes parsed as a
 * manifest of a known format (anything else is a mismatch at `format`); the
 * manifest's seal id against `sealId`, the id of the row the bytes were read
 * from (a mismatch at `seal.id` otherwise, RE-3); the manifest rebuilt from
 * exactly the rows it names, tombstoned fields taken as erased only where the
 * tombstone's digest is the sealed one; then the first difference, and for a
 * match the erasures and clock warnings (NFR-INT-04).
 *
 * `rows` may be every row of the organisation (`SEAL_SOURCE_SQL`); only the
 * named rows, and for clock warnings the version before each named one, are read.
 *
 * @param {{ sealId: string, manifestBytes: Uint8Array, fingerprint: string,
 *   rows: import('./sealCheck.d.mts').SealSourceRows,
 *   tombstones: import('./sealCheck.d.mts').TombstoneRow[] }} input
 * @returns {import('../../types/seal').SealCheckResult}
 */
export function checkSealRows({ sealId, manifestBytes, fingerprint, rows, tombstones }) {
  const gate = trustedManifest({ sealId, manifestBytes, fingerprint });
  if (gate.kind !== 'trusted') return gate;
  const stored = gate.manifest;

  const plan = planFromManifest(stored);
  const erasures = indexTombstones(tombstones);
  const { manifest: rebuilt, bytes, erased } = build(rows, plan, { stored: valuesByPath(stored), fields: erasures.fields });

  if (!equalBytes(bytes, manifestBytes)) {
    const at = firstDifference(stored, rebuilt, '', '') ?? firstAddition(stored, rebuilt, '', '');
    // Equal content in bytes that are not its canonical form: not a seal this format writes.
    return { kind: 'mismatch', firstDifference: at ?? 'format' };
  }

  const sealedFiles = fileEvidence(stored);
  const files = plan.ids.evidence.filter((id) => sealedFiles.has(id) && erasures.files.has(id));
  const times = [...erased.values(), ...files.map((id) => erasures.files.get(id))];
  return {
    kind: 'valid',
    erasedFields: erased.size,
    erasedFiles: files.length,
    erasedOn: times.length === 0 ? null : new Date(Math.max(...times)).toISOString().slice(0, 10),
    clockWarnings: [...clockWarnings(rows, plan), ...unnamedBefore(rows, stored)],
  };
}

/**
 * NFR-INT-04: the entries whose named version was received before the version
 * it follows. Where either time cannot be read, the order cannot be shown, so
 * that entry is warned about too (a warning, never a refusal).
 */
function clockWarnings(rows, plan) {
  const t = 'decision_versions';
  const all = rows[t];
  // The decision entries' versions only: a `/2` line's raising version is named for its line, not as a question's entry.
  const named = new Set(formatHasLines(formatOf(plan))
    ? plan.questions.flatMap((q) => (q.derivedFrom !== null ? [q.derivedFrom] : q.version === null ? [] : [q.version]))
    : plan.ids.decisionVersions);
  const out = new Set();
  for (const r of all) {
    if (!named.has(r.id)) continue;
    const before = all.find((p) => col(t, p, 'orgId') === col(t, r, 'orgId') && col(t, p, 'projectId') === col(t, r, 'projectId')
      && col(t, p, 'questionId') === col(t, r, 'questionId') && col(t, p, 'versionNumber') === int(t, r, 'versionNumber') - 1);
    if (before === undefined) continue;
    const timeOf = (row) => {
      const v = col(t, row, 'receivedAt');
      return v === null ? undefined : parseInstantMs(timeText(t, 'receivedAt', v));
    };
    const at = timeOf(r);
    const prior = timeOf(before);
    if (at === undefined || prior === undefined || at < prior) out.add(`decisions[${r.questionId}]`);
  }
  return [...out].sort();
}

/**
 * `/3`: what the seal does not name although it was there when the seal was taken. Nothing of it breaks the seal: a save that was still
 * running at that moment looks the same. A row received after the seal is none of its matter. Three kinds:
 * - rows of the stage's items, findings and actions that were received before the seal;
 * - a record linked to an answer or an action that the seal shows. A link has no time of its own, and it is always written together with
 *   the version it belongs to, so one that the seal lacks came later;
 * - a number missing below the last one that the seal names, among the acts on a finding and the values of a fact.
 */
function unnamedBefore(rows, m) {
  if (!formatHasItems(m.format)) return [];
  const sealedAt = parseInstantMs(m.seal.sealedAt);
  const ids = manifestIds(m);
  const last = lastAnswers(rows, m);
  for (const a of m.answers) last.set(a.question, Math.max(last.get(a.question) ?? 0, a.number));
  const inProject = (table, mine) => (r) => col(table, r, 'projectId') === m.project && mine(r);
  const of = (table, name, timeCol, named, mine) => rows[table].filter((r) => {
    if (named.includes(r.id) || !mine(r)) return false;
    const v = col(table, r, timeCol);
    const at = v === null ? undefined : parseInstantMs(timeText(table, timeCol, v));
    return at === undefined || at < sealedAt;
  }).map((r) => `${name}[${r.id}]`);
  const inStage = (table) => (r) => col(table, r, 'stage') === m.seal.stage;
  const latest = new Map(m.facts.map((f) => [f.fact, 0]));
  // A confirmation names a version alone: it is the stage's when that version is of an action that the seal holds.
  const actions = new Set(m.findings.flatMap((f) => f.mitigations.map((x) => x.mitigationId)));
  const ofAction = new Set(rows.mitigation_versions.filter((v) => actions.has(col('mitigation_versions', v, 'mitigationId'))).map((v) => v.id));
  const held = new Map(m.findings.map((f) => [f.id, f]));
  const ofFinding = (table) => (r) => held.has(col(table, r, 'findingId'));
  const version = new Map(m.findings.flatMap((f) => f.mitigations.map((x) => [x.mitigationId, x.number])));
  const accepted = new Map(m.findings.flatMap((f) => (f.acceptedRisk === null ? [] : [[f.id, f.acceptedRisk.findingSeq]])));
  for (const f of m.facts) latest.set(f.fact, Math.max(latest.get(f.fact), f.number));
  return [
    ...of('finding_lines', 'items', 'linkedAt', ids.items, inProject('finding_lines', (r) => col('finding_lines', r, 'type') !== null && inStage('finding_lines')(r))),
    ...of('decision_versions', 'answers', 'receivedAt', ids.history, inProject('decision_versions', (r) => last.has(col('decision_versions', r, 'questionId')) && int('decision_versions', r, 'versionNumber') > last.get(r.questionId))),
    ...of('item_decisions', 'itemDecisions', 'receivedAt', ids.itemDecisions, inProject('item_decisions', inStage('item_decisions'))),
    ...of('project_facts', 'facts', 'at', ids.facts, inProject('project_facts', (r) => int('project_facts', r, 'number') > (latest.get(col('project_facts', r, 'fact')) ?? 0))),
    ...of('action_confirmations', 'confirmations', 'receivedAt', ids.confirmations, (r) => ofAction.has(col('action_confirmations', r, 'versionId'))),
    ...of('findings', 'findings', 'raisedAt', ids.findings, inProject('findings', inStage('findings'))),
    ...of('finding_events', 'events', 'at', ids.findingEvents, ofFinding('finding_events')),
    // The seal names the latest version of an action and the latest acceptance: an earlier one is no news.
    ...of('mitigation_versions', 'mitigations', 'receivedAt', ids.mitigationVersions, (r) => ofFinding('mitigation_versions')(r) && int('mitigation_versions', r, 'versionNumber') > (version.get(r.mitigationId) ?? 0)),
    ...of('accepted_risks', 'acceptedRisks', 'receivedAt', ids.acceptedRisks, (r) => ofFinding('accepted_risks')(r) && int('accepted_risks', r, 'findingSeq') > (accepted.get(r.findingId) ?? 0)),
    ...unnamedLinks(rows, m), ...missingNumbers(rows, m),
  ].sort();
}

/**
 * The number of the last answer that the seal names for each question of the stage, a withdrawal included; 0 for one that it holds no
 * answer to. A question that another answer switches off is left out: its own answers are none of the seal's matter.
 */
function lastAnswers(rows, m) {
  const number = new Map(rows.decision_versions.map((r) => [r.id, r.versionNumber]));
  return new Map(m.decisions.filter((d) => !own(d, 'derived')).map((d) => [d.question, d.number ?? (d.withdrawal === null ? 0 : number.get(d.withdrawal) ?? 0)]));
}

/** The links of the answers and actions that the seal shows, which it does not name. */
function unnamedLinks(rows, m) {
  const out = [];
  const look = (table, versionId, evidence, path) => {
    const named = new Set(evidence.map((e) => e.id));
    for (const l of rows[table]) if (col(table, l, 'versionId') === versionId && !named.has(col(table, l, 'evidenceId'))) out.push(`${path}.evidence[${l.evidenceId}]`);
  };
  for (const d of m.decisions) if (isStr(d.id)) look('decision_evidence', d.id, d.evidence, `decisions[${d.question}]`);
  for (const f of m.findings) for (const x of f.mitigations) look('mitigation_evidence', x.versionId, x.evidence, `findings[${f.id}].mitigations[${x.mitigationId}]`);
  return out;
}

/** Each number that no row has, below the last one that the seal names: of what was done to a finding, of the facts that the seal names the latest value of, and of the answers that it names the last of. */
function missingNumbers(rows, m) {
  const gaps = (last, have, path) => Array.from({ length: Math.max(0, last - 1) }, (_, n) => n + 1).filter((n) => !have.has(n)).map((n) => `${path}[${n}]`);
  const acts = ['finding_events', 'mitigation_versions', 'accepted_risks', 'item_decisions'];
  const given = (question) => new Set(rows.decision_versions.filter((r) => col('decision_versions', r, 'projectId') === m.project && col('decision_versions', r, 'questionId') === question).map((r) => col('decision_versions', r, 'versionNumber')));
  return [
    ...[...lastAnswers(rows, m)].flatMap(([question, last]) => gaps(last, given(question), `decisions[${question}].number`)),
    ...m.findings.flatMap((f) => {
      const named = [...f.events, ...f.mitigations, ...(f.acceptedRisk === null ? [] : [f.acceptedRisk]), ...m.itemDecisions.filter((d) => d.finding === f.id)];
      const have = new Set(acts.flatMap((t) => rows[t].filter((r) => col(t, r, 'findingId') === f.id).map((r) => col(t, r, 'findingSeq'))));
      return gaps(Math.max(0, ...named.map((x) => x.findingSeq)), have, `findings[${f.id}].findingSeq`);
    }),
    ...m.facts.filter((x) => !FACTS_IN_FULL.includes(x.fact)).flatMap((x) => {
      const t = 'project_facts';
      return gaps(x.number, new Set(rows[t].filter((r) => col(t, r, 'projectId') === m.project && col(t, r, 'fact') === x.fact).map((r) => col(t, r, 'number'))), `facts[${x.fact}].number`);
    }),
  ];
}
