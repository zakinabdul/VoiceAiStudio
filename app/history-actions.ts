'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { HistoryError, readHistory, testCall } from '@/lib/sarvam/history';

export async function agentHistory(id: string, operation: 'check' | 'sync') {
  if (typeof id !== 'string' || !['check', 'sync'].includes(operation))
    return { error: 'Invalid history request.' };
  const db = await createClient();
  if (!db) return { error: 'Connect your workspace first.' };
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return { error: 'Sign in again.' };
  const { data: agent } = await db
    .from('agents')
    .select('business_id,id,provider_agent_id')
    .eq('id', id)
    .eq('provider', 'sarvam')
    .eq('status', 'active')
    .maybeSingle();
  if (!agent) return { error: 'Select an active Sarvam agent.' };
  const { data: member } = await db
    .from('business_members')
    .select('role')
    .eq('user_id', user.id)
    .eq('business_id', agent.business_id)
    .maybeSingle();
  if (!member || !['admin', 'owner'].includes(member.role))
    return { error: 'Only owners and admins can access history.' };
  try {
    const { items, total } = await readHistory(agent, operation === 'sync');
    if (operation === 'check')
      return {
        message:
          'API connected. Sarvam reports ' +
          total +
          ' interactions in the last 30 days.',
      };
    const rows = items
      .map((row) => testCall(row, agent))
      .filter((row) => row !== null);
    if (!rows.length)
      return {
        message: 'API connected. No calls marked as tests in the last 30 days.',
      };
    const admin = createAdminClient();
    if (!admin) return { error: 'Call storage unavailable.' };
    const { data, error } = await admin
      .from('calls')
      .upsert(rows, {
        onConflict: 'business_id,provider,provider_call_id',
        ignoreDuplicates: true,
      })
      .select('id');
    if (error || !data)
      return {
        error:
          'Could not save test calls. Check workspace permissions and retry.',
      };
    revalidatePath('/calls');
    revalidatePath('/agents');
    return {
      message:
        'API connected. ' +
        data.length +
        ' new test calls saved, ' +
        (rows.length - data.length) +
        ' already present.',
    };
  } catch (error) {
    return {
      error:
        error instanceof HistoryError
          ? error.message
          : 'Could not complete the Sarvam request. Retry in a moment.',
    };
  }
}
