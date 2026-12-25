import { formatDay } from '@/lib/format/dates';
import type { CalendarDate } from '@/types/record';
/**
 * Server and validation words; kept out of lib/errors/copy.ts, which every page's error boundary loads.
 */

/** The texts of `lib/validate.ts`, shown under a form's field or at its top. */
export const VALIDATION_COPY = Object.freeze({
  emailRequired: 'Enter an email address.',
  emailShape: 'We cannot use this email address. Enter one in the form name@example.org, with only the letters A to Z, digits and . _ % + - before the @.',
  passwordRequired: 'Enter a password.',
  passwordTooShort: (min: number): string => `Use at least ${min} characters.`,
  /** The longest a text may be: an email, a password, a name or a description. */
  tooLong: (max: number): string => `Use ${max} characters or fewer.`,
  /** `label` is a plain lower-case name for the field ("project name"), never the field's code key. */
  required: (label: string): string => `Enter the ${label}.`,
  /**
   * 422 `validation`, the `error` of every `ValidationFailed`. Here, not in `lib/http/api/copy.ts`, because
   * `lib/http/errors.ts` reads it and client files reach that module.
   */
  failed: 'Some answers need fixing.',
});

/**
 * The `error` text of the answers `lib/http/errors.ts`, `lib/http/sameOrigin.ts`, `lib/http/jsonBody.ts`, `lib/http/requestIdBody.ts` and
 * `proxy.ts` give. The `code` of each answer is the contract and is unchanged. Here, not in
 * `lib/http/api/copy.ts`, because `lib/http/errors.ts` reads it and client files reach that module.
 */
export const HTTP_COPY = Object.freeze({
  /** 429 `rate_limited`: the wait is the body's `retryAfterSeconds`, rounded up to whole minutes. */
  rateLimited: (retryAfterSeconds: number): string => {
    const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
    return `Too many attempts. Wait ${minutes === 1 ? '1 minute' : `${minutes} minutes`}, then try again.`;
  },
  /**
   * 429 `export_busy`: the platform already holds `MAX_RUNNING_EXPORTS` (2) exports, whoever
   * started them (lib/data/export.ts), so it is not this person's attempts, and its 60 seconds are a guess, not a time a
   * slot is sure to be free. S-20's sentence for the same refusal (`EXPORT_COPY.panel.refused.export_busy`),
   * written here because client files reach this module and lib/export/copy.ts holds S-20's words; a unit test
   * holds the two equal.
   */
  exportBusy: 'Two exports are already being prepared. Try again when one has finished.',
  /** 410 `erased`: `erasedOn` is the body's own, written as "2 Nov 2026". */
  erased: (erasedOn: CalendarDate): string => `The file or text you asked for was erased on ${formatDay(erasedOn)}.`,
  /** 403 `acceptances_required`. */
  acceptancesRequired: 'Accept the current legal texts before you continue.',
  /** 403 `cross_origin`, and a `requestId` that is not a UUID: a page that is not the one this site served. */
  outOfDate: 'The request was refused. Reload the page and try again.',
  /** 422 on `body`: not JSON in UTF-8, or not a JSON object. A form always sends both, so a person meets it only through a broken page. */
  unreadable: 'The request could not be read. Reload the page and try again.',
});

/**
 * The names shown for a person or an invitation that is no longer there. `deletedAccount` and `removedInvitation` are shown
 * where the row itself is missing; the name written to a deleted account is `DELETED_USER_NAME` (lib/data/identity.ts). A
 * deleted account is shown as "Deleted user", as the approved legal texts say, so a missing row shows the same
 * name (the vocabulary's term for `deleted-account` follows it; revisit at the next legal revision).
 */
export const GONE_NAME_COPY = Object.freeze({
  deletedAccount: 'Deleted user',
  removedInvitation: 'Removed invitation',
});
