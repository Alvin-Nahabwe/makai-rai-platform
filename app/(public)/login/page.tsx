import { Suspense } from 'react';
import { AuthCard } from '@/components/auth/AuthCard';
import { GatePublicFrame } from '@/components/layout/GatePublicFrame';
import { AUTH_COPY } from '@/lib/auth/copy';
import { pageTitle } from '@/lib/ui/title';
import { LoginForm, LoginRoute } from './LoginClient';

export const metadata = { title: pageTitle(AUTH_COPY.titles.signIn) };

/**
 * S-01 Sign in (FR-ACC-05), in the public gate frame. The form is LoginClient.tsx's;
 * `useSearchParams` there needs the Suspense boundary, whose fallback already carries the heading. The logo is the frame
 * column's, not the card's.
 */
export default function LoginPage() {
  return (
    // The route is Sign in (too many sign-ins is a state of this page), then the question about unsaved text another
    // account left here, once the sign-in has worked: LoginRoute follows the form's step.
    <GatePublicFrame routeSlot={<LoginRoute />}>
      <Suspense fallback={<AuthCard title={AUTH_COPY.titles.signIn}><p>{AUTH_COPY.loading}</p></AuthCard>}>
        <LoginForm />
      </Suspense>
    </GatePublicFrame>
  );
}
