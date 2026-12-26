'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export default function ActivitySync({ business, revision }: { business: string; revision: number }) {
  const router = useRouter();
  useEffect(() => {
    const db = createClient();
    const controller = new AbortController();
    let checking = false;
    async function check() {
      if (checking || document.hidden || !navigator.onLine) return;
      if (document.querySelector('dialog[open],input:focus,textarea:focus,select:focus,[contenteditable="true"]:focus')) return;
      checking = true;
      try {
        const { data, error } = await db.from('workspace_activity')
          .select('revision').eq('business_id', business).abortSignal(controller.signal).maybeSingle();
        if (!controller.signal.aborted && !document.hidden && !error && (data?.revision ?? 0) !== revision) {
          router.refresh();
        }
      } finally {
        checking = false;
      }
    }
    void check();
    const timer = window.setInterval(check, 10_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
    };
  }, [business, revision, router]);
  return null;
}
