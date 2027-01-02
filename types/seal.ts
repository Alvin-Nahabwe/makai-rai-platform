import type { OrgRole } from '@prisma/client';
import type {
  Stage, StoredDecisionStatus, ScopeAnswer, OutsideRole, DeclaredPrecision, DeclaredDate, UtcInstant,
  CalendarDate, EvidenceKind, FindingSource, PartCodes, FindingState, ItemFindingState, FindingEventKind, MitigationStatus, MitigationKind,
} from './record';
import type { DuePoint, ItemState, ItemType, RuleAnswer, RuleDecision, RuleKind } from '../lib/findings/itemState.mjs';

export type SaltedDigest = { d: string };
export type ManifestContent = { semver: string; contentHash: string };
export type ManifestDecider = { userId: string | null; outsideRole: OutsideRole | null };
export interface ManifestEvidence {
  id: string; kind: EvidenceKind; sha256: string | null;
  fileName: SaltedDigest | null; url: SaltedDigest | null; label: SaltedDigest | null;
  /** Format 3: when it was added to the platform. A document lists the records in this order. */
  at?: UtcInstant;
}
export type ManifestDecision =
  | { question: string; none: true; withdrawal: string | null }
  | { question: string; derived: 'not_applicable_gate'; from: string; content: ManifestContent }
  | {
      question: string; id: string; number: number; content: ManifestContent;
      status: StoredDecisionStatus | null; scopeAnswer: ScopeAnswer | null; optionsInPlace: string[];
      decidedBy: ManifestDecider; declaredDate: DeclaredDate; declaredPrecision: DeclaredPrecision;
      reasonCode: string | null; enteredBy: string; enteredByRole: OrgRole; receivedAt: UtcInstant;
      reason: SaltedDigest | null; evidence: ManifestEvidence[];
    };
export interface ManifestFindingEvent { id: string; kind: FindingEventKind; findingSeq: number; by: string; reason: SaltedDigest | null }
export interface ManifestMitigation {
  versionId: string; mitigationId: string; number: number; findingSeq: number;
  kind: MitigationKind; status: MitigationStatus; owner: string; dueDate: CalendarDate;
  followsControl: string | null; what: SaltedDigest | null; changeNote: SaltedDigest | null;
  closureNote: SaltedDigest | null; cancelReason: SaltedDigest | null;
  enteredBy: string; enteredByRole: OrgRole; evidence: ManifestEvidence[];
}
export interface ManifestAcceptedRisk {
  id: string; findingSeq: number; acceptedBy: ManifestDecider; accepterRole: OrgRole | null;
  enteredBy: string; enteredByRole: OrgRole; reason: SaltedDigest | null;
  lookAgainNote: SaltedDigest | null; lookAgainDate: CalendarDate | null;
}
export interface ManifestFinding {
  id: string; source: FindingSource; question: string | null; decisionVersion: string | null;
  riskArea: string | null; title: SaltedDigest | null; description: SaltedDigest | null;
  state: FindingState; events: ManifestFindingEvent[]; mitigations: ManifestMitigation[];
  acceptedRisk: ManifestAcceptedRisk | null;
}
export interface SealManifestV1 {
  format: 'makrai.seal/1';
  seal: {
    id: string; number: number; stageReviewId: string; stage: Stage; preparedFor: SaltedDigest | null;
    sealedBy: string; sealedByRole: OrgRole; sealedAt: UtcInstant;
  };
  project: string;
  organisation: string;
  content: ManifestContent;
  decisions: ManifestDecision[];
  findings: ManifestFinding[];
}
/**
 * One line of an area finding: `decisionVersionId` is the version that raised it, with its
 * number and the content it was saved under; `current` is the question's current version at sealing, `gate` its gate's (a conditional question); `status` the line's
 * status at sealing, derived from those by the one rule. No free text.
 */
export interface ManifestLine {
  id: string; areaFindingId: string; questionId: string; decisionVersionId: string; raisingNumber: number; raisingContent: ManifestContent;
  current: { id: string; status: StoredDecisionStatus | null; baseNumber: number | null };
  gate: { id: string; scopeAnswer: ScopeAnswer | null } | null;
  status: 'short' | 'in_place' | 'withdrawn';
}
/** `makrai.seal/2`: `/1`'s manifest plus the stage's lines; each line's raising version is among the named decision versions. */
export type SealManifestV2 = Omit<SealManifestV1, 'format'> & { format: 'makrai.seal/2'; lines: ManifestLine[] };
/** The parts of an answer in a seal: its codes, and all its texts as one digest (null when none was filled). */
export type ManifestParts = { codes: PartCodes; texts: SaltedDigest | null };
/** `/3`: each answer's own entry has `parts`, null for an answer that has none, and `code`, `waived` for a "No" that a body waived. */
export type ManifestDecisionV3 = Exclude<ManifestDecision, { id: string }> | (Extract<ManifestDecision, { id: string }> & { parts: ManifestParts | null; code: 'waived' | null });
export type ManifestAnswerRef = { id: string; number: number };
/** An open item: one question in one type, from the answer that raised it, with its state when the stage was sealed. */
export interface ManifestItem {
  id: string; finding: string; question: string; type: ItemType; kind: RuleKind; ruleBehind: 'exception' | 'no_exception' | null; due: DuePoint | null; number: number;
  answer: ManifestAnswerRef; at: UtcInstant; gate: { id: string; scopeAnswer: ScopeAnswer | null } | null;
  state: { state: ItemState['state']; by: ItemState['by'] | null; after: ItemState['after'] | null; beside: ItemState['beside'] | null };
}
/**
 * An answer that a state rests on: every version of a question with an item, from the one that raised its first, and of one recorded as
 * impossible to find out, from the one that the person saw.
 */
