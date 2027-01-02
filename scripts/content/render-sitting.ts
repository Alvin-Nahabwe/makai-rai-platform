/**
 * The sheets that the owner reads before signing a content version: every text and setting that differs from an earlier version,
 * both wordings side by side, and the hash of each of the nine groups.
 *
 *   npx tsx scripts/content/render-sitting.ts <from> <to> <out-dir>   # 5.3.0 5.4.0 docs/content/findings-5.4.0
 *
 * The rows come from the tables that `render-tables.ts texts` makes of each version, so a value that a signature covers and those
 * tables show cannot be missing here. The names of the areas and the texts of their controls are signed in `risk-mapping`, which
 * those tables do not hold; they are read from its payload.
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';

import { CONDITIONAL_SIGN_OFF_BATCHES, SIGN_OFF_BATCHES, signOffHash, signOffPayload, type SignOffPayload } from '@/lib/content/signoffs';
import { contentWithFieldMaps, loadFieldMapOf } from '@/lib/documents/fieldMaps';
import type { ContentSemver, LoadedContent } from '@/types/content';
import { DOCUMENT_TYPES, STAGES, type DocumentType, type Stage } from '@/types/record';
import type { FieldMap } from '@/types/documents';

import { isMainModule } from './cli';
import { otherContentTable, renderTextTables } from './render-tables';

/** A heading's rows, by label. */
type Rows = Map<string, string>;
type Sections = Map<string, Rows>;
type SheetName = Stage | 'controls-help-and-codes';
type Mapping = Extract<SignOffPayload, { batch: 'risk-mapping' }>;

/** Content before 5.4.0 shares one set of field maps; with them its documents compare with those of a version that has its own. */
export function withSharedFieldMaps(semver: ContentSemver): LoadedContent {
  const c = contentWithFieldMaps(semver);
  return c.fieldMaps !== undefined ? c : { ...c, fieldMaps: Object.fromEntries(DOCUMENT_TYPES.map((t) => [t, loadFieldMapOf(t, semver)])) as Record<DocumentType, FieldMap> };
}

const cells = (line: string): string[] => line.slice(2, -2).split(/(?<!\\) \| /);

/** Adds a row. A label that the heading has already gets a number, so that no row takes the place of another. */
function add(rows: Rows, label: string, text: string): void {
  let name = label;
  for (let n = 2; rows.has(name); n += 1) name = `${label} (${n})`;
  rows.set(name, text);
}

/** The rows of a rendered sheet under each of its headings. A table of more than two columns gives a row for each cell, named by its first cell and its column. */
function sectionsOf(sheet: string): Sections {
  const out: Sections = new Map();
  let rows: Rows = new Map(), head: string[] | null = null, plain = 0;
  for (const line of sheet.split('\n')) {
    const title = /^#{2,3} (.+)$/.exec(line)?.[1];
    if (title !== undefined) { rows = new Map(); head = null; plain = 0; out.set(title, rows); continue; }
    if (line.trim() === '') { head = null; continue; }
    if (line.startsWith('|---')) continue;
    if (line.startsWith('| ')) {
      const c = cells(line);
      if (head === null) { head = c; continue; }
      if (head.length === 2) add(rows, c[0], c[1]);
      else c.slice(1).forEach((v, i) => add(rows, `${c[0]}: ${head![i + 1].toLowerCase()}`, v));
      continue;
    }
    const q = /^\*\*Question:\*\* (.*)$/.exec(line)?.[1];
    if (q !== undefined) add(rows, 'Question', q);
    else if (!line.startsWith('Batch `')) { plain += 1; add(rows, plain === 1 ? 'Line' : `Line ${plain}`, line); }
  }
  return out;
}

const NOTHING: Rows = new Map();

/** The rows that differ, as a list with both wordings, in the order of the newer version; what is gone comes last. */
function changes(from: Rows, to: Rows, [a, b]: readonly [string, string], skip: (label: string) => boolean = () => false): string[] {
  const out: string[] = [];
  for (const [label, text] of to) {
    const before = from.get(label);
    if (before === text || skip(label)) continue;
    out.push(`- **${label}${before === undefined ? ' (new)' : ''}**`, ...(before === undefined ? [] : [`  - ${a}: ${before}`]), `  - ${b}: ${text}`);
  }
  for (const [label, text] of from) if (!to.has(label) && !skip(label)) out.push(`- **${label} (gone)**`, `  - ${a}: ${text}`);
  return out;
}

