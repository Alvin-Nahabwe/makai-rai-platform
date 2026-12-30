import { CONFLICT_VIEW_COPY, discardConsequence } from '@/lib/decision/form/conflict/copy';
import { FORM_COPY, discardedLine } from '@/lib/decision/form/page/copy';
import { GROUPS_COPY, PART_FIELDS_COPY } from '@/lib/decision/form/parts/copy';

/**
 * All words of the decision form in one object, for the server and for tests. A client file imports the one of the three that it needs:
 * this one would bring the words of the parts that load on demand into the page's first load.
 */
const { lostChoice, ...fields } = PART_FIELDS_COPY;
export const DECISION_FORM_COPY = Object.freeze({
  ...FORM_COPY, lostChoice, groups: GROUPS_COPY,
  parts: Object.freeze({ ...FORM_COPY.parts, ...fields }), conflict: Object.freeze({ ...FORM_COPY.conflict, ...CONFLICT_VIEW_COPY }),
});
export { discardConsequence, discardedLine };
