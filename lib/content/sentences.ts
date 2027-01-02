/** The number of sentence ends in a text: runs of `.`, `!` or `?` followed by white space or the end. */
export function sentenceCount(text: string): number {
  return (text.match(/[.!?]+(?=\s|$)/g) ?? []).length;
}
