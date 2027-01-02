import { TERM_PRODUCT } from '@/lib/vocabulary/terms';

/**
 * The words of Help, `/help`. Only the server Help
 * page and the review page import it: no client component does, so none of it reaches a browser bundle. The
 * vocabulary's terms and definitions are not copy: lib/help/vocabulary.ts reads them from data/vocabulary.json.
 */
export const HELP_COPY = Object.freeze({
  titles: Object.freeze({ help: 'Help' }),
  words: Object.freeze({
    heading: 'Words used on the platform',
    /**
     * Help's own heading for a vocabulary group whose name holds a defined term: under the vocabulary's
     * name the heading would be the term's first use on the page, before the term's own entry. A group not listed here
     * is shown under its vocabulary name. The vocabulary's data is unchanged.
     */
    groupHeadings: Object.freeze({
      'Findings and follow-up': 'Follow-up',
      'Stage reviews, seals and documents': 'Reviews and documents',
    } as Readonly<Record<string, string>>),
  }),
  sealing: Object.freeze({
    heading: 'What sealing means',
    paragraphs: Object.freeze([
      'When your team seals a stage review, the platform records exactly which decisions, evidence, findings, mitigations and accepted risks are in it at that moment. Later changes on the platform do not alter what was sealed, except that a file or some text may be erased (for example for privacy). The platform then shows that it was erased.',
      "A seal does not show that the decisions are correct or that the evidence supports them. It is your team's record, not a check by MAK-AI. The platform keeps every seal for as long as it keeps your team's records. No outside body time-stamps the seals.",
    ]),
  }),
  legal: Object.freeze({ heading: 'Terms and privacy' }),
  contact: Object.freeze({
    heading: 'Contact',
    /** "Write to <address>.": the words before the address link and the full stop after it. */
    writeTo: 'Write to ',
    writeToEnd: '.',
    askOwner: 'For help, ask the Owner of your organisation.',
  }),
  about: `About the ${TERM_PRODUCT.term}`,
});
