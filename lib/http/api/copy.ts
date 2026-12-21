/**
 * The fixed texts of the API's answers and of routes' own answers. Only `error`
 * changes (and `message` on the 500, where the body has one): the `code`, the status and every other key of each answer stay
 * as they were, because screens read the `code` and never these words. Download links and forms that have no better text
 * show them as they are.
 *
 * Server code only: `lib/http/toResponse.ts` and the routes read this module, and no client file reaches it, directly or
 * through another module. `lib/http/errors.ts`, which client files do reach, reads `VALIDATION_COPY.failed` from
 * `lib/http/copy.ts` instead.
 */
export const API_COPY = Object.freeze({
  /** 401 `unauthenticated`. */
  unauthenticated: 'You have been signed out. Sign in again.',
  /** 403 `must_change_password`. */
  mustChangePassword: 'Change your password before you continue.',
  /** 404 `not_found`. */
  notFound: 'This page or file is not available. It may have been removed, or you may not have access.',
  /** 403 `forbidden`. */
  forbidden: 'Your role does not allow this. Ask an Owner or Admin.',
  /** 503 `database_unavailable`. */
  databaseUnavailable: 'The platform is not answering. Try again in a few minutes.',
  /** 500 `internal_error`: the text has no full stop after the reference, and it is kept so. */
  internalError: (reference: string): string => `Something went wrong on our side. Try again. If it happens again, give us this reference: ${reference}`,
});

/** The password route's own answers (`app/api/users/me/password/route.ts`). */
export const PASSWORD_ROUTE_COPY = Object.freeze({
  currentRequired: 'Enter your current password.',
  accountNotFound: 'We could not find your account. Sign in again.',
  currentIncorrect: 'Your current password is not correct. Check it and try again.',
  mustDiffer: 'Choose a new password that is different from your current one.',
});

/** The invitation routes' own answers. */
export const INVITATION_ROUTE_COPY = Object.freeze({
  /** The invitation route's 409 `wrong_account`. */
  wrongAccount: 'This invitation was sent to a different email address. Sign out, then open the link again.',
});

/** The administrator routes' own answers (`app/api/admin/**`). The `code` of each is unchanged. */
export const ADMIN_ROUTE_COPY = Object.freeze({
  /** 403 `not_platform_admin`. */
  notPlatformAdmin: 'Only the MAK-AI administrator can do this.',
  /** 409 `organisation_archived`; the form maps the code (lib/admin/forms/copy.ts). */
  organisationArchived: 'This organisation is archived.',
});

/** The My account preferences route's own answer (`app/api/users/me/preferences/route.ts`). */
export const PREFERENCES_ROUTE_COPY = Object.freeze({
  onlyReminder: 'Only the reminder email setting can be changed here.',
});