const mappingOf = (c: LoadedContent): Mapping => signOffPayload(c, 'risk-mapping') as Mapping;

/** The texts of each control, with the areas that suggest it. */
function controlsOf(m: Mapping): Sections {
  const out: Sections = new Map();
  for (const a of m.areas) for (const k of a.controls) {
    const rows: Rows = out.get(k.id) ?? new Map([['Name', k.name], ['Kind', k.type], ['Description', k.description],
      ...k.resources.flatMap((r, i): [string, string][] => [[`Link ${i + 1}`, r.title], [`Link ${i + 1}: address`, r.url], [`Link ${i + 1}: kind`, r.type ?? '(none)']])]);
    rows.set('Suggested for', [rows.get('Suggested for'), a.id].filter((x) => x !== undefined).join(', '));
    out.set(k.id, rows);
  }
  return new Map([...out].sort(([x], [y]) => x.localeCompare(y)));
}

/** What each question's answers put on the list of suggested controls. */
function suggestedOf(m: Mapping): Sections {
  return new Map(m.questions.map((q) => [q.id, new Map([
    ['Risk areas whose controls it suggests', q.gaps.join(', ') || '(none)'],
    ...Object.entries(q.optionAreas ?? {}).map(([o, areas]): [string, string] => [`Risk areas for the option "${o}"`, areas.join(', ') || '(none)']),
  ])]));
}

const areaId = (title: string): string | undefined => /^((?:PP|IP|PO)-\d{2}) /.exec(title)?.[1];

