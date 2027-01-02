'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { DateBoxes, ErrorSummary, FailureText, Field, StatusLine, useFindingWrite } from '@/components/findings/FindingActions';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { reportClientError } from '@/lib/client/reportClientError';
import { FINDINGS_COPY } from '@/lib/findings/copy';
import {
  acceptedWho, acceptRiskFormErrors, characterCount, charCount, dueDateOf, KEPT_IN_FORM, TEXT_MAX,
} from '@/lib/findings/formRules';
import { accepterClause, OUTSIDE_ROLE_LABELS } from '@/lib/findings/labels';
import { OUTSIDE_ROLES, type Decider, type FieldError, type OutsideRole } from '@/types/record';
import type { AcceptedRiskView } from '@/types/api';
import type { FindingPageData } from '@/lib/findings/pageData';
import './Findings.css';

const AR = FINDINGS_COPY.acceptRisk;

export type AcceptRiskFormProps = {
  orgSlug: string; projectId: string; findingId: string; members: FindingPageData['members']; viewer: { userId: string; name: string };
  mode: 'accept' | 'keep_accepted';
  /** Where the saved line goes, when the parent keeps it (it survives the form being remounted by the refresh). */
  onAccepted?: (text: ReactNode) => void;
};

/** UX-17: the label the finding will show, said above the button, with the accepter inside <bdi> and `clause` (`accepterClause`) after it; nothing while nothing is chosen. */
export function AcceptedSentence({ choice, names, clause }: { choice: Decider | null; names: ReadonlyMap<string, string>; clause?: string }): ReactElement | null {
  return choice === null ? null : <>{AR.willShowStart}<bdi>{acceptedWho(choice, names)}</bdi>{clause}{AR.willShowEnd}</>;
}

/** 7.4.2 S-15 row's saved line: "Closed by an accepted risk (<who>)." with the accepter inside <bdi> and `clause` after it. */
export function AcceptedSaved({ choice, names, clause }: { choice: Decider; names: ReadonlyMap<string, string>; clause?: string }): ReactElement {
  return <>{AR.savedStart}<bdi>{acceptedWho(choice, names)}</bdi>{clause}{AR.savedEnd}</>;
}

const encode = (d: Decider): string => (d.kind === 'member' ? `member:${d.userId}` : `outside:${d.role}`);
const decode = (v: string): Decider | null => {
  if (v.startsWith('member:')) return { kind: 'member', userId: v.slice(7) };
  const role = v.slice(8);
  return v.startsWith('outside:') && (OUTSIDE_ROLES as readonly string[]).includes(role) ? { kind: 'outside_role', role: role as OutsideRole } : null;
};

/**
 * What the saved sentence says after the name, from the reply's own fields. The write hook calls any JSON with a success status
 * "saved" and does not read it, so a reply with no accepter of the kind sent, about another member or outside role, or with no role field, throws here.
 */
function storedClause(body: Partial<AcceptedRiskView> | null | undefined, sent: Decider): string {
  const by = body?.acceptedBy;
  if (by?.kind !== sent.kind || body?.accepterRole === undefined) throw new Error('accepted risk: the reply lacks an accepter of the kind sent or the stored role');
  if (by.kind === 'member' && sent.kind === 'member' && by.user.userId !== sent.userId) throw new Error('accepted risk: the reply is about another member');
  if (by.kind === 'outside_role' && sent.kind === 'outside_role' && by.role !== sent.role) throw new Error('accepted risk: the reply is about another outside role');
  return accepterClause(sent.kind, body.accepterRole);
}

/**
 * "Accept the risk" (W-6; FR-FND-05, UX-17): who accepted it and why, with an optional date to look at it again, and the
 * sentence the finding will show, above the buttons. Only Owners and Admins are given this form (the page does not render it
 * for anyone else; the route re-checks). `mode: 'keep_accepted'` is "Keep the risk accepted" for an accepted risk whose
 * date has come: it also asks what was checked. Posts to .../findings/[findingId]/accepted-risks with a request id kept for Retry. The summary is the legacy
 * one (`ErrorSummary` of FindingActions.tsx): a server answer can name a field this form does not show.
 */
