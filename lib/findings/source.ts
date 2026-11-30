import type { FindingSource } from '@/types/record';

/**
 * A finding's `source` at the record boundary (findings release design §6.9; Task 5 review ts L1): the three kinds
 * `findings_source_check` allows. Pure, with no server import, so the data layer and client-safe label modules share it.
 */

/** A finding `source` no reader knows (design §6.9: no reader takes a default branch). */
export class UnknownFindingSourceError extends Error {
  constructor(source: unknown, where: string) {
    super(`${where}: unknown finding source ${JSON.stringify(source)}`);
    this.name = 'UnknownFindingSourceError';
  }
}

/** The default branch of every exhaustive `switch` on a finding's `source`: never reached while the type holds, a named error if a row breaks it. */
export function unknownFindingSource(source: never, where: string): never {
  throw new UnknownFindingSourceError(source, where);
}

/** A stored `source` read as a `FindingSource`, or `UnknownFindingSourceError`: used where a row becomes a view, instead of a cast. */
export function parseFindingSource(source: string): FindingSource {
  if (source === 'shortfall' || source === 'team' || source === 'area') return source;
  throw new UnknownFindingSourceError(source, 'parseFindingSource');
}
