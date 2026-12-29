/** The number of characters as a person counts them for a limit: code points, so an emoji of two UTF-16 units is one. */
export const codePoints = (s: string): number => [...s].length;