/** The four sheets, by name: one for each stage, and one for everything that belongs to no stage. */
export function sittingSheets(from: LoadedContent, fromVersion: ContentSemver, to: LoadedContent, toVersion: ContentSemver): Record<SheetName, string> {
  const names = [fromVersion, toVersion] as const;
  const [oldTexts, newTexts] = [renderTextTables(from, fromVersion), renderTextTables(to, toVersion)];
  const [oldOther, newOther] = [sectionsOf(otherContentTable(from, fromVersion)), sectionsOf(otherContentTable(to, toVersion))];
  const [oldMap, newMap] = [mappingOf(from), mappingOf(to)];
  const byArea = (s: Sections): Sections => new Map([...s].flatMap(([t, rows]) => { const id = areaId(t); return id === undefined ? [] : [[id, rows]]; }));
  const [oldAreas, newAreas] = [byArea(oldOther), byArea(newOther)];
  const [oldSuggested, newSuggested] = [suggestedOf(oldMap), suggestedOf(newMap)];

  const intro = (what: string): string[] => [
    `This sheet shows ${what} that differs between content ${fromVersion} and content ${toVersion}, in both wordings. What is not listed here is the same in both, except for two things that only \`texts/\` shows: a changed order of questions, modules or document fields, and the codes that stand behind a document field whose words changed. The sheet was made to be read before the signing. Nothing in it was signed then, and people used ${fromVersion}.`, '',
    'The texts were written and read with AI tools. No person outside that work has checked them. Where a text touches people\'s data, consent or the law, no legal reader and no advocate has read it.', '',
    'A mark "(new)" means that the earlier version has no such text. "(not on a page)" means that no page shows it. `texts/` holds every text of the version in full.', '',
  ];
  /** The groups that cover what the sheet shows, each with its hash. */
  const signing = (batches: readonly string[]): string[] => ['## What you sign', '',
    `You sign content ${toVersion} in nine groups. Each has a code, its hash, worked out from everything in the group. When one text or setting changes after the signing, the code changes, and the release command refuses the version until that group is signed again.`, '',
    'The group `other-content` also holds texts and settings that did not change and that nobody has signed before. All of them are in `texts/other-content.md`.', '',
    '| Group | Code (hash) |', '|---|---|',
    ...[...SIGN_OFF_BATCHES, ...CONDITIONAL_SIGN_OFF_BATCHES].filter((b) => batches.includes(b)).map((b) => `| \`${b}\` | \`${signOffHash(signOffPayload(to, b))}\` |`), ''];
  /** A heading for each id with a change. */
  const listed = (ids: readonly string[], title: (id: string) => string, of: (id: string) => string[]): string[] =>
    ids.flatMap((id) => { const c = of(id); return c.length === 0 ? [] : [`### ${title(id)}`, '', ...c, '']; });

  const out = {} as Record<SheetName, string>;
  for (const stage of STAGES) {
    const [a, b] = [sectionsOf(oldTexts[stage]), sectionsOf(newTexts[stage])];
    const questions = [...new Set([...b.keys(), ...a.keys()])];
    const body = listed(questions, (id) => id, (id) => {
      const c = [...changes(a.get(id) ?? NOTHING, b.get(id) ?? NOTHING, names), ...changes(oldSuggested.get(id) ?? NOTHING, newSuggested.get(id) ?? NOTHING, names)];
      const stem = b.get(id)?.get('Question');
      return c.length === 0 || stem === undefined ? c : [stem, '', ...c];
    });
    const inStage = (m: Mapping, c: LoadedContent) => m.areas.filter((x) => c.areas.get(x.id)?.stage === stage);
    const named = (m: Mapping, c: LoadedContent): Map<string, Rows> => new Map(inStage(m, c).map((x) => [x.id, new Map([['Name', x.name], ['Controls', x.controls.map((k) => k.id).join(', ') || '(none)']])]));
    const [oldNamed, newNamed] = [named(oldMap, from), named(newMap, to)];
    const areas = listed([...new Set([...newNamed.keys(), ...oldNamed.keys()])], (id) => `${id} ${to.areas.get(id)?.name ?? from.areas.get(id)?.name ?? ''}`, (id) =>
      [...changes(oldNamed.get(id) ?? NOTHING, newNamed.get(id) ?? NOTHING, names), ...changes(oldAreas.get(id) ?? NOTHING, newAreas.get(id) ?? NOTHING, names)]);
    const n = (xs: string[]): number => xs.filter((l) => l.startsWith('### ')).length;
    out[stage] = [`# To sign: content ${toVersion}, ${stage}`, '', ...intro('each text and setting of this stage\'s questions and risk areas'),
      'The texts of the controls are in `SITTING-controls-help-and-codes.md`.', '',
      '## Questions', '', `${b.size} questions, ${n(body)} with a change.`, '', ...body,
      '## Risk areas', '', `${newNamed.size} risk areas, ${n(areas)} with a change.`, '', ...areas,
      ...signing([`question-set:${stage}`, stage, 'risk-mapping', 'other-content'])].join('\n');
  }

  const [oldControls, newControls] = [controlsOf(oldMap), controlsOf(newMap)];
  const [oldHelp, newHelp] = [sectionsOf(oldTexts['help-and-reason-codes']), sectionsOf(newTexts['help-and-reason-codes'])];
  // The code that stands for a field is shown only where its words are the same, because it would say the same change twice.
  const sameWords = (title: string) => (label: string): boolean => {
    if (!label.endsWith(': as signed')) return false;
    const words = label.replace(/as signed$/, 'prints');
    return oldOther.get(title)?.get(words) !== newOther.get(title)?.get(words);
  };
  const rest = [...new Set([...newOther.keys(), ...oldOther.keys()])].filter((t) => areaId(t) === undefined);
  out['controls-help-and-codes'] = [`# To sign: content ${toVersion}, controls, help lines, reason codes and documents`, '', ...intro('each text and setting that belongs to no single stage'),
    '## Controls', '', ...listed([...new Set([...newControls.keys(), ...oldControls.keys()])], (id) => `${id} ${newControls.get(id)?.get('Name') ?? oldControls.get(id)?.get('Name') ?? ''}`, (id) => changes(oldControls.get(id) ?? NOTHING, newControls.get(id) ?? NOTHING, names)),
    '## Help lines of the documents, and reason codes', '', ...listed([...new Set([...newHelp.keys(), ...oldHelp.keys()])], (t) => t, (t) => changes(oldHelp.get(t) ?? NOTHING, newHelp.get(t) ?? NOTHING, names)),
    '## The platform, the stages, the settings and what each document prints', '', ...listed(rest, (t) => t, (t) => changes(oldOther.get(t) ?? NOTHING, newOther.get(t) ?? NOTHING, names, sameWords(t))),
    ...signing(['help-and-reason-codes', 'risk-mapping', 'other-content'])].join('\n');
  return out;
}

if (isMainModule(import.meta.url)) {
  const [from, to, outDir, ...rest] = process.argv.slice(2);
  if (from === undefined || to === undefined || outDir === undefined || rest.length > 0) throw new Error('usage: render-sitting.ts <from> <to> <out-dir>');
  for (const [name, text] of Object.entries(sittingSheets(withSharedFieldMaps(from), from, contentWithFieldMaps(to), to))) {
    const file = path.join(outDir, `SITTING-${name}.md`);
    writeFileSync(file, text);
    process.stdout.write(`wrote ${file}\n`);
  }
}
