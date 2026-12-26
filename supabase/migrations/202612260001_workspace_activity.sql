begin;

-- Keep private record contents out of the browser's change checks.
create table public.workspace_activity (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  revision bigint not null default 0
);
alter table public.workspace_activity enable row level security;
revoke all on public.workspace_activity from public, anon, authenticated;
grant select on public.workspace_activity to authenticated;
create policy read_workspace_activity on public.workspace_activity for select
  to authenticated using (public.is_business_member(business_id));

create function public.mark_workspace_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  workspace uuid;
begin
  workspace := case when TG_OP = 'DELETE' then old.business_id else new.business_id end;
  if workspace is not null and exists (select 1 from public.businesses where id = workspace) then
    insert into public.workspace_activity as activity (business_id, revision)
    values (workspace, 1)
    on conflict (business_id) do update set revision = activity.revision + 1;
  end if;
  return null;
end $$;
revoke all on function public.mark_workspace_activity() from public, anon, authenticated;

do $$
declare source_table text;
begin
  foreach source_table in array array['calls', 'customers', 'leads', 'follow_up_tasks',
    'calendar_test_bookings', 'call_analysis', 'agents', 'monthly_provider_costs', 'webhook_events']
  loop
    execute format('create constraint trigger mark_workspace_activity after insert or update or delete on public.%I
      deferrable initially deferred for each row execute function public.mark_workspace_activity()', source_table);
  end loop;
end $$;
commit;
