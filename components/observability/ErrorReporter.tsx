'use client';

import { useEffect } from 'react';
import { reportClientError } from '@/lib/client/reportClientError';

/**
 * Listens on `target` for the two errors no React boundary sees (a throw in an event handler or a timer, and a
 * promise rejected with nobody to catch it) and reports each through `reportClientError`. Returns the function
 * that stops listening. `error` events from a script on another origin arrive with `error: null`, and a
 * rejection's reason can be any value; the reporter names both `Unknown`.
 */
export function listenForBrowserErrors(target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>): () => void {
  const onError = (event: Event) => reportClientError({ kind: 'error', error: (event as ErrorEvent).error });
  const onRejection = (event: Event) => reportClientError({ kind: 'unhandledrejection', error: (event as PromiseRejectionEvent).reason });
  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onRejection);
  return () => {
    target.removeEventListener('error', onError);
    target.removeEventListener('unhandledrejection', onRejection);
  };
}

/**
 * Mounted once, by the root layout (D-430). Draws nothing: it only reports browser errors to POST /api/client-error
 * for the host's error watch. The listeners are added after hydration and removed on unmount, so a development
 * remount does not leave two sets behind.
 */
export default function ErrorReporter() {
  useEffect(() => listenForBrowserErrors(window), []);
  return null;
}

/**
 * Reports an error a React error boundary caught (`app/error.tsx`, and `app/global-error.tsx` through it): neither
 * window listener sees those. Draws nothing. The effect runs again only for a different error, and the reporter's
 * once-per-error key stops a repeat from sending twice.
 */
export function BoundaryErrorReport({ error, digest }: { error: unknown; digest?: string }) {
  useEffect(() => {
    reportClientError({ kind: 'boundary', error, digest });
  }, [error, digest]);
  return null;
}
