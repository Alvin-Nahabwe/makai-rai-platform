import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CONDITIONAL_SIGN_OFF_BATCHES, SIGN_OFF_BATCHES, signOffHash, signOffPayload, type SignOffBatch, type SignOffPayload } from '@/lib/content/signoffs';
import { contentWithFieldMaps } from '@/lib/documents/fieldMaps';
import type { LoadedContent } from '@/types/content';
import { sittingSheets, withSharedFieldMaps } from '@/scripts/content/render-sitting';
import { renderTextTables } from '@/scripts/content/render-tables';
import { STAGES } from '@/types/record';

// The real bundle, not the fixture that the setup file swaps in.
vi.unmock('@/lib/content/root');

const FROM = '5.3.0', TO = '5.4.0';
const DIR = join(process.cwd(), 'docs', 'content', `findings-${TO}`);
const [from, to] = [withSharedFieldMaps(FROM), contentWithFieldMaps(TO)];
const sheets = sittingSheets(from, FROM, to, TO);
const BATCHES = [...SIGN_OFF_BATCHES, ...CONDITIONAL_SIGN_OFF_BATCHES];

/** Every text of a value by its path. A list of things with an id goes by the id, so a moved question is no change. */
function texts(v: unknown, path = ''): Map<string, string> {
  if (typeof v === 'string') return new Map([[path, v]]);
  if (v === null || typeof v !== 'object') return new Map();
  const named = (x: unknown, i: number): string => { const o = x as { id?: unknown; fieldId?: unknown; code?: unknown } | null; return String(o?.id ?? o?.fieldId ?? o?.code ?? i); };
  const entries: [string, unknown][] = Array.isArray(v) ? v.map((x, i) => [named(x, i), x]) : Object.entries(v);
  return new Map(entries.flatMap(([k, x]) => [...texts(x, `${path}/${k}`)]));
}
const payload = (c: LoadedContent, b: SignOffBatch): SignOffPayload => signOffPayload(c, b);
const flat = (s: string): string => s.replace(/\\\|/g, '|').replace(/\s+/g, ' ').trim();
const all = flat(Object.values(sheets).join('\n'));
/** Values that the sheets give in words, or that only name something else the sheets show. The two tests of every field below cover them. */
const IN_WORDS = /\/(type|code|meaning|part|id|kind|ruleBehind|due|show|stage|filter|questionId|field|item|option|condition|structured|documentType|fieldId|status|besideForm|value)$|\/sources\/[^/]+\/|\/(answers|in|changed|controlsForProblem|controlsNotSuggested|gaps|optionAreas|stageApplicability)(\/|$)/;

