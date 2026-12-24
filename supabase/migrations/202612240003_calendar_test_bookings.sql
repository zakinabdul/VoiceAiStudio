begin;
create table public.calendar_test_bookings (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses on delete cascade,
 calendar_id text not null, slot timestamptz not null, caller text not null check(caller in ('A','B')),
 state text not null default 'pending' check(state in ('pending','confirmed')),
 lease uuid, lease_until timestamptz,
 call_id uuid references public.calls on delete set null,
 task_id uuid references public.follow_up_tasks on delete set null,
 unique(calendar_id,slot)
);
alter table public.calendar_test_bookings enable row level security;
revoke all on public.calendar_test_bookings from public,anon,authenticated;
grant select,insert,update,delete on public.calendar_test_bookings to service_role;

create function public.claim_calendar_test(p_business uuid,p_calendar text,p_slot timestamptz,p_caller text,p_lease uuid)
returns jsonb language plpgsql set search_path=public as $$
declare b calendar_test_bookings%rowtype;
begin
 insert into calendar_test_bookings(business_id,calendar_id,slot,caller)
 values(p_business,p_calendar,p_slot,p_caller) on conflict(calendar_id,slot) do nothing;
 select * into strict b from calendar_test_bookings where calendar_id=p_calendar and slot=p_slot for update;
 if b.business_id<>p_business or b.caller<>p_caller then return jsonb_build_object('status','taken'); end if;
 if b.state='confirmed' then return jsonb_build_object('status','confirmed','call',b.call_id); end if;
 if b.lease_until>now() then return jsonb_build_object('status','processing'); end if;
 update calendar_test_bookings set lease=p_lease,lease_until=now()+interval '2 minutes' where id=b.id;
 return jsonb_build_object('status','claimed','id',b.id);
end; $$;

create function public.finish_calendar_test(p_id uuid,p_lease uuid,p_result text)
returns uuid language plpgsql set search_path=public as $$
declare b calendar_test_bookings%rowtype; receipt uuid; task uuid; note text;
begin
 select * into strict b from calendar_test_bookings where id=p_id and lease=p_lease for update;
 if p_result='busy' and b.task_id is null then
   delete from calendar_test_bookings where id=b.id;
   return null;
 end if;
 if p_result not in ('confirmed','review','busy') then raise exception 'Invalid result'; end if;
 note := 'Test appointment · Caller ' || b.caller || ' · ' || to_char(b.slot at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') || ' IST';
 if p_result='confirmed' then
   insert into calls(business_id,provider,provider_call_id,customer_phone,direction,start_time,status,intent,outcome,summary)
   values(b.business_id,'sarvam_test','callwell-rehearsal:calendar:'||b.id,
     case b.caller when 'A' then '+12025550131' else '+12025550132' end,'incoming',now(),'completed','book_appointment','successfully_handled',note||' · confirmed in Google Calendar')
   returning id into receipt;
   update calendar_test_bookings set state='confirmed',call_id=receipt,lease=null,lease_until=null where id=b.id;
   update follow_up_tasks set status='completed',completed_at=now() where id=b.task_id and business_id=b.business_id and status in ('pending','overdue');
 else
   task:=b.task_id;
   if task is null then
     insert into follow_up_tasks(business_id,title,description,due_date) values(b.business_id,'Test calendar booking needs review',note||'. Check the test calendar before confirming.',now()) returning id into task;
   end if;
   update calendar_test_bookings set task_id=task,lease=null,lease_until=null where id=b.id;
 end if;
 return receipt;
end; $$;
revoke all on function public.claim_calendar_test(uuid,text,timestamptz,text,uuid), public.finish_calendar_test(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.claim_calendar_test(uuid,text,timestamptz,text,uuid), public.finish_calendar_test(uuid,uuid,text) to service_role;
commit;
