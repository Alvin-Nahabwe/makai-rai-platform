import type { ReactElement } from 'react';
import { Callout } from '@/components/ui/Callout';
import { ListLink } from '@/components/ui/ListLink';
import { PROJECT_COPY } from '@/lib/project/copy';
import '@/components/question/workspaceStyles';

/**
 * Step 0 R7: the caution on the project page and the personal data question's page when the project form and that
 * question's answer contradict each other. It says the two differ, names the other statement and links to where that
 * statement is shown. Part of the page, not a live region, and it takes no focus. A server component.
 */
export function PersonalDataDiffers({ other, href, linkWords }: { other: string; href: string; linkWords: string }): ReactElement {
  return (
    <div className="personal-data-differs" data-personal-data-differs>
      <Callout kind="caution" title={PROJECT_COPY.personalDataDiffers.differ}>
        <p>{other} <ListLink href={href}>{linkWords}</ListLink></p>
      </Callout>
    </div>
  );
}
