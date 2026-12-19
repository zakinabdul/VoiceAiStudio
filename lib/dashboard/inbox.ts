import 'server-only';
import type { createClient } from '@/lib/supabase/server';
import { openLeads, openTasks, workWindow } from '@/lib/crm/work';

export async function getInbox(
  db: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  business: string,
  user: string,
) {
  const bounds = workWindow(Date.now());
  const tasks = () =>
    db
      .from('follow_up_tasks')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', business)
      .in('status', openTasks);
  const leads = () =>
    db
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', business)
      .in('status', openLeads);
  const queries = {
    mine: tasks().eq('assigned_to', user),
    leads: leads().eq('assigned_to', user),
    overdue: tasks().lt('due_date', bounds.now),
    soon: tasks().gte('due_date', bounds.now).lte('due_date', bounds.soon),
    today: tasks().gte('due_date', bounds.start).lt('due_date', bounds.end),
    unassigned: tasks().is('assigned_to', null),
    newLeads: leads().is('assigned_to', null),
  };
  const entries = await Promise.all(
    Object.entries(queries).map(async ([key, query]) => {
      const { count, error } = await query;
      return [key, error ? null : count] as const;
    }),
  );
  return {
    counts: Object.fromEntries(entries) as Record<
      keyof typeof queries,
      number | null
    >,
    updated: bounds.now,
  };
}
export type Inbox = Awaited<ReturnType<typeof getInbox>>;