describe('the sheets that compare a version with the one before it', () => {
  it.each(BATCHES)('%s: show every text that the signature covers and that changed, old and new', (batch) => {
    const [a, b] = [texts(payload(from, batch)), texts(payload(to, batch))];
    const changed = [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k) && !IN_WORDS.test(k));
    expect(changed.length, 'the two versions differ in this group').toBeGreaterThan(0);
    const missing = changed.flatMap((k) => [a.get(k), b.get(k)].filter((t) => t !== undefined && !all.includes(flat(t))).map((t) => `${k}: ${t!.slice(0, 80)}`));
    expect(missing).toEqual([]);
  });

  it.each(STAGES)('%s: change with every field of a question that the signature covers', (stage) => {
    type Json = Record<string, unknown>;
    const withoutHash = (s: string): string => s.replace(/sha256: .*/g, '').replace(/`[0-9a-f]{64}`/g, '');
    /** The full text of the stage, and the sheet that compares it: each has to change with the field. */
    const shown = (c: LoadedContent): string[] => [renderTextTables(c, TO)[stage], sittingSheets(from, FROM, c, TO)[stage]].map(withoutHash);
    const before = shown(to);
    /** A part of an answer, and a choice in it, has a code and sentences of its own, so it is a place of its own. */
    const entry = (x: unknown): string => { const o = x as { id?: unknown; code?: unknown } | null; const name = String(o?.code ?? o?.id ?? ''); return /^[a-z_]+$/.test(name) ? name : '#'; };
    // One place for each field: its path without the numbers of the lists on the way. The marks of a changed question are one row each, so each has its place.
    const places = new Map<string, { id: string; path: (string | number)[]; value: string | boolean }>();
    const walk = (id: string, v: unknown, path: (string | number)[], at: string): void => {
      if (typeof v === 'string' || typeof v === 'boolean') {
        const key = path[0] === 'askedOtherwise' ? [id, ...path].join('/') : at;
        if (!places.has(key)) places.set(key, { id, path, value: v });
      } else if (Array.isArray(v)) v.forEach((x, i) => walk(id, x, [...path, i], `${at}/${entry(x)}`));
      else if (v !== null && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(id, x, [...path, k], `${at}/${k}`);
    };
    for (const q of (payload(to, stage) as Extract<SignOffPayload, { batch: typeof stage }>).questions) { const { id, ...rest } = q; walk(id, rest, [], ''); }
    expect(places.size).toBeGreaterThan(25);
    const unseen = [...places].flatMap(([key, { id, path, value }]) => {
      const q = structuredClone(to.questions.get(id)) as unknown as Json;
      const last = path.at(-1)!;
      const holder = path.slice(0, -1).reduce<Json>((o, k) => o[k] as Json, q);
      expect(holder[last], `${id} ${key}`).toBe(value);
      holder[last] = typeof value === 'boolean' ? !value : `${value} changed`;
      const now = shown({ ...to, questions: new Map(to.questions).set(id, q as never) });
      return ['texts', 'sheet'].filter((_, i) => now[i] === before[i]).map((where) => `${key} (${where})`);
    });
    expect(unseen).toEqual([]);
  }, 120_000);   // it makes the sheets once for each field

  it('change with every other field that one of the nine signatures covers, apart from two that do not differ', () => {
    type Json = Record<string, unknown>;
    const noHash = (c: LoadedContent): string => Object.values(sittingSheets(from, FROM, c, TO)).join('\n').replace(/sha256: .*/g, '').replace(/`[0-9a-f]{64}`/g, '');
    /** What is signed, without the three groups that the case above covers; null for content that cannot be signed at all. */
    const signed = (c: LoadedContent): string | null => {
      try { return JSON.stringify(BATCHES.filter((b) => !(STAGES as readonly string[]).includes(b)).map((b) => payload(c, b))); } catch { return null; }
    };
    /** One place for each kind of value, and another value of that kind, for a place where a made-up one cannot be signed or shown. */
    const places = new Map<string, { path: (string | number)[]; value: string | boolean; other?: string | boolean }>();
    const walk = (v: unknown, path: (string | number)[], key: string): void => {
      if (typeof v === 'string' || typeof v === 'boolean') {
        const first = places.get(key);
        if (first === undefined) places.set(key, { path, value: v });
        else if (first.other === undefined && first.value !== v) first.other = v;
      } else if (v instanceof Map) for (const [k, x] of v) walk(x, [...path, k as string], `${key}/#`);
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...path, i], `${key}/#`));
      else if (v !== null && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, [...path, k], `${key}/${k}`);
    };
    walk(to, [], '');
    const [was, before] = [signed(to), noHash(to)];
    const [unseen, broken]: [string[], string[]] = [[], []];
    let covered = 0;
    const withValue = (path: (string | number)[], value: string | boolean): LoadedContent => {
      const c = structuredClone(to);
      const holder = path.slice(0, -1).reduce<unknown>((o, k) => (o instanceof Map ? o.get(k) : (o as Json)[k]), c) as Json;
      holder[path.at(-1)!] = value;
      return c;
    };
    const sheetOf = (c: LoadedContent): string | null => { try { return noHash(c); } catch { return null; } };
    for (const [key, { path, value, other }] of places) {
      const tried = [typeof value === 'boolean' ? !value : `${value} changed`, ...(other === undefined ? [] : [other])].map((v) => withValue(path, v));
      const changed = tried.filter((c) => { const now = signed(c); return now !== was && now !== null; });
      if (changed.length === 0) continue;
      covered += 1;
      const made = changed.map(sheetOf).filter((x) => x !== null);
      if (made.length === 0) broken.push(key);
      else if (made.includes(before)) unseen.push(key);
    }
    expect(covered).toBeGreaterThan(140);
    // No sheet shows these. A document's type is the name of its own list, and the one condition (Q-PP-13, Q-PP-14) is the same in both versions.
    expect(unseen.sort()).toEqual(['/fieldMaps/data_card/documentType', '/fieldMaps/mitigation_plan/documentType', '/fieldMaps/model_card/documentType', '/questions/#/condition/value']);
    expect(broken, 'kinds of value of which no change could be tried').toEqual([]);
    expect([...from.questions.values()].flatMap((q) => (q.condition ? [[q.id, q.condition]] : []))).toEqual([...to.questions.values()].flatMap((q) => (q.condition ? [[q.id, q.condition]] : [])));
  }, 120_000);   // it makes the sheets once for each field

  it('name the hash of each of the nine groups', () => {
    for (const b of BATCHES) expect(Object.values(sheets).some((s) => s.includes(`| \`${b}\` | \`${signOffHash(payload(to, b))}\` |`)), b).toBe(true);
  });

  it('leave out what did not change', () => {
    const same = to.questions.get('Q-PP-01')!;
    const as = { ...from, questions: new Map([...to.questions].map(([id, q]) => [id, q])) } as LoadedContent;
    expect(sittingSheets({ ...as, areas: to.areas, controls: to.controls, documentHelp: to.documentHelp, reasonCodes: to.reasonCodes, descriptions: to.descriptions, fieldMaps: to.fieldMaps, stageApplicability: to.stageApplicability }, FROM, to, TO)['pre-processing'])
      .not.toContain(same.expectedPractice);
  });

  it('in the repository are what the content gives today', () => {
    const files = readdirSync(DIR).filter((f) => f.startsWith('SITTING-')).sort();
    expect(files).toEqual(Object.keys(sheets).map((n) => `SITTING-${n}.md`).sort());
    // Made again with: npx tsx scripts/content/render-sitting.ts 5.3.0 5.4.0 docs/content/findings-5.4.0
    for (const [n, s] of Object.entries(sheets)) expect(readFileSync(join(DIR, `SITTING-${n}.md`), 'utf8') === s, `SITTING-${n}.md is out of date`).toBe(true);
  });
});
