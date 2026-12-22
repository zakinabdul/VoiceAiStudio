'use client';
import { useActionState } from 'react';
import { claimOwner } from '@/app/actions';
export default function OnboardingForm() {
  const [message, action, busy] = useActionState(claimOwner, '');
  return (
    <form className="onboarding-form" action={action}>
      <label>
        Owner invitation code
        <input
          required
          name="code"
          autoComplete="off"
          placeholder="Paste the code from your operator"
        />
      </label>
      {message && (
        <p className="auth-message error" role="alert">
          {message}
        </p>
      )}
      <button className="auth-submit" disabled={busy}>
        {busy ? 'Checking invitation…' : 'Join as owner'}
      </button>
    </form>
  );
}
