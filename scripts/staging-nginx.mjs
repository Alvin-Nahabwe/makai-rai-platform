// Generates docker/nginx/staging.conf from docker/nginx/default.conf (D-429).
//
// Staging is a second copy of the app on its own host, and it must be served by the same nginx
// rules as production or it rehearses nothing. So the file is not kept by hand: staging.conf is
// default.conf with the host name in the two server blocks changed, and a test fails when the
// two drift.
//
//   node scripts/staging-nginx.mjs --write    regenerate docker/nginx/staging.conf
//   node scripts/staging-nginx.mjs --check    exit 1 when the committed file is out of date
//
// Built-ins only.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const SOURCE = 'docker/nginx/default.conf';
const TARGET = 'docker/nginx/staging.conf';
const PRODUCTION_NAME = /^(\s*)server_name makrai\.org;$/gm;
/** `makrai.org` as a name of its own, not as the tail of `staging.makrai.org` or a longer domain. */
const BARE_NAME = /(?<![\w.-])makrai\.org/;

/**
 * @param {string} conf the contents of docker/nginx/default.conf
 * @returns {string} the same file with `staging.makrai.org` in its two server blocks
 */
export function stagingNginx(conf) {
  const found = conf.match(PRODUCTION_NAME)?.length ?? 0;
  if (found !== 2) {
    throw new Error(`staging-nginx: expected 2 "server_name makrai.org;" lines, found ${found}`);
  }
  const out = conf.replace(PRODUCTION_NAME, '$1server_name staging.makrai.org;');
  // A comment may talk about the domain. A directive that still names it (a certificate path, a
  // redirect target) would send staging traffic to production, so it stops the build.
  const stray = out.split('\n').find((l) => !l.trimStart().startsWith('#') && BARE_NAME.test(l));
  if (stray !== undefined) {
    throw new Error(`staging-nginx: makrai.org remains after the replacement: ${stray.trim()}`);
  }
  return out;
}

/**
 * @param {string[]} argv the arguments after the script name
 * @returns {number} the process exit code
 */
function main(argv) {
  const mode = argv.length === 1 ? argv[0] : undefined;
  if (mode !== '--write' && mode !== '--check') {
    process.stderr.write('usage: staging-nginx.mjs --write | --check\n');
    return 2;
  }
  try {
    const want = stagingNginx(readFileSync(SOURCE, 'utf8'));
    if (mode === '--write') {
      writeFileSync(TARGET, want);
      process.stdout.write(`staging-nginx: wrote ${TARGET}.\n`);
      return 0;
    }
    let have = null;
    try {
      have = readFileSync(TARGET, 'utf8');
    } catch (e) {
      if (e?.code !== 'ENOENT') throw e;
    }
    if (have === want) {
      process.stdout.write(`staging-nginx: ${TARGET} is up to date.\n`);
      return 0;
    }
    process.stderr.write(`staging-nginx: ${TARGET} is out of step with ${SOURCE}. Run: node scripts/staging-nginx.mjs --write\n`);
    return 1;
  } catch (e) {
    process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
