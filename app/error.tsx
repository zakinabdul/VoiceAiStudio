'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="onboarding-shell">
      <div className="onboarding-card" role="alert">
        <h1>Couldn’t load this page</h1>
        <p>Check your connection and workspace access, then try again.</p>
        <button className="primary-button" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}
