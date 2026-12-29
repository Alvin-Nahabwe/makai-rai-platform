/** Whether `hostname` is the live site, which `scripts/pen-test.mjs` refuses: its probes lock accounts and write records. */
export function isLiveSite(hostname) {
  return /(^|\.)makrai\.org$/i.test(hostname) && !/^staging\./i.test(hostname);
}
