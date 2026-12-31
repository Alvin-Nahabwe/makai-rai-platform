/**
 * The words of evidence: the evidence block, its upload and link lines, the refusals, and the list of a version's
 * evidence. Pure strings: the browser modules import this file (the evidence block on the question page and on
 * the finding page), so it imports nothing, server code least of all.
 *
 * The six `*_TEXT` constants are the refusals of a FILE ("Not uploaded."); the server's 413 message is
 * `STORAGE_FULL_TEXT` too (the storage cap re-exports it). A LINK has its own set, `LINK_REFUSAL_COPY` ("Not added.").
 */

/** NFR-REL-09: the organisation's or the account's storage cap refused the file. */
export const STORAGE_FULL_TEXT = "Not uploaded. This file would go over your organisation's storage limit, or over your own limit for 24 hours. Add a link instead.";
/** M-08: the session ended before the upload. */
export const SIGNED_OUT_TEXT = 'Not uploaded. You have been signed out. Sign in again, then add the file again.';
/** M-09: the role changed before the upload. */
export const ROLE_CHANGED_TEXT = 'Not uploaded. Your account cannot do this now. Your role may have changed, or you may have a new password to set, or terms or privacy texts to read and accept. Copy anything you typed, then reload the page to see. If none of these applies, ask an Owner or Admin.';
/** M-12: the project is archived. */
export const ARCHIVED_TEXT = 'Not uploaded. This project is archived. An Owner or Admin can unarchive it.';
/** M-19: the upload limiter refused. */
export const UPLOAD_LIMIT_TEXT = 'Not uploaded. You can add 10 files or links a minute. Wait a minute, then retry.';
/** M-17: the connection dropped; the line's button is Retry upload. */
export const CONNECTION_LOST_TEXT = 'We could not confirm that this file was uploaded. Select Retry upload. It will not be added twice.';

/**
 * The refusals of a LINK. The limiter counts files and links together: one key for every POST to a project's evidence
 * route, bucketed per account (lib/rate-limit.ts, the key 'POST:/api/v1/orgs/*\/projects/*\/evidence' and `storeKey`),
 * and a link is posted to the same route as a file (components/evidence/EvidenceBlock.tsx, `evidenceUploadUrl`).
 */
export const LINK_REFUSAL_COPY = Object.freeze({
  signedOut: 'Not added. You have been signed out. Sign in again, then add the link again.',
  roleChanged: 'Not added. Your account cannot do this now. Your role may have changed, or you may have a new password to set, or terms or privacy texts to read and accept. Copy anything you typed, then reload the page to see. If none of these applies, ask an Owner or Admin.',
  archived: 'Not added. This project is archived. An Owner or Admin can unarchive it.',
  rateLimited: 'Not added. You can add 10 files or links a minute. Wait a minute, then try again.',
  connectionLost: 'We could not confirm that this link was added. Try again. If you change nothing, it will not be added twice.',
});

