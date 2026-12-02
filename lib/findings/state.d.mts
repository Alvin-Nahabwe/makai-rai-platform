import type { FindingSource, FindingEventKind, MitigationStatus, FindingState } from '../../types/record';

export function deriveFindingState(i: {
  source: FindingSource;
  events: ReadonlyArray<{ kind: FindingEventKind; findingSeq: number }>;
  currentMitigations: ReadonlyArray<{ status: MitigationStatus; findingSeq: number }>;
  acceptedRisks: ReadonlyArray<{ findingSeq: number }>;
}): FindingState;

/** A line's status: the one rule for screens, the seal builder and the seal check (ruling T6-R1). Null for impossible inputs. */
export function deriveLineStatus(i: {
  raisingNumber: number; currentStatus: string | null; currentBaseNumber: number | null; gateNo: boolean;
}): 'short' | 'in_place' | 'withdrawn' | null;
