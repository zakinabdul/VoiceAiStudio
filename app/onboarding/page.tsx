import SignOutButton from '@/components/auth/sign-out-button';
import { operatorAllowed } from '@/lib/pilot/setup';
import { redirect } from 'next/navigation';
import { io } from 'next/cache';
import { Suspense } from 'react';
import { Brand } from '@/components/brand';
import OnboardingForm from '@/components/auth/onboarding-form';
import { createClient } from '@/lib/supabase/server';

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={<div className="route-loading">Preparing your workspace…</div>}
    >
      <OnboardingContent />
    </Suspense>
  );
}

async function OnboardingContent() {
  await io();
  const supabase = await createClient();
  if (!supabase) redirect('/login');
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  if (operatorAllowed(user.id)) redirect('/operator');
  const { data: membership } = await supabase
    .from('business_members')
    .select('id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (membership) redirect('/');
  return (
    <div className="onboarding-shell">
      <div className="onboarding-brand">
        <Brand />
      </div>
      <div className="onboarding-card">
        <div className="onboarding-step">YOUR WORKSPACE</div>
        <h1>Join your workspace</h1>
        <p>
          Signed in as {user.email}. Owners can enter the private code from
          Callwell. Staff should use the email their manager invited and confirm
          it before signing in.
        </p>
        <OnboardingForm />
        <SignOutButton />
      </div>
      <div className="onboarding-footer">
        Your customer records stay private to your business.
      </div>
    </div>
  );
}
