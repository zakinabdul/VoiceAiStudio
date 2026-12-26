import { dashboardSettings as analysisSettings } from '@/lib/n8n/analysis';
import 'server-only';
import { demoDate, rehearsalPrefix } from '@/lib/booking/rehearsal';
import { dailyBrief, type Brief } from './brief';

import {
  displayName,
  openTasks,
  openLeads,
  workWindow,
  istInput,
  type Member,
  type Choice,
} from '@/lib/crm/work';
import { z } from 'zod';
import { isSupabaseAdminConfigured } from '../supabase/config';

import { workspaceSession } from './session';

export type SectionRecord = Record<string, string | number | null>;
export type TestAppointment = {
  booking_id: string;
  starts_at: string;
  caller: string;
  state: string;
  receipt: string | null;
  task: string | null;
  reminder: string | null;
  reminder_summary: string | null;
  review_required: boolean;
  cancelled: boolean;
  consent: boolean;
};
export type SectionData = {
  brief?: Brief;
  monthly?: Record<string, string | number> | null;

  members?: Member[];
  contacts?: Choice[];
  automation?: {
    checkedAt: string;
    business: string;
    config: Awaited<ReturnType<typeof analysisSettings>>;
  };
  invitations?: { id: string; email: string; role: string }[];
  contextLead?: {
    id: string;
    customer_id: string | null;
    summary: string;
    assigned_to: string | null;
  };
  appointments?: TestAppointment[] | null;
  rehearsalDate?: string;
  diagnostics?: string;
  batch?: number;
  hasMore?: boolean;
  title: string;
  description: string;
  demoMode: boolean;
  columns: string[];
  rows: SectionRecord[];
  businessName: string;
  userName: string;
  userRole: string;
  canManageAgents: boolean;
};

const definitions: Record<
  string,
  {
    title: string;
    description: string;
    table: string;
    select: string;
    columns: string[];
    order: string;
  }
> = {
  calls: {
    title: 'Call history',
    description: 'Review customer calls handled by your receptionist.',
    table: 'calls',
    select:
      'id, provider, provider_call_id, customer_phone, language, status, category, outcome, duration_seconds, start_time',
    columns: [
      'Customer phone',
      'Source',
      'Date and time',
      'Duration',
      'Language',
      'Status',
      'Category',
      'Outcome',
    ],
    order: 'start_time',
  },
  customers: {
    title: 'Customers',
    description:
      'A shared record of every customer who contacts your business.',
    table: 'customers',
    select:
      'id, name, phone, email, location, tags, status, total_calls, last_interaction_at',
    columns: [
      'Customer',
      'Phone',
      'Email',
      'Status',
      'Total calls',
      'Last interaction',
    ],
    order: 'last_interaction_at',
  },
  leads: {
    title: 'Lead pipeline',
    description: 'Track customer enquiries from first call through resolution.',
    table: 'leads',
    select:
      'id, customer_id, call_id, assigned_to, notes, updated_at, category, summary, status, priority, created_at, follow_up_tasks(due_date,status,business_id)',
    columns: [
      'Enquiry',
      'Customer',
      'Assigned to',
      'Summary',
      'Status',
      'Priority',
      'Created',
      'Next follow-up',
    ],
    order: 'created_at',
  },
  'follow-ups': {
    title: 'Follow-ups',
    description: 'Keep customer promises and callbacks from slipping through.',
    table: 'follow_up_tasks',
    select:
      'id, customer_id, lead_id, call_id, assigned_to, updated_at, title, description, due_date, priority, status',
    columns: [
      'Task',
      'Customer',
      'Due date',
      'Assigned to',
      'Priority',
      'Status',
      'Description',
    ],
    order: 'due_date',
  },
  agents: {
    title: 'AI receptionist',
    description: 'Review your managed receptionist and signed call deliveries.',
    table: 'agents',
    select:
      'id, name, provider, provider_agent_id, provider_deployment_id, supported_languages, status, updated_at',
    columns: [
      'Agent',
      'Provider',
      'Agent ID',
      'Deployment ID',
      'Languages',
      'Link status',
      'Last linked',
    ],
    order: 'updated_at',
  },
  analytics: {
    title: 'Analytics',
    description:
      'Understand call activity and the enquiries your team receives.',
    table: 'calls',
    select:
      'id, language, status, category, outcome, duration_seconds, start_time',
    columns: [
      'Date and time',
      'Language',
      'Status',
      'Category',
      'Outcome',
      'Duration',
    ],
    order: 'start_time',
  },
  settings: {
    title: 'Business settings',
    description: 'Review your business profile and connected services.',
    table: 'businesses',
    select: 'id, name, industry, address, phone, email, website',
    columns: ['Business', 'Industry', 'Address', 'Phone', 'Email', 'Website'],
    order: 'created_at',
  },
};

