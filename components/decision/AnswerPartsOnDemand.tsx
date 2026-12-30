'use client';

import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { AnswerBoxesProps } from '@/components/decision/AnswerBoxes';
import { inTime } from '@/lib/client/inTime';
import { reportClientError } from '@/lib/client/reportClientError';
import { FORM_COPY } from '@/lib/decision/form/page/copy';
import { boxId, isBoxField, partTarget } from '@/lib/decision/form/partTarget';
import { askedOf, type DecisionDraft } from '@/lib/question/draft';
import type { QuestionPanelData } from '@/lib/question/panel';
import type { FieldError } from '@/types/record';
import '@/components/question/workspaceStyles';

type Boxes = { AnswerBoxes: (p: AnswerBoxesProps) => ReactElement; boxErrors?: (d: DecisionDraft, data: QuestionPanelData, now: Date) => FieldError[] };
type PartsState = 'far' | 'loading' | 'not_loaded' | 'shown';
type Load = () => Promise<Boxes>;
const C = FORM_COPY.parts;
/** How far outside the window the boxes are fetched, so that they are there before the person is. */
const NEAR = '200px 0px';
const NONE: AnswerBoxesProps['value'] = { codes: {}, texts: {} };
/** Kept for the page once it is here, so that a second "Yes" shows the boxes at once. */
let loaded: Boxes | null = null;

/** Fetches the code of the boxes. */
export const loadAnswerParts = async (load: Load = () => import('@/components/decision/AnswerBoxes')): Promise<Boxes> => (loaded ??= await load());

/** What the boxes about a decision still need (`boxErrors` of their own code); nothing while that code is not here, and the server says the same. */
export const boxErrors = (d: DecisionDraft, data: QuestionPanelData, now: Date): FieldError[] => loaded?.boxErrors?.(d, data, now) ?? [];

/**
 * The boxes that an answer brings with it: its parts, and those about a decision (AnswerBoxes.tsx). Their code is fetched when one of these is chosen, or, on a page that opens
 * with such an answer, when the person comes near them, because the page is close to its limits. The form beside them goes on working, and what the boxes hold is the form's: when the code fails or does not come
 * in time the person reads so, can try again, or saves without them. Then the boxes do not appear by themselves later, under the
 * person's hands.
 */
export function AnswerPartsOnDemand({ load, onState, ...p }: AnswerBoxesProps & { load?: Load; onState?: (state: PartsState) => void }): ReactElement {
  const [state, setState] = useState<PartsState>(loaded !== null ? 'shown' : typeof IntersectionObserver === 'undefined' ? 'loading' : 'far');
  /** Whether the line that the boxes replace had the focus. */
  const [follow, setFollow] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  // The link of a refused box leads to it, so it has to be there.
  if (state === 'far' && p.errors.some((e) => e.field.startsWith('parts.') || isBoxField(e.field))) setState('loading');
  useEffect(() => {
    if (state !== 'far') return;
    const watch = new IntersectionObserver((seen) => { if (seen.some((x) => x.isIntersecting)) setState('loading'); }, { rootMargin: NEAR });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, [state]);
  useEffect(() => {
    if (state !== 'loading') return;
    let over = false;
    const end = (next: 'not_loaded' | 'shown') => { if (over) return; setFollow(box.current?.contains(document.activeElement) === true); setState(next); };
    inTime(() => loadAnswerParts(load), 'AnswerPartsLate').then(() => end('shown'), (error) => { if (!over) reportClientError({ kind: 'error', error }); end('not_loaded'); });
    return () => { over = true; };
    // Once for each try: `load` is the same for the life of the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  // Only the focus that stood here moves on to the boxes. A person who is typing elsewhere keeps it.
  useEffect(() => { if (state === 'shown' && follow) box.current?.focus(); }, [state, follow]);
  // The form says it in its own live region, which is on the page before there is something to say.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { onState?.(state); }, [state]);
  if (state === 'shown' && loaded !== null) {
    const Boxes = loaded.AnswerBoxes;
    return !follow ? <Boxes {...p} /> : <div tabIndex={-1} ref={box}><Boxes {...p} /></div>;
  }
  // A refused save lists the box it refused; its link leads here while the box is not on the page.
  const [first, ...more] = [...p.parts.filter((x) => p.errors.some((e) => e.field === `parts.${x.id}`)).map((x) => partTarget(x, p.value.texts.groups)), ...p.errors.filter((e) => isBoxField(e.field)).map((e) => boxId(e.field))];
  const waits = state === 'loading' || state === 'far';
  // The button goes when it is pressed, so the line takes the focus first.
  const again = () => { box.current?.focus(); setState('loading'); };
  return (
    <div className="answer-parts answer-parts__waiting" id={first} tabIndex={-1} ref={box}>
      {more.map((id) => <span key={id} id={id} tabIndex={-1} />)}
      <p className="answer-parts__lead">{waits ? C.loading : first === undefined ? C.notLoaded : C.notLoadedRefused}</p>
      {waits ? null : <button type="button" className="answer-parts__clear" onClick={again}>{C.tryAgain}</button>}
    </div>
  );
}

/**
 * The boxes of the chosen answer, if it has any, under the line that reads out what becomes of them: that they load or did not load, and
 * then a box that came with a choice. The line is on the page before there is something to say, whatever the answer, so it is heard.
 */
export function AnswerPartsBlock({ parts: asked, value = NONE, ...p }: Omit<AnswerBoxesProps, 'value'> & { value: AnswerBoxesProps['value'] | undefined }): ReactElement {
  const [state, setState] = useState<PartsState>('shown');
  const parts = value === NONE ? [] : asked;
  const empty = parts.length === 0 && p.decisions === undefined;
  const arrived = parts.find((x) => x.showsAfter !== undefined);
  const said = empty || state === 'far' ? '' : state === 'loading' ? C.loading : state === 'not_loaded' ? C.notLoaded : p.decisions !== undefined && askedOf(p.decisions.draft, p.decisions.data) !== null ? C.asked : arrived === undefined ? '' : C.arrived(arrived.label);
  return (
    <>
      <p role="status" className="visually-hidden">{said}</p>
      {empty ? null : <AnswerPartsOnDemand parts={parts} value={value} {...p} onState={setState} />}
    </>
  );
}
