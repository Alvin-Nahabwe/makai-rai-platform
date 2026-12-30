/**
 * The question page's styles entry: the kit's record controls, then the page's own sheets, as two built files. The page
 * draws all of them, and as twenty files the page's own cost a request and its headers each on a first visit.
 *
 * The order matters. The kit comes first, because the page's rules override it: the answer cards keep their two columns
 * on a phone. A component of this list that another page draws (the term list, the control card, a finding's tier, the
 * evidence list, the personal data caution) imports this entry too, so that page loads all of it, once for every page.
 *
 * It holds only imports, and each sheet it names has it as its one importer (__tests__/lint/kit-styles-entries.test.ts).
 * What a styles entry is, and why: components/ui/formStyles.ts.
 */
import '@/components/ui/recordStyles';
import '@/components/question/workspace.css';
import '@/components/question/route-line.css';
import '@/components/question/stage-route.css';
import '@/components/question/route-column.css';
import '@/components/question/reading.css';
import '@/components/question/OpenWorkList.css';
import '@/components/question/QuestionContent.css';
import '@/components/question/SavedArrival.css';
import '@/components/decision/DecisionCard.css';
import '@/components/decision/DecisionFields.css';
import '@/components/decision/AnswerPartFields.css';
import '@/components/decision/DecisionForm.css';
import '@/components/decision/ConflictView.css';
import '@/components/decision/WithdrawDecision.css';
import '@/components/evidence/EvidenceBlock.css';
import '@/components/evidence/VersionEvidenceList.css';
import '@/components/review/TermList.css';
import '@/components/suggestions/ControlCard.css';
import '@/components/findings/TierWord.css';
import '@/components/project/PersonalDataDiffers.css';
import '@/components/findings/DecisionPanel.css';
import '@/components/question/BesideAnswer.css';