const demoRows: Record<string, SectionRecord[]> = {
  calls: [
    {
      'Customer phone': '+91 98470 11223',
      'Date and time': 'Today, 10:42 AM',
      Duration: '2m 25s',
      Language: 'Malayalam',
      Status: 'Completed',
      Category: 'Appointment',
      Outcome: 'Appointment requested',
    },
    {
      'Customer phone': '+91 98951 22334',
      'Date and time': 'Today, 10:18 AM',
      Duration: '1m 32s',
      Language: 'English',
      Status: 'Completed',
      Category: 'Pricing enquiry',
      Outcome: 'Enquiry received',
    },
    {
      'Customer phone': '+91 94472 33445',
      'Date and time': 'Today, 9:56 AM',
      Duration: '—',
      Language: 'Malayalam',
      Status: 'No answer',
      Category: 'General enquiry',
      Outcome: 'Unresolved',
    },
  ],
  customers: [
    {
      Customer: 'Anjali Menon',
      Phone: '+91 98470 11223',
      Email: 'anjali.menon@example.com',
      Status: 'VIP',
      'Total calls': 2,
      'Last interaction': 'Today, 10:42 AM',
    },
    {
      Customer: 'Rahul Nair',
      Phone: '+91 98951 22334',
      Email: '—',
      Status: 'Active',
      'Total calls': 1,
      'Last interaction': 'Today, 10:18 AM',
    },
    {
      Customer: 'Fathima Beevi',
      Phone: '+91 94472 33445',
      Email: '—',
      Status: 'Active',
      'Total calls': 1,
      'Last interaction': 'Today, 9:56 AM',
    },
  ],
  leads: [
    {
      Enquiry: 'Appointment request',
      Summary: 'Implant consultation requested for Saturday morning.',
      Status: 'Follow-up required',
      Priority: 'High',
      Created: 'Today, 10:42 AM',
      'Next follow-up': 'Today, 2:00 PM',
    },
    {
      Enquiry: 'Pricing enquiry',
      Summary: 'Asked about clear aligner packages and EMI options.',
      Status: 'New',
      Priority: 'Medium',
      Created: 'Today, 10:18 AM',
      'Next follow-up': 'Tomorrow',
    },
  ],
  'follow-ups': [
    {
      Task: 'Confirm Saturday implant slot',
      Description: 'Confirm appointment time with the customer.',
      'Due date': 'Today, 2:00 PM',
      Priority: 'High',
      Status: 'Pending',
    },
    {
      Task: 'Share aligner pricing sheet',
      Description: 'Send the clear aligner consultation breakdown.',
      'Due date': 'Tomorrow, 11:00 AM',
      Priority: 'Medium',
      Status: 'Pending',
    },
  ],
  agents: [],
  analytics: [
    {
      'Date and time': 'Today, 10:42 AM',
      Language: 'Malayalam',
      Status: 'Completed',
      Category: 'Appointment request',
      Outcome: 'Appointment requested',
      Duration: '2m 25s',
    },
    {
      'Date and time': 'Today, 10:18 AM',
      Language: 'English',
      Status: 'Completed',
      Category: 'Pricing enquiry',
      Outcome: 'Enquiry received',
      Duration: '1m 32s',
    },
  ],
  settings: [
    {
      Business: 'Malabar Dental & Implant Centre',
      Industry: 'Healthcare / Dental Clinic',
      Address: 'MG Road, Kochi, Kerala 682016',
      Phone: '+91 484 235 8900',
      Email: 'care@malabardental.example',
      Website: 'malabardental.example',
    },
  ],
};

const recordDate = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short',
});

