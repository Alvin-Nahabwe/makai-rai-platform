/**
 * Styles entry: the rules of the controls a record is written and read with (the answer cards, the date, select and text
 * area fields, the saved and status marks, the in-place confirm), as one built file. The question page draws all of
 * them, and as seven files each cost a request and its headers on a first visit. A page that uses one of them loads
 * the rules of all seven, once for every page.
 * The callout is not here: the public legal pages draw it and none of these, and a public page has the smaller limit.
 * What a styles entry is, and why the kit has them: components/ui/formStyles.ts.
 */
import './RadioCards.css';
import './DateField.css';
import './Select.css';
import './SavedMark.css';
import './InlineConfirm.css';
import './TextArea.css';
import './StatusMark.css';
