'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import {
  requestPasswordReset,
  signIn,
  signUp,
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
        ? 'One workspace for every customer conversation.'
        : mode === 'forgot'
          ? 'We’ll email you a secure link to reset your password.'
          : 'Use at least 8 characters for your new password.';
  return (
    <div className="auth-form-wrap">
      <h1>{heading}</h1>
      <p className="auth-intro">{intro}</p>
      <form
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
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              placeholder={
                isLogin ? 'Enter your password' : 'At least 8 characters'
              }
              minLength={isLogin ? undefined : 8}
              required
            />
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
            New to Callwell? <Link href="/signup">Create an account</Link>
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
