import type { createClient } from '@/lib/supabase/server';

export const unanswered = ['failed', 'missed', 'no_answer', 'busy'];

// Embedded calls(count) reads the entire row, including restricted transcripts.
// Count only IDs under the signed-in member's existing row policies.
export async function countCalls(
  db: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  business: string,
  start: string,
  end: string,
  statuses?: string[],
) {
  const query = db
    .from('calls')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', business)
    .neq('provider', 'sarvam_test')
    .gte('start_time', start)
    .lte('start_time', end);
  if (statuses) query.in('status', statuses);
  const { count, error } = await query;
  if (error || count === null) {
    console.error('Call count failed', error?.code || 'missing_count');
    throw new Error('Call count unavailable');
  }
  return count;
}
