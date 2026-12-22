import { test, expect } from 'bun:test';
import { createClient } from '@supabase/supabase-js';
import { getInbox } from './inbox';

function fixture(response) {
  const requests = [];
  const db = createClient('https://fixture.invalid', 'fixture', {
    global: {
      fetch: async (url) => {
        requests.push(new URL(url));
        return response();
      },
    },
  });
  return { requests, db };
}

test('one RLS-scoped inbox query keeps assignment, status and IST windows independent', async () => {
  const keys = [
    'mine',
    'leads',
    'overdue',
    'soon',
    'today',
    'unassigned',
    'newLeads',
  ];
  const row = Object.fromEntries(keys.map((key, i) => [key, [{ count: i }]]));
  const { db, requests } = fixture(() => Response.json([row]));
  const result = await getInbox(db, 'clinic', 'staff');
  expect(requests).toHaveLength(1);
  expect(Object.values(result.counts)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  const url = requests[0];
  expect(url.pathname).toBe('/rest/v1/businesses');
  const q = url.searchParams;
  expect(q.get('id')).toBe('eq.clinic');
  for (const key of ['mine', 'leads'])
    expect(q.get(key + '.assigned_to')).toBe('eq.staff');
  for (const key of ['unassigned', 'newLeads'])
    expect(q.get(key + '.assigned_to')).toBe('is.null');
  for (const key of keys)
    expect(q.get(key + '.status')).toContain(
      ['leads', 'newLeads'].includes(key) ? 'interested' : 'pending',
    );
  expect(q.get('overdue.due_date')).toBe('lt.' + result.updated);
  expect(q.getAll('soon.due_date')).toEqual([
    'gte.' + result.updated,
    'lte.' + new Date(Date.parse(result.updated) + 900000).toISOString(),
  ]);
  const [start, end] = q.getAll('today.due_date');
  expect(start).toEndWith('18:30:00.000Z');
  expect(Date.parse(end.slice(3)) - Date.parse(start.slice(4))).toBe(86400000);
});
test('unavailable counts are not shown as zero', async () => {
  const { db } = fixture(() =>
    Response.json({ message: 'unavailable' }, { status: 403 }),
  );
  expect(Object.values((await getInbox(db, 'clinic', 'staff')).counts)).toEqual(
    Array(7).fill(null),
  );
});
