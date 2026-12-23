import { countCalls, unanswered } from './call-count';
import 'server-only';
import type { createClient } from '@/lib/supabase/server';
import { workWindow } from '@/lib/crm/work';
export async function dailyBrief(
  db: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  business: string,
) {
  const bounds = workWindow(Date.now());
  const [calls, missed, { data, error }] = await Promise.all([
    countCalls(db, business, bounds.start, bounds.now),
    countCalls(db, business, bounds.start, bounds.now, unanswered),
    db
      .from('businesses')
      .select(
        'contacts:customers(count),leads(count),appointments:leads(count),completed:follow_up_tasks(count)',
      )
      .eq('id', business)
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
      .single(),
  ]);
  if (error) throw Error('Daily counts unavailable');
  return {
    Calls: calls,
    Unanswered: missed,
    'New customers': data.contacts[0]?.count ?? 0,
    'New leads': data.leads[0]?.count ?? 0,
    'Appointment leads': data.appointments[0]?.count ?? 0,
    'Tasks completed': data.completed[0]?.count ?? 0,
  };
}
export type Brief = Awaited<ReturnType<typeof dailyBrief>>;
