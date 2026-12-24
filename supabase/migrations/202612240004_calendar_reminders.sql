begin;
alter table public.calendar_test_bookings
  add column reminder_call_id uuid references public.calls on delete set null,
  add constraint calendar_test_receipt_unique unique(call_id);

-- Only the booking time, fictional caller and linked receipts are exposed to members.
create function public.test_appointments(p_business uuid, p_receipt uuid default null)
returns table (booking_id uuid, starts_at timestamptz, caller text, state text, receipt uuid,
  task uuid, reminder uuid, reminder_summary text, review_required boolean, cancelled boolean, consent boolean)
language sql stable security definer set search_path='' as $$
  select b.id, b.slot, b.caller, b.state, c.id, b.task_id, r.id, r.summary, r.follow_up_required,
    coalesce(c.raw_metadata->'reminder_config'->>'cancelled'='true',false),
    coalesce(c.raw_metadata->'reminder_config'->>'consent'='true',false)
  from public.calendar_test_bookings b
  left join public.calls c on c.id=b.call_id and c.business_id=b.business_id and c.provider='sarvam_test'
  left join public.calls r on r.id=b.reminder_call_id and r.business_id=b.business_id and r.provider='sarvam_test'
  where b.business_id=p_business and (p_receipt is null or b.call_id=p_receipt) and exists (
    select 1 from public.business_members m where m.business_id=b.business_id and m.user_id=auth.uid()
  )
  order by b.slot desc, b.id limit 100;
$$;
revoke all on function public.test_appointments(uuid,uuid) from public,anon;
grant execute on function public.test_appointments(uuid,uuid) to authenticated;

