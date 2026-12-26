/**
 * NFR-PERF-02 for the question page (S-12): the font files that only some names and answers need are not part of its
 * limit. The font is four files (app/layout.tsx). Every page loads the first, which covers plain English letters. A
 * browser fetches one of the others when the page shows a character of its range, such as é, ± or ŋ in a project's name
 * or an answer, and then keeps it. The measurement reports their bytes beside the figure.
 *
 * The files are named one by one, so a font added later counts toward the limit until someone decides otherwise.
 */
const LETTER_FILES = ['overpass_latin_rest', 'overpass_latin_ext_common', 'overpass_latin_ext_rest'];

/** Whether a path is one of those files as the build names it: the source file's name, then a dot or a dash and a hash. */
export function isLetterFile(path: string): boolean {
  const file = path.split('/').pop()!;
  return file.endsWith('.woff2') && LETTER_FILES.some((name) => file.startsWith(`${name}.`) || file.startsWith(`${name}-`));
}

/** The bytes of those files in one visit, headers included, from the bytes by path (`Measured.parts`). */
export function letterFileBytes(parts: Record<string, number>): number {
  return Object.entries(parts).reduce((sum, [path, bytes]) => sum + (isLetterFile(path) ? bytes : 0), 0);
}
