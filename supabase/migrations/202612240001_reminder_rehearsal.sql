-- Phase 4 rehearsal. Only immutable synthetic booking receipts can be selected.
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
  attempt uuid;
  attempt_key text;
  result text;
  label text;
  review boolean;
begin
  select c.* into booking from public.calls c
    join public.business_members m on m.business_id = c.business_id
    where c.id = p_booking and m.user_id = auth.uid() and m.role in ('owner','admin')
    and c.provider = 'sarvam_test' and c.direction = 'incoming'
    and c.customer_phone in ('+12025550131','+12025550132')
    and c.provider_call_id ~ '^callwell-rehearsal:[0-9]{4}-[0-9]{2}-[0-9]{2}:(10:00|11:30|15:00)$'
    for update of c;
  if not found then raise exception 'Test booking unavailable'; end if;
  slot := (split_part(booking.provider_call_id, ':', 2) || ' ' ||
           right(booking.provider_call_id,5) || '+05:30')::timestamptz;
  if p_action = 'save' and p_answer in ('confirmed','no_answer','wrong_person','cancellation_requested','reschedule_requested') and p_verified is not null and p_consent is not null and p_cancelled is not null then
    update public.calls set raw_metadata = coalesce(raw_metadata, '{}'::jsonb)
      || jsonb_build_object('reminder_config', jsonb_build_object('consent',p_consent,'cancelled',p_cancelled,'answer',p_answer,'verified',p_verified))
      where id = booking.id;
    return jsonb_build_object('message','Test booking settings saved.');
  end if;
  if p_action is distinct from 'run' or p_clock is null or p_verified is null or p_answer is null or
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
  if found then return jsonb_build_object('id',attempt,'message','Already rehearsed · existing attempt.'); end if;
  result := case when p_answer in ('wrong_person','no_answer') then p_answer
                 when p_verified then p_answer else 'identity_unverified' end;
  label := case result when 'confirmed' then 'Appointment confirmed.'
    when 'no_answer' then 'No answer.'
    when 'wrong_person' then 'Wrong person. No appointment details disclosed.'
    when 'identity_unverified' then 'Identity unverified. No appointment details disclosed.'
    when 'cancellation_requested' then 'Cancellation requested. Staff review required.'
    else 'Reschedule requested. Staff review required.' end;
  review := result in ('cancellation_requested','reschedule_requested');
  insert into public.calls(business_id,provider,provider_call_id,customer_phone,direction,
    start_time,end_time,status,intent,outcome,summary,follow_up_required,raw_metadata)
  values(booking.business_id,'sarvam_test',attempt_key,booking.customer_phone,'outgoing',
    now(),now(),case when result='no_answer' then 'no_answer' else 'completed' end,
    'appointment_confirmation',case when review then 'follow_up_required' when result='confirmed' then 'successfully_handled' else 'unresolved' end,
    'Reminder rehearsal · ' || label,review,jsonb_build_object('booking_call_id',booking.id,'reminder_result',result,'simulated_time',p_clock))
  returning id into attempt;
  return jsonb_build_object('id',attempt,'message',label);
end;
$$;
revoke all on function public.rehearse_booking_reminder(uuid,text,boolean,boolean,timestamptz,text,boolean) from public, anon, authenticated;
create or replace function public.save_rehearsal_reminder(p_booking uuid,p_consent boolean,p_cancelled boolean,p_answer text,p_verified boolean)
returns jsonb language sql security definer set search_path = '' as $$
 select public.rehearse_booking_reminder(p_booking,'save',p_consent,p_cancelled,null,p_answer,p_verified);
$$;
revoke all on function public.save_rehearsal_reminder(uuid,boolean,boolean,text,boolean) from public,anon;
grant execute on function public.save_rehearsal_reminder(uuid,boolean,boolean,text,boolean) to authenticated;


-- A single manual scheduler for this workspace's synthetic booking receipts.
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
    and c.provider_call_id ~ '^callwell-rehearsal:[0-9]{4}-[0-9]{2}-[0-9]{2}:(10:00|11:30|15:00)$';
  if tenant is null then raise exception 'Test booking unavailable'; end if;
  for item in select c.id, c.raw_metadata->'reminder_config' as config from public.calls c
    where c.business_id=tenant and c.provider='sarvam_test' and c.direction='incoming'
    and (c.id=p_booking or c.raw_metadata ? 'reminder_config')
    and c.provider_call_id ~ '^callwell-rehearsal:[0-9]{4}-[0-9]{2}-[0-9]{2}:(10:00|11:30|15:00)$'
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

create or replace function public.review_rehearsal_reminder(p_attempt uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.calls c set follow_up_required=false,
    raw_metadata=c.raw_metadata || jsonb_build_object('reviewed_at',now(),'reviewed_by',auth.uid())
    where c.id=p_attempt and c.provider='sarvam_test' and c.direction='outgoing'
    and c.provider_call_id like 'callwell-rehearsal:reminder:%' and c.follow_up_required
    and c.raw_metadata->>'reminder_result' in ('reschedule_requested','cancellation_requested')
    and exists(select from public.business_members m where m.business_id=c.business_id and m.user_id=auth.uid());
  return found;
end;
$$;
revoke all on function public.review_rehearsal_reminder(uuid) from public,anon;
grant execute on function public.review_rehearsal_reminder(uuid) to authenticated;
