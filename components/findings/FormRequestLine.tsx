import type { ReactElement } from 'react';
import { FocusOnArrival } from '@/components/decision/FocusOnArrival';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import type { FormRefusal } from '@/lib/findings/formRequest';

const A = FINDINGS_COPY.areas;

/**
 * S-15's one line when the address asked for the add form and the page will not open it (findings release Task 7, fix round 1,
 * sfh C1): the control it named, as text in <bdi> (it is whatever the address held), and why. A status line that takes focus on
 * arrival, so a keyboard or screen-reader user who followed the link hears why nothing opened.
 */
export function FormRequestLine({ control, reason }: { control: string | null; reason: FormRefusal }): ReactElement {
  return (
    <>
      <p id="f-form-request" role="status" tabIndex={-1} className="finding-form-request">
        {control === null ? A.addRefusedStart : <>{A.controlRefusedStart} <bdi>{control}</bdi>.</>}{' '}{A.formRefused[reason]}
      </p>
      <FocusOnArrival targetId="f-form-request" />
    </>
  );
}
