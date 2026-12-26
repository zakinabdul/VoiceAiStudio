import 'server-only';

import { workspaceSession } from './session';

export async function getCustomerDetail(id: string) {
  const session = await workspaceSession();
  if (!session) return null;
  const { supabase, membership, revision } = session;
  const { data: customer, error } = await supabase
    .from('customers')
    .select(
      'id, name, phone, email, location, notes, tags, status, first_interaction_at, last_interaction_at, total_calls',
    )
    .eq('id', id)
    .eq('business_id', membership.business_id)
    .maybeSingle();
  if (error || !customer) return null;
  const [calls, leads, followUps] = await Promise.all([
    supabase
      .from('calls')
      .select(
        'id, start_time, duration_seconds, language, status, category, outcome, summary',
      )
      .eq('business_id', membership.business_id)
      .eq('customer_id', id)
      .order('start_time', { ascending: false })
      .limit(20),
    supabase
      .from('leads')
      .select('id, category, summary, status, created_at')
      .eq('business_id', membership.business_id)
      .eq('customer_id', id)
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('follow_up_tasks')
      .select('id, title, due_date, status, priority,description,completed_at')
      .eq('business_id', membership.business_id)
      .eq('customer_id', id)
      .order('due_date', { ascending: false })
      .limit(10),
  ]);
  if (calls.error || leads.error || followUps.error)
    throw Error('Could not load related activity');
  return {
    business: membership.business_id,
    revision,
    customer,
    calls: calls.data ?? [],
    leads: leads.data ?? [],
    followUps: followUps.data ?? [],
  };
}
