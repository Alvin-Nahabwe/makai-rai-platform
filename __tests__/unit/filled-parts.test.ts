import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { buildLoadedContent } from '@/lib/content/loader';
import { parseParts } from '@/lib/decision/parts';
import { filledParts, firstDecisionBody } from '../../scripts/load/filledParts.mjs';

/** The boxes that the load scripts fill in, on every question of the draft: the server takes them, and they are about nobody. */
const c = buildLoadedContent('5.4.0', (f) => readFileSync(`data/content/5.4.0/${f}`));
const all = [...c.questions.values()];

it.each(['done', 'partly'] as const)('NFR-PERF-04 FR-DEC-01: the server takes the filled boxes of every question under "%s"', (status) => {
  let filled = 0;
  for (const q of all.filter((x) => x.type !== 'gate')) {
    const parts = filledParts(q, status);
    expect(parts === undefined, q.id).toBe((q.answerParts ?? []).length === 0);
    if (parts === undefined) continue;
    filled += 1;
    expect(parseParts(parts, q, status), q.id).toMatchObject({ parts: { codes: parts.codes } });
  }
  expect(filled).toBeGreaterThan(40);
});

it('NFR-SEC-17: the filled texts name groups and boxes, and no person', () => {
  const texts = all.flatMap((q) => ['done', 'partly'].flatMap((s) => Object.entries(filledParts(q, s as 'done')?.texts ?? {}).map(([id, text]) => ({ id, text, label: q.answerParts!.find((p) => p.id === id)!.label }))));
  const groups = texts.filter((t) => t.id === 'groups');
  expect(new Set(groups.map((t) => t.text))).toEqual(new Set(['Women\t420\t0.81\nMen\t380\t0.88\nPeople over 60\tfewer than 10\t']));
  for (const t of texts.filter((x) => x.id !== 'groups')) expect(t.text).toBe(`Load measurement text for the box "${t.label}": what was checked, and where it is kept.`);
});

it('NFR-PERF-04: the first answer of the report burst carries the boxes of its question, and nothing where there are none', () => {
  const by = (id: string) => all.find((q) => q.id === id)!;
  const body = (id: string, status: 'done' | 'partly' | 'not_yet' | null) => firstDecisionBody({ requestId: 'r', stage: 'in-processing', question: by(id), contentSemver: '5.4.0', status, n: 3 }) as Record<string, unknown>;
  expect(body('Q-IP-04', 'done').parts).toEqual(filledParts(by('Q-IP-04'), 'done'));
  expect(body('Q-IP-04', 'partly').parts).toEqual(filledParts(by('Q-IP-04'), 'partly'));
  expect(body('Q-IP-04', 'not_yet')).not.toHaveProperty('parts');
  expect(body('Q-IP-04', 'not_yet')).toMatchObject({ reasonCode: 'ny_planned_later', scopeAnswer: null });
  expect(body('Q-IP-09', 'done')).not.toHaveProperty('parts');
  expect(body('Q-PP-GATE-SENSITIVE', null)).toMatchObject({ status: null, scopeAnswer: 'yes' });
});
