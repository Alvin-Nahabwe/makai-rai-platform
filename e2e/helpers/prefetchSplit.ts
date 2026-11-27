/**
 * NFR-PERF-02's first-visit count, split: responses for pages prefetched in the background are not part of the
 * first-visit transfer (the SRS clause; the owner's decision of 27 Nov 2026, "Exclude prefetches, back to 300 KB
 * (Recommended)"). A request is such a prefetch when the Next.js router sent it with its `next-router-prefetch` request
 * header. Next.js 16.4 sets it on both a link's route-tree request and its page prefetch
 * (node_modules/next/dist/client/components/segment-cache/); in 30 dumped first visits of S-12 at fc8dec65 no other
 * request carried it. A router request without it, such as a navigation or a server action, stays counted. e2e/first-visit-transfer.spec.ts and e2e/invitation-name-transfer.spec.ts both count
 * through this, so the two measures of the same requirement agree; __tests__/unit/e2e-prefetch-split.test.ts pins it.
 */

const PREFETCH_HEADER = 'next-router-prefetch';

/** The header's value, whatever case CDP gives its name in (Playwright lower-cases names; CDP gives them as sent). */
function prefetchHeader(headers: Record<string, unknown>): unknown {
  const name = Object.keys(headers).find((n) => n.toLowerCase() === PREFETCH_HEADER);
  return name === undefined ? undefined : headers[name];
}

/** Whether a request carries the router's prefetch header, and so is left out of the count. */
export function isRouterPrefetch(headers: Record<string, unknown>): boolean {
  return prefetchHeader(headers) !== undefined;
}

export type PrefetchSplit = {
  /** From `Network.requestWillBeSent` (each hop of a redirect too): notes whether the request is a router prefetch. */
  sent(requestId: string, url: string, headers: Record<string, unknown>): void;
  /** Adds a request's received bytes to the count, or to the prefetch bytes when it is a router prefetch. */
  add(requestId: string, bytes: number): void;
  /** Whether `sent` marked this request as a router prefetch. */
  isPrefetch(requestId: string): boolean;
  /** The first-visit count: every byte received for the page itself. */
  total(): number;
  /** The bytes left out, and how many requests they came from. */
  prefetchBytes(): number;
  prefetches(): number;
  /**
   * Requests left out that are not provably the router's prefetch: the router sends the header with the value `1`, on a
   * request whose address carries its `_rsc` query. The spec asserts this is empty, so the rule cannot drop anything else.
   */
  unproven(): string[];
};

export function prefetchSplit(): PrefetchSplit {
  const ids = new Set<string>();
  const unproven: string[] = [];
  let total = 0;
  let prefetchBytes = 0;
  return {
    sent(requestId, url, headers) {
      if (ids.has(requestId) || !isRouterPrefetch(headers)) return;
      ids.add(requestId);
      if (prefetchHeader(headers) !== '1' || !new URL(url).searchParams.has('_rsc')) unproven.push(url);
    },
    add(requestId, bytes) {
      if (ids.has(requestId)) prefetchBytes += bytes;
      else total += bytes;
    },
    isPrefetch: (requestId) => ids.has(requestId),
    total: () => total,
    prefetchBytes: () => prefetchBytes,
    prefetches: () => ids.size,
    unproven: () => [...unproven],
  };
}
