import type { PartId } from './content';
import type { DocumentType, Stage } from './record';

export type RecordPart = 'status' | 'reason' | 'options' | 'evidence' | 'scope';
export type SourceStage = Stage | 'review';
export type FieldSource =
  | { kind: 'record'; questionId: string; parts: RecordPart[] }
  // `status` prints the answer's status before its reason, as a `record` source does; absent, the option's block has no status line.
  | { kind: 'record_option'; questionId: string; option: string; status?: true }
  // One part of an answer by itself. It never counts as the question's first use, so the answer still prints whole where a `record` names it.
  | { kind: 'record_part'; questionId: string; part: Exclude<PartId, 'missing'> }
  // `preface` prints before the findings, `noneText` where "None" prints when there is none; `counts` prints numbers and takes neither.
  | { kind: 'findings'; stage: SourceStage; filter: 'all' | 'open' | 'open_and_closed' | 'closed_by_mitigation'; areas?: string[]; preface?: string; noneText?: string }
  | { kind: 'findings'; stage: SourceStage; filter: 'counts'; areas?: string[] }
  | { kind: 'mitigations'; stage: SourceStage; filter: 'current' | 'done' | 'counts' }
  | { kind: 'accepted_risks'; stage: SourceStage }
  // `label` names the text, in a field that holds more than one: the line where they come from then prints once, after the last.
  | { kind: 'project'; field: string; label?: string }
  | { kind: 'typed'; structured?: 'ethics_approval' }
  | { kind: 'meta'; item: 'seals' | 'deciders' | 'no_decision' | 'not_applicable' | 'review' }
  | { kind: 'mapping' }
  // One block for each named question: its answer, what its check showed, and the field that holds the rest. `preface` prints before them.
  | { kind: 'results'; questionIds: string[]; preface?: string }
  // What a stage's record says of its open questions and decisions. Only a stage whose questions stand on the list one by one has it.
  | { kind: 'stage'; stage: SourceStage; show: StageShow };
/** `facts`: what the states rest on; `numbers`; then one list each. `exceptions`, `not_examining` and `limits` leave the field out where they are empty. `card`: all of what is open and decided, for a document that prints the answers too. */
export type StageShow = 'facts' | 'numbers' | 'open' | 'due' | 'accepted' | 'exceptions' | 'not_examining' | 'limits' | 'to_confirm' | 'later' | 'closed' | 'unanswered' | 'not_applicable' | 'card';
export interface FieldMapEntry { fieldId: string; label: string; section: string; sources: FieldSource[]; typedAddition: boolean }
export interface FieldMap { documentType: DocumentType; homeStage: Stage | 'review'; templateVersion: string; fields: FieldMapEntry[] }
