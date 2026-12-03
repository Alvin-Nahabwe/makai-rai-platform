'use client';

import { useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type { ReactElement } from 'react';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { StatusRegion } from '@/components/ui/StatusRegion';
import { copyAddress } from '@/lib/help/copyAddress';
import { reportMailto } from '@/lib/help/reportMailto';
import { SHELL_COPY } from '@/lib/shell/copy';

const noSubscription = () => () => undefined;

/**
 * The "Report a problem" dialog (D-014): the help address as selectable text, then Cancel (first, so it takes focus: Dialog
 * focuses the first focusable element), Copy address, and Open email, a link to a `mailto:` whose body opens with this page's
 * address without its query or fragment (lib/help/reportMailto.ts). Nothing is sent or stored by the platform.
 *
 * The page's origin is read with useSyncExternalStore, whose server answer is empty. The dialog mounts on a press, so it is
 * rendered on the client only and takes the client's answer at once; the empty server answer is for the unit tests that render
 * it on the server. The copy result is a polite status line that
 * is in the page from the start and empty until a press; it is emptied first on every press, so the same result twice is
 * announced twice. Where copying fails the address is selected, so the person's own copy is one keystroke.
 *
 * It is rendered by the top bar outside the Menu panel: showModal() closes an open auto popover, which would take a dialog
 * rendered inside the panel with it.
 */
export function ReportProblemDialog({ open, email, onClose }: { open: boolean; email: string; onClose: () => void }): ReactElement {
  const pathname = usePathname();
  const origin = useSyncExternalStore(noSubscription, () => window.location.origin, () => '');
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);
  const address = useRef<HTMLParagraphElement>(null);

  const close = () => {
    setResult(null);
    onClose();
  };

  const copy = async () => {
    // Committed at once, so the line is empty in the page before the answer fills it (a repeat is then announced again).
    flushSync(() => setResult(null));
    const answer = await copyAddress(email, navigator.clipboard as Clipboard | undefined);
    setResult(answer);
    if (answer === 'failed' && address.current !== null) window.getSelection()?.selectAllChildren(address.current);
  };

  const R = SHELL_COPY.report;
  const message = result === 'copied' ? R.copied : result === 'failed' ? R.copyFailed : null;

  return (
    <Dialog
      open={open}
      title={R.title}
      onClose={close}
      actions={
        <>
          <Button variant="secondary" onClick={close}>{R.cancel}</Button>
          <Button variant="secondary" onClick={() => { void copy(); }}>{R.copy}</Button>
          <a className="ui-button ui-button--primary" href={reportMailto({ email, subject: R.subject, pageUrl: origin + pathname })}>{R.open}</a>
        </>
      }
    >
      <p>{R.lead}</p>
      <p className="shell-report__address" ref={address}>{email}</p>
      <StatusRegion message={message} politeness="polite" tone={result === 'failed' ? 'error' : 'neutral'} />
    </Dialog>
  );
}
