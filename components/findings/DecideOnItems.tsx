'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { StatusLine } from '@/components/findings/FindingActions';
import type { DecisionFormProps, FormQuestion } from '@/components/findings/DecisionOnItemsForm';
import { ACCEPT_OPENER } from '@/components/findings/FocusAcceptOnArrival';
import { Button } from '@/components/ui/Button';
import { inTime } from '@/lib/client/inTime';
import { reportClientError } from '@/lib/client/reportClientError';
import { stayedAt } from '@/lib/client/stayedAt';
import type { DecisionFormKind } from '@/lib/findings/decisionForm';
import { DECIDE_OPEN_COPY as C } from '@/lib/findings/items/open/copy';

/** A decision the page offers. `questions`: what it can be about; null for a decision about the whole finding or about the end of `decisionId`. */
export interface DecisionOffer {
  kind: DecisionFormKind; label: string;
  /** What the button acts on, for its full name where several buttons on the page read the same. */
  about?: string;
  questions: FormQuestion[] | null; decisionId?: string;
}
export type DecideOnItemsProps = Pick<DecisionFormProps, 'orgSlug' | 'projectId' | 'findingId' | 'members' | 'viewer' | 'barred'> & {
  offers: DecisionOffer[];
  /** Where the saved line goes when a parent keeps it, because the save puts something else in this component's place. */
  onAccepted?: (text: ReactNode) => void;
};

type Boxes = (p: DecisionFormProps) => ReactElement;
type Load = () => Promise<{ DecisionOnItemsForm: Boxes }>;
/** Kept for the page once it is here, so that a second press shows a form at once. */
let loaded: Boxes | null = null;
const fetchForm: Load = () => import('@/components/findings/DecisionOnItemsForm');

/** Fetches the code of the forms; fails when it does not come in time. */
async function loadForm(load: Load): Promise<Boxes> {
  if (loaded !== null) return loaded;
  return (loaded = (await inTime(load, 'DecisionFormLate')).DecisionOnItemsForm);
}

/**
 * The buttons that open the forms of a decision (FR-FND-05), and the form in their place. The code of the forms is fetched at the first
 * press, because few visits need it. The page always renders this component for a person who may decide, with no offer where there is
 * nothing to decide, so that "Saved." and the text of an open form survive the refresh that follows a save or a refusal. A project that is
 * archived meanwhile takes the form away.
 *
 * Focus: a form opens on its first field unless the person has gone on to another box meanwhile, Cancel puts focus back on its button, and a save puts it on the saved line.
 */
export function DecideOnItems({ offers, onAccepted, load = fetchForm, ...base }: DecideOnItemsProps & { load?: Load }): ReactElement {
  const router = useRouter();
  const [open, setOpen] = useState<DecisionOffer | null>(null);
  const [loading, setLoading] = useState<DecisionFormKind | null>(null);
  const [notLoaded, setNotLoaded] = useState<string | null>(null);
  const [saved, setSaved] = useState('');
  const [savedCount, setSavedCount] = useState(0);
  const buttons = useRef(new Map<DecisionFormKind, HTMLButtonElement>());
  const line = useRef<HTMLDivElement>(null);
  const [takesFocus, setTakesFocus] = useState(true);
  useEffect(() => { if (savedCount > 0) line.current?.focus(); }, [savedCount]);

  const start = async (offer: DecisionOffer) => {
    const from = document.activeElement;
    setSaved(''); setNotLoaded(null);
    if (loaded === null) {
      setLoading(offer.kind);
      try {
        await loadForm(load);
      } catch (error) {
        reportClientError({ kind: 'error', error });
        setNotLoaded(C.notLoaded(offer.label));
        return;
      } finally {
        setLoading(null);
      }
    }
    setTakesFocus(stayedAt(from)); setOpen(offer);
  };

  // A row of the list opens this page on the form ("Accept the risk"). `FocusAcceptOnArrival` takes the opener out of the address.
  const accept = offers.find((o) => o.kind === 'accepted' && o.questions === null);
  useEffect(() => {
    if (accept === undefined || !new URLSearchParams(window.location.search).has(ACCEPT_OPENER)) return;
    queueMicrotask(() => { void start(accept); });
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps -- the arrival only

  if (open !== null && loaded !== null) {
    const DecisionForm = loaded;
    // The offer as the page has it now. One that is gone leaves the form with nothing to act on, and the form says so.
    const now = offers.find((o) => o.kind === open.kind);
    return (
      <DecisionForm
        {...base} kind={open.kind} decisionId={open.decisionId} about={open.about} takesFocus={takesFocus}
        questions={open.questions === null ? null : now?.questions ?? []} gone={now === undefined || now.decisionId !== open.decisionId}
        onCancel={() => { setOpen(null); requestAnimationFrame(() => buttons.current.get(open.kind)?.focus()); }}
        onSaved={(comesBack) => {
          const said = comesBack ? C.savedComesBack : C.saved[open.kind];
          setOpen(null); router.refresh();
          if (onAccepted) onAccepted(said); else { setSaved(said); setSavedCount((n) => n + 1); }
        }}
      />
    );
  }
  return (
    <div>
      {offers.length === 0 ? null : (
        <div className="finding-actions">
          {offers.map((o) => (
            <Button key={o.kind} variant={o.kind === 'end' ? 'quiet' : 'secondary'} busy={loading === o.kind}
              ref={(el: HTMLButtonElement | null) => { if (el === null) buttons.current.delete(o.kind); else buttons.current.set(o.kind, el); }}
              onClick={() => { void start(o); }}>{o.label}{o.about === undefined ? null : <span className="visually-hidden">{C.about(o.about)}</span>}</Button>
          ))}
        </div>
      )}
      {notLoaded === null ? null : <p role="alert" className="finding-alert">{notLoaded}</p>}
      <StatusLine ref={line}>{loading === null ? saved : C.loading}</StatusLine>
    </div>
  );
}
