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
/** The parts of an answer, the same with rows for groups, or the boxes about a decision. Most questions have only the first, so each has its own code. */
type Which = 'parts' | 'groups' | 'decisions';
const LOAD: Readonly<Record<Which, Load>> = {
  parts: () => import('@/components/decision/AnswerPartFields'),
  groups: () => import('@/components/decision/AnswerPartsWithGroups'),
  decisions: () => import('@/components/decision/AnswerBoxes'),
};
/** Kept for the page once it is here, so that a second "Yes" shows the boxes at once. */
const loaded: Partial<Record<Which, Boxes>> = {};

/** Fetches the code of all the boxes. */
export const loadAnswerParts = async (): Promise<void> => { await Promise.all((['parts', 'groups', 'decisions'] as const).map(async (which) => { loaded[which] ??= await LOAD[which](); })); };

/** What the boxes about a decision still need (`boxErrors` of their own code); nothing while that code is not here, and the server says the same. */
export const boxErrors = (d: DecisionDraft, data: QuestionPanelData, now: Date): FieldError[] => loaded.decisions?.boxErrors?.(d, data, now) ?? [];

/**
 * The boxes that an answer brings with it: its parts, or, where `decisions` is given, those about a decision (AnswerBoxes.tsx). Their code is fetched when one of these is chosen, or, on a page that opens
 * with such an answer and where nobody has pressed anything, when the person first scrolls or comes near them, because the page is close to its limits. The form beside them goes on working, and what the boxes hold is the form's: when the code fails or does not come
 * in time the person reads so, can try again, or saves without them. Then the boxes do not appear by themselves later, under the
 * person's hands.
 */
export function AnswerPartsOnDemand({ load, onState, ...p }: AnswerBoxesProps & { load?: Load; onState?: (state: PartsState) => void }): ReactElement {
  const which: Which = p.decisions !== undefined ? 'decisions' : p.parts.some((x) => x.id === 'groups') ? 'groups' : 'parts';
  const [state, setState] = useState<PartsState>(loaded[which] !== undefined ? 'shown' : typeof IntersectionObserver === 'undefined' || navigator.userActivation?.hasBeenActive ? 'loading' : 'far');
  /** Whether the line that the boxes replace had the focus. */
  const [follow, setFollow] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  // The link of a refused box leads to it, so it has to be there.
  if (state === 'far' && p.errors.some((e) => e.field.startsWith('parts.') || isBoxField(e.field))) setState('loading');
  useEffect(() => {
    if (state !== 'far') return;
    const watch = new IntersectionObserver((seen) => { if (seen.some((x) => x.isIntersecting)) setState('loading'); }, { rootMargin: NEAR });
    watch.observe(box.current!);
    // The margin counts from the window. Where the page scrolls inside a box (app shell, from 1024 px) that box cuts it off, and the boxes
    // would be fetched only once they are on the screen, so the first scroll of whatever holds them fetches them too.
    const moved = (e: Event) => { if ((e.target as Node).contains(box.current)) setState('loading'); };
    document.addEventListener('scroll', moved, true);
    return () => { watch.disconnect(); document.removeEventListener('scroll', moved, true); };
  }, [state]);
  useEffect(() => {
    if (state !== 'loading') return;
    let over = false;
    const end = (next: 'not_loaded' | 'shown') => { if (over) return; setFollow(box.current?.contains(document.activeElement) === true); setState(next); };
    inTime(async () => (loaded[which] ??= await (load ?? LOAD[which])()), 'AnswerPartsLate').then(() => end('shown'), (error) => { if (!over) reportClientError({ kind: 'error', error }); end('not_loaded'); });
    return () => { over = true; };
    // Once for each try: `load` is the same for the life of the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  // Only the focus that stood here moves on to the boxes. A person who is typing elsewhere keeps it.
  useEffect(() => { if (state === 'shown' && follow) box.current?.focus(); }, [state, follow]);
  // The form says it in its own live region, which is on the page before there is something to say.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { onState?.(state); }, [state]);
  const Boxes = loaded[which]?.AnswerBoxes;
  if (state === 'shown' && Boxes !== undefined) {
    const boxes = <Boxes {...p} />;
    return follow ? <div tabIndex={-1} ref={box}>{boxes}</div> : boxes;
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
export function AnswerPartsBlock({ parts: asked, value = NONE, decisions, ...p }: Omit<AnswerBoxesProps, 'value'> & { value: AnswerBoxesProps['value'] | undefined }): ReactElement {
  const [states, setStates] = useState<Readonly<Record<Exclude<Which, 'groups'>, PartsState>>>({ parts: 'shown', decisions: 'shown' });
  const parts = value === NONE ? [] : asked;
  const empty = parts.length === 0 && decisions === undefined;
  const at = (x: PartsState) => (parts.length > 0 && states.parts === x) || (decisions !== undefined && states.decisions === x);
  const boxes = (of: keyof typeof states) => (
    <AnswerPartsOnDemand
      {...p} value={value} parts={of === 'parts' ? parts : []} decisions={of === 'parts' ? undefined : decisions}
      errors={p.errors.filter((e) => isBoxField(e.field) === (of === 'decisions'))} onState={(next) => setStates((was) => ({ ...was, [of]: next }))}
    />
  );
  const arrived = parts.find((x) => x.showsAfter !== undefined);
  const said = at('loading') ? C.loading : at('not_loaded') ? C.notLoaded : empty || at('far') ? '' : decisions !== undefined && askedOf(decisions.draft, decisions.data) !== null ? C.asked : arrived === undefined ? '' : C.arrived(arrived.label);
  return (
    <>
      <p role="status" className="visually-hidden">{said}</p>
      {parts.length === 0 ? null : boxes('parts')}
      {decisions === undefined ? null : boxes('decisions')}
    </>
  );
}
