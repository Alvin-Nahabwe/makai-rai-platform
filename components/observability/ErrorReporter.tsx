'use client';

import { useEffect } from 'react';
import { reportBoundaryError, reportClientError } from '@/lib/client/reportClientError';

/**
 * Listens on `target` for the two errors no React boundary sees (a throw in an event handler or a timer, and a
 * promise rejected with nobody to catch it) and reports each through `reportClientError`. Returns the function
 * that stops listening. A window `error` event whose `error` is not an object (a script from another origin
 * arrives as "Script error." with `error: null`, Chrome's ResizeObserver notice has none, and a thrown string is
 * not an error) names nothing and is dropped: the check stays red for an hour after every report, so noise that
 * no one can act on must not count. A rejection's reason can be any value, and is reported, `Unknown` when it
 * has no name.
 */
export function listenForBrowserErrors(target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>): () => void {
  const onError = (event: Event) => {
    const error = (event as ErrorEvent).error;
    if (typeof error !== 'object' || error === null) return;
    reportClientError({ kind: 'error', error });
  };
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
 * window listener sees those. Draws nothing. An error with a digest is a server error that `onRequestError` already
 * logged, and is not reported again (`reportBoundaryError`). The effect runs again only for a different error.
 */
export function BoundaryErrorReport({ error }: { error: unknown }) {
  useEffect(() => {
    reportBoundaryError(error);
  }, [error]);
  return null;
}
