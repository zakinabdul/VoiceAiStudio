-- ONLY in a disposable database after pilot-bootstrap and all migrations.
insert into auth.users(id,email,email_confirmed_at) values
 ('10000000-0000-4000-8000-000000000001','owner@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000002','staff@example.invalid',now());
insert into businesses(id,name) values
 ('20000000-0000-4000-8000-000000000001','Clinic'),
 ('20000000-0000-4000-8000-000000000002','Solar');
insert into business_members(business_id,user_id,role)
 select '20000000-0000-4000-8000-000000000001',id,case when email like 'owner%' then 'owner' else 'staff' end from auth.users;
insert into agents(business_id,name,provider_agent_id,provider_deployment_id,configuration)
 select id,name,name,name||'-dep',jsonb_build_object('pilot_phone',case when name='Clinic' then '+12025550102' else '+12025550103' end) from businesses;

create function fixture_delivery(k text, firm text, changes jsonb) returns jsonb language plpgsql as $$
declare
 a agents;
 receipt uuid;
 v jsonb:='{"provider_call_id":"first","customer_phone":"+12025550101","direction":"incoming","language":"Unknown","status":"unknown","duration_seconds":0,"follow_up_required":false,"provider_deployment_id":"dep","agent_phone":"+12025550102"}';
begin
 select * into strict a from agents where name=firm;
 v:=v||jsonb_build_object('provider_agent_id',firm,'provider_deployment_id',a.provider_deployment_id,'agent_phone',a.configuration->>'pilot_phone')||changes;
 insert into webhook_events(business_id,event_id,event_type,payload,signature_verified)
 values(a.business_id,k,'inbound_call',v,true) on conflict do nothing;
 select id into strict receipt from webhook_events where event_id=k;
 return commit_sarvam_call(receipt,a.id,a.business_id,v,
   jsonb_build_object('title','Call back','description','Request','priority','high','due',now(),
   'createLead',v ? 'category'));
end $$;
set role service_role;
do $$
declare
 x jsonb;
 rich jsonb:='{"status":"completed","language":"Malayalam","intent":"appointment","summary":"Review tomorrow","category":"appointment_request","outcome":"appointment_requested","transcript":[{"role":"user","en_text":"Tomorrow"}],"follow_up_required":true}';
begin
 x:=fixture_delivery('initial','Clinic','{}');
 assert (x->>'new_call')::boolean;
 assert (fixture_delivery('initial','Clinic','{}')->>'duplicate')::boolean;
 assert (select count(*)=0 from follow_up_tasks);
 x:=fixture_delivery('late','Clinic',rich);
 assert (x->>'new_task')::boolean and (x->>'new_lead')::boolean;
 assert (select count(*)=1 from calls where language='Malayalam' and status='completed');
 update follow_up_tasks set status='completed',title='Edited by staff';
 update leads set notes='Staff note';
 perform fixture_delivery('older','Clinic','{"status":"missed","follow_up_required":true}');
 assert (select status='completed' and summary='Review tomorrow' from calls);
 assert (select total_calls=1 from customers);
 assert (select status='completed' and title='Edited by staff' from follow_up_tasks);
 assert (select notes='Staff note' from leads);
 perform fixture_delivery('solar','Solar','{"category":"installation_enquiry","intent":"site_visit","status":"completed","follow_up_required":true}');
 assert (select count(*)=2 from customers where phone='+12025550101');
 assert (select count(*)=2 from leads);
 assert (select count(*)=2 from follow_up_tasks);
 begin
   perform fixture_delivery('spoof','Clinic','{"customer_phone":"+12025550103"}');
   raise exception 'caller reassignment allowed';
 exception when raise_exception then if sqlerrm<>'call binding changed' then raise; end if; end;
end $$;
reset role;
-- Make a durable receipt, force the final task write to fail and retry.
insert into webhook_events(business_id,event_id,event_type,payload,signature_verified)
 select business_id,'retry','inbound_call','{}',true from agents where name='Clinic';
alter table follow_up_tasks add constraint simulate_failure check(false) not valid;
set role service_role;
do $$
declare v jsonb:='{"provider_call_id":"second","category":"service_enquiry","follow_up_required":true}';
begin
 begin
  perform fixture_delivery('retry','Clinic',v);
  raise exception 'expected transaction failure';
 exception when check_violation then null; end;
 assert (select count(*)=2 from calls);
 assert (select count(*)=2 from leads);
 assert (select processing_status='received' from webhook_events where event_id='retry');
end $$;
reset role;
alter table follow_up_tasks drop constraint simulate_failure;
set role service_role;
select fixture_delivery('retry','Clinic','{"provider_call_id":"second","category":"service_enquiry","follow_up_required":true}');
reset role;
set role authenticated;
do $$
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
 assert (select count(id)=2 from calls);
 assert (select count(id)=2 from follow_up_tasks);
 assert (select count(*)=0 from calls c cross join lateral call_private_details(c.business_id,c.id));
 assert not has_column_privilege('authenticated','public.calls','transcript','select');
 assert not has_function_privilege('authenticated','commit_sarvam_call(uuid,uuid,uuid,jsonb,jsonb)','execute');
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 assert (select count(d.transcript)=1 from calls c cross join lateral call_private_details(c.business_id,c.id) d);
end $$;
reset role;

-- Dashboard change checks disclose only the signed-in workspace's counter.
set role authenticated;
set request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
do $$
begin
 assert (select count(*) = 1 and min(revision) > 0 from workspace_activity);
 assert not exists(select from workspace_activity where business_id='20000000-0000-4000-8000-000000000002');
 assert not has_table_privilege('authenticated','workspace_activity','update');
 assert not has_table_privilege('anon','workspace_activity','select');
end $$;
reset role;

begin;
create temporary table prior_activity as select * from workspace_activity;
update calls set summary='Synthetic late summary' where business_id='20000000-0000-4000-8000-000000000001';
set constraints all immediate;
do $$
begin
 assert (select a.revision > p.revision from workspace_activity a join prior_activity p using (business_id)
         where business_id='20000000-0000-4000-8000-000000000001');
 assert (select a.revision = p.revision from workspace_activity a join prior_activity p using (business_id)
         where business_id='20000000-0000-4000-8000-000000000002');
end $$;
rollback;
