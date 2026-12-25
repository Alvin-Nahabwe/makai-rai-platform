import { describe, expect, it } from 'vitest';
import { ADMIN_FORMS_COPY } from '@/lib/admin/forms/copy';
import { IDLE_TEXTS } from '@/lib/auth/session/copy';
import { TYPED_AT_ISSUE } from '@/lib/documents/copy';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import { GUIDANCE_COPY } from '@/lib/guidance/copy';
import { HOME_COPY } from '@/lib/home/copy';
import { MEMBERS_COPY } from '@/lib/org/members/copy';
import { PROJECT_COPY } from '@/lib/project/copy';
import { PROJECT_FORM_COPY } from '@/lib/project/form/copy';
import { PROJECT_WRITE_COPY } from '@/lib/project/write/copy';
import { QUESTION_COPY } from '@/lib/question/copy';
import { REVIEW_COPY } from '@/lib/review/copy';
import { TERM_CONTROL_TYPES, TERM_DECISION, TERM_PROJECT, TERM_STAGE } from '@/lib/vocabulary/terms';

/**
 * Texts whose exact words matter. Other tests read them from the copy, so a wrong word would pass there. The words are typed here
 * on purpose: a change to one of them is made here as well.
 */
const TEXTS: ReadonlyArray<readonly [what: string, shown: string, words: string]> = [
  ['findings page, heading', FINDINGS_COPY.list.noMitigation, 'Open, with no open mitigation'],
  ['findings page, a team finding\'s row', FINDINGS_COPY.areas.teamNoMitigation, 'No open mitigation'],
  ['question page, beside a finding', QUESTION_COPY.reading.noMitigationYet, 'No open mitigation'],
  ['question page, a stage with no decision', QUESTION_COPY.stage.nothingRecorded,
    'No decision is recorded for this stage yet. You can open any question. The stages can be done in any order.'],
  ['home, heading', HOME_COPY.leadNoMitigationHeading, 'Findings with no open mitigation'],
  ['home, first line', HOME_COPY.recorderLead,
    'Here is your next step, changes by others since you last saved or withdrew a decision in an active project, and where your team\'s project stands.'],
  ['draft documents, a field to be typed', TYPED_AT_ISSUE, 'For the team to type when it creates this document'],
  ['project page, under the stages', PROJECT_COPY.overview.anyOrder, 'The stages can be done in any order.'],
  ['members page, mark beside a name', MEMBERS_COPY.members.copiedLink.trim(), 'account created after the inviter asked to see the invitation link'],
  ['members page, a refused change', MEMBERS_COPY.refusals.forbidden, 'Not saved. Your role in this organisation does not allow this. Ask an Owner.'],
  ['warning before sign-out', IDLE_TEXTS.warningTitle, 'You will be signed out in 2 minutes or less'],
  ['administrator, new name, no reply', ADMIN_FORMS_COPY.name.lostReply,
    'We did not get a clear reply, so we do not know if the new name was saved. Reload the page to check before you try again.'],
  ['administrator, new legal name, no reply', ADMIN_FORMS_COPY.legalName.lostReply,
    'We did not get a clear reply, so we do not know if the new legal name was saved. Reload the page to check before you try again.'],
  ['findings, a refused save', FINDINGS_COPY.failures.forbidden('Your text is still here.'),
    'Not saved. Your account cannot do this now. Your text is still here. Your role may have changed, or you may have a new password to set, '
    + 'or terms or privacy texts to read and accept. Ask an Owner or Admin if you are not sure.'],
  ['findings, someone else was first', FINDINGS_COPY.failures.closedBy('Amina N.', '14:05'), 'This finding is no longer open: Amina N. closed or withdrew it at 14:05.'],
  ['closing a finding, no reply yet', FINDINGS_COPY.closeByDecision.slow, 'Still closing. No reply yet.'],
  ['opening a stage review, no reply yet', REVIEW_COPY.open.slow, 'Still opening. No reply yet.'],
  ['archiving, no reply yet', PROJECT_WRITE_COPY.archive.slow, 'Still archiving. No reply yet.'],
  ['unarchiving, no reply yet', PROJECT_WRITE_COPY.unarchive.slow, 'Still unarchiving. No reply yet.'],
  ['new project page, first line', PROJECT_FORM_COPY.leadCreate, 'Add one of your team\'s AI systems. You will record your team\'s decisions about it here.'],
  ['controls page, Technical', GUIDANCE_COPY.controls.types.technical.line, 'Testing or changing data, model or code.'],
  ['controls page, Informational', GUIDANCE_COPY.controls.types.informational.line, 'Rules and explanations for people.'],
  ['glossary, control types', TERM_CONTROL_TYPES.definition,
    'Technical: testing or changing data, model or code. Procedural: steps your team follows. Informational: rules and explanations for people.'],
  ['glossary, decision', TERM_DECISION.definition, 'What your team decided for one question: a status or answer, who decided, when, and any reason or evidence.'],
  ['glossary, project', TERM_PROJECT.definition, 'One AI system, at any point from first idea to retirement, and everything recorded about it.'],
  ['glossary, stage', TERM_STAGE.definition, 'One of three parts of an AI system\'s life, from first idea to retirement. Work on them in any order.'],
];

describe('texts held word for word', () => {
  it.each(TEXTS)('%s', (_what, shown, words) => { expect(shown).toBe(words); });
});
