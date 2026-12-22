import type { createClient } from '@/lib/supabase/server';
import { openLeads, openTasks, workWindow } from '@/lib/crm/work';

const queues = [
  'mine',
  'leads',
  'overdue',
  'soon',
  'today',
  'unassigned',
  'newLeads',
] as const;
type Queue = (typeof queues)[number];
export type Inbox = { counts: Record<Queue, number | null>; updated: string };

export async function getInbox(
  db: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  business: string,
  user: string,
): Promise<Inbox> {
  const bounds = workWindow(Date.now());
  // Embedded counts run under the current session's RLS in a single PostgREST request.
  const { data, error } = await db
    .from('businesses')
    .select(
      'mine:follow_up_tasks(count),leads:leads(count),overdue:follow_up_tasks(count),soon:follow_up_tasks(count),today:follow_up_tasks(count),unassigned:follow_up_tasks(count),newLeads:leads(count)',
    )
    .eq('id', business)
    .in('mine.status', openTasks)
    .eq('mine.assigned_to', user)
    .in('leads.status', openLeads)
    .eq('leads.assigned_to', user)
    .in('overdue.status', openTasks)
    .lt('overdue.due_date', bounds.now)
    .in('soon.status', openTasks)
    .gte('soon.due_date', bounds.now)
    .lte('soon.due_date', bounds.soon)
    .in('today.status', openTasks)
    .gte('today.due_date', bounds.start)
    .lt('today.due_date', bounds.end)
    .in('unassigned.status', openTasks)
    .is('unassigned.assigned_to', null)
    .in('newLeads.status', openLeads)
    .is('newLeads.assigned_to', null)
    .maybeSingle();
  return {
    counts: Object.fromEntries(
      queues.map((key) => [
        key,
        error ? null : (data?.[key]?.[0]?.count ?? null),
      ]),
    ) as Inbox['counts'],
    updated: bounds.now,
  };
}
