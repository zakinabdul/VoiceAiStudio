import 'server-only';
import type { createClient } from '@/lib/supabase/server';
import { workWindow } from '@/lib/crm/work';
export async function dailyBrief(
  db: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  business: string,
) {
  const bounds = workWindow(Date.now());
  const { data, error } = await db
    .from('businesses')
    .select(
      'calls(count),missed:calls(count),contacts:customers(count),leads(count),appointments:leads(count),completed:follow_up_tasks(count)',
    )
    .eq('id', business)
    .gte('calls.start_time', bounds.start)
    .lte('calls.start_time', bounds.now)
    .neq('calls.provider', 'sarvam_test')
    .gte('missed.start_time', bounds.start)
    .lte('missed.start_time', bounds.now)
    .neq('missed.provider', 'sarvam_test')
    .in('missed.status', ['failed', 'missed', 'no_answer', 'busy'])
    .gte('contacts.created_at', bounds.start)
    .lte('contacts.created_at', bounds.now)
    .gte('leads.created_at', bounds.start)
    .lte('leads.created_at', bounds.now)
    .gte('appointments.created_at', bounds.start)
    .lte('appointments.created_at', bounds.now)
    .eq('appointments.category', 'appointment_request')
    .gte('completed.completed_at', bounds.start)
    .lte('completed.completed_at', bounds.now)
    .eq('completed.status', 'completed')
    .single();
  if (error) throw Error('Daily counts unavailable');
  return {
    Calls: data.calls[0]?.count ?? 0,
    Unanswered: data.missed[0]?.count ?? 0,
    'New customers': data.contacts[0]?.count ?? 0,
    'New leads': data.leads[0]?.count ?? 0,
    'Appointment leads': data.appointments[0]?.count ?? 0,
    'Tasks completed': data.completed[0]?.count ?? 0,
  };
}
export type Brief = Awaited<ReturnType<typeof dailyBrief>>;
