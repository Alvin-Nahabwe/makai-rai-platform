import type { ReactElement } from 'react';
import { loadContent } from '@/lib/content/loader';
import { loadResources } from '@/lib/content/resources';
import { usesTerm } from '@/components/review/markTerms';
import { TERM_MODEL_CARD } from '@/lib/vocabulary/terms';
import { controlsForArea } from '@/lib/content/suggestions';
import { SUGGESTIONS_COPY } from '@/lib/suggestions/copy';
import { ControlCard } from './ControlCard';

/** `offered`: the ids of the controls the finding offers (`controlChoice`), so the cards and the form's list are the same. */
export type FindingSuggestionsProps = { contentSemver: string; riskArea: string | null; offered: readonly string[] };
/** `names` false: the screen lists the controls itself (an area finding's "Use this control" list, S-15), so the names line is left out. */
type ShownProps = FindingSuggestionsProps & { names?: boolean };

function controlsOf({ contentSemver, riskArea, offered }: FindingSuggestionsProps) {
  if (riskArea === null) return [];
  return controlsForArea(loadContent(contentSemver), riskArea).flatMap((g) => g.controls).filter((x) => offered.includes(x.control.id));
}

/**
 * The number of controls the slot shows for a finding: 0 for no area, an area the content lacks or none offered. S-15 leaves
 * its "Suggested controls" section out at 0, as S-12 does for the gate.
 */
export function findingSuggestionCount(p: FindingSuggestionsProps): number {
  return controlsOf(p).length;
}

/**
 * The controls suggested for a finding's risk area (FR-SUG-03). A slot of its screen: the
 * screen's owner renders it under its own heading, "Suggested controls (for risk area <id>)", so the slot has no heading and
 * no count line (SRS W-5). SRS W-5 note 5: the controls are collapsed to their names on one line, with the full cards
 * in a closed "Show details".
 *
 * The cards repeat on a page, so this slot defines "model card" once: the first card whose
 * description uses it gets `defineModelCard`, which prints the term as the line's subject before its definition. A control's
 * name ("Model Documentation (Model Card)") is a framework name, not a use of the term, so the names line
 * marks nothing.
 */
export function FindingSuggestions(p: ShownProps): ReactElement | null {
  const controls = controlsOf(p);
  if (controls.length === 0) return null;
  const resources = loadResources();
  const cardIndex = controls.findIndex((x) => usesTerm(x.control.description, TERM_MODEL_CARD));
  return (
    <div className="suggested-controls">
      {p.names === false ? null : (
        <p className="suggested-controls__names">
          {controls.map((x, i) => (
            <span key={x.control.id}>
              {i > 0 ? <span aria-hidden="true"> {'\u00b7'} </span> : null}
              {x.control.name}
            </span>
          ))}
        </p>
      )}
      <details>
        <summary>{SUGGESTIONS_COPY.showDetails}</summary>
        {controls.map((x, i) => <ControlCard key={x.control.id} control={x.control} resources={resources} headingLevel={3} defineModelCard={i === cardIndex} />)}
      </details>
    </div>
  );
}
