import type { ReactElement } from 'react';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import type { MitigationStatus } from '@/types/record';

/**
 * A mitigation's status word (7.5.6): "Planned", "In progress", "Done", "Cancelled", and "Done, nothing attached: <note>" for a done
 * version with no evidence (`noArtefactNote`). This is the one place the words are written: the mitigation form's radios use it
 * too (`plain`: no `status-label` class, because a radio's label is not a status shown in a list). "In progress" is exempt from the
 * claims lint (FR-PUB-01 flags "progress" in any form) by its entry in __tests__/lint/claim-allowlist.json: it is the status
 * word of one mitigation of the team, not a statement about the platform or a stage.
 */
export function MitigationStatusWord({ status, noArtefactNote = null, plain = false }: { status: MitigationStatus; noArtefactNote?: string | null; plain?: boolean }): ReactElement {
  return (
    <span className={plain ? undefined : 'status-label'}>
      {status === 'planned' ? 'Planned'
        : status === 'in_progress'
          ? 'In progress'
        : status === 'cancelled' ? 'Cancelled'
        : noArtefactNote !== null ? <>{FINDINGS_COPY.mitigationForm.doneNothingAttached} <bdi>{noArtefactNote}</bdi></> : 'Done'}
    </span>
  );
}
