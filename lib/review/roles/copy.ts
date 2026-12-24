/**
 * A member's role as a sentence writes it (capitalised). `REVIEW_COPY.roleWords` is this same object. It stands apart so that a
 * page needing only these five words (the finding page names an accepter's role) does not load every word of the review screens.
 */
export const ROLE_WORDS = Object.freeze({ owner: 'Owner', admin: 'Admin', assessor: 'Assessor', reviewer: 'Reviewer', viewer: 'Viewer' });
