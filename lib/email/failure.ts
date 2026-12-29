/** The mail provider gave no answer within the limit. It may still have taken the message, so nobody may be told that nothing was sent. */
export class EmailNoAnswerError extends Error {
  override readonly name = 'EmailNoAnswerError';
}

/** Why a send failed, in the fixed words the log lines use: the error itself can carry an address or the provider's text. */
export type EmailSendFailure = 'no_answer' | 'send_failed';

export function sendFailure(e: unknown): EmailSendFailure {
  return e instanceof EmailNoAnswerError ? 'no_answer' : 'send_failed';
}
