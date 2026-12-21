/**
 * Pure helpers for resolving app-relative paths against the current org
 * scope. Homed in `lib/`, not `components/`, because this is routing
 * infrastructure that the rail, the top bar and lib/shell/nav.ts share.
 *
 * Extracted so the href/active-state logic is unit-testable without React or
 * a DOM (see __tests__/unit/org-nav.test.ts) — this project has neither
 * React Testing Library nor a jsdom vitest environment configured.
 */

const ORG_SLUG_PATTERN = /^\/orgs\/([^/]+)/;

/** The org slug segment of a pathname, or `undefined` outside `/orgs/*`. */
export function currentOrgSlug(pathname: string): string | undefined {
  return ORG_SLUG_PATTERN.exec(pathname)?.[1];
}

/**
 * Resolves an org-scoped nav destination against the CURRENT org (derived
 * from `pathname`), never a stale unprefixed path. When there is no current
 * org — `/explore/*`, `/admin/*` and `/change-password` carry no slug — falls
 * back to `/`, the redirect dispatcher (app/(gate)/page.tsx), which resolves
 * the right org from `lastActiveOrgId` (a hint only) or shows an org picker.
 * Never falls back
 * to the old unprefixed path (e.g. `/dashboard`), which no longer exists.
 */
export function resolveOrgHref(pathname: string, path: string): string {
  return orgHref(currentOrgSlug(pathname) ?? null, path);
}

/**
 * The one place an organisation's address is built from a slug: `/orgs/{slug}{path}`, or `/` (the dispatcher) when there
 * is no organisation. The slug is used as it is given (an address's segment arrives already encoded). Callers decide where
 * the slug comes from: resolveOrgHref takes it from the address; the rail (lib/shell/nav.ts railOrgSlug) also from the
 * person's own organisations.
 */
export function orgHref(slug: string | null, path: string): string {
  return slug ? `/orgs/${slug}${path}` : '/';
}

/**
 * Whether a nav item should render as active. Replaces the bare
 * `pathname.startsWith(item.href)` that broke once org-scoped paths gained a
 * `/orgs/{slug}` prefix: a stale unprefixed href like
 * `/dashboard` would never match a pathname of `/orgs/acme/dashboard`.
 *
 * `/` — `resolveOrgHref`'s fallback when there is no current org — is never
 * "active": every pathname starts with `/`, so treating it as a real
 * destination would light up every org-scoped nav item on every non-org
 * page (explore, admin, change-password).
 */
export function isNavActive(pathname: string, href: string): boolean {
  if (href === '/') return false;
  return pathname.startsWith(href);
}
