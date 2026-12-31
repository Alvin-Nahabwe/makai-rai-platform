import { CONFIRM_COPY, DUE_COPY } from '@/lib/question/confirm/copy';
import { Link, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { ReactElement } from 'react';
import type { Stage } from '@/types/record';
import { publicOrigin } from '@/lib/publicOrigin';
import { CONTROLS_AFTER_APPROVAL, STAGE_TERMS, WORKING_REPORT_PAGE as W, WORKING_REPORT_TITLE } from '../copy';
import { OPEN_HEADINGS, PLAN_COPY } from '../open/copy';
import { couldSuggest, startsSection, type OpenItem, type OpenSectionKey, type ReportControl, type WorkingReportPageOne } from '../workingReport';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { footerLinesOf, framedPage, newPrinter, pageHead, ROOM_UNDER, styles } from './frame';

/**
 * Page 1 of the working report, "Where this project stands". It is the same page the three documents
 * share (fixed header and footer, title, organisation and project, then sections), laid out as they are: the section is the 14 pt heading,
 * a risk area the 11.5 pt line under it, an item a label with its facts under it in the body size, and the item's place in the 8.5 pt gray
 * line the other documents give provenance. No new type size, colour or rule. Team text reaches the PDF only through `<Text>` children.
 *
 * The page is built as blocks and drawn twice from them, as elements and as plain text, so the two hold the same words.
 */

const local = StyleSheet.create({
  group: { fontSize: 11.5, lineHeight: 1.35, marginBottom: 4 },
  area: { fontSize: 10.5, color: '#333333', marginBottom: 3 },
  fact: { fontSize: 10, marginTop: 1 },
  control: { fontSize: 10, marginTop: 1, marginLeft: 10 },
  // An area's list, as on screen, is a block of its own under its own heading. Paper has no lighter surface than the page,
  // so the block is set apart by its indent and a thin border.
  areaControls: { marginLeft: 10, marginBottom: 7, paddingVertical: 5, paddingHorizontal: 8, borderWidth: 0.75, borderColor: '#999999', borderRadius: 3 },
  ways: { fontSize: 11, marginBottom: 2 },
});

/** A suggested control on page 1: its words, and the absolute address of its notebook when it has one. */
type ControlLine = { label: string; notebookUrl: string | null };

type Block =
  /** `area`: a risk area under the heading of what is the matter. */
  | { kind: 'section' | 'group' | 'area' | 'note' | 'line'; text: string }
  | { kind: 'item'; label: string; facts: string[]; controls?: ControlLine[]; place: string }
  /** An area's controls, once, after its items. */
  | { kind: 'controls'; controls: ControlLine[] };

const stageName = (st: Stage): string => STAGE_TERMS[st].term;
const place = (st: Stage, questionId: string | null): string => W.placeOf(stageName(st), questionId);

function factsOf(i: OpenItem): string[] {
  const facts: string[] = [];
  // A shortfall's title already holds the question's words; the question is a line of its own only when the title says something else.
  if (i.questionText !== null && !i.title.includes(i.questionText)) facts.push(`${i.questionWhenAnswered ? W.questionWhenAnswered : W.question}: ${i.questionText}`);
  if (i.answer !== null) facts.push(`${W.answer}: ${i.answer}`);
  if (i.result !== undefined) facts.push(i.result);
  facts.push(...(i.facts ?? []));
  if (i.alsoAreas.length > 0) facts.push(`${W.alsoTouches}: ${i.alsoAreas.join(', ')}`);
  // A line no control covers says so.
  if (i.noControlCovers) facts.push(FINDINGS_COPY.areas.noControlCovers);
  return facts;
}

/**
 * The notebook's address is the public origin plus the file's own path, the route the question page's control card links. `publicOrigin` refuses
 * when no origin is configured, and that refusal is not caught here: a link built from a guess would print as a dead address.
 */
function controlLines(controls: readonly ReportControl[]): ControlLine[] {
  return controls.map((c) => ({ label: `${c.name} (${c.id})`, notebookUrl: c.notebookHref === null ? null : new URL(c.notebookHref, publicOrigin()).toString() }));
}

function blocksOf(s: WorkingReportPageOne): Block[] {
  const blocks: Block[] = [];
  if (s.omittedAnswers > 0) blocks.push({ kind: 'note', text: W.omitted(s.omittedAnswers) });

  blocks.push({ kind: 'section', text: W.nextSteps });
  const [due, open]: [Block[], Block[]] = [[], []];
  for (const m of s.mustHaves) {
    const name = stageName(m.stage);
    if (m.questions.length > 0) due.push({ kind: 'group', text: m.others === undefined ? W.mustHaves(name) : DUE_COPY.mustHavesOf(name) });
    for (const q of m.questions) due.push({ kind: 'line', text: `${q.number} ${q.text}` });
    if (m.others === undefined || m.others.length === 0) continue;
    due.push({ kind: 'group', text: DUE_COPY.othersOf(m.others.length, m.questions.length > 0, name) });
    for (const q of m.others) due.push({ kind: 'line', text: `${q.number} ${q.text}` });
  }
  if (s.nextSteps.length === 0) {
    if (s.mustHaves.length === 0) open.push({ kind: 'line', text: W.nothingOpen });
  } else if (!s.controlsShown && couldSuggest(s.nextSteps)) open.push({ kind: 'line', text: CONTROLS_AFTER_APPROVAL });
  for (const [n, g] of s.nextSteps.entries()) {
    if (startsSection(s.nextSteps, n)) {
      const { name, what } = OPEN_HEADINGS[g.section as OpenSectionKey];
      open.push({ kind: 'group', text: name }, { kind: 'line', text: what });
    }
    // The problems found are one group and stand under their section's heading alone.
    if (g.section !== 'concern') open.push({ kind: g.section === undefined ? 'group' : 'area', text: g.areaName });
    for (const i of g.items) open.push({ kind: 'item', label: i.title, facts: factsOf(i), controls: s.controlsShown ? controlLines(i.controls) : [], place: place(i.stage, i.facts === undefined ? i.questionId : null) });
    if (s.controlsShown && g.controls.length > 0) open.push({ kind: 'controls', controls: controlLines(g.controls) });
  }
  // Where findings have types, what the team found stands above what it has not answered yet.
  blocks.push(...(s.decided === undefined ? [...due, ...open] : [...open, ...due]));
  if (s.notDue !== undefined && s.notDue > 0) blocks.push({ kind: 'note', text: PLAN_COPY.notDue(s.notDue) });

  if (s.riskAccepted.length > 0) {
    blocks.push({ kind: 'section', text: W.riskAccepted });
    for (const a of s.riskAccepted) {
      blocks.push({ kind: 'item', label: a.title, facts: [`${W.reason}: ${a.reason}`], place: a.areaName ?? '' });
    }
  }

  for (const d of s.decided ?? []) {
    blocks.push({ kind: 'section', text: d.heading }, ...d.rows.map((x) => ({ kind: 'item' as const, label: x.title, facts: [...x.facts], place: stageName(x.stage) })));
  }
  if (s.toConfirm !== undefined && s.toConfirm.length > 0) {
    blocks.push({ kind: 'section', text: CONFIRM_COPY.heading }, { kind: 'line', text: CONFIRM_COPY.lead });
    for (const c of s.toConfirm) blocks.push({ kind: 'item', label: PLAN_COPY.question(c.questionId, c.text), facts: [CONFIRM_COPY.why[c.why]], place: stageName(c.stage) });
  }

  blocks.push({ kind: 'section', text: W.inPlace });
  if (s.inPlace.length === 0) blocks.push({ kind: 'line', text: W.nothingInPlace });
  let last: Stage | null = null;
  for (const q of s.inPlace) {
    if (q.stage !== last) { blocks.push({ kind: 'group', text: stageName(q.stage) }); last = q.stage; }
    blocks.push({ kind: 'item', label: `${q.questionId} ${q.questionWhenAnswered ? `${W.questionWhenAnswered}: ` : ''}${q.questionText}`, facts: [`${W.answer}: ${q.answer}`, ...(q.result === undefined ? [] : [q.result]), ...(q.toConfirm === undefined ? [] : [W.toConfirm(q.toConfirm)]), ...(q.notes ?? [])], place: '' });
  }

  blocks.push({ kind: 'section', text: W.doesNotApply });
  if (s.doesNotApply.length === 0) blocks.push({ kind: 'line', text: W.nothingNotApplicable });
  last = null;
  for (const q of s.doesNotApply) {
    if (q.stage !== last) { blocks.push({ kind: 'group', text: stageName(q.stage) }); last = q.stage; }
    blocks.push({ kind: 'item', label: `${q.questionId} ${q.questionWhenAnswered ? `${W.questionWhenAnswered}: ` : ''}${q.questionText}`, facts: [...(q.answer !== null ? [`${W.answer}: ${q.answer}`] : []), ...q.why.split('\n')], place: '' });
  }
  return blocks;
}

/**
 * About how high a text is on paper, in points, and for ordinary text not less than it is: 84 letters to a line. It only decides how much
 * has to stand under a heading, so a guess that is too high costs a few empty lines, and one that is too low lets an entry break.
 */
const heightOf = (text: string): number => text.split('\n').reduce((sum, part) => sum + Math.max(1, Math.ceil(part.length / 84)), 0) * 16;
const controlTexts = (controls: readonly ControlLine[]): string[] => controls.map((c) => `${c.label}${c.notebookUrl === null ? '' : `, ${W.hasNotebook} (${c.notebookUrl})`}`);
/** An entry up to this height stands whole on one page. A higher one goes on over the page's end: a box that must not break and is higher than the page is drawn over itself. */
const WHOLE_UP_TO = 260;

/** The room that a heading or an entry's first line needs under it, so that it does not stand alone at the foot of the page (`minPresenceAhead`). */
function roomUnder(blocks: readonly Block[], at: number): number {
  const b = blocks[at];
  if (b.kind === 'item') {
    const under = [...b.facts, ...(b.controls === undefined || b.controls.length === 0 ? [] : [W.controls, ...controlTexts(b.controls)]), ...(b.place === '' ? [] : [b.place])];
    const whole = under.reduce((sum, text) => sum + heightOf(text), 0);
    return heightOf(b.label) + whole <= WHOLE_UP_TO ? whole : ROOM_UNDER.label;
  }
  let room = 0;
  for (const [n, next] of blocks.slice(at + 1).entries()) {
    const after = blocks[at + 2 + n]?.kind;
    switch (next.kind) {
      case 'section': case 'group': case 'area': room += heightOf(next.text) + 12; break;
      // A line between a heading and an entry explains the heading.
      case 'note': case 'line': room += heightOf(next.text); if (after !== 'item' && after !== 'area') return room; break;
      case 'item': return room + 7 + heightOf(next.label) + roomUnder([next], 0);
      // An area's controls stand after its items, so no heading meets them first.
      case 'controls': return room;
    }
  }
  return room;
}

/** Page 1 as a page and its plain-text copy. Always a draft: its footer and header read the time its answers were read. */
export function summaryPage(s: WorkingReportPageOne, meta: { organisationName: string; projectName: string }): { page: ReactElement; plainText: string } {
  const printer = newPrinter();
  const { print } = printer;
  const blocks = blocksOf(s);
  // Page 1 prints its own omitted line among its blocks (above), so the frame prints none: omitted 0 here.
  const stamp = { kind: 'draft', takenAt: s.takenAt, omitted: 0 } as const;

  // Every part is a child of the page itself: react-pdf keeps room under a text only where something stands above it in the same container.
  const controlsOf = (controls: readonly ControlLine[], n: number): ReactElement[] => controls.map((c, k) => (
    <Text key={`${n}c${k}`} style={local.control}>
      {print(c.label)}
      {c.notebookUrl === null ? null : <>{', '}<Link src={c.notebookUrl}>{W.hasNotebook}</Link>{` (${c.notebookUrl})`}</>}
    </Text>
  ));
  const body = blocks.flatMap((b, n): ReactElement[] => {
    // What follows an entry stands 7 points further from it.
    const spaced = (own: number): { marginTop: number } => ({ marginTop: own + (blocks[n - 1]?.kind === 'item' ? 7 : 0) });
    switch (b.kind) {
      case 'section': return [<Text key={n} style={[styles.section, spaced(16)]} minPresenceAhead={roomUnder(blocks, n)}>{print(b.text)}</Text>];
      case 'group': return [<Text key={n} style={[local.group, spaced(8)]} minPresenceAhead={roomUnder(blocks, n)}>{print(b.text)}</Text>];
      case 'area': return [<Text key={n} style={[local.area, spaced(6)]} minPresenceAhead={roomUnder(blocks, n)}>{print(b.text)}</Text>];
      case 'note': return [<Text key={n} style={[styles.note, spaced(6)]}>{print(b.text)}</Text>];
      case 'line': return [<Text key={n} style={styles.text}>{print(b.text)}</Text>];
      case 'controls': return [
        <View key={n} style={[local.areaControls, spaced(0)]} wrap={false}>
          <Text style={local.ways}>{print(FINDINGS_COPY.finding.ways)}</Text>
          {controlsOf(b.controls, n)}
        </View>,
      ];
      case 'item': return [
        <Text key={n} style={[styles.label, spaced(0)]} minPresenceAhead={roomUnder(blocks, n)}>{print(b.label)}</Text>,
        ...b.facts.map((f, k) => <Text key={`${n}f${k}`} style={local.fact}>{print(f)}</Text>),
        ...(b.controls === undefined || b.controls.length === 0 ? [] : [<Text key={`${n}w`} style={local.fact}>{`${W.controls}:`}</Text>]),
        ...controlsOf(b.controls ?? [], n),
        ...(b.place === '' ? [] : [<Text key={`${n}p`} style={styles.provenance}>{print(b.place)}</Text>]),
      ];
    }
  });
  const { page, header } = framedPage(stamp, WORKING_REPORT_TITLE, [...pageHead(W.title, meta, printer), ...body]);

  const lines: string[] = [header as string, W.title, `Organisation: ${meta.organisationName}`, `Project: ${meta.projectName}`];
  for (const b of blocks) {
    switch (b.kind) {
      case 'section': case 'group': case 'area': lines.push('', b.text); break;
      case 'note': case 'line': lines.push(b.text); break;
      case 'item': lines.push('', b.label, ...b.facts);
        if (b.controls !== undefined && b.controls.length > 0) {
          lines.push(`${W.controls}:`);
          for (const c of b.controls) lines.push(c.label, ...(c.notebookUrl === null ? [] : [`${W.hasNotebook}: ${c.notebookUrl}`]));
        }
        if (b.place !== '') lines.push(b.place);
        break;
      case 'controls':
        lines.push('', FINDINGS_COPY.finding.ways);
        for (const c of b.controls) lines.push(c.label, ...(c.notebookUrl === null ? [] : [`${W.hasNotebook}: ${c.notebookUrl}`]));
        break;
    }
  }
  lines.push('', ...footerLinesOf(stamp, WORKING_REPORT_TITLE));
  return { page, plainText: `${lines.join('\n')}\n` };
}