function mapRow(section: string, row: Record<string, unknown>): SectionRecord {
  const date = (value: unknown) =>
    typeof value === 'string'
      ? recordDate.format(new Date(value))
      : '—';
  switch (section) {
    case 'calls':
      return {
        id: row.id as string,
        Source:
          row.provider === 'sarvam_test'
            ? String(row.provider_call_id).startsWith(rehearsalPrefix)
              ? 'Simulation'
              : 'Test Agent'
            : String(row.provider),
        'Customer phone': row.customer_phone as string,
        'Date and time': date(row.start_time),
        Duration: `${Math.floor(Number(row.duration_seconds) / 60)}m ${String(Number(row.duration_seconds) % 60).padStart(2, '0')}s`,
        Language: row.language as string,
        Status: row.status as string,
        Category: row.category as string | null,
        Outcome: row.outcome as string | null,
      };
    case 'customers':
      return {
        id: row.id as string,
        name: row.name as string | null,
        email: row.email as string | null,
        location: row.location as string | null,
        tags: Array.isArray(row.tags) ? row.tags.join(', ') : '',
        Customer: (row.name as string) || 'Unknown customer',
        Phone: row.phone as string,
        Email: (row.email as string) || '—',
        Status: row.status as string,
        'Total calls': Number(row.total_calls),
        'Last interaction': date(row.last_interaction_at),
      };
    case 'leads':
      return {
        id: row.id as string,
        notes: row.notes as string | null,
        Enquiry: row.category as string,
        Summary: row.summary as string,
        Status: row.status as string,
        Priority: row.priority as string,
        Created: date(row.created_at),
        'Next follow-up': date(
          Array.isArray(row.follow_up_tasks)
            ? row.follow_up_tasks
                .filter((task) => openTasks.includes(task.status))
                .map((task) => task.due_date)
                .sort()[0]
            : null,
        ),
      };
    case 'follow-ups':
      return {
        id: row.id as string,
        lead_id: row.lead_id as string | null,
        description: row.description as string | null,
        due: istInput(String(row.due_date)),
        Task: row.title as string,
        Description: (row.description as string) || '—',
        'Due date': date(row.due_date),
        Priority: row.priority as string,
        Status:
          openTasks.includes(String(row.status)) &&
          typeof row.due_date === 'string' &&
          new Date(row.due_date) < new Date()
            ? 'overdue'
            : row.status === 'overdue'
              ? 'pending'
              : (row.status as string),
      };
    case 'analytics':
      return {
        id: row.id as string,
        'Date and time': date(row.start_time),
        Language: row.language as string,
        Status: row.status as string,
        Category: row.category as string | null,
        Outcome: row.outcome as string | null,
        Duration: `${Math.floor(Number(row.duration_seconds) / 60)}m ${String(Number(row.duration_seconds) % 60).padStart(2, '0')}s`,
      };
    case 'settings':
      return {
        id: row.id as string,
        Business: row.name as string,
        Industry: row.industry as string | null,
        Address: row.address as string | null,
        Phone: row.phone as string | null,
        Email: row.email as string | null,
        Website: row.website as string | null,
      };
    default:
      return {
        id: row.id as string,
        Agent: row.name as string,
        Provider: row.provider as string,
        'Agent ID': row.provider_agent_id as string,
        'Deployment ID': row.provider_deployment_id as string | null,
        Languages: Array.isArray(row.supported_languages)
          ? row.supported_languages.join(', ')
          : '—',
        'Link status':
          row.status === 'active' ? 'Linked' : String(row.status || 'Unknown'),
        'Last linked': date(row.updated_at),
      };
  }
}

