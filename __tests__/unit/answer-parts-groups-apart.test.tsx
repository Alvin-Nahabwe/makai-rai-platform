// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { AnswerPartFieldsProps } from '@/components/decision/AnswerPartFields';
import { loadContent } from '@/lib/content/loader';

/** NFR-PERF-02: most questions compare no groups, and their page is near its limit, so the rows for groups come only where a question asks for them. */
const fetched = vi.hoisted(() => ({ rows: 0 }));
vi.mock('@/components/decision/GroupRows', async (real) => { fetched.rows += 1; return real(); });
const { AnswerPartsOnDemand } = await import('@/components/decision/AnswerPartsOnDemand');
afterEach(cleanup);

const props = (id: string): AnswerPartFieldsProps => ({
  parts: loadContent('0.0.5-fixture').questions.get(id)!.answerParts!.filter((p) => p.showsAfter === undefined), value: { codes: {}, texts: {} }, errors: [], disabled: false, prints: undefined, onChange: () => {},
});
const settle = async (label: string) => { for (let i = 0; i < 40 && screen.queryAllByText(label).length === 0; i++) await act(async () => { await new Promise((r) => { setTimeout(r, 25); }); }); };

it('a question that compares no groups fetches no rows for them, and one that does has them, also after the first', async () => {
  const [plain, grouped] = [props('Q-PO-02'), props('Q-PP-18')];
  expect([plain, grouped].map((p) => p.parts.some((x) => x.id === 'groups'))).toEqual([false, true]);
  const first = render(<AnswerPartsOnDemand {...plain} />);
  await settle(plain.parts[0].label);
  expect(screen.getAllByText(plain.parts[0].label).length).toBeGreaterThan(0);
  expect(fetched.rows).toBe(0);
  first.unmount();
  render(<AnswerPartsOnDemand {...grouped} />);
  const label = grouped.parts.find((x) => x.id === 'groups')!.label;
  await settle(label);
  expect(screen.getByRole('group', { name: label })).toBeTruthy();
  expect(fetched.rows).toBe(1);
});
