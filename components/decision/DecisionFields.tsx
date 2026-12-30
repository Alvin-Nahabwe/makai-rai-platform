'use client';

import type { ReactElement } from 'react';
import { Button } from '@/components/ui/Button';
import { CheckboxGroup } from '@/components/ui/Checkbox';
import { DateField } from '@/components/ui/DateField';
import { RadioCards } from '@/components/ui/RadioCards';
import { Select } from '@/components/ui/Select';
import { TextArea } from '@/components/ui/TextArea';
import { AnswerPartsBlock } from '@/components/decision/AnswerPartsOnDemand';
import { OUTSIDE_ROLE_LABELS, REASON_OPTIONAL, SCOPE_OPTIONS, STATUS_OPTIONS, WHO_WHEN_COPY, countsAs, deciderLabel, reasonCount, whoWhenSummary } from '@/lib/decision/copy';
import { answerLabel, answerPrompt } from '@/lib/question/answerWords';
import { FORM_COPY } from '@/lib/decision/form/page/copy';
import { boxId, isBoxField, partTarget } from '@/lib/decision/form/partTarget';
import { partsFor } from '@/lib/decision/parts';
import { departedDeciders, departedLabel, type DepartedDecider, type NamedAccount } from '@/lib/decision/form/departedDecider';
import { textErasedLine } from '@/lib/erasure/copy';
import { REASON_MAX, declaredDateFromParts, reasonRequiredFor } from '@/lib/decision/rules';
import { formatDeclaredDate } from '@/lib/format/dates';
import { askedOf, dateParts, isDecision, keptDeciderIsOther, patchDraft, takesException, type DecisionDraft } from '@/lib/question/draft';
import type { QuestionPanelData } from '@/lib/question/panel';
import { TERM_DONE, TERM_NOT_APPLICABLE, TERM_NOT_YET, TERM_PARTLY } from '@/lib/vocabulary/terms';
import type { EvidenceItemView } from '@/types/api';
import { OUTSIDE_ROLES, type DecisionStatus, type Decider, type FieldError } from '@/types/record';
import '@/components/question/workspaceStyles';

const F = FORM_COPY;

/**
 * The first-use rule: each status card's word is the status's term and its help sentence is
 * the status's definition (STATUS_OPTIONS' help is the vocabulary's own sentence), so the card is the term's first use with
 * its definition beside it, and the Not applicable sentence is not read as a use of "Does not apply".
 */
const STATUS_TERMS: Readonly<Record<DecisionStatus, { id: string }>> = { done: TERM_DONE, partly: TERM_PARTLY, not_yet: TERM_NOT_YET, not_applicable: TERM_NOT_APPLICABLE };

export interface DecisionFieldsProps {
  /**
   * The panel the form reads. The viewer, the listed members and the current version carry the names the fields show as they are:
   * the form hands them over already under the latest name the tab has heard (DecisionForm, `panelWithLatestNames`), so no field
   * looks a name up for itself.
   */
  data: QuestionPanelData; value: DecisionDraft; errors: FieldError[]; disabled: boolean;
  onChange: (v: DecisionDraft) => void;
  /**
   * Whether "Decided by" and "Decided on" are open for editing. The form keeps it, so it stays open once opened; a field
   * error on either opens them here too, so the M-11 summary's link has a control to reach.
   */
  whoWhenOpen: boolean;
  /** The Change button's press. It opens the fields and moves focus into them; it edits nothing (the next edit to who or when does). */
  onOpenWhoWhen: () => void;
  /**
   * The form holds the person's own version after a conflict, not the current decision: the note "The form shows the current
   * decision." is not shown. The form decides when (DecisionForm `heldOwnVersion`),
   * and also sets it while `data.current` is a version a reply named that the page's own data does not hold yet (`behind`): the note
   * comes with the page's data, as it did before, so it never appears over a version the page has not confirmed.
   */
  ownVersion?: boolean;
  /**
   * The member who decided the version the form's answer was last opened from (DecisionForm `openedDecider`). If they have since
   * left the organisation, the field still offers them and the line still names them when `data.current` is a newer version that
   * someone else decided (lib/decision/form/departedDecider.ts).
   */
  openedDecider?: NamedAccount | null;
  /** The latest name the server sent for each account the form can name (DecisionForm `heard`): names only, here for a departed decider `data` does not name. */
  heardNames?: readonly NamedAccount[];
  /** The departed deciders the form has shown as the chosen one, by account id: they stay offered (DecisionForm `heldDeciders`). */
  heldDeciders?: readonly string[];
  /** The evidence of the answer that the page can name: an exception's letter is one of them. */
  records?: readonly EvidenceItemView[];
  /** The reason box has held text since the form was drawn (DecisionForm keeps it): the box stays shown with no answer chosen. */
  reasonOpen?: boolean;
}

