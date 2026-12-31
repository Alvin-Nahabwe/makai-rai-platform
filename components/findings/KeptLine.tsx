'use client';

import { createContext, useContext, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { StatusLine } from '@/components/findings/FindingActions';

/** `saved`: a save was made here; it takes a kept line away and gives the save its number. `leave`: the place of that save leaves the page. */
type Keeper = { saved: () => number; leave: (save: number, line: ReactNode) => void };
const Keep = createContext<Keeper>({ saved: () => 0, leave: () => {} });
export const useKeptLine = (): Keeper => useContext(Keep);

/**
 * Around the mitigations of a finding's page, under their heading: the line of a save that took its form's button off the page, as Done
 * does when it closes the finding, and Cancelled. Without it the person sees the line for a moment only, and with it goes the word that
 * files were left out. When several places leave together, as they do when the finding closes, the line of the last save stands.
 */
export function KeptLine({ children }: { children: ReactNode }): ReactElement {
  const [line, setLine] = useState<ReactNode>('');
  const last = useRef(0);
  const keeper = useMemo<Keeper>(() => ({
    saved: () => { last.current += 1; setLine(''); return last.current; },
    leave: (save, said) => { if (save === last.current) setLine(said); },
  }), []);
  return <Keep.Provider value={keeper}><StatusLine>{line}</StatusLine>{children}</Keep.Provider>;
}
