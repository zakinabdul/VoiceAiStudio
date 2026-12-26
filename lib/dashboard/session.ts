import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getInbox } from './inbox';

// Render-scoped only. Never persist identities or customer data between requests.
export const workspaceSession = cache(async () => {
  const supabase = await createClient();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: membership, error } = await supabase
    .from('business_members')
    .select('business_id,role,businesses(name,workspace_activity(revision))')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (error) throw Error('Workspace unavailable');
  if (!membership) redirect('/onboarding');
  const business = Array.isArray(membership.businesses) ? membership.businesses[0] : membership.businesses;
  const activity = business?.workspace_activity;
  const revision = (Array.isArray(activity) ? activity[0] : activity)?.revision ?? 0;
  return { user, membership, supabase, revision };
});
export const workspaceInbox = cache(async () => {
  const session = await workspaceSession();
  if (!session) return undefined;
  return getInbox(
    session.supabase,
    session.membership.business_id,
    session.user.id,
  );
});
