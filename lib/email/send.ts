import { Resend } from 'resend';
import { EmailNoAnswerError } from './failure';

/**
 * The ONE transport export. No template logic lives
 * here — callers build `{ subject, html, text }` with `lib/email/templates.ts`
 * and pass the result straight through.
 *
 * On failure this THROWS. It never returns a success-shaped
 * value, logs-and-continues, or swallows: the Resend SDK itself does NOT
 * throw on an API-level failure — `resend.emails.send()` resolves to
 * `{ data, error }` and folds the failure into that shape rather than
 * rejecting the promise (see `node_modules/resend/dist/index.d.mts`,
 * `type Response<T> = ({ data: T; error: null } | { error: ErrorResponse;
 * data: null }) & { headers: ... }`). Silently trusting `data` without
 * checking `error` is a silent failure: the inviter would see a 201 while
 * the colleague never receives anything. This function is the one place
 * that turns Resend's error-as-value into a thrown error, so every caller
 * gets the same fail-loud guarantee without re-deriving it.
 *
 * Never logs the API key or any part of `message` itself; the thrown error
 * carries only Resend's own `name`/`message` fields, which describe the
 * failure category (e.g. `invalid_from_address`), not a secret.
 */
/**
 * Why no mail can go at all: the sender address or the API key is unset. Callers that must not throw (the sign-in alert,
 * the reset and password-changed notices) check it first and log the reason; `sendEmail` itself throws for a missing key.
 */
export function mailUnavailable(): 'sender_unset' | 'api_key_unset' | null {
  if (!process.env.EMAIL_FROM_ADDRESS) return 'sender_unset';
  if (!process.env.RESEND_API_KEY) return 'api_key_unset';
  return null;
}

/** How long the provider may take. A person can be waiting for the answer, and the reminder run uses the same limit. */
export const EMAIL_SEND_TIMEOUT_MS = 10_000;

export async function sendEmail(message: {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ id: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (typeof apiKey !== 'string' || apiKey.length === 0) {
    throw new Error('RESEND_API_KEY is not set. Refusing to send email.');
  }

  const resend = new Resend(apiKey);
  const limit = AbortSignal.timeout(EMAIL_SEND_TIMEOUT_MS);
  const { data, error } = await resend.emails.send(message, { signal: limit });

  // Past the limit the SDK folds the abort into its own `application_error`, which reads like a refusal. It is not one: no
  // answer came, and the provider may still deliver.
  if (error && limit.aborted) throw new EmailNoAnswerError(`The mail provider did not answer within ${EMAIL_SEND_TIMEOUT_MS} ms.`);

  // `!data.id` closes a half-success gap: the SDK's `id: string` is a
  // compile-time guarantee only, not a runtime one — a shell object
  // (`{ data: {}, error: null }`) would otherwise pass `!data` and return
  // `{ id: undefined }`, exactly the success-shaped-on-failure value this
  // function exists to prevent.
  if (error || !data || !data.id) {
    throw new Error(
      `Email send failed (${error?.name ?? 'no_data'}): ${
        error?.message ??
        (data && !data.id ? 'Resend returned no message id' : 'Resend returned no data and no error')
      }`,
    );
  }

  return { id: data.id };
}
