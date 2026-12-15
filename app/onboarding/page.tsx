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
        <h1>Let’s set up your business</h1>
        <p>
          Start with your business name. You can add the rest of your details
          later.
        </p>
        <OnboardingForm />
      </div>
      <div className="onboarding-footer">
        Your customer records stay private to your business.
      </div>
    </div>
  );
}
