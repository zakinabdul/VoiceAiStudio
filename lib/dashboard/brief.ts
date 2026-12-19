import 'server-only';
import type { createClient } from '@/lib/supabase/server';
import { workWindow } from '@/lib/crm/work';
export async function dailyBrief(
  db: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  business: string,
) {
  const bounds = workWindow(Date.now());
  const recent = (table: string, column = 'created_at') =>
    db
      .from(table)
      .select('id', { count: 'exact', head: true })
      .eq('business_id', business)
      .gte(column, bounds.start)
      .lte(column, bounds.now);
  const [calls, missed, contacts, leads, appointments, completed] =
    await Promise.all([
      recent('calls', 'start_time').neq('provider', 'sarvam_test'),
      recent('calls', 'start_time')
        .neq('provider', 'sarvam_test')
        .in('status', ['failed', 'missed', 'no_answer', 'busy']),
      recent('customers'),
      recent('leads'),
      recent('leads').eq('category', 'appointment_request'),
      recent('follow_up_tasks', 'completed_at').eq('status', 'completed'),
    ]);
  return {
    Calls: calls.count,
    Unanswered: missed.count,
    'New customers': contacts.count,
    'New leads': leads.count,
    'Appointment leads': appointments.count,
    'Tasks completed': completed.count,
  };
}
export type Brief = Awaited<ReturnType<typeof dailyBrief>>;
