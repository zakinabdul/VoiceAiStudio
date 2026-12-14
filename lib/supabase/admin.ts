import { createClient } from '@supabase/supabase-js';
import { getSupabasePublicEnv, isSupabaseAdminConfigured } from './config';

/**
 * Server-only administrative Supabase client (bypasses RLS).
 * Use strictly inside verified API routes / webhook processors.
 */
export function createAdminClient() {
  if (!isSupabaseAdminConfigured()) {
    return null;
  }

  const { url } = getSupabasePublicEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
