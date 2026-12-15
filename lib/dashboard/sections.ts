import 'server-only';
import { isSupabaseAdminConfigured } from '../supabase/config';

import { createClient } from '@/lib/supabase/server';

export type SectionRecord = Record<string, string | number | null>;
export type SectionData = {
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
      'id, provider, customer_phone, language, status, category, outcome, duration_seconds, start_time',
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
    select: 'id, name, phone, email, status, total_calls, last_interaction_at',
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
      'id, category, summary, status, priority, created_at, next_follow_up_at',
    columns: [
      'Enquiry',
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
    select: 'id, title, description, due_date, priority, status',
    columns: ['Task', 'Description', 'Due date', 'Priority', 'Status'],
    order: 'due_date',
  },
  agents: {
    title: 'AI receptionist',
    description:
      'Link the voice agent you already configured in Sarvam to this business.',
    table: 'agents',
    select:
      'id, name, provider, provider_agent_id, provider_deployment_id, supported_languages, updated_at',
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

function mapRow(section: string, row: Record<string, unknown>): SectionRecord {
  const date = (value: unknown) =>
    typeof value === 'string'
      ? new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(value))
      : '—';
  switch (section) {
    case 'calls':
      return {
        id: row.id as string,
        Source:
          row.provider === 'sarvam_test' ? 'Test Agent' : String(row.provider),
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
        Enquiry: row.category as string,
        Summary: row.summary as string,
        Status: row.status as string,
        Priority: row.priority as string,
        Created: date(row.created_at),
        'Next follow-up': date(row.next_follow_up_at),
      };
    case 'follow-ups':
      return {
        id: row.id as string,
        Task: row.title as string,
        Description: (row.description as string) || '—',
        'Due date': date(row.due_date),
        Priority: row.priority as string,
        Status:
          row.status === 'pending' &&
          typeof row.due_date === 'string' &&
          new Date(row.due_date) < new Date()
            ? 'overdue'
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
        'Link status': 'Linked',
        'Last linked': date(row.updated_at),
      };
  }
}

export async function getSectionData(
  section: string,
  batch = 1,
  testsOnly = false,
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
  const supabase = await createClient();
  if (!supabase) return build(true, testsOnly ? [] : (demoRows[section] ?? []));
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Workspace access required');
  const { data: membership } = await supabase
    .from('business_members')
    .select('business_id, role, businesses(name)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) throw new Error('Workspace access required');
  const scopedQuery = supabase
    .from(definition.table)
    .select(definition.select)
    .eq(section === 'settings' ? 'id' : 'business_id', membership.business_id);
  if (section === 'calls' && testsOnly)
    scopedQuery.eq('provider', 'sarvam_test');
  if (section === 'analytics') scopedQuery.neq('provider', 'sarvam_test');
  const { data, error } = await (scopedQuery
    .order(definition.order, { ascending: false, nullsFirst: false })
    .order('id')
    .range((batch - 1) * 100, batch * 100) as unknown as Promise<{
    data: Record<string, unknown>[] | null;
    error: unknown;
  }>);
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
  result.batch = batch;
  result.hasMore = (data?.length ?? 0) > 100;
  if (section === 'agents' && canManageAgents) {
    const secret = process.env.SARVAM_WEBHOOK_SECRET?.trim();
    if (!isSupabaseAdminConfigured())
      result.diagnostics =
        'Call storage is disabled. Configure the Supabase service-role key on the server.';
    else if (!secret || secret.includes('your_sarvam_webhook'))
      result.diagnostics = 'Configure the Sarvam signing secret on the server.';
    else {
      const events = await supabase
        .from('webhook_events')
        .select('processed_at,payload->>app_id,payload->>deployment_id')
        .eq('business_id', membership.business_id)
        .eq('provider', 'sarvam')
        .eq('signature_verified', true)
        .eq('processing_status', 'processed')
        .order('processed_at', { ascending: false })
        .limit(100);
      result.diagnostics = events.error
        ? 'Delivery history unavailable.'
        : 'Checking the last 100 signed, processed events. Finish a call through your Sarvam deployment and refresh.';
      result.rows.forEach((row) => {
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
