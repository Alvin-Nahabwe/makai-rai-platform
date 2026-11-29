import { describe, expect, it } from 'vitest';
import { prefetchSplit } from '../../e2e/helpers/prefetchSplit';

/**
 * NFR-PERF-02's count leaves out the pages the Next.js router prefetches in the background (the owner's decision of
 * 27 Nov 2026) and counts everything else. e2e/first-visit-transfer.spec.ts and e2e/invitation-name-transfer.spec.ts
 * both feed their CDP events through prefetchSplit, so the rule is pinned here once.
 */
const base = 'http://localhost:3000';
/** The request headers Next.js 16.4 sends with a link's route-tree request and with its page prefetch. */
const treePrefetch = { rsc: '1', 'next-router-segment-prefetch': '/_tree', 'next-router-prefetch': '1', 'next-url': '/x' };
const pagePrefetch = { rsc: '1', 'next-router-prefetch': '1', 'next-router-state-tree': '%5B%5D', 'next-url': '/x' };

describe('NFR-PERF-02: the first-visit count leaves out router prefetches only', () => {
  it('a route-tree request and a page prefetch are counted apart, to the byte', () => {
    const split = prefetchSplit();
    split.sent('doc', `${base}/help`, {});
    split.sent('tree', `${base}/about?_rsc=a1`, treePrefetch);
    split.sent('page', `${base}/about?_rsc=b2`, pagePrefetch);
    split.add('doc', 20_000);
    split.add('tree', 739);
    split.add('page', 1_353);
    expect(split.total()).toBe(20_000);
    expect(split.prefetchBytes()).toBe(2_092);
    expect(split.prefetches()).toBe(2);
    expect(split.unproven()).toEqual([]);
  });

  it('a router request without the prefetch header (a navigation, a server action) stays counted', () => {
    const split = prefetchSplit();
    split.sent('nav', `${base}/about?_rsc=c3`, { rsc: '1', 'next-router-state-tree': '%5B%5D', 'next-url': '/x' });
    split.add('nav', 1_200);
    expect(split.total()).toBe(1_200);
    expect(split.prefetchBytes()).toBe(0);
  });

  it('the header name is matched without case, as CDP gives names as sent', () => {
    const split = prefetchSplit();
    split.sent('p', `${base}/about?_rsc=d4`, { RSC: '1', 'Next-Router-Prefetch': '1' });
    split.add('p', 500);
    expect(split.prefetchBytes()).toBe(500);
  });

  it('a redirect hop and a request that ended early are split the same way', () => {
    const split = prefetchSplit();
    split.sent('p', `${base}/old?_rsc=e5`, pagePrefetch);
    split.add('p', 300);   // the redirect's own response, reported with the next requestWillBeSent
    split.sent('p', `${base}/new?_rsc=e5`, pagePrefetch);
    split.add('p', 900);   // what arrived before the request ended
    expect(split.prefetchBytes()).toBe(1_200);
    expect(split.prefetches()).toBe(1);
    expect(split.total()).toBe(0);
  });

  it('a request left out that is not provably a router prefetch is reported, so the spec fails on it', () => {
    const split = prefetchSplit();
    split.sent('asset', `${base}/_next/static/chunks/a.js`, { 'next-router-prefetch': '1' });   // no _rsc query
    split.sent('odd', `${base}/about?_rsc=f6`, { 'next-router-prefetch': 'yes' });          // not the router's value
    expect(split.unproven()).toEqual([`${base}/_next/static/chunks/a.js`, `${base}/about?_rsc=f6`]);
  });
});