/** The field errors that point into Decided by or Decided on: they need those fields on the page (M-11's links). */
export const isWhoWhenError = (e: FieldError): boolean => e.field === 'decidedBy' || e.field === 'declaredDate';

/**
 * Whether the draft's who or when is one the one-line summary cannot state truly: the person changed them (`whoWhenChanged`)
 * and the decider is none or the date is not a date (empty, or half typed, as a restored draft can hold). The line says
 * "today" only for a date that is still the default, so these open the fields instead.
 */
export const whoWhenUnreadable = (v: DecisionDraft): boolean => v.whoWhenChanged && (v.decidedBy === null || 'field' in declaredDateFromParts(v.date));

/** The id of the control a field error points to, so the M-11 summary links to it (7.4.1 "Validation errors"). */
export const FIELD_TARGET: Readonly<Record<string, string>> = Object.freeze({
  status: 'decision-status-done', scopeAnswer: 'decision-scope-yes', optionsInPlace: 'decision-option-0', reasonCode: 'decision-reason-code',
  reason: 'decision-reason', decidedBy: 'decision-decided-by', declaredDate: 'decision-day',
});

/** The control a field error points to, a part of the answer included (`groups`: that part as typed); undefined where the page has none, and the line is then plain text. */
export function fieldTarget(field: string, q: Pick<QuestionPanelData['runningQuestion'], 'answerParts'>, groups?: string): string | undefined {
  if (isBoxField(field)) return `${boxId(field)}${/(On|Day)$/.test(field) ? '-day' : ''}`;
  return field.startsWith('parts.') ? partTarget(q.answerParts?.find((p) => `parts.${p.id}` === field), groups) : FIELD_TARGET[field];
}

/** The label a field error is listed under in the M-11 summary. */
export const FIELD_LABEL: Readonly<Record<string, string>> = F.fields;

const deciderValue = (d: Decider | null): string => (d === null ? '' : d.kind === 'member' ? `member:${d.userId}` : `role:${d.role}`);
function deciderFrom(v: string): Decider | null {
  if (v.startsWith('member:')) return { kind: 'member', userId: v.slice('member:'.length) };
  const role = OUTSIDE_ROLES.find((r) => `role:${r}` === v);
  return role === undefined ? null : { kind: 'outside_role', role };
}

/** How the summary line names the decider: "you" for the viewer, a member by name, an outside role by its label (M-03's words). */
function deciderName(d: Decider | null, data: QuestionPanelData, departed: DepartedDecider[]): string {
  if (d === null) return WHO_WHEN_COPY.noDecider;
  if (d.kind === 'outside_role') return deciderLabel({ kind: 'outside_role', role: d.role }, data.viewer.userId, 'confirmation');
  const listed = d.userId === data.viewer.userId ? data.viewer : data.members.find((m) => m.userId === d.userId);
  if (listed !== undefined) return deciderLabel({ kind: 'member', user: { userId: listed.userId, name: listed.name, formerMember: false } }, data.viewer.userId, 'confirmation');
  const former = departed.find((u) => u.userId === d.userId);
  return former === undefined ? WHO_WHEN_COPY.formerMember : departedLabel(former);
}

/**
 * The fields of S-12's "Record a decision" (W-3; UX-09 to UX-12; FR-DEC-01, FR-DEC-10), on the kit's fields: RadioCards
 * for the status and the personal data question's answer, CheckboxGroup for a checklist, Select for the main reason and
 * Decided by, TextArea for the reason and DateField for the date. Every control keeps its id and name, and each error and
 * help is linked by `aria-describedby`. A controlled component: every change goes to `onChange` with the whole draft, and
 * the parent keeps the draft. Who and when open as one line, "Decided by you, 22 Nov 2026" with a Change button, and
 * Change opens the two fields in place; this replaces FR-DEC-10's empty date. Today and the two "Same date as"
 * shortcuts still fill the boxes when pressed. On a change of a decision someone else made (`keptDeciderIsOther`) there
 * is no line: the two fields open, the date empty.
 */
