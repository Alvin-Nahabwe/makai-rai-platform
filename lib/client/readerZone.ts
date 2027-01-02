'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const deviceZone = (): string | null => Intl.DateTimeFormat().resolvedOptions().timeZone;
const serverZone = (): string | null => null;

/**
 * The reader's time zone, or null in the server render and the hydration pass, which have none. The page writes UTC then and says so, and
 * the reader's zone replaces it after hydration, so the two renders agree.
 */
export const useReaderZone = (): string | null => useSyncExternalStore(subscribe, deviceZone, serverZone);
