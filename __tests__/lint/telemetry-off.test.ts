import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { load as loadYaml } from 'js-yaml';

/**
 * Two tools this project runs in production would otherwise phone home (the owner's answer of 2 December 2026, "Turn both
 * off now"):
 *
 * - Prisma's CLI sends a usage check to checkpoint.prisma.io whenever it runs. In production it runs only in the migrator
 *   service of `docker/docker-compose.prod.yml` (every runbook command reaches it as `--profile tools run --rm migrator`), so
 *   that service's environment carries `CHECKPOINT_DISABLE=1`.
 * - `next build` sends anonymous telemetry to Vercel unless `NEXT_TELEMETRY_DISABLED=1` is set. The image's build stage sets
 *   it before the build runs.
 *
 * Two more places run Prisma and so need the same switch (the owner's answer of 2 December 2026, "Turn those off too"): the
 * image's build stage, where `prisma generate` runs, and every CI workflow step that runs the Prisma CLI.
 *
 * CI's own `next build` steps need `NEXT_TELEMETRY_DISABLED=1` too (the owner's answer of 2 December 2026, "Turn it off in CI
 * too"). Next treats CI as an ephemeral machine and keeps its telemetry store in `.next/cache`; it does not turn telemetry off
 * there (`node_modules/next/dist/telemetry/storage.js`).
 *
 * The files are read as the neighbouring lint tests read them (`compose-image-pins.test.ts`): the compose file as YAML, the
 * Dockerfile line by line.
 */

const REPO_ROOT = join(__dirname, '../..');
const COMPOSE_PATH = 'docker/docker-compose.prod.yml';
const DOCKERFILE_PATH = 'docker/Dockerfile';

function read(rel: string): string {
  return readFileSync(join(REPO_ROOT, rel), 'utf8');
}

type Service = { environment?: Record<string, unknown> | string[] };

/** A service's environment as name → value, whether the compose file writes it as a map or a list. */
function environmentOf(service: Service): Record<string, string> {
  const env = service.environment ?? {};
  if (Array.isArray(env)) {
    return Object.fromEntries(env.map((entry) => {
      const at = entry.indexOf('=');
      return at === -1 ? [entry, ''] : [entry.slice(0, at), entry.slice(at + 1)];
    }));
  }
  return Object.fromEntries(Object.entries(env).map(([k, v]) => [k, String(v)]));
}

/** The lines of the Dockerfile stage named `name` (from its `FROM ... AS name` to the next `FROM`), comments dropped. */
function stageLines(dockerfile: string, name: string): string[] {
  const lines = dockerfile.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== '' && !l.startsWith('#'));
  const from = lines.findIndex((l) => new RegExp(`^FROM\\s+\\S+\\s+AS\\s+${name}$`, 'i').test(l));
  if (from === -1) return [];
  const next = lines.findIndex((l, i) => i > from && /^FROM\s/i.test(l));
  return lines.slice(from + 1, next === -1 ? lines.length : next);
}

