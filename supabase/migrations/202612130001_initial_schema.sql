-- Business Communication Dashboard — Initial Multi-Tenant Schema & RLS
-- Supports multi-business isolation, Supabase Auth, Sarvam AI voice call webhooks,
-- CRM leads, follow-up tasks, audit logging, and future WhatsApp channel readiness.

create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. CORE TABLES
-- ============================================================================

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  industry text,
  address text,
  phone text,
  email text,
  website text,
  logo_url text,
  notification_preferences jsonb not null default '{
    "follow_up_reminders": true,
    "new_lead_alerts": true,
    "call_completion_alerts": false,
    "digest_frequency": "realtime"
  }'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'staff' check (role in ('owner', 'admin', 'staff')),
  created_at timestamptz not null default now(),
  unique (business_id, user_id)
);

create table if not exists public.business_invitations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  email text not null,
  role text not null default 'staff' check (role in ('admin', 'staff')),
  invited_by uuid references public.profiles(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  created_at timestamptz not null default now(),
  unique (business_id, email)
);

create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  provider text not null default 'sarvam',
  provider_agent_id text not null,
  provider_deployment_id text,
  name text not null,
  status text not null default 'active' check (status in ('active', 'inactive', 'draft', 'paused')),
  supported_languages text[] not null default array['Malayalam', 'English'],
  configuration jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, provider, provider_agent_id)
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text,
  phone text not null,
  email text,
  location text,
  tags text[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'vip', 'inactive', 'blocked')),
  notes text,
  -- Future WhatsApp CRM readiness fields
  preferred_channel text not null default 'phone' check (preferred_channel in ('phone', 'whatsapp', 'email')),
  whatsapp_opt_in boolean not null default false,
  first_interaction_at timestamptz not null default now(),
  last_interaction_at timestamptz not null default now(),
  total_calls integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, phone)
);

