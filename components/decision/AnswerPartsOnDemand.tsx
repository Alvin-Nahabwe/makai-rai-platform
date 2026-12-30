'use client';

import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { AnswerPartFieldsProps } from '@/components/decision/AnswerPartFields';
import { reportClientError } from '@/lib/client/reportClientError';
import { DECISION_FORM_COPY } from '@/lib/decision/form/copy';
import { partTarget } from '@/lib/decision/form/partTarget';
import '@/components/question/workspaceStyles';

type Fields = (p: AnswerPartFieldsProps) => ReactElement;
type Load = () => Promise<{ AnswerPartFields: Fields }>;
const C = DECISION_FORM_COPY.parts;
const LOAD_MS = 10_000;
/** Kept for the page once it is here, so that a second "Yes" shows the boxes at once. */
let loaded: Fields | null = null;

/** Fetches the code of the boxes. */
export const loadAnswerParts = async (load: Load = () => import('@/components/decision/AnswerPartFields')): Promise<Fields> => (loaded ??= (await load()).AnswerPartFields);

/**
 * The boxes that "Yes" and "Partly" ask for. Their code is fetched when one of these is chosen, because the page is close to its
 * first-load limit. The form beside them goes on working, and what the boxes hold is the form's: when the code fails or does not come
 * in time the person reads so, can try again, or saves without them. Then the boxes do not appear by themselves later, under the
 * person's hands.
 */
export function AnswerPartsOnDemand({ load, ...p }: AnswerPartFieldsProps & { load?: Load }): ReactElement {
  const [state, setState] = useState<'loading' | 'not_loaded' | 'shown'>(loaded === null ? 'loading' : 'shown');
  const [tries, setTries] = useState(0);
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (state !== 'loading') return;
    let over = false;
    const end = (next: 'not_loaded' | 'shown', error?: unknown) => { if (over) return; over = true; if (next === 'not_loaded') reportClientError({ kind: 'error', error }); setState(next); };
    const late = setTimeout(() => end('not_loaded', new Error('the boxes of an answer did not load in time')), LOAD_MS);
    loadAnswerParts(load).then(() => end('shown'), (e) => end('not_loaded', e)).finally(() => clearTimeout(late));
    return () => { over = true; clearTimeout(late); };
    // Once for each try: `load` is the same for the life of the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  // The button that was pressed to try again is gone, so the focus goes to what came in its place.
  useEffect(() => { if (state === 'shown' && tries > 0) box.current?.focus(); }, [state, tries]);
  if (state === 'shown' && loaded !== null) {
    const Boxes = loaded;
    return tries === 0 ? <Boxes {...p} /> : <div tabIndex={-1} ref={box}><Boxes {...p} /></div>;
  }
  // A refused save lists the box it refused; its link leads here while the box is not on the page.
  const refused = p.parts.find((x) => p.errors.some((e) => e.field === `parts.${x.id}`));
  return (
    <div className="answer-parts" role="status" id={partTarget(refused, p.value.texts.groups)} tabIndex={-1}>
      <p className="answer-parts__lead">{state === 'loading' ? C.loading : C.notLoaded}</p>
      {state === 'loading' ? null : <button type="button" className="answer-parts__clear" onClick={() => { setTries(tries + 1); setState('loading'); }}>{C.tryAgain}</button>}
    </div>
  );
}
