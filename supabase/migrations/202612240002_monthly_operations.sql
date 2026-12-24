begin;
create table public.monthly_provider_costs (
  business_id uuid not null references public.businesses(id) on delete cascade,
  month date not null check (extract(day from month)=1),
  amount_inr numeric(12,2) not null check (amount_inr >= 0),
  primary key (business_id, month)
);
alter table public.monthly_provider_costs enable row level security;
revoke all on public.monthly_provider_costs from public, anon, authenticated;
grant select,insert,update on public.monthly_provider_costs to service_role;

create function public.monthly_operations(p_business uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  month_start timestamp := date_trunc('month', now() at time zone 'Asia/Kolkata');
  since timestamptz := month_start at time zone 'Asia/Kolkata';
  report jsonb;
begin
  if not exists(select from public.business_members where business_id=p_business and user_id=auth.uid()) then
    raise exception 'Workspace access required';
  end if;
  select jsonb_build_object(
    'Month (IST)',to_char(month_start,'YYYY-MM'),
    'Incoming calls',count(*) filter(where direction='incoming'),
    'Outgoing calls',count(*) filter(where direction='outgoing'),
    'Missed incoming calls',count(*) filter(where direction='incoming' and status in ('missed','no_answer','busy','failed')),
    'Recorded minutes',round(coalesce(sum(duration_seconds),0)/60.0,1),
    'Calls needing follow-up',count(*) filter(where follow_up_required),
    'Failed reminder attempts',count(*) filter(where direction='outgoing' and intent='appointment_confirmation' and status in ('failed','busy','no_answer')),
    'Staff tasks completed',(select count(*) from public.follow_up_tasks where business_id=p_business and status='completed' and completed_at between since and now())
  ) into report from public.calls where business_id=p_business and provider<>'sarvam_test' and start_time between since and now();
  return report;
end;
$$;
revoke all on function public.monthly_operations(uuid) from public, anon;
grant execute on function public.monthly_operations(uuid) to authenticated;
commit;
