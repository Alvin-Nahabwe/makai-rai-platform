import { Children, type ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { fieldDocumentPage, renderFieldDocument } from '@/lib/documents/render/frame';
import type { RenderInput } from '@/lib/documents/render/index';
import { pdfPageRuns } from '../helpers/pdfText';

/** FR-DOC-02: a field's name, or a section's, never stands alone at the foot of a page with its text on the next one. */
const field = (n: number, text: string, section = 'A section') => ({ fieldId: `DC-${n}`, label: `Field ${n}`, section, text, provenance: '' });
const input = (lines: number): RenderInput => ({
  map: { documentType: 'data_card', homeStage: 'pre-processing', templateVersion: '1', fields: [] },
  fields: [field(1, Array.from({ length: lines }, (_, i) => `Line ${i + 1}`).join('\n')), field(2, 'One\nTwo\nThree'), field(3, 'Four\nFive\nSix', 'Another section')],
  stamp: { kind: 'draft', takenAt: '2026-12-31T08:00:00.000Z', omitted: 0 }, organisationName: 'O', projectName: 'P',
} as unknown as RenderInput);

describe('page breaks of a document', () => {
  it('keep a name with the start of its text, wherever on the page it falls', async () => {
    const alone: string[] = [];
    let breaks = 0;
    for (let lines = 22; lines <= 60; lines += 1) {
      const pages = pdfPageRuns((await renderFieldDocument(input(lines), 'Data card')).pdf);
      breaks += pages.length - 1;
      for (const runs of pages.slice(0, -1)) {
        // The draft's line and the footer stand on every page; what is left is the flow.
        const flow = runs.map((r) => r.trim()).filter((r) => r !== '' && pages.every((p) => p.map((x) => x.trim()).includes(r)) === false && !/^Page \d+/.test(r));
        const last = flow.at(-1) ?? '';
        if (/^(DC-\d+ Field \d+|A section|Another section)$/.test(last)) alone.push(`${lines} lines: ${last}`);
      }
    }
    expect(breaks).toBeGreaterThan(5);
    expect(alone).toEqual([]);
  });
  it('a field that follows another one stands apart from it, and the first of a section close under its heading', () => {
    const fields = [field(1, 'One'), field(2, 'Two'), field(3, 'Three', 'Another section')];
    const { page } = fieldDocumentPage({ ...input(1), fields } as unknown as RenderInput, 'Data card');
    const all: ReactElement<{ children?: unknown; style?: unknown }>[] = [];
    const walk = (node: unknown): void => { Children.forEach(node as ReactElement, (c) => { if (typeof c === 'object' && c !== null) { all.push(c as (typeof all)[number]); walk((c as (typeof all)[number]).props.children); } }); };
    walk(page);
    const gap = (n: number) => Object.assign({}, ...[all.find((e) => String(e.key).endsWith(`l-DC-${n}`))!.props.style].flat() as object[]).marginTop ?? 0;
    expect([gap(1), gap(2) > 0, gap(3)]).toEqual([0, true, 0]);
  });
});