export const EVIDENCE_COPY = Object.freeze({
  legend: 'Evidence',
  /** One help element of two lines; four controls name it in `aria-describedby`. */
  help: Object.freeze({
    keep: 'Do not upload datasets or files about the people your system affects. Add a link to where they are kept instead.',
    types: 'PDF, PNG, JPEG, Word (.docx), Excel (.xlsx), PowerPoint (.pptx) or ZIP. Up to 10 MB each.',
  }),
  /** Beside an item carried from the decision being edited. */
  fromCurrent: '(from the current decision)',
  remove: 'Remove',
  removeNamed: (name: string): string => `Remove ${name}`,
  cancelUpload: 'Cancel upload',
  cancelUploadNamed: (name: string): string => `Cancel upload ${name}`,
  /** The name of an uploading file's progress element. */
  uploadingNamed: (name: string): string => `Uploading ${name}`,
  retryUpload: 'Retry upload',
  retryUploadNamed: (name: string): string => `Retry upload ${name}`,
  chooseFiles: 'Choose files to add as evidence',
  addFile: 'Add a file',
  addLinkToggle: 'Add a link',
  webAddress: 'Web address',
  linkName: 'Name for the link (optional)',
  addLink: 'Add link',
  /** M-13 to M-18: each line's words around the file's name, which the view puts in `<bdi>`. */
  lines: Object.freeze({
    uploadingBefore: 'Uploading ',
    uploadingAfter: (x: string, y: string): string => `: ${x} of ${y} MB.`,
    uploadedBefore: 'Uploaded ',
    uploadedAfter: (size: string): string => ` (${size}).`,
    notUploadedBefore: 'Not uploaded. ',
    tooLargeAfter: ' is larger than 10 MB. Add a link to where it is kept instead.',
    wrongTypeAfter: ' was not recognised as a PDF, PNG, JPEG, Word (.docx), Excel (.xlsx), PowerPoint (.pptx) or ZIP file. A Word, Excel or PowerPoint file locked with a password is not recognised.',
    /** An upload the server refused with 422: the same file cannot succeed, so no Retry. */
    notAcceptedBefore: 'Not uploaded: ',
    notAcceptedAfter: ' was not accepted. Check the file, then add it again.',
    closedAfter: ' was not uploaded before the page closed. Choose the file again.',
    /** NFR-PERF-06, for a file over 2 MB. */
    largeFile: (megabytes: string): string => `This file is large (${megabytes} MB) and may upload slowly. You can add a link to it instead.`,
  }),
  /** The link's field messages: the server's (lib/evidence/linkBody.ts) and the browser's (lib/client/evidenceLink.ts). */
  link: Object.freeze({
    address: 'Enter a web address that starts with http:// or https:// and has at most 2,048 characters.',
    nameTooLong: (max: number): string => `Use ${max} characters or fewer for the name.`,
    requestIdMissing: 'Something went wrong. Reload the page and try again.',
    chooseKind: 'Choose a file or a link.',
    /** Under "Add link" while the link's request is out. */
    adding: 'Adding the link...',
    /** Where a form's save waits for that request (the decision form and the mitigation form). */
    waiting: 'Waiting for the link to be added.',
    /** Under "Add link" while the form's own save is out: nothing is added until it is back. */
    waitForSave: 'Wait for the save to finish, then add it.',
    /** A save refused because the address box holds text that was never added: in the form's summary and at the box. */
    typedNotAdded: 'Not saved. You typed a web address but did not add it. Select Add link, or clear the box, then save.',
  }),
  /** A version's evidence (components/evidence/VersionEvidenceList.tsx). */
  list: Object.freeze({
    fallbackName: 'Evidence',
    linkAddressErased: 'Link address erased',
    fileNameErased: 'File name erased',
    /** Follows the file's name (or "File name erased"): a full stop, a space, then the sentence. */
    fileErased: (date: string): string => `. File erased on ${date} at your organisation's request.`,
    /**
     * After a web link's name: the host it really goes to, from the same parse as its href (lib/evidence/format.ts webLink),
     * so a name cannot claim another site. The same words as QUESTION_COPY.reading.linkTo.
     */
    linkTo: (host: string): string => `(${host}, opens another site)`,
    /** A link to the platform's own host (isOwnHost): the host alone, since it does not go to another site. */
    linkToOwn: (host: string): string => `(${host})`,
  }),
  /** The kind of a stored file, by its type (lib/evidence/format.ts `evidenceKind`). */
  kinds: Object.freeze({
    pdf: 'PDF',
    png: 'PNG',
    jpeg: 'JPEG',
    zip: 'ZIP or Office file',
    office: 'Office document',
  }),
  /** The decision card: the question's own examples, the stored sentence, and an empty list. */
  examples: 'For example:',
  stored: 'Your file is stored as it is. The platform checks its type and records a fingerprint. It does not open or run the file.',
  noneYet: 'None yet.',
  /**
   * The decision card's closed disclosure over the accepted types and the stored sentence.
   * "Accepted files", not "What to attach": the question's examples of what to attach sit outside it, visible.
   */
  acceptedFiles: 'Accepted files',
});
