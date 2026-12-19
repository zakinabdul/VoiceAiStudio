import 'server-only';
import { getInbox, type Inbox } from './inbox';

import { createClient } from '@/lib/supabase/server';

export type DashboardCall = {
  id: string;
  customer: string;
  phone: string;
  startTime: string;
  duration: number;
  status: string;
  language: string;
  category: string;
  outcome: string;
};

export type DashboardLead = {
  id: string;
  name: string;
  category: string;
  summary: string;
  createdAt: string;
  status: string;
};

export type DashboardFollowUp = {
  id: string;
  title: string;
  customer: string;
  dueDate: string;
  priority: string;
};

export type DashboardData = {
  inbox?: Inbox;
  now: string;
  businessName: string;
  demoMode: boolean;
  agentStatus: string;
  period: string;
  userName: string;
  userRole: string;
  totals: {
    calls: number;
    answered: number;
    missed: number;
    customers: number;
    leads: number;
    followUps: number;
  };
  calls: DashboardCall[];
  leads: DashboardLead[];
  followUps: DashboardFollowUp[];
  activity: { day: string; incoming: number; answered: number }[];
  outcomes: { name: string; value: number; color: string }[];
};

const demo: DashboardData = {
  now: '2026-12-13T00:00:00.000Z',
  businessName: 'Malabar Dental & Implant Centre',
  demoMode: true,
  agentStatus: 'active',
  period: 'Last 7 days',
  userName: 'Alex Morgan',
  userRole: 'Owner',
  totals: {
    calls: 442,
    answered: 401,
    missed: 41,
    customers: 842,
    leads: 64,
    followUps: 12,
  },
  calls: [
    {
      id: '1',
      customer: 'Anjali Menon',
      phone: '+91 98470 11223',
      startTime: '2026-12-13T10:42:00+05:30',
      duration: 145,
      status: 'completed',
      language: 'Malayalam',
      category: 'Appointment',
      outcome: 'Appointment requested',
    },
    {
      id: '2',
      customer: 'Rahul Nair',
      phone: '+91 98951 22334',
      startTime: '2026-12-13T10:18:00+05:30',
      duration: 92,
      status: 'completed',
      language: 'English',
      category: 'Pricing enquiry',
      outcome: 'Enquiry received',
    },
    {
      id: '3',
      customer: 'Fathima Beevi',
      phone: '+91 94472 33445',
      startTime: '2026-12-13T09:56:00+05:30',
      duration: 0,
      status: 'no_answer',
      language: 'Malayalam',
      category: 'General enquiry',
      outcome: 'Unresolved',
    },
    {
      id: '4',
      customer: 'Arjun Krishnan',
      phone: '+91 97460 44556',
      startTime: '2026-12-13T09:21:00+05:30',
      duration: 218,
      status: 'completed',
      language: 'English',
      category: 'Service enquiry',
      outcome: 'Successfully handled',
    },
    {
      id: '5',
      customer: 'Meera Thomas',
      phone: '+91 98952 66778',
      startTime: '2026-12-13T08:47:00+05:30',
      duration: 164,
      status: 'completed',
      language: 'Malayalam',
      category: 'Follow-up',
      outcome: 'Follow-up required',
    },
  ],
  leads: [
    {
      id: '1',
      name: 'Anjali Menon',
      category: 'Appointment request',
      summary: 'Implant consultation requested for Saturday morning.',
      createdAt: '2026-12-13T10:42:00+05:30',
      status: 'follow_up_required',
    },
    {
      id: '2',
      name: 'Rahul Nair',
      category: 'Pricing enquiry',
      summary: 'Asked about clear aligner packages and EMI options.',
      createdAt: '2026-12-13T10:18:00+05:30',
      status: 'new',
    },
    {
      id: '3',
      name: 'Meera Thomas',
      category: 'Service enquiry',
      summary: 'Interested in a cleaning appointment next week.',
      createdAt: '2026-12-13T08:47:00+05:30',
      status: 'contacted',
    },
  ],
  followUps: [
    {
      id: '1',
      title: 'Confirm Saturday implant slot',
      customer: 'Anjali Menon',
      dueDate: '2026-12-13T14:00:00+05:30',
      priority: 'high',
    },
    {
      id: '2',
      title: 'Share aligner pricing sheet',
      customer: 'Rahul Nair',
      dueDate: '2026-12-14T11:00:00+05:30',
      priority: 'medium',
    },
    {
      id: '3',
      title: 'Retry appointment confirmation',
      customer: 'Fathima Beevi',
      dueDate: '2026-12-13T12:30:00+05:30',
      priority: 'high',
    },
  ],
  activity: [
    { day: 'Mon', incoming: 48, answered: 42 },
    { day: 'Tue', incoming: 63, answered: 58 },
    { day: 'Wed', incoming: 54, answered: 49 },
    { day: 'Thu', incoming: 78, answered: 70 },
    { day: 'Fri', incoming: 69, answered: 64 },
    { day: 'Sat', incoming: 92, answered: 84 },
    { day: 'Sun', incoming: 38, answered: 34 },
  ],
  outcomes: [
    { name: 'Handled', value: 56, color: '#1d8a75' },
    { name: 'Enquiry', value: 22, color: '#71b7a8' },
    { name: 'Appointment', value: 13, color: '#a8d4c9' },
    { name: 'Follow-up', value: 7, color: '#e4b14f' },
    { name: 'Unresolved', value: 2, color: '#d88c7d' },
  ],
};