describe('telemetry is off where production runs the tools that send it', () => {
  it('the migrator service sets CHECKPOINT_DISABLE=1, so the Prisma CLI makes no checkpoint call', () => {
    const doc = loadYaml(read(COMPOSE_PATH)) as { services: Record<string, Service> };
    expect(doc.services.migrator, 'the production compose file has a migrator service').toBeDefined();
    expect(environmentOf(doc.services.migrator).CHECKPOINT_DISABLE).toBe('1');
  });

  it('the build stage sets NEXT_TELEMETRY_DISABLED=1 before next build runs', () => {
    const builder = stageLines(read(DOCKERFILE_PATH), 'builder');
    const build = builder.findIndex((l) => /^RUN\s.*npm run build/.test(l));
    expect(build, 'the builder stage runs npm run build').toBeGreaterThanOrEqual(0);
    const env = builder.findIndex((l) => /^ENV\s+NEXT_TELEMETRY_DISABLED=1$/.test(l));
    expect(env, 'the builder stage sets ENV NEXT_TELEMETRY_DISABLED=1').toBeGreaterThanOrEqual(0);
    expect(env).toBeLessThan(build);
  });

  it('the build stage sets CHECKPOINT_DISABLE=1 before prisma generate runs', () => {
    const builder = stageLines(read(DOCKERFILE_PATH), 'builder');
    const generate = builder.findIndex((l) => /^RUN\s.*prisma generate/.test(l));
    expect(generate, 'the builder stage runs prisma generate').toBeGreaterThanOrEqual(0);
    const env = builder.findIndex((l) => /^ENV\s+CHECKPOINT_DISABLE=1$/.test(l));
    expect(env, 'the builder stage sets ENV CHECKPOINT_DISABLE=1').toBeGreaterThanOrEqual(0);
    expect(env).toBeLessThan(generate);
  });

  describe('every CI workflow step that runs the Prisma CLI has CHECKPOINT_DISABLE=1 in its step, job or workflow env', () => {
    type Step = { name?: string; run?: string; env?: Record<string, unknown> };
    type Workflow = { env?: Record<string, unknown>; jobs?: Record<string, { env?: Record<string, unknown>; steps?: Step[] }> };
    const files = readdirSync(join(REPO_ROOT, '.github/workflows')).filter((f) => /\.ya?ml$/.test(f));

    it('finds the workflows and at least one Prisma step, so the walk below is not empty', () => {
      expect(files.length).toBeGreaterThan(0);
      const prismaSteps = files.flatMap((f) => {
        const wf = loadYaml(read(`.github/workflows/${f}`)) as Workflow;
        return Object.values(wf.jobs ?? {}).flatMap((j) => (j.steps ?? []).filter((s) => /\bprisma\s+(generate|migrate|db|studio|format|validate)\b/.test(s.run ?? '')));
      });
      expect(prismaSteps.length).toBeGreaterThan(0);
    });

    for (const f of files) {
      it(`${f}`, () => {
        const wf = loadYaml(read(`.github/workflows/${f}`)) as Workflow;
        const offenders: string[] = [];
        for (const [jobId, job] of Object.entries(wf.jobs ?? {})) {
          for (const step of job.steps ?? []) {
            if (!/\bprisma\s+(generate|migrate|db|studio|format|validate)\b/.test(step.run ?? '')) continue;
            const value = String(step.env?.CHECKPOINT_DISABLE ?? job.env?.CHECKPOINT_DISABLE ?? wf.env?.CHECKPOINT_DISABLE ?? '');
            if (value !== '1') offenders.push(`${jobId}: ${step.name ?? step.run}`);
          }
        }
        expect(offenders, 'Prisma steps without CHECKPOINT_DISABLE=1').toEqual([]);
      });
    }
  });

  describe('every CI workflow step that runs next build has NEXT_TELEMETRY_DISABLED=1 in its step, job or workflow env', () => {
    type Step = { name?: string; run?: string; env?: Record<string, unknown> };
    type Workflow = { env?: Record<string, unknown>; jobs?: Record<string, { env?: Record<string, unknown>; steps?: Step[] }> };
    const files = readdirSync(join(REPO_ROOT, '.github/workflows')).filter((f) => /\.ya?ml$/.test(f));
    /** `npm run build` is `next build` (package.json's build script); either spelling in a step's `run` counts. */
    const BUILD = /\b(npm run build|next build)\b/;

    it('finds at least one next build step, so the walk below is not empty', () => {
      const buildSteps = files.flatMap((f) => {
        const wf = loadYaml(read(`.github/workflows/${f}`)) as Workflow;
        return Object.values(wf.jobs ?? {}).flatMap((j) => (j.steps ?? []).filter((s) => BUILD.test(s.run ?? '')));
      });
      expect(buildSteps.length).toBeGreaterThan(0);
    });

    for (const f of files) {
      it(`${f}`, () => {
        const wf = loadYaml(read(`.github/workflows/${f}`)) as Workflow;
        const offenders: string[] = [];
        for (const [jobId, job] of Object.entries(wf.jobs ?? {})) {
          for (const step of job.steps ?? []) {
            if (!BUILD.test(step.run ?? '')) continue;
            const value = String(step.env?.NEXT_TELEMETRY_DISABLED ?? job.env?.NEXT_TELEMETRY_DISABLED ?? wf.env?.NEXT_TELEMETRY_DISABLED ?? '');
            if (value !== '1') offenders.push(`${jobId}: ${step.name ?? step.run}`);
          }
        }
        expect(offenders, 'next build steps without NEXT_TELEMETRY_DISABLED=1').toEqual([]);
      });
    }
  });
});
