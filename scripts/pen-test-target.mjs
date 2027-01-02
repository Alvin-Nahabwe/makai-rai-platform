/** Whether `hostname` is the live site, which `scripts/pen-test.mjs` refuses: its probes lock accounts and write records. */
export function isLiveSite(hostname) {
  const host = hostname.toLowerCase().replace(/\.+$/, ''); // a name may end in a dot and mean the same host
  return (host === 'makrai.org' || host.endsWith('.makrai.org')) && host !== 'staging.makrai.org';
}