export interface ManifestAnswer {
  id: string; question: string; number: number; at: UtcInstant; status: RuleAnswer['status']; code: 'waived' | null; result: string | null;
  /** What it chose and said, of an earlier answer as of the current one: documents print both. */
  parts: ManifestParts | null;
  /** Of the question in the version that the answer was given under: from the content, which the check does not read. */
  kind: RuleKind;
  /** The version whose words the answer was given in. */
  content: ManifestContent;
}
/** A decision about an item, about a whole older finding, or about a question; and a row that ended one. */
export interface ManifestItemDecision {
  id: string; item: string | null; finding: string | null; question: string | null; number: number; findingSeq: number | null; kind: RuleDecision['kind']; code: string | null; ends: string | null;
  answer: ManifestAnswerRef | null; stageFact: number; bearer: RuleDecision['bearer']; covers: RuleDecision['covers']; goOn: 'gap_stated' | 'replace' | 'retire' | null;
  decidedBy: ManifestDecider; deciderRole: OrgRole | null; decidedOn: CalendarDate | null; lastDay: CalendarDate | null; endsAt: UtcInstant | null; lookAgainOn: CalendarDate | null;
  texts: SaltedDigest | null; evidence: ManifestEvidence[]; enteredBy: string; enteredByRole: OrgRole; at: UtcInstant;
}
/** What the project's form said, and since when: every development stage, statement on use and archiving, and the latest of the other two. */
export interface ManifestFact { id: string; fact: 'development_stage' | 'data_collection_started' | 'uses_personal_data' | 'use_of_system' | 'archived'; number: number; value: string | null; by: string | null; at: UtcInstant }
/** A second person's word that a version of an action was done; it may be an earlier version than the one the seal shows. */
export interface ManifestConfirmation { id: string; version: { id: string; number: number }; by: string; byRole: OrgRole; at: UtcInstant; evidence: ManifestEvidence[] }
export type ManifestFindingV3 = Omit<ManifestFinding, 'state' | 'events' | 'mitigations' | 'acceptedRisk'> & {
  state: FindingState | ItemFindingState; type: ItemType | null;
  /** When it was raised. */
  at: UtcInstant; acceptedRisk: (ManifestAcceptedRisk & { at: UtcInstant }) | null;
  /** Of a finding of a single question from before findings had types: the number of the answer that raised it. */
  raisingNumber: number | null;
  /** The questions that stand on a newer finding now, and since when. */
  moved: Array<{ question: string; finding: string; at: UtcInstant }>;
  reportedBy: SaltedDigest | null; reportedHow: SaltedDigest | null; reportedOn: CalendarDate | null;
  events: Array<ManifestFindingEvent & { at: UtcInstant }>;
  /** `closureDecision`: the answer whose change closed the action, where no person did. */
  mitigations: Array<ManifestMitigation & { at: UtcInstant; closureDecision: string | null; heldBy: SaltedDigest | null; askedOn: CalendarDate | null; confirmations: ManifestConfirmation[] }>;
};
export type ManifestLineV3 = Omit<ManifestLine, 'status'> & { status: ManifestLine['status'] | 'moved' };
export type SealManifestV3 = Omit<SealManifestV2, 'format' | 'seal' | 'decisions' | 'findings' | 'lines'> & {
  /** `reviewNumber`: of the stage review among those of its stage, as its name says it. */
  format: 'makrai.seal/3'; seal: SealManifestV1['seal'] & { reviewNumber: number }; decisions: ManifestDecisionV3[]; findings: ManifestFindingV3[]; lines: ManifestLineV3[];
  items: ManifestItem[]; answers: ManifestAnswer[]; itemDecisions: ManifestItemDecision[]; facts: ManifestFact[];
};
/** Any format a stored seal may hold: `/1` (every seal before the findings release), `/2`, or `/3`. */
export type SealManifest = SealManifestV1 | SealManifestV2 | SealManifestV3;
export type SealCheckResult =
  | { kind: 'valid'; erasedFields: number; erasedFiles: number; erasedOn: CalendarDate | null; clockWarnings: string[] }
  | { kind: 'mismatch'; firstDifference: string }
  | { kind: 'fingerprint_mismatch' };
export interface SealRef { sealId: string; sealNumber: number; reviewId: string; reviewName: string }
