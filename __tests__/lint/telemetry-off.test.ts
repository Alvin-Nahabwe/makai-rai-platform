import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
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
});
