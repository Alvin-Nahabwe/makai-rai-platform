import type { OrgRole } from '@prisma/client';

/**
 * The full `OrgRole` domain as a runtime value. `OrgRole` itself is a
 * type-only export from `@prisma/client` (Prisma generates it as a TS union
 * of string literals, not a runtime enum), so anything that needs to
 * iterate "every role" — an invite-role `<select>`, a role-matrix test, a
 * server-side allowlist check — needs its own runtime array.
 *
 * Deliberately dependency-free (only a type-only `@prisma/client` import,
 * erased at compile time) so it is safe to import from a CLIENT component —
 * `lib/data/members.ts` cannot fill this role for `MembersManager.tsx`
 * because it also imports `./tenant`, which opens a `Pool`/`PrismaClient` at
 * module scope and must never reach a browser bundle.
 */
export const ALL_ORG_ROLES: readonly OrgRole[] = ['owner', 'admin', 'assessor', 'reviewer', 'viewer'];
