import type { DateParts } from '@/lib/decision/rules';
import type { ExceptionCovers } from '@/types/api';
import type { CalendarDate, UtcInstant } from '@/types/record';

/**
 * What the question page knows about the list of findings, under content whose findings have types (FR-DEC-01, FR-FND-05). The server works
 * it out with the rules that the save uses (lib/data/questionItems.ts), so the page states nothing on its own. Types and one key, without the
 * server, so that the form imports them.
 */

/** The boxes of an exception as they are typed. */
export interface ExceptionDraft {
  body: string; coverage: string; covers: '' | ExceptionCovers; reference: string; decidedOn: DateParts; lastDay: DateParts; noLastDay: boolean;
  /** The letter: one of the records that the answer itself holds. */
  evidenceId: string | null;
}

/** The decision that the form asks about: a problem that was accepted, or an exception. */
export interface StandingDecision {
  id: string; kind: 'accepted' | 'exception'; lastDay: CalendarDate | null; by: string; at: UtcInstant;
  /** What the person has to compare with: why the problem was accepted, or what the exception covers. Null where the text was erased. */
  text: string | null;
}

export interface QuestionItems {
  /** What a save would do, by answer (`answerKey`); under "" what stands while no answer is chosen. An answer without an entry says nothing. */
  says: Readonly<Record<string, string>>;
  /** The answers that have to say something about `standing`. */
  asks: Readonly<Record<string, 'worse' | 'covers'>>;
  standing?: StandingDecision;
  /** What the boxes open with on an answer that a body waived. */
  exception?: ExceptionDraft;
  /** This person may not say that the question does not apply: only an owner or admin may. */
  notForYou?: true;
  /** This person may record that the question cannot be found out. `inUse`: people rely on the system, so the form asks what happens. */
  limit?: { inUse: boolean };
}

/** An answer by its status, a waiver by its own word, and with the result of a check where one is chosen. */
export const answerKey = (status: string, result?: string | null): string => (result == null || result === '' ? status : `${status}:${result}`);