export function DecisionFields({ data, value, errors, disabled, onChange, whoWhenOpen, onOpenWhoWhen, ownVersion = false, openedDecider = null, heardNames = [], heldDeciders = [], records = [], reasonOpen = false }: DecisionFieldsProps): ReactElement {
  const q = data.question;
  const err = (field: string) => errors.find((e) => e.field === field)?.message;
  // A patch to who or when is recorded in the draft (lib/question/draft.ts `patchDraft`), so a restore keeps the person's own.
  const set = (patch: Partial<DecisionDraft>) => onChange(patchDraft(value, patch));
  const current = isDecision(data.current) ? data.current : null;

  // Four short cards in two columns, each the radio, the mark and the word; each card's sentence shows under the grid for
  // the card that has focus, or else the chosen one (DecisionFields.css). What the status will do is the consequence line
  // before Save, not a hint under the legend.
  // The labels and prompts are the running question's, also for an answer saved under an older version.
  const labelled = data.runningQuestion.answerLabels !== undefined;
  // Under content whose findings have types: the answer for a waiver, where the question has one, and who may say that it does not apply.
  const waiver = data.items === undefined ? undefined : data.runningQuestion.waived;
  const notForYou = data.items?.notForYou === true && value.status !== 'not_applicable' && current?.status !== 'not_applicable';
  const offered = STATUS_OPTIONS.filter((o) => !(notForYou && o.value === 'not_applicable')).map((o) => ({
    value: o.value as string, label: answerLabel(data.runningQuestion, o.value), mark: o.value, id: `decision-status-${o.value}`, term: STATUS_TERMS[o.value].id,
    // A question with its own labels names the shared answer each one counts as; the term sits on that word.
    ...(labelled ? { help: `${countsAs(o.label)}.`, helpWord: o.label, definition: o.help } : { help: o.help }),
  }));
  const statusGroup = (
    <RadioCards
      name="status" legend={F.fields.status} disabled={disabled} error={err('status')} columns={2} helpBelow
      value={value.waived ? 'waived' : value.status ?? ''}
      options={waiver === undefined ? offered : [...offered.slice(0, 3), { value: 'waived', label: waiver.label, mark: 'not_yet' as const, id: 'decision-status-waived', help: F.waivedHelp }, ...offered.slice(3)]}
      onChange={(next) => {
        if (next === 'waived') { set({ status: 'not_yet', waived: true, reasonCode: null, ...(value.exception === undefined && { exception: data.items?.exception }) }); return; }
        const status = STATUS_OPTIONS.find((o) => o.value === next)?.value ?? null;
        // A reason code belongs to one status; it does not follow the person to another.
        const keep = data.reasonCodes.some((c) => c.code === value.reasonCode && c.status === status);
        // The boxes of the saved waiver belong to that answer: another one does not record it again by itself.
        set({ status, reasonCode: keep ? value.reasonCode : null, ...(value.waived && { waived: undefined, ...(JSON.stringify(value.exception) === JSON.stringify(data.items?.exception) && { exception: undefined }) }) });
      }}
    />
  );

  const scopeGroup = (
    <RadioCards
      name="scopeAnswer" legend={F.scopeLegend} legendHint={F.scopeNote} disabled={disabled} error={err('scopeAnswer')} columns={2} helpBelow
      value={value.scopeAnswer ?? ''}
      options={SCOPE_OPTIONS.map((o) => ({ value: o.value, label: o.label, help: o.help, id: `decision-scope-${o.value}` }))}
      onChange={(next) => set({ scopeAnswer: SCOPE_OPTIONS.find((o) => o.value === next)?.value ?? null })}
    />
  );

  // The running question's, like the labels: a save is checked against them, and the draft's ticks carry their names.
  const options = data.runningQuestion.options ?? [];
  const checklist = q.type === 'checklist' ? (
    <div className="decision-fields__checklist">
      <CheckboxGroup
        name="optionsInPlace" legend={F.fields.optionsInPlace} disabled={disabled} error={err('optionsInPlace')}
        aria-describedby="decision-options-count" values={value.optionsInPlace}
        options={options.map((o, i) => ({ value: o, label: o, id: `decision-option-${i}` }))}
        onChange={(next) => {
          // As before the kit: a box checked joins the options in their order; a box cleared leaves the rest as they were.
          const added = next.find((x) => !value.optionsInPlace.includes(x));
          set({
            optionsInPlace: added !== undefined
              ? options.filter((x) => x === added || value.optionsInPlace.includes(x))
              : value.optionsInPlace.filter((x) => next.includes(x)),
          });
        }}
      />
      <p id="decision-options-count" className="decision-fields__count">{F.optionsCount(value.optionsInPlace.length, options.length)}</p>
    </div>
  ) : null;

  const codes = value.waived ? null : value.status === 'not_yet' || value.status === 'not_applicable' ? data.reasonCodes.filter((c) => c.status === value.status) : null;
  // The chosen main reason, of the chosen status: its signed-off line on when to use it sits under the select, and what the
  // reason must say for it joins the reason's hint.
  const chosenCode = q.type !== 'gate' && codes !== null ? codes.find((c) => c.code === value.reasonCode) ?? null : null;
  const droppedReason = value.reasonCode === null ? undefined : data.droppedReasons?.[value.reasonCode];
  const reasonCode = q.type !== 'gate' && codes !== null ? (
    <div className="decision-fields__reason-code">
      <Select
        id="decision-reason-code" name="reasonCode" label={F.fields.reasonCode} required placeholder={F.chooseOne}
        hint={droppedReason === undefined ? undefined : F.droppedReason(droppedReason)}
        value={value.reasonCode ?? ''} disabled={disabled} error={err('reasonCode')}
        aria-describedby={chosenCode !== null && chosenCode.useWhen !== '' ? 'decision-reason-code-use' : undefined}
        options={codes.map((c) => ({ value: c.code, label: c.label }))}
        onChange={(e) => set({ reasonCode: e.target.value === '' ? null : e.target.value })}
      />
      {chosenCode !== null && chosenCode.useWhen !== '' ? <p id="decision-reason-code-use" className="decision-fields__help">{chosenCode.useWhen}</p> : null}
    </div>
  ) : null;
  // The reason's hint is the question's own signed-off prompt (content 5.1.0), not one line for all.
  const erased = current?.reasonErased?.erasedOn ?? null;
  const reasonHelp = [value.waived && waiver !== undefined ? waiver.prompt : answerPrompt(data.runningQuestion, value.status), chosenCode?.reasonMustSay ?? ''].filter((t) => t !== '').join(' ');
  // The box appears once an answer is chosen, with its prompt; the gate keeps its box; a draft holding typed text keeps
  // it shown, and so does a box the person has typed in (`reasonOpen`, kept by the form), so clearing it never removes it
  // from under the caret.
  // A field error on the reason needs the box on the page too, so the M-11 summary's link has a control to reach.
  const reasonShown = q.type === 'gate' || value.status !== null || value.reason !== '' || reasonOpen || err('reason') !== undefined;
  const reasonRequired = reasonRequiredFor(value.status);
  // Where a Not applicable reason prints, by the group the server gives this question.
  const prints = value.status === 'not_applicable' && data.notApplicablePrints !== undefined ? F.notApplicablePrints[data.notApplicablePrints] : null;

  const parts = partsFor(data.runningQuestion, value.status, value.parts?.codes ?? {});

  // A former member who decided the current version, or the version this answer was opened from, stays selectable, named as the
  // record names them; so does a former member the answer holds or has held since the form was drawn, by the latest name the server
  // sent or, when nothing names them, "a former member".
  const departed = departedDeciders(data, openedDecider, value.decidedBy, heardNames, heldDeciders);
  // A field error on who or when needs the fields on the page, whatever the form holds; so does a who or when the line cannot
  // state, and a change of a decision someone else made, whose date opens empty.
  const open = whoWhenOpen || errors.some(isWhoWhenError) || whoWhenUnreadable(value) || keptDeciderIsOther(data);
  const lastOwn = data.lastOwnSaveDate;
  const shortcuts = [
    ...(lastOwn !== null ? [{ label: F.sameAsMyLast(formatDeclaredDate(lastOwn)), value: dateParts(lastOwn) }] : []),
    ...(current?.declaredDate ? [{ label: F.sameAsCurrent(formatDeclaredDate(current.declaredDate)), value: dateParts(current.declaredDate) }] : []),
  ];

  // The one line: who and when as the form holds them ("you" for the viewer, as M-03 names them), and "today" while no date is set.
  const parsedDate = declaredDateFromParts(value.date);
  const summary = whoWhenSummary(deciderName(value.decidedBy, data, departed), 'date' in parsedDate ? formatDeclaredDate(parsedDate.date) : null);

  return (
    <div className="decision-fields">
      {current !== null && !ownVersion ? <p className="decision-fields__note">{F.startingNote(current.versionNumber)}</p> : null}
      {checklist}
      <div className="decision-fields__choice">{q.type === 'gate' ? scopeGroup : statusGroup}</div>
      {notForYou ? <p className="decision-fields__help">{F.notForYou}</p> : null}
      {reasonCode}

      {reasonShown ? (
      <div className="decision-fields__reason">
        {/* The tailored prompt is the field's hint, above the box (DESIGN.md "Label, hint above"); the print line goes under it. */}
        <TextArea
          id="decision-reason" name="reason" label={reasonRequired ? F.fields.reason : `${F.fields.reason} ${REASON_OPTIONAL}`} required={reasonRequired} value={value.reason} disabled={disabled} rows={4}
          maxLength={REASON_MAX} count={(n) => reasonCount(n)} error={err('reason')} hint={reasonHelp}
          describedBy={[...(prints === null ? [] : ['decision-reason-prints']), ...(erased === null ? [] : ['decision-reason-erased'])]}
          onChange={(e) => set({ reason: e.target.value })}
        />
        {prints === null ? null : <p id="decision-reason-prints" className="decision-fields__help">{prints}</p>}
        {/* The current version's reason was erased on the organisation's instruction: the box opens empty, and says why
            (the reading view says the same, CurrentDecision). */}
        {erased === null ? null : <p id="decision-reason-erased" className="decision-fields__help">{textErasedLine(erased)}</p>}
      </div>
      ) : null}

      {data.runningQuestion.answerParts === undefined && data.items === undefined ? null : (
        <AnswerPartsBlock
          decisions={takesException(value, data) || askedOf(value, data) !== null ? { data, draft: value, records: records.filter((r) => value.evidenceIds.includes(r.id)), onDraft: set } : undefined}
          parts={parts} value={value.parts} lost={value.sinceTyped?.lostParts} prints={data.notApplicablePrints} errors={errors} disabled={disabled} erasedOn={current?.partTextsErased?.erasedOn}
          onChange={(next) => set({ parts: next })}
        />
      )}

      {open ? (
        <>
      {/* One row: Decided by beside Decided on; the date's shortcuts wrap under its boxes, and below 42rem
          of the fields the two stack (DecisionFields.css: the row wraps by its own width). */}
      <div className="decision-fields__row">
      {/* Opens as the viewer on a first answer and the earlier decider on a change; the empty first
          option stays for a person who clears the choice. */}
      <Select
        id="decision-decided-by" name="decidedBy" label={F.fields.decidedBy} required value={deciderValue(value.decidedBy)}
        disabled={disabled} error={err('decidedBy')} placeholder={F.chooseOne}
        options={[
          { value: `member:${data.viewer.userId}`, label: F.you(data.viewer.name) },
          ...data.members.map((m) => ({ value: `member:${m.userId}`, label: m.name })),
        ]}
        // Everyone who has left under their own heading, by name alone.
        groups={[
          ...(departed.length === 0 ? [] : [{ label: F.formerGroup, options: departed.map((u) => ({ value: `member:${u.userId}`, label: u.name ?? F.formerUnnamed })) }]),
          { label: F.noAccountGroup, options: OUTSIDE_ROLES.map((r) => ({ value: `role:${r}`, label: OUTSIDE_ROLE_LABELS[r] })) },
        ]}
        onChange={(e) => set({ decidedBy: deciderFrom(e.target.value) })}
      />

      {/* The date opens at the device's today, except on a change of a decision someone else made, where it opens empty; the
          group's hint still names the current version's date at its precision (a withdrawal has none). */}
      <DateField
        idPrefix="decision" legend={F.fields.declaredDate} required aria-describedby="decision-date-hint" value={value.date} disabled={disabled}
        hint={current?.declaredDate ? F.lastDecidedOn(formatDeclaredDate(current.declaredDate)) : undefined}
        error={err('declaredDate')} errorId="decision-declaredDate-error" showToday shortcuts={shortcuts}
        onChange={(date) => set({ date })}
      />
      </div>
      {/* The date's hint: under the row, one line of small type; every box names it. */}
      <p id="decision-date-hint" className="decision-fields__date-hint">{F.dateHelp}</p>
        </>
      ) : (
        <p className="decision-fields__who-when">
          <span id="decision-who-when-summary">{summary}</span>
          {/* The separator goes with Change, one unit, so a wrap at 375 px never leaves "·" at a line's end. */}
          <span className="decision-fields__change"><span aria-hidden="true"> · </span><Button variant="quiet" size="compact" disabled={disabled} aria-expanded={false} aria-describedby="decision-who-when-summary" onClick={onOpenWhoWhen}>
            {WHO_WHEN_COPY.change}
          </Button></span>
        </p>
      )}
    </div>
  );
}
