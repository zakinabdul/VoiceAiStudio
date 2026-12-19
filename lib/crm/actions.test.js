import { test, expect, mock } from 'bun:test';
import { createClient as client } from '@supabase/supabase-js';

const workspace = 'fixture-clinic';
const requests = [];
let role = 'staff';
const db = client('https://fixture.invalid', 'fake', {
  global: {
    fetch: async (url, init) => {
      const target = new URL(url);
      const table = target.pathname.split('/').pop();
      const where = Object.fromEntries(target.searchParams);
      const body = init.body ? JSON.parse(init.body) : undefined;
      requests.push({ table, where, body });
      const one = new Headers(init.headers).get('accept')?.includes('object');
      if (init.method === 'GET') {
        let rows = [];
        if (table === 'business_members' && where.user_id === 'eq.me')
          rows = [{ business_id: workspace, role }];
        if (where.business_id === 'eq.' + workspace) {
          if (table === 'customers' && where.id === 'eq.contact')
            rows = [{ id: 'contact' }];
          if (table === 'leads' && where.id === 'eq.lead')
            rows = [{ customer_id: 'contact', call_id: null }];
        }
        return Response.json(one ? (rows[0] ?? null) : rows);
      }
      return Response.json({ id: 'saved' });
    },
  },
});
Object.assign(db.auth, {
  getUser: async () => ({
    data: { user: { id: 'me', email: 'fixture@example.invalid' } },
  }),
});
mock.module('../supabase/server', () => ({ createClient: async () => db }));
mock.module('next/cache', () => ({ revalidatePath: () => {} }));
const { createWorkspaceRecord } = await import('../../app/actions');
const { manageTeam } = await import('../../app/team-actions');
const form = (values) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return data;
};

test('foreign records and assignees are rejected before saving', async () => {
  for (const foreign of [
    { customer_id: 'outside' },
    { assigned_to: 'outside' },
    { lead_id: 'outside' },
    { call_id: 'outside' },
  ]) {
    requests.length = 0;
    const result = await createWorkspaceRecord(
      'follow-ups',
      form({ title: 'Call', due_date: '2027-01-03T10:00', ...foreign }),
    );
    expect(result.error).toBeTruthy();
    expect(requests.some((r) => r.body)).toBe(false);
    expect(requests.at(-1).where.business_id).toBe('eq.' + workspace);
  }
});
test('linked follow-up inherits customer, assigned user and correct IST deadline', async () => {
  requests.length = 0;
  const result = await createWorkspaceRecord(
    'follow-ups',
    form({
      title: 'Call',
      due_date: '2027-01-03T10:00',
      lead_id: 'lead',
      assigned_to: 'me',
    }),
  );
  expect(result.success).toBeTruthy();
  expect(requests.at(-1).body).toMatchObject({
    business_id: workspace,
    customer_id: 'contact',
    lead_id: 'lead',
    assigned_to: 'me',
    due_date: '2027-01-03T04:30:00.000Z',
  });
});
test('staff cannot invite other users and owners cannot grant ownership', async () => {
  requests.length = 0;
  const request = form({
    action: 'invite',
    email: 'member@example.invalid',
    role: 'owner',
  });
  expect(await manageTeam(request)).toContain('Only');
  role = 'owner';
  try {
    expect(await manageTeam(request)).toContain('Invalid role');
  } finally {
    role = 'staff';
  }
  expect(requests.some((r) => r.body)).toBe(false);
});