create table if not exists public.calls (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  agent_id uuid references public.agents(id) on delete set null,
  provider text not null default 'sarvam',
  provider_call_id text not null,
  provider_interaction_id text,
  provider_deployment_id text,
  provider_campaign_id text,
  customer_id uuid references public.customers(id) on delete set null,
  customer_phone text not null,
  direction text not null default 'incoming' check (direction in ('incoming', 'outgoing')),
  language text not null default 'English',
  start_time timestamptz,
  end_time timestamptz,
  duration_seconds integer not null default 0,
  status text not null default 'completed' check (
    status in ('completed', 'answered', 'missed', 'failed', 'partial', 'no_answer', 'busy')
  ),
  category text,
  intent text,
  outcome text check (
    outcome is null or outcome in (
      'successfully_handled',
      'enquiry_received',
      'appointment_requested',
      'follow_up_required',
      'unresolved'
    )
  ),
  summary text,
  extracted_requirements jsonb,
  transcript jsonb,
  recording_url text,
  follow_up_required boolean not null default false,
  raw_metadata jsonb,
  created_at timestamptz not null default now(),
  unique (business_id, provider, provider_call_id)
);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  call_id uuid references public.calls(id) on delete set null,
  category text not null default 'general_enquiry' check (
    category in (
      'product_enquiry',
      'service_enquiry',
      'pricing_enquiry',
      'installation_enquiry',
      'appointment_request',
      'general_enquiry',
      'support_request'
    )
  ),
  summary text not null,
  source text not null default 'ai_voice_call' check (source in ('ai_voice_call', 'manual', 'whatsapp', 'web')),
  status text not null default 'new' check (
    status in ('new', 'contacted', 'interested', 'follow_up_required', 'converted', 'not_interested', 'closed')
  ),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  assigned_to uuid references public.profiles(id) on delete set null,
  notes text,
  next_follow_up_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.follow_up_tasks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  lead_id uuid references public.leads(id) on delete set null,
  call_id uuid references public.calls(id) on delete set null,
  title text not null,
  description text,
  due_date timestamptz not null,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  status text not null default 'pending' check (status in ('pending', 'completed', 'overdue', 'cancelled')),
  assigned_to uuid references public.profiles(id) on delete set null,
  notification_channel text not null default 'dashboard' check (notification_channel in ('dashboard', 'whatsapp', 'email')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses(id) on delete set null,
  provider text not null default 'sarvam',
  event_id text,
  event_type text not null,
  payload jsonb not null,
  headers jsonb,
  signature_verified boolean not null default false,
  processing_status text not null default 'received' check (
    processing_status in ('received', 'processed', 'duplicate', 'failed')
  ),
  error_message text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  action text not null,
  resource_type text not null,
  resource_id text,
  metadata jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

create index if not exists idx_business_members_user on public.business_members(user_id);
create index if not exists idx_business_members_business on public.business_members(business_id);
create index if not exists idx_agents_business on public.agents(business_id);
create index if not exists idx_agents_provider_ids on public.agents(provider, provider_agent_id, provider_deployment_id);
create index if not exists idx_customers_business_phone on public.customers(business_id, phone);
create index if not exists idx_customers_last_interaction on public.customers(business_id, last_interaction_at desc);
create index if not exists idx_calls_business_created on public.calls(business_id, created_at desc);
create index if not exists idx_calls_business_start_time on public.calls(business_id, start_time desc);
create index if not exists idx_calls_customer on public.calls(customer_id);
create index if not exists idx_calls_status on public.calls(business_id, status);
create index if not exists idx_calls_language on public.calls(business_id, language);
create index if not exists idx_leads_business_status on public.leads(business_id, status);
create index if not exists idx_leads_customer on public.leads(customer_id);
create index if not exists idx_leads_call on public.leads(call_id);
create index if not exists idx_follow_ups_business_status_due on public.follow_up_tasks(business_id, status, due_date);
create index if not exists idx_follow_ups_customer on public.follow_up_tasks(customer_id);
create index if not exists idx_webhook_events_business on public.webhook_events(business_id, received_at desc);
create unique index if not exists idx_webhook_events_provider_event_id
  on public.webhook_events(provider, event_id)
  where event_id is not null and processing_status <> 'failed';
create index if not exists idx_audit_logs_business on public.audit_logs(business_id, created_at desc);

-- ============================================================================
-- 3. UPDATED_AT TRIGGERS & AUTH PROFILE SYNC
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_businesses_updated_at on public.businesses;
create trigger trg_businesses_updated_at before update on public.businesses
  for each row execute function public.set_updated_at();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_agents_updated_at on public.agents;
create trigger trg_agents_updated_at before update on public.agents
  for each row execute function public.set_updated_at();

drop trigger if exists trg_customers_updated_at on public.customers;
create trigger trg_customers_updated_at before update on public.customers
  for each row execute function public.set_updated_at();

drop trigger if exists trg_leads_updated_at on public.leads;
create trigger trg_leads_updated_at before update on public.leads
  for each row execute function public.set_updated_at();

drop trigger if exists trg_follow_up_tasks_updated_at on public.follow_up_tasks;
create trigger trg_follow_up_tasks_updated_at before update on public.follow_up_tasks
  for each row execute function public.set_updated_at();

-- Automatically create a profile row when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(public.profiles.full_name, excluded.full_name);

  -- Auto-accept pending invitations matching this user's email
  insert into public.business_members (business_id, user_id, role)
  select bi.business_id, new.id, bi.role
  from public.business_invitations bi
  where lower(bi.email) = lower(new.email)
    and bi.status = 'pending'
  on conflict (business_id, user_id) do nothing;

  update public.business_invitations
  set status = 'accepted'
  where lower(email) = lower(new.email)
    and status = 'pending';

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 4. MULTI-TENANT RLS HELPERS & POLICIES
-- ============================================================================

create or replace function public.is_business_member(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members bm
    where bm.business_id = target_business_id
      and bm.user_id = auth.uid()
  );
$$;

create or replace function public.has_business_role(target_business_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members bm
    where bm.business_id = target_business_id
      and bm.user_id = auth.uid()
      and bm.role = any(allowed_roles)
  );
$$;

-- Safe workspace creation RPC for authenticated users during onboarding
create or replace function public.create_business_workspace(
  p_name text,
  p_industry text default null,
  p_phone text default null,
  p_email text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_business_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.businesses (name, industry, phone, email)
  values (trim(p_name), p_industry, p_phone, p_email)
  returning id into v_business_id;

  insert into public.business_members (business_id, user_id, role)
  values (v_business_id, v_user_id, 'owner');

  insert into public.audit_logs (business_id, user_id, action, resource_type, resource_id)
  values (v_business_id, v_user_id, 'business.created', 'business', v_business_id::text);

  return v_business_id;
end;
$$;

alter table public.businesses enable row level security;
alter table public.profiles enable row level security;
alter table public.business_members enable row level security;
alter table public.business_invitations enable row level security;
alter table public.agents enable row level security;
alter table public.customers enable row level security;
alter table public.calls enable row level security;
alter table public.leads enable row level security;
alter table public.follow_up_tasks enable row level security;
alter table public.webhook_events enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles: users can view profiles of members in their businesses + their own
create policy "profiles_select_own_or_teammates" on public.profiles
  for select using (
    id = auth.uid()
    or exists (
      select 1 from public.business_members bm1
      join public.business_members bm2 on bm1.business_id = bm2.business_id
      where bm1.user_id = auth.uid() and bm2.user_id = profiles.id
    )
  );

create policy "profiles_update_own" on public.profiles
  for update using (id = auth.uid())
  with check (id = auth.uid());

-- Businesses
create policy "businesses_select_members" on public.businesses
  for select using (public.is_business_member(id));

create policy "businesses_update_admins" on public.businesses
  for update using (public.has_business_role(id, array['owner', 'admin']))
  with check (public.has_business_role(id, array['owner', 'admin']));

-- Business Members
create policy "members_select_same_business" on public.business_members
  for select using (public.is_business_member(business_id));

create policy "members_manage_admins" on public.business_members
  for all using (public.has_business_role(business_id, array['owner', 'admin']))
  with check (public.has_business_role(business_id, array['owner', 'admin']));

-- Invitations
create policy "invitations_select_members" on public.business_invitations
  for select using (public.is_business_member(business_id));

create policy "invitations_manage_admins" on public.business_invitations
  for all using (public.has_business_role(business_id, array['owner', 'admin']))
  with check (public.has_business_role(business_id, array['owner', 'admin']));

-- Agents
create policy "agents_select_members" on public.agents
  for select using (public.is_business_member(business_id));

create policy "agents_manage_admins" on public.agents
  for all using (public.has_business_role(business_id, array['owner', 'admin']))
  with check (public.has_business_role(business_id, array['owner', 'admin']));

-- Customers
create policy "customers_select_members" on public.customers
  for select using (public.is_business_member(business_id));

create policy "customers_insert_members" on public.customers
  for insert with check (public.is_business_member(business_id));

create policy "customers_update_members" on public.customers
  for update using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy "customers_delete_admins" on public.customers
  for delete using (public.has_business_role(business_id, array['owner', 'admin']));

-- Calls
create policy "calls_select_members" on public.calls
  for select using (public.is_business_member(business_id));

create policy "calls_insert_members" on public.calls
  for insert with check (public.is_business_member(business_id));

create policy "calls_update_members" on public.calls
  for update using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

-- Leads
create policy "leads_select_members" on public.leads
  for select using (public.is_business_member(business_id));

create policy "leads_insert_members" on public.leads
  for insert with check (public.is_business_member(business_id));

create policy "leads_update_members" on public.leads
  for update using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy "leads_delete_admins" on public.leads
  for delete using (public.has_business_role(business_id, array['owner', 'admin']));

-- Follow-up Tasks
create policy "follow_ups_select_members" on public.follow_up_tasks
  for select using (public.is_business_member(business_id));

create policy "follow_ups_insert_members" on public.follow_up_tasks
  for insert with check (public.is_business_member(business_id));

create policy "follow_ups_update_members" on public.follow_up_tasks
  for update using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy "follow_ups_delete_admins" on public.follow_up_tasks
  for delete using (public.has_business_role(business_id, array['owner', 'admin']));

-- Webhook Events (read-only for authorized business members; writes happen via server service role)
create policy "webhook_events_select_admins" on public.webhook_events
  for select using (business_id is not null and public.has_business_role(business_id, array['owner', 'admin']));

-- Audit Logs
create policy "audit_logs_select_admins" on public.audit_logs
  for select using (public.has_business_role(business_id, array['owner', 'admin']));

create policy "audit_logs_insert_members" on public.audit_logs
  for insert with check (public.is_business_member(business_id));
