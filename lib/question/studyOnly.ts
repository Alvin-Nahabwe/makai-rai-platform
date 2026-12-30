import type { DevelopmentStage } from '@prisma/client';
import type { ReasonCode } from '@/types/record';

/** The reason "The system will not be used beyond the research study". */
const STUDY_ONLY: ReasonCode = 'na_no_deployment';

/**
 * Whether the reason of an answer stands beside a project whose form says that the system is in use. A study can run the system in two
 * clinics, so both can be true: the reader is told, and nothing follows from it. A system that is retired is in use no more.
 */
export const studyOnlyInUse = (a: { status: string | null; reasonCode: string | null }, stage: DevelopmentStage | string | null): boolean =>
  a.status === 'not_applicable' && a.reasonCode === STUDY_ONLY && stage === 'deployed';
