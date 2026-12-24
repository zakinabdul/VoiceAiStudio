-- Disposable test database with all migrations. All fixtures roll back.
begin;
do $$
declare
  owner_id uuid := gen_random_uuid();
  staff_id uuid := gen_random_uuid();
  tenant uuid;
  booking uuid;
  reply jsonb;
  attempt uuid;
  answer text;
  scheduled timestamptz := '2026-12-28 09:00+05:30';
begin
  insert into auth.users(id,email) values(owner_id,'reminder-owner@example.test'),(staff_id,'reminder-staff@example.test');
  insert into public.businesses(name) values('Reminder test') returning id into tenant;
  insert into public.business_members(business_id,user_id,role) values(tenant,owner_id,'owner'),(tenant,staff_id,'staff');
  foreach answer in array array['confirmed','no_answer','wrong_person','cancellation_requested','reschedule_requested','identity_unverified'] loop
    perform set_config('request.jwt.claim.sub',owner_id::text,true);
    insert into public.calls(business_id,provider,provider_call_id,customer_phone)
      values(tenant,'sarvam_test','callwell-rehearsal:2026-12-28:10:00','+12025550131') returning id into booking;
    assert public.run_rehearsal_reminders(booking,scheduled)->>'message' like '%permission%';
    perform public.save_rehearsal_reminder(booking,true,true,'confirmed',true);
    assert public.run_rehearsal_reminders(booking,scheduled)->>'message' like '%cancelled%';
    perform public.save_rehearsal_reminder(booking,true,false,
      case when answer='identity_unverified' then 'confirmed' else answer end, answer<>'identity_unverified');
    assert public.run_rehearsal_reminders(booking,scheduled + interval '1 hour')->>'message' like '%outside%';
    assert public.run_rehearsal_reminders(booking,scheduled - interval '24 hours')->>'message' like '%outside%';
    reply := public.run_rehearsal_reminders(booking,scheduled);
    attempt := (reply->>'id')::uuid;
    assert attempt is not null;
    assert (public.run_rehearsal_reminders(booking,scheduled)->>'id')::uuid=attempt;
    assert (select raw_metadata->>'reminder_result'=answer from public.calls where id=attempt);
    perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
    assert not public.review_rehearsal_reminder(attempt);
    perform set_config('request.jwt.claim.sub',staff_id::text,true);
    begin
      perform public.run_rehearsal_reminders(booking,scheduled);
      raise exception 'Staff scheduled a reminder';
    exception when raise_exception then
      if sqlerrm <> 'Test booking unavailable' then raise; end if;
    end;
    assert public.review_rehearsal_reminder(attempt) = (answer in ('cancellation_requested','reschedule_requested'));
    assert not public.review_rehearsal_reminder(attempt);
    delete from public.calls where id=booking;
  end loop;
  assert (select count(*)=6 from public.calls where business_id=tenant and direction='outgoing');
end;
$$;
rollback;