create or replace function public.rehearse_booking_reminder(
  p_booking uuid, p_action text, p_consent boolean, p_cancelled boolean,
  p_clock timestamptz, p_answer text, p_verified boolean
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  booking public.calls%rowtype;
  config jsonb;
  slot timestamptz;
  calendar_booking uuid;
  attempt uuid;
  attempt_key text;
  result text;
  label text;
  review boolean;
begin
  select c.* into booking from public.calls c
    where c.id = p_booking and (p_action = 'scheduled' or exists (
      select 1 from public.business_members m where m.business_id=c.business_id
      and m.user_id=auth.uid() and m.role in ('owner','admin')
    ))
    and c.provider = 'sarvam_test' and c.direction = 'incoming'
    and c.customer_phone in ('+12025550131','+12025550132')
    for update of c;
  if not found then raise exception 'Test booking unavailable'; end if;
  if booking.provider_call_id ~ '^callwell-rehearsal:[0-9]{4}-[0-9]{2}-[0-9]{2}:(10:00|11:30|15:00)$' then
    slot := (split_part(booking.provider_call_id, ':', 2) || ' ' ||
             right(booking.provider_call_id,5) || '+05:30')::timestamptz;
  else
    select b.id, b.slot into calendar_booking, slot from public.calendar_test_bookings b
      where b.business_id=booking.business_id and b.call_id=booking.id and b.state='confirmed'
      and booking.provider_call_id='callwell-rehearsal:calendar:' || b.id
      and booking.customer_phone=case b.caller when 'A' then '+12025550131' else '+12025550132' end;
    if not found then raise exception 'Test booking unavailable'; end if;
  end if;
  if p_action='scheduled' and calendar_booking is null then raise exception 'Calendar booking required'; end if;
  if p_action = 'save' and p_answer in ('confirmed','no_answer','wrong_person','cancellation_requested','reschedule_requested') and p_verified is not null and p_consent is not null and p_cancelled is not null then
    update public.calls set raw_metadata = coalesce(raw_metadata, '{}'::jsonb)
      || jsonb_build_object('reminder_config', jsonb_build_object('consent',p_consent,'cancelled',p_cancelled,'answer',p_answer,'verified',p_verified))
      where id = booking.id;
    return jsonb_build_object('message','Test booking settings saved.');
  end if;
  if p_action is null or p_action not in ('run','scheduled') or p_clock is null or p_verified is null or p_answer is null or
     p_answer not in ('confirmed','no_answer','wrong_person','cancellation_requested','reschedule_requested') then
    raise exception 'Invalid rehearsal input';
  end if;
  config := booking.raw_metadata->'reminder_config';
  if config->>'cancelled' = 'true' then return jsonb_build_object('message','Skipped · booking cancelled.'); end if;
  if (config->>'consent') is distinct from 'true' then return jsonb_build_object('message','Skipped · reminder permission required.'); end if;
  if p_clock < slot - interval '24 hours' or p_clock >= slot then
    return jsonb_build_object('message','Skipped · outside the 24-hour reminder window.');
  end if;
  -- A rehearsal booking has one immutable slot version. The compound calls
  -- uniqueness constraint scopes this attempt key to its workspace/provider.
  attempt_key := 'callwell-rehearsal:reminder:' || booking.id || ':' || booking.provider_call_id || ':24h';
  select id into attempt from public.calls where business_id = booking.business_id
    and provider = 'sarvam_test' and provider_call_id = attempt_key;
  if found then
    if calendar_booking is not null then
      update public.calendar_test_bookings set reminder_call_id=attempt where id=calendar_booking;
    end if;
    return jsonb_build_object('id',attempt,'message','Already rehearsed · existing attempt.');
  end if;
  result := case when p_answer in ('wrong_person','no_answer') then p_answer
                 when p_verified then p_answer else 'identity_unverified' end;
  label := case result when 'confirmed' then 'Appointment confirmed.'
    when 'no_answer' then 'No answer.'
    when 'wrong_person' then 'Wrong person. No appointment details disclosed.'
    when 'identity_unverified' then 'Identity unverified. No appointment details disclosed.'
    when 'cancellation_requested' then 'Cancellation requested. Staff review required.'
    else 'Reschedule requested. Staff review required.' end;
  if calendar_booking is not null and result not in ('wrong_person','identity_unverified','no_answer') then
    label := label || ' Test appointment · ' || to_char(slot at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') || ' IST.';
  end if;
  review := result in ('cancellation_requested','reschedule_requested');
  insert into public.calls(business_id,provider,provider_call_id,customer_phone,direction,
    start_time,end_time,status,intent,outcome,summary,follow_up_required,raw_metadata)
  values(booking.business_id,'sarvam_test',attempt_key,booking.customer_phone,'outgoing',
    now(),now(),case when result='no_answer' then 'no_answer' else 'completed' end,
    'appointment_confirmation',case when review then 'follow_up_required' when result='confirmed' then 'successfully_handled' else 'unresolved' end,
    'Reminder rehearsal · ' || label,review,jsonb_build_object('booking_call_id',booking.id,'reminder_result',result,'simulated_time',p_clock))
  returning id into attempt;
  if calendar_booking is not null then
    update public.calendar_test_bookings set reminder_call_id=attempt where id=calendar_booking;
  end if;
  return jsonb_build_object('id',attempt,'message',label);
end;
$$;
revoke all on function public.rehearse_booking_reminder(uuid,text,boolean,boolean,timestamptz,text,boolean) from public, anon, authenticated, service_role;

create or replace function public.run_rehearsal_reminders(p_booking uuid,p_clock timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  tenant uuid;
  item record;
  selected jsonb;
  result jsonb;
begin
  select c.business_id into tenant from public.calls c join public.business_members m
    on m.business_id=c.business_id where c.id=p_booking and m.user_id=auth.uid()
    and m.role in ('owner','admin') and c.provider='sarvam_test'
    and (c.provider_call_id ~ '^callwell-rehearsal:[0-9]{4}-[0-9]{2}-[0-9]{2}:(10:00|11:30|15:00)$' or exists (
      select 1 from public.calendar_test_bookings b where b.call_id=c.id and b.business_id=c.business_id
      and b.state='confirmed' and c.provider_call_id='callwell-rehearsal:calendar:' || b.id
    ));
  if tenant is null then raise exception 'Test booking unavailable'; end if;
  for item in select c.id, c.raw_metadata->'reminder_config' as config from public.calls c
    where c.business_id=tenant and c.provider='sarvam_test' and c.direction='incoming'
    and (c.id=p_booking or c.raw_metadata ? 'reminder_config')
    and (c.provider_call_id ~ '^callwell-rehearsal:[0-9]{4}-[0-9]{2}-[0-9]{2}:(10:00|11:30|15:00)$' or exists (
      select 1 from public.calendar_test_bookings b where b.call_id=c.id and b.business_id=c.business_id
      and b.state='confirmed' and c.provider_call_id='callwell-rehearsal:calendar:' || b.id
    ))
    order by c.id for update
  loop
    result := public.rehearse_booking_reminder(item.id,'run',null,null,p_clock,
      coalesce(item.config->>'answer','no_answer'),coalesce((item.config->>'verified')::boolean,false));
    if item.id=p_booking then selected := result; end if;
  end loop;
  return selected;
end;
$$;
revoke all on function public.run_rehearsal_reminders(uuid,timestamptz) from public,anon;
grant execute on function public.run_rehearsal_reminders(uuid,timestamptz) to authenticated;


-- Optional clock-driven rehearsal. The private helper still checks the locked
-- booking, permission, cancellation, time and existing attempt before writing.
create function public.run_due_test_reminders()
returns integer language plpgsql security definer set search_path='' as $$
declare
  item record;
  reply jsonb;
  processed integer := 0;
begin
  for item in
    select c.id, c.raw_metadata->'reminder_config' as config
    from public.calendar_test_bookings b
    join public.calls c on c.id=b.call_id and c.business_id=b.business_id
    where b.state='confirmed' and b.reminder_call_id is null
    and b.slot>now() and b.slot<=now()+interval '24 hours'
    and c.provider='sarvam_test' and c.direction='incoming'
    and c.raw_metadata->'reminder_config'->>'consent'='true'
    and c.raw_metadata->'reminder_config'->>'cancelled'='false'
    order by c.id for update of c skip locked
  loop
    reply := public.rehearse_booking_reminder(item.id,'scheduled',null,null,now(),
      item.config->>'answer', (item.config->>'verified')::boolean);
    if reply ? 'id' then processed:=processed+1; end if;
  end loop;
  return processed;
end;
$$;
revoke all on function public.run_due_test_reminders() from public,anon,authenticated;
grant execute on function public.run_due_test_reminders() to service_role;
-- One fictional callback per interaction. Store only the reason and a synthetic caller.
create table public.test_handoffs (
  business_id uuid not null references public.businesses on delete cascade,
  interaction_key text not null,
  task_id uuid references public.follow_up_tasks on delete set null,
  primary key (business_id, interaction_key)
);
alter table public.test_handoffs enable row level security;
revoke all on public.test_handoffs from public,anon,authenticated;
grant select,insert,update on public.test_handoffs to service_role;

create function public.request_test_callback(p_business uuid,p_key text,p_reason text,p_caller text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare task uuid;
begin
  if p_reason not in ('medical','callback') or p_caller not in ('A','B') or
     p_key is null or length(p_key)<>64 then raise exception 'Invalid callback'; end if;
  insert into public.test_handoffs(business_id,interaction_key) values(p_business,p_key)
    on conflict do nothing;
  select task_id into strict task from public.test_handoffs
    where business_id=p_business and interaction_key=p_key for update;
  if task is not null then return task; end if;
  insert into public.follow_up_tasks(business_id,title,description,due_date)
  values(p_business, 'Test callback · Caller ' || p_caller,
    case when p_reason='medical' then 'Fictional medical question. Refer to clinic staff.'
         else 'Fictional caller requested a callback.' end, now())
  returning id into task;
  update public.test_handoffs set task_id=task where business_id=p_business and interaction_key=p_key;
  return task;
end;
$$;
revoke all on function public.request_test_callback(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.request_test_callback(uuid,text,text,text) to service_role;
commit;
