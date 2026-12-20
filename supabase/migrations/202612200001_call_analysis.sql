-- Server-only tables. Workspace membership is verified in Next before any read.
begin;
create table public.analysis_settings (
 business_id uuid primary key references public.businesses(id) on delete cascade,
 enabled boolean not null default false
);
create table public.call_analysis (
 call_id uuid primary key references public.calls(id) on delete cascade,
 business_id uuid not null references public.businesses(id) on delete cascade,
 request_id uuid unique not null,
 state text not null check (state in ('pending','failed','complete')),
 requested_at timestamptz not null default now(),
 result jsonb,
 check ((state='complete') = (result is not null))
);
alter table public.analysis_settings enable row level security;
alter table public.call_analysis enable row level security;
revoke all on public.analysis_settings, public.call_analysis from public, anon, authenticated;
grant select,insert,update on public.analysis_settings, public.call_analysis to service_role;
commit;