export function AcceptRiskForm(p: AcceptRiskFormProps): ReactElement {
  const router = useRouter();
  const id = `accept-${useId().replace(/:/g, '')}`;
  const [choice, setChoice] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [again, setAgain] = useState({ day: '', month: '', year: '' });
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [done, setDone] = useState<ReactNode>('');
  const [notShown, setNotShown] = useState(false);
  // Set once the acceptance is stored and never cleared: a further press would store another one. The refresh replaces this form.
  // The ref stops a press made before React redraws; the state keeps the button busy.
  const stored = useRef(false);
  const [isStored, setIsStored] = useState(false);
  const [open, setOpen] = useState(p.mode === 'accept');
  const keep = p.mode === 'keep_accepted';
  const trigger = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);
  // The form replaces "Keep the risk accepted": a press puts focus on its first field, "Accepted by".
  useEffect(() => {
    if (!open || !pressed.current) return;
    pressed.current = false;
    document.getElementById(`${id}-acceptedBy`)?.focus();
  }, [open, id]);
  const w = useFindingWrite(`/api/v1/orgs/${encodeURIComponent(p.orgSlug)}/projects/${encodeURIComponent(p.projectId)}/findings/${encodeURIComponent(p.findingId)}/accepted-risks`, KEPT_IN_FORM, p.mode === 'keep_accepted' ? AR.submitKeep : AR.submit);
  const names = new Map([[p.viewer.userId, p.viewer.name], ...p.members.map((m) => [m.userId, m.name] as const)]);
  const decider = decode(choice);
  // Nothing is stored yet, so the sentence above the button gives the role the chosen member holds now.
  const roleNow = decider?.kind === 'member' ? p.members.find((m) => m.userId === decider.userId)?.role : undefined;
  const err = (f: string) => errors.find((e) => e.field === f)?.message ?? w.failure?.fields.find((e) => e.field === f)?.message ?? null;
  const all = [...errors, ...(w.failure?.fields ?? [])];
  const edit = (fn: () => void) => { fn(); setErrors([]); };

  const submit = async () => {
    if (stored.current) return;
    const problems = acceptRiskFormErrors({ acceptedBy: decider, reason, lookAgain: again, note, requireNote: keep });
    setErrors(problems); setAttempt((n) => n + 1);
    if (problems.length > 0 || decider === null) return;
    setNotShown(false);
    try {
      const sent = await w.send<AcceptedRiskView>({
        mode: p.mode, acceptedBy: decider, reason: reason.trim(), lookAgainOn: dueDateOf(again), lookAgainNote: charCount(note) > 0 ? note.trim() : null,
      });
      if (sent === null) return;
      stored.current = true; setIsStored(true);
      router.refresh();   // first: the page must show what is stored, whatever the reply held
      // The role the server stored, which can differ from the one previewed.
      const saved = <AcceptedSaved choice={decider} names={names} clause={storedClause(sent.body, decider)} />;
      if (p.onAccepted) p.onAccepted(saved); else setDone(saved);
    } catch (error) {
      // Stored, but the reply cannot be read: the refresh replaces this form, so the parent keeps the outcome where there is one.
      // A send that threw leaves the form in place, and its own line says to look.
      if (stored.current && p.onAccepted) p.onAccepted(FINDINGS_COPY.mitigationForm.replyNotShown('')); else setNotShown(true);
      // Reported, not rethrown: the caller is a floating promise. The error watch is told, since this fault no longer reaches it unhandled.
      console.error('AcceptRiskForm: the reply to an acceptance could not be shown', error);
      reportClientError({ kind: 'error', error });
    }
  };

  const reasonError = err('reason');
  const noteError = err('lookAgainNote');
  if (!open) return <Button variant="secondary" ref={trigger} onClick={() => { pressed.current = true; setOpen(true); }}>{AR.keepTrigger}</Button>;
  return (
    <form method="post" className="finding-form" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>{keep ? AR.keepHeading : AR.heading}</h3>
      <p>{AR.intro}</p>
      <ErrorSummary summary={AR.summary(all.length)} errors={all} focusKey={attempt} prefix={`${id}-`} />
      <Select id={`${id}-acceptedBy`} name="acceptedBy" label={AR.acceptedBy} error={err('acceptedBy') ?? undefined} value={choice} placeholder={AR.choose}
        onChange={(e) => edit(() => setChoice(e.target.value))}
        options={[
          { value: encode({ kind: 'member', userId: p.viewer.userId }), label: AR.you(p.viewer.name) },
          ...p.members.filter((m) => m.userId !== p.viewer.userId).map((m) => ({ value: encode({ kind: 'member', userId: m.userId }), label: m.name })),
        ]}
        groups={[{ label: AR.outsideGroup, options: OUTSIDE_ROLES.map((r) => ({ value: encode({ kind: 'outside_role', role: r }), label: AR.outsideWho(OUTSIDE_ROLE_LABELS[r]) })) }]} />
      <Field id={`${id}-reason`} label={keep ? AR.reasonKeep : AR.reason} error={reasonError} help={AR.reasonHelp}
        render={(a) => <textarea {...a} className={reasonError ? 'ui-textarea ui-textarea--invalid' : 'ui-textarea'} name="reason" rows={4} value={reason} onChange={(e) => edit(() => setReason(e.target.value))} />}
        after={<p className="ui-count">{characterCount(charCount(reason), TEXT_MAX)}</p>} />
      {keep ? (
        <Field id={`${id}-lookAgainNote`} label={AR.note} error={noteError}
          render={(a) => <textarea {...a} className={noteError ? 'ui-textarea ui-textarea--invalid' : 'ui-textarea'} name="lookAgainNote" rows={2} value={note} onChange={(e) => edit(() => setNote(e.target.value))} />} />
      ) : null}
      <DateBoxes id={`${id}-lookAgainOn`} boxId={(part) => `${id}-${part}`} legend={AR.dateLegend} value={again}
        onChange={(part, v) => edit(() => setAgain({ ...again, [part]: v }))} error={err('lookAgainOn')} errorId={`${id}-date-error`} />
      <p><AcceptedSentence choice={decider} names={names} clause={roleNow === undefined ? undefined : accepterClause('member', roleNow)} /></p>
      <div className="finding-actions">
        <Button variant="primary" type="submit" busy={w.phase !== 'idle' || isStored}>{keep ? AR.submitKeep : AR.submit}</Button>
        <Button variant="secondary" onClick={() => { if (keep) { setOpen(false); requestAnimationFrame(() => trigger.current?.focus()); } setChoice(''); setReason(''); setNote(''); setAgain({ day: '', month: '', year: '' }); setErrors([]); setNotShown(false); w.clearFailure(); }}>{AR.cancel}</Button>
      </div>
      {w.failure !== null && w.failure.fields.length === 0 ? <p role="alert" className="finding-alert"><FailureText text={w.failure.text} name={w.failure.nameInText} /></p> : null}
      {notShown ? <p role="alert" className="finding-alert">{FINDINGS_COPY.mitigationForm.replyNotShown(KEPT_IN_FORM)}</p> : null}
      <StatusLine>{w.phase === 'saving' ? AR.saving : w.phase === 'slow' ? AR.slow : done}</StatusLine>
    </form>
  );
}
