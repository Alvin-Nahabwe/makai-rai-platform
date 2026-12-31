import type { OutsideRole } from '@/types/record';
import { outsideOtherBodyLine, outsideRoleLine } from './copy';

/** FR-DEC-01's outside roles, first letter capitalised. */
export const ROLE_LABEL: Readonly<Record<OutsideRole, string>> = {
  principal_investigator: 'Principal investigator', supervisor: 'Supervisor', ethics_committee: 'Ethics committee',
  data_access_committee: 'Data-access committee', institutional_dpo: 'Institutional data-protection officer', funder: 'Funder', other: 'Another person or body',
};
/** FR-DOC-02 / D7: the sentence that stops a team's entry reading as the outside body's own record. */
export const outsideRoleSentence = (member: string, role: OutsideRole): string =>
  role === 'other' ? outsideOtherBodyLine(member) : outsideRoleLine(member, ROLE_LABEL[role]);
