import { test, expect } from 'bun:test';
import { createClient } from '@supabase/supabase-js';
import { countCalls, unanswered } from './call-count';

test('call totals work with column permissions and preserve dashboard filters', async () => {
  const requests = [];
  const db = createClient('https://fixture.invalid', 'fixture', {
    global: {
      fetch: async (url, init) => {
        requests.push([new URL(url), init]);
        return new Response(null, { headers: { 'Content-Range': '0-4/5' } });
      },
    },
  });
  const start = '2026-12-22T18:30:00Z';
  const end = '2026-12-23T06:00:00Z';
  for (const statuses of [undefined, unanswered, ['answered', 'completed']]) {
    expect(await countCalls(db, 'clinic', start, end, statuses)).toBe(5);
    const [url, init] = requests.at(-1);
    expect(url.pathname).toBe('/rest/v1/calls');
    expect(init.method).toBe('HEAD');
    const q = url.searchParams;
    expect(q.get('select')).toBe('id');
    expect(q.get('business_id')).toBe('eq.clinic');
    expect(q.get('provider')).toBe('neq.sarvam_test');
    expect(q.getAll('start_time')).toEqual(['gte.' + start, 'lte.' + end]);
    expect(q.get('status')).toBe(statuses ? 'in.(' + statuses.join(',') + ')' : null);
  }
});