export async function getSectionData(
  section: string,
  batch = 1,
  testsOnly = false,
  query: {
    queue?: string;
    record?: string;
    customer?: string;
    lead?: string;
  } = {},
): Promise<SectionData | null> {
  const definition = definitions[section];
  if (!Object.hasOwn(definitions, section)) return null;
  const build = (
    demoMode: boolean,
    rows: SectionRecord[],
    businessName = 'Malabar Dental & Implant Centre',
    userName = 'Alex Morgan',
    userRole = 'Owner',
    canManageAgents = false,
  ): SectionData => ({
    title: definition.title,
    description: definition.description,
    demoMode,
    columns: definition.columns,
    rows,
    businessName,
    userName,
    userRole,
    canManageAgents,
  });
  const session = await workspaceSession();
  if (!session) return build(true, testsOnly ? [] : (demoRows[section] ?? []));
  const { supabase, user, membership } = session;
  const scopedQuery = supabase
    .from(definition.table)
    .select(definition.select)
    .eq(section === 'settings' ? 'id' : 'business_id', membership.business_id);
  if (section === 'leads')
    scopedQuery.eq('follow_up_tasks.business_id', membership.business_id);
  if (section === 'calls' && testsOnly)
    scopedQuery.eq('provider', 'sarvam_test');
  if (section === 'analytics') scopedQuery.neq('provider', 'sarvam_test');
  const work = section === 'leads' || section === 'follow-ups';
  const task = section === 'follow-ups';
  const queue = query.queue;
  const times = workWindow(Date.now());
  if (query.record && ['customers', 'leads', 'follow-ups'].includes(section)) {
    if (!z.uuid().safeParse(query.record).success) return null;
    scopedQuery.eq('id', query.record);
  } else if (work) {
    if (
      ['mine', 'open', 'unassigned', 'today', 'upcoming', 'overdue'].includes(
        queue || '',
      )
    )
      scopedQuery.in('status', task ? openTasks : openLeads);
    if (task && queue === 'priority')
      scopedQuery.in('status', openTasks).in('priority', ['urgent', 'high']);
    if (!task && queue === 'appointments')
      scopedQuery.in('status', openLeads).eq('category', 'appointment_request');
    if (queue === 'mine') scopedQuery.eq('assigned_to', user.id);
    if (queue === 'unassigned') scopedQuery.is('assigned_to', null);
    if (task && queue === 'today')
      scopedQuery.gte('due_date', times.start).lt('due_date', times.end);
    if (task && queue === 'overdue') scopedQuery.lt('due_date', times.now);
    if (task && queue === 'upcoming')
      scopedQuery.gte('due_date', times.now).lte('due_date', times.soon);
    if (queue === 'completed')
      scopedQuery.eq('status', task ? 'completed' : 'converted');
  }
  const ownerSettings = section === 'settings' && membership.role === 'owner';
  const leadId =
    task && query.lead && z.uuid().safeParse(query.lead).success
      ? query.lead
      : null;
  const diagnostics =
    section === 'agents' &&
    ['owner', 'admin'].includes(membership.role) &&
    isSupabaseAdminConfigured();
  const [
    { data, error },
    team,
    contacts,
    linked,
    pending,
    config,
    brief,
    monthly,
    appointments,
    events,
  ] = await Promise.all([
    scopedQuery
      .order(definition.order, {
        ascending: task && !!queue && queue !== 'completed',
        nullsFirst: false,
      })
      .order('id')
      .range((batch - 1) * 100, batch * 100) as unknown as Promise<{
      data: Record<string, unknown>[] | null;
      error: unknown;
    }>,
    work || section === 'settings'
      ? supabase
          .from('business_members')
          .select('user_id,role,profiles(full_name,email)')
          .eq('business_id', membership.business_id)
      : null,
    work
      ? supabase
          .from('customers')
          .select('id,name,phone')
          .eq('business_id', membership.business_id)
          .order('last_interaction_at', { ascending: false })
          .limit(200)
      : null,
    leadId
      ? supabase
          .from('leads')
          .select('id,customer_id,summary,assigned_to')
          .eq('business_id', membership.business_id)
          .eq('id', leadId)
          .maybeSingle()
      : null,
    ownerSettings
      ? supabase
          .from('business_invitations')
          .select('id,email,role')
          .eq('business_id', membership.business_id)
          .eq('status', 'pending')
      : null,
    ownerSettings ? analysisSettings(membership.business_id) : null,
    section === 'analytics'
      ? dailyBrief(supabase, membership.business_id)
      : undefined,
    section === 'analytics' ? supabase.rpc('monthly_operations', { p_business: membership.business_id }) : null,
    section === 'calls' && testsOnly
      ? supabase.rpc('test_appointments', {
          p_business: membership.business_id,
        })
      : null,
    diagnostics
      ? supabase
          .from('webhook_events')
          .select('processed_at,payload->>app_id,payload->>deployment_id')
          .eq('business_id', membership.business_id)
          .eq('provider', 'sarvam')
          .eq('signature_verified', true)
          .eq('processing_status', 'processed')
          .order('processed_at', { ascending: false })
          .limit(100)
      : null,
  ]);
  const relation = Array.isArray(membership.businesses)
    ? membership.businesses[0]
    : membership.businesses;
  const businessName =
    relation && typeof relation.name === 'string'
      ? relation.name
      : 'Your business';
  const userName =
    typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name
      : (user.email?.split('@')[0] ?? 'Team member');
  const userRole =
    membership.role === 'owner'
      ? 'Owner'
      : membership.role === 'admin'
        ? 'Admin'
        : 'Staff';
  const canManageAgents =
    membership.role === 'owner' || membership.role === 'admin';
  if (error) throw new Error('Workspace records unavailable');
  const result = build(
    false,
    (data ?? []).slice(0, 100).map((row) => mapRow(section, row)),
    businessName,
    userName,
    userRole,
    canManageAgents,
  );
  if (section === 'calls' && testsOnly && canManageAgents)
    result.rehearsalDate = demoDate(Date.now());
  if (team) {
    if (team.error) throw new Error('Team unavailable');
    result.members = team.data.map((entry) => ({
      id: entry.user_id,
      name:
        displayName(entry.profiles) +
        (entry.user_id === user.id ? ' (you)' : ''),
      role: entry.role,
    }));
  }
  if (pending) {
    result.automation = {
      checkedAt: new Date().toISOString(),
      business: membership.business_id,
      config,
    };

    if (pending.error) throw new Error('Invitations unavailable');
    result.invitations = pending.data;
  }
  if (contacts) {
    if (linked) {
      const lead = linked.data;

      if (!lead) return null;
      result.contextLead = lead;
    }

    if (contacts.error) throw new Error('Customer list unavailable');
    const pinned = [
      query.customer,
      result.contextLead?.customer_id,
      ...(data ?? []).map((row) => row.customer_id),
    ].filter(
      (id): id is string =>
        typeof id === 'string' &&
        z.uuid().safeParse(id).success &&
        !contacts.data.some((c) => c.id === id),
    );
    if (pinned.length) {
      const others = await supabase
        .from('customers')
        .select('id,name,phone')
        .eq('business_id', membership.business_id)
        .in('id', [...new Set(pinned)]);
      if (others.error) throw new Error('Customer details unavailable');
      contacts.data.push(...others.data);
    }
    result.contacts = contacts.data.map((c) => ({
      id: c.id,
      label: [c.name, c.phone].filter(Boolean).join(' · '),
    }));
    result.rows.forEach((row, index) => {
      const source = data![index];
      Object.assign(row, {
        assigned_to: source.assigned_to,
        customer_id: source.customer_id,
        call_id: source.call_id,
        version: source.updated_at,
        Customer:
          result.contacts?.find((c) => c.id === source.customer_id)?.label ??
          'Unlinked',
        'Assigned to':
          result.members?.find((m) => m.id === source.assigned_to)?.name ??
          'Unassigned',
      });
    });
  }
  if (appointments)
    result.appointments = appointments.error ? null : appointments.data;
  if (brief) result.brief = brief;
  if (monthly) result.monthly = monthly.error ? null : monthly.data;

  result.batch = batch;
  result.hasMore = (data?.length ?? 0) > 100;
  if (section === 'agents' && canManageAgents) {
    const secret = process.env.SARVAM_WEBHOOK_SECRET?.trim();
    if (!isSupabaseAdminConfigured())
      result.diagnostics =
        'Call storage is disabled. Configure the Supabase service-role key on the server.';
    else if (!secret || secret.includes('your_sarvam_webhook'))
      result.diagnostics = 'Configure the Sarvam signing secret on the server.';
    else if (events) {
      result.diagnostics = events.error
        ? 'Delivery history unavailable.'
        : 'Checking the last 100 signed, processed events. Waiting for a signed call from your Sarvam deployment.';
      result.rows.forEach((row) => {
        if (row['Link status'] !== 'Linked') return;
        const match = events.data?.find(
          (event) =>
            event.app_id === row['Agent ID'] &&
            (!row['Deployment ID'] ||
              row['Deployment ID'] === event.deployment_id),
        );
        row['Link status'] = match
          ? 'Signed call · ' +
            new Date(match.processed_at).toLocaleString('en-IN', {
              timeZone: 'Asia/Kolkata',
            })
          : 'Linked · delivery unconfirmed';
      });
    }
  }
  return result;
}
