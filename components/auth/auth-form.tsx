'use client';

import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';
import {
  requestPasswordReset,
  signIn,
  signUp,
  signupStatus,
  updatePassword,
} from '@/app/actions';

export default function AuthForm({
  mode,
}: {
  mode: 'login' | 'signup' | 'forgot' | 'reset';
}) {
  const [result, setResult] = useState('');
  const [isError, setIsError] = useState(false);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const [receipt, setReceipt] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  useEffect(() => {
    if (!receipt) return;
    let cancelled = false;
    const deadline = Date.now() + 600000;
    let timer: ReturnType<typeof setTimeout>;
    function finish(message: string) {
      formRef.current?.reset();
      setReceipt('');
      setResult(message);
    }
    async function check() {
      if (cancelled) return;
      if (Date.now() >= deadline)
        return finish('The automatic sign-in window closed. Confirm your email, then sign in.');
      const state = await signupStatus(receipt).catch(() => 'waiting');
      if (cancelled) return;
      if (state === 'expired')
        return finish('Confirm your email, then sign in.');
      if (state === 'confirmed' && formRef.current) {
        // Authenticate independently with the still-open form, never a shared session token.
        const credentials = new FormData(formRef.current);
        setResult('Email confirmed. Signing you in…');
        startTransition(async () => {
          const response = await signIn(credentials);
          if (!cancelled && response?.error) finish('Email confirmed. Please sign in to continue.');
        });
        return;
      }
      timer = setTimeout(check, 6000);
    }
    timer = setTimeout(check, 4000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [receipt]);
  const isLogin = mode === 'login';
  const heading =
    mode === 'login'
      ? 'Sign in to Callwell'
      : mode === 'signup'
        ? 'Create your account'
        : mode === 'forgot'
          ? 'Reset your password'
          : 'Choose a new password';
  const intro =
    mode === 'login'
      ? 'Pick up where your team left off.'
      : mode === 'signup'
        ? 'Use the email invited by Callwell or your manager.'
        : mode === 'forgot'
          ? 'We’ll email you a secure link to reset your password.'
          : 'Use at least 8 characters for your new password.';
  return (
    <div className="auth-form-wrap">
      <h1>{heading}</h1>
      <p className="auth-intro">{intro}</p>
      {receipt && (
        <section role="status">
          <p className="auth-message success">{result}</p>
          <p>Keep this tab open for up to 10 minutes. Open the email on either device to sign in on both. Only do this on a device you trust.</p>
          <button type="button" className="auth-submit" disabled={pending}
            onClick={() => {
              formRef.current?.reset();
              setReceipt('');
              setResult('Automatic sign-in stopped. Your confirmation email still works.');
            }}>Stop waiting</button>
        </section>
      )}
      <form
        ref={formRef}
        style={receipt ? { display: 'none' } : undefined}
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setResult('');
          startTransition(async () => {
            const response =
              mode === 'login'
                ? await signIn(form)
                : mode === 'signup'
                  ? await signUp(form)
                  : mode === 'forgot'
                    ? await requestPasswordReset(form)
                    : await updatePassword(form);
            if (response && 'error' in response && response.error) {
              setIsError(true);
              setResult(response.error);
            } else if (response && 'success' in response) {
              setIsError(false);
              setResult(response.success);
              if ('receipt' in response && typeof response.receipt === 'string')
                setReceipt(response.receipt);
            }
          });
        }}
      >
        {mode === 'signup' && (
          <label>
            Full name
            <input
              name="full_name"
              autoComplete="name"
              placeholder="Your name"
              required
            />
          </label>
        )}
        {mode !== 'reset' && (
          <label>
            Email address
            <input
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@business.com"
              required
            />
          </label>
        )}
        {mode !== 'forgot' && mode !== 'reset' && (
          <label className="auth-password-label">
            Password
            <span className="auth-password-control">
              <input
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                placeholder={
                  isLogin ? 'Enter your password' : 'At least 8 characters'
                }
                minLength={isLogin ? undefined : 8}
                required
              />
              <button type="button" className="auth-password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((shown) => !shown)}>
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
        )}
        {mode === 'signup' && (
          <label className="auth-password-label">
            Confirm password
            <span className="auth-password-control">
              <input
                name="confirm_password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Enter your password again"
                minLength={8}
                required
              />
              <button type="button" className="auth-password-toggle" aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'} aria-pressed={showConfirmPassword} onClick={() => setShowConfirmPassword((shown) => !shown)}>
                {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
        )}
        {mode === 'reset' && (
          <label>
            New password
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              minLength={8}
              required
            />
          </label>
        )}
        {isLogin && (
          <div className="auth-options">
            <Link href="/forgot-password">Forgot password?</Link>
          </div>
        )}
        {result && (
          <p
            className={`auth-message ${isError ? 'error' : 'success'}`}
            role="status"
          >
            {result}
          </p>
        )}
        <button className="auth-submit" disabled={pending}>
          {pending
            ? 'Please wait…'
            : mode === 'login'
              ? 'Sign in'
              : mode === 'signup'
                ? 'Create account'
                : mode === 'forgot'
                  ? 'Send reset link'
                  : 'Save new password'}
        </button>
      </form>
      <div className="auth-switch">
        {mode === 'login' ? (
          <>
            Invited to Callwell? <Link href="/signup">Create an account</Link>
          </>
        ) : mode === 'signup' ? (
          <>
            Already have an account? <Link href="/login">Sign in</Link>
          </>
        ) : (
          <Link href="/login">Back to sign in</Link>
        )}
      </div>
    </div>
  );
}
