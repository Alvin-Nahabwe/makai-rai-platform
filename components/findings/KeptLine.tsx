'use client';

import { createContext, useContext, useState, type ReactElement, type ReactNode } from 'react';
import { StatusLine } from '@/components/findings/FindingActions';

const Keep = createContext<(line: ReactNode) => void>(() => {});
/** Gives the page the line of a save whose own place is about to leave it; '' takes the last one away. */
export const useKeptLine = (): ((line: ReactNode) => void) => useContext(Keep);

/**
 * Around the mitigations of a finding's page, under their heading: the line of a save that took its form's button off the page, as Done
 * does when it closes the finding, and Cancelled. Without it the person sees the line for a moment only, and with it goes the word that
 * files were left out.
 */
export function KeptLine({ children }: { children: ReactNode }): ReactElement {
  const [line, setLine] = useState<ReactNode>('');
  return <Keep.Provider value={setLine}><StatusLine>{line}</StatusLine>{children}</Keep.Provider>;
}
