import { createHash } from 'node:crypto';

/**
 * The ONE place the invitation token hashing scheme is written. Mint
 * (`createInvitation`, lib/data/members.ts) and the verify sites
 * (`invitationByToken`, lib/data/preauth.ts; `POST /api/v1/invitations/[token]`
 * and `POST /api/v1/invitations/[token]/register`, which hand the digest to
 * the `accept_invitation` database function) all call this instead of each
 * carrying its own `createHash('sha256')...` literal — the scheme had been
 * duplicated three times, coupled only by a comment warning "the two must
 * never diverge, or every invitation becomes silently unacceptable." A shared
 * function makes that structurally true instead of a convention someone has
 * to remember during a future edit.
 *
 * sha256 hex digest, matching `invitations.tokenHash`'s
 * `invitations_tokenHash_is_sha256_hex` CHECK constraint.
 */
export function hashInvitationToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}
