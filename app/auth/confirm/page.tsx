'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export default function ConfirmSignup() {
  const started = useRef(false);
  const [failed, setFailed] = useState(false);
  const router = useRouter();
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // Keep the one-time token out of server logs and browser history.
    const token = new URLSearchParams(location.hash.slice(1)).get('token_hash');
    history.replaceState(history.state, '', location.pathname);
    async function confirm() {
      if (!token) throw Error();
      const { data, error } = await createClient().auth.verifyOtp({
        token_hash: token,
        type: 'email',
      });
      if (error || !data.session) throw Error();
      router.replace('/onboarding');
      router.refresh();
    }
    void confirm().catch(() => setFailed(true));
  }, [router]);

  return (
    <main className="onboarding-shell">
      <section className="onboarding-card" role="status">
        <h1>{failed ? 'We couldn’t confirm your email' : 'Signing you in to Callwell…'}</h1>
        {failed && <p>This link may have expired or already been used.
          Open the latest email or <Link href="/login">sign in</Link> if you already confirmed.</p>}
      </section>
    </main>
  );
}
