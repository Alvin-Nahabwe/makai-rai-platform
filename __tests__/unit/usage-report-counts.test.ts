import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { loadContent, questionsInStage } from '@/lib/content/loader';
import type { ContentSemver } from '@/types/content';
import type { Stage } from '@/types/record';

// The real content, not the fixture bundle the setup file swaps in.
vi.unmock('@/lib/content/root');

/**
 * D-431: the usage report's denominator is a count table inside ops/host/makrai-usage-report.sql, because the
 * host reaches the database and not the content files. This guard fails when a content version, its question
 * counts, the gate, or the stage-applicability table drifts from what the SQL says.
 */

const SQL = readFileSync('ops/host/makrai-usage-report.sql', 'utf8');
const STAGES: Stage[] = ['pre-processing', 'in-processing', 'post-processing'];
const DEV_STAGES = ['concept', 'development', 'testing', 'deployed', 'retired'] as const;
const index = JSON.parse(readFileSync('data/content/index.json', 'utf8')) as { running: ContentSemver; versions: ContentSemver[] };
const versions = index.versions;
const running = index.running;

function between(name: string): string {
  const m = new RegExp(`-- ${name} start\\n([\\s\\S]*?)-- ${name} end`).exec(SQL);
  expect(m, `the SQL has "-- ${name} start" and "-- ${name} end" markers`).not.toBeNull();
  return (m as RegExpExecArray)[1];
}

const table = new Map<string, { questions: number; gated: number }>();
for (const m of between('count table').matchAll(/\('([^']+)',\s*'([^']+)',\s*(\d+),\s*(\d+)\)/g)) {
  table.set(`${m[1]}|${m[2]}`, { questions: Number(m[3]), gated: Number(m[4]) });
}
const list = (s: string) => [...s.matchAll(/'([^']+)'/g)].map((m) => m[1]);

describe('usage report count table', () => {
  it('has one row per listed version and stage, and no other', () => {
    expect([...table.keys()].sort()).toEqual(versions.flatMap((v) => STAGES.map((s) => `${v}|${s}`)).sort());
  });

  it.each(versions)('%s: questions and gated match the loader, per stage', (semver) => {
    const c = loadContent(semver);
    for (const stage of STAGES) {
      const qs = questionsInStage(c, stage);
      expect(table.get(`${semver}|${stage}`), `${semver} ${stage}`).toEqual({
        questions: qs.length,
        gated: qs.filter((q) => q.condition !== undefined).length,
      });
    }
  });

  it.each(versions)('%s: the gate and the conditioned ids named in the SQL are the content\'s', (semver) => {
    const c = loadContent(semver);
    const all = [...c.questions.values()];
    const gates = all.filter((q) => q.type === 'gate').map((q) => q.id);
    const conditioned = all.filter((q) => q.condition !== undefined).map((q) => q.id).sort();
    const block = between('gate');
    expect(list(/'([^']+)'::text AS gate_id/.exec(block)?.[0] ?? '')).toEqual(gates);
    expect(list(/ARRAY\[([^\]]*)\]/.exec(block)?.[1] ?? '').sort()).toEqual(conditioned);
    for (const q of all.filter((x) => x.condition !== undefined)) expect(q.condition?.questionId).toBe(gates[0]);
  });

  // The report applies one table to every project, as the app does with its running content; older versions had no table.
  it('stage applicability CASE matches the running version\'s projectConfig.json', () => {
    const semver = running;
    // As the loader reads it: a version with no table in projectConfig.json lets every stage apply at every development stage.
    const table = loadContent(semver).stageApplicability;
    const config = { stageApplicability: Object.fromEntries(DEV_STAGES.map((d) => [d, table === null ? STAGES : [...table[d]]])) };
    const block = between('applicability');
    const whens = new Map([...block.matchAll(/WHEN '(\w+)' THEN ARRAY\[([^\]]*)\]/g)].map((m) => [m[1], list(m[2])]));
    const otherwise = list(/ELSE ARRAY\[([^\]]*)\]/.exec(block)?.[1] ?? '');
    expect([...whens.keys()].sort()).toEqual(Object.keys(config.stageApplicability).sort());
    for (const [dev, stages] of Object.entries(config.stageApplicability)) expect(whens.get(dev)).toEqual(stages);
    // A project with no development stage (the ELSE) sees every stage, as the app does.
    expect(otherwise).toEqual(STAGES);
  });

  it('the guard\'s version list is the count table\'s versions', () => {
    const guard = list(/-- guard list start\n([\s\S]*?)-- guard list end/.exec(SQL)?.[1] ?? '');
    expect(guard.sort()).toEqual([...versions].sort());
  });
});