function relationName(value: unknown, fallback: string) {
  const relation = Array.isArray(value) ? value[0] : value;
  if (
    relation &&
    typeof relation === 'object' &&
    'name' in relation &&
    typeof relation.name === 'string'
  )
    return relation.name;
  return fallback;
}

export async function getDashboardData(range?: string): Promise<DashboardData> {
  const period =
    range === 'today'
      ? 'Today'
      : range === '30days'
        ? 'Last 30 days'
        : 'Last 7 days';
  const nowTimestamp = Date.now();
  const now = new Date(nowTimestamp);
  const supabase = await createClient();
  if (!supabase) return { ...demo, now: now.toISOString() };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Dashboard unavailable');

  const { data: membership } = await supabase
    .from('business_members')
    .select('business_id, role, businesses(name)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) throw new Error('Dashboard unavailable');

  const businessId = membership.business_id;
  const days = range === 'today' ? 1 : range === '30days' ? 30 : 7;
  const dayMs = 86400000;
  const offset = 330 * 60000;
  const from = new Date(
    Math.floor((nowTimestamp + offset) / dayMs) * dayMs -
      offset -
      (days - 1) * dayMs,
  );
  const since = from.toISOString();
  const [
    callsResult,
    answeredResult,
    missedResult,
    customersResult,
    leadsResult,
    followUpsResult,
    agentResult,
    inbox,
  ] = await Promise.all([
    supabase
      .from('calls')
      .select(
        'id, customer_phone, customer_id, start_time, duration_seconds, status, language, category, outcome, customers(name)',
        { count: 'exact' },
      )
      .eq('business_id', businessId)
      .neq('provider', 'sarvam_test')
      .gte('start_time', since)
      .lte('start_time', now.toISOString())
      .order('start_time', { ascending: false })
      .limit(1000),
    supabase
      .from('calls')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId)
      .neq('provider', 'sarvam_test')
      .gte('start_time', since)
      .lte('start_time', now.toISOString())
      .in('status', ['completed', 'answered']),
    supabase
      .from('calls')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId)
      .neq('provider', 'sarvam_test')
      .gte('start_time', since)
      .lte('start_time', now.toISOString())
      .in('status', ['missed', 'failed', 'no_answer', 'busy']),
    supabase
      .from('customers')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId),
    supabase
      .from('leads')
      .select('id, category, summary, status, created_at, customers(name)', {
        count: 'exact',
      })
      .eq('business_id', businessId)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('follow_up_tasks')
      .select('id, title, due_date, priority, customers(name)', {
        count: 'exact',
      })
      .eq('business_id', businessId)
      .in('status', ['pending', 'overdue'])
      .order('due_date')
      .limit(5),
    supabase
      .from('agents')
      .select('status')
      .eq('business_id', businessId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    getInbox(supabase, businessId, user.id),
  ]);
  if (
    callsResult.error ||
    answeredResult.error ||
    missedResult.error ||
    customersResult.error ||
    leadsResult.error ||
    followUpsResult.error ||
    agentResult.error
  )
    throw new Error('Dashboard unavailable');

  const rawCalls = callsResult.data ?? [];
  const calls = rawCalls.slice(0, 6).map((call) => ({
    id: call.id,
    customer: relationName(call.customers, 'Unknown caller'),
    phone: call.customer_phone,
    startTime: call.start_time || now.toISOString(),
    duration: call.duration_seconds,
    status: call.status,
    language: call.language,
    category: call.category || 'General enquiry',
    outcome: call.outcome || '—',
  }));
  const leads = (leadsResult.data ?? []).map((lead) => ({
    id: lead.id,
    name: relationName(lead.customers, 'New customer'),
    category: lead.category.replaceAll('_', ' '),
    summary: lead.summary,
    createdAt: lead.created_at,
    status: lead.status,
  }));
  const followUps = (followUpsResult.data ?? []).map((task) => ({
    id: task.id,
    title: task.title,
    customer: relationName(task.customers, 'Customer'),
    dueDate: task.due_date,
    priority: task.priority,
  }));
  const step = days === 1 ? 3600000 : dayMs;
  const activity = Array.from(
    { length: Math.floor((nowTimestamp - from.getTime()) / step) + 1 },
    (_, index) => ({
      day: new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        ...(days === 1
          ? { hour: 'numeric' }
          : days === 7
            ? { weekday: 'short' }
            : { month: 'short', day: 'numeric' }),
      }).format(from.getTime() + index * step),
      incoming: 0,
      answered: 0,
    }),
  );
  for (const call of rawCalls) {
    const point =
      activity[
        Math.floor((Date.parse(call.start_time) - from.getTime()) / step)
      ];
    if (point) {
      point.incoming++;
      if (['completed', 'answered'].includes(call.status)) point.answered++;
    }
  }
  const outcomes = [
    ['successfully_handled', 'Handled', '#1d8a75'],
    ['enquiry_received', 'Enquiry', '#71b7a8'],
    ['appointment_requested', 'Appointment', '#a8d4c9'],
    ['follow_up_required', 'Follow-up', '#e4b14f'],
    ['unresolved', 'Unresolved', '#d88c7d'],
  ] as const;
  const outcomeRows = outcomes.map(([key, name, color]) => ({
    name,
    color,
    value: rawCalls.filter((call) => call.outcome === key).length,
  }));
  const other =
    rawCalls.length - outcomeRows.reduce((sum, item) => sum + item.value, 0);
  const distribution: Array<{ name: string; color: string; value: number }> = [
    ...outcomeRows,
  ];
  if (other)
    distribution.push({ name: 'Other', color: '#82859e', value: other });
  const outcomeTotal = distribution.reduce((sum, item) => sum + item.value, 0);

  return {
    now: now.toISOString(),
    businessName: relationName(membership.businesses, 'Your business'),
    demoMode: false,
    inbox,
    agentStatus: agentResult.data?.status ?? 'not configured',
    period,
    userName:
      typeof user.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name
        : (user.email?.split('@')[0] ?? 'Team member'),
    userRole:
      membership.role === 'owner'
        ? 'Owner'
        : membership.role === 'admin'
          ? 'Admin'
          : 'Staff',
    totals: {
      calls: callsResult.count ?? rawCalls.length,
      answered: answeredResult.count ?? 0,
      missed: missedResult.count ?? 0,
      customers: customersResult.count ?? 0,
      leads: leadsResult.count ?? 0,
      followUps: followUpsResult.count ?? 0,
    },
    calls,
    leads,
    followUps,
    activity,
    outcomes: outcomeTotal
      ? distribution
          .filter((item) => item.value)
          .map((item) => ({
            ...item,
            value: Math.round((item.value / outcomeTotal) * 100),
          }))
      : [],
  };
}
