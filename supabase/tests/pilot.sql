-- Synthetic integration test for a disposable PostgreSQL database only.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('10000000-0000-4000-8000-000000000001','operator@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000002','owner@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000003','solar@example.invalid',null);
set local role service_role;
do $$
declare
 actor uuid:='10000000-0000-4000-8000-000000000001';
 a uuid; b uuid; code uuid;
 cfg jsonb:='{"agent":"agent-a","workspace":"workspace-a","deployment":"dep-a","phone":"+12025550111","languages":["Malayalam","English"],"hours":"9 to 5","faq":"Directions","booking":"Request only","calendar":"staff","fallback":"+12025550112"}';
begin
 a:=public.pilot_change(actor,'create',null,null,'{"name":"Dental","industry":"Clinic"}');
 b:=public.pilot_change(actor,'create',null,null,'{"name":"Solar","industry":"Solar"}');
 perform set_config('test.a',a::text,true),set_config('test.b',b::text,true);
 perform public.pilot_change(actor,'save',a,1,cfg);
 assert (select status='draft' from public.agents where business_id=a);
 begin
  perform public.pilot_change(actor,'save',b,1,cfg);
  raise exception 'duplicate accepted';
 exception when unique_violation then null; end;
 begin
  perform public.pilot_change(actor,'save',b,1,cfg||'{"agent":"agent-b","deployment":"dep-b"}');
  raise exception 'number reused';
 exception when unique_violation then null; end;
 begin
  perform public.pilot_change(actor,'activate',a,2,'{}');
  raise exception 'early activation';
 exception when raise_exception then assert sqlerrm='invalid transition'; end;
 perform public.pilot_change(actor,'invite',a,2,'{"email":"owner@example.invalid"}');
 select owner_code into code from public.pilot_setups where business_id=a;
 perform public.pilot_change(actor,'revoke',a,3,'{}');
 assert not exists(select from public.pilot_setups where owner_code=code);
 perform public.pilot_change(actor,'invite',a,4,'{"email":"owner@example.invalid"}');
 perform public.pilot_change(actor,'invite',b,1,'{"email":"solar@example.invalid"}');
 perform set_config('test.code',(select owner_code::text from public.pilot_setups where business_id=a),true);
 perform set_config('test.solar',(select owner_code::text from public.pilot_setups where business_id=b),true);
 insert into public.customers(business_id,phone,name) values (a,'+12025550176','A'),(b,'+12025550176','B');
 perform set_config('test.foreign_id',(select id::text from public.customers where business_id=b),true);
end;
$$;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000003';
do $$
begin
 begin perform public.claim_pilot_owner(current_setting('test.solar')::uuid);
 raise exception 'unverified joined'; exception when raise_exception then assert sqlerrm='Invitation unavailable'; end;
end;
$$;
reset role;
update auth.users set email_confirmed_at=now() where email='solar@example.invalid';
set local role authenticated;
do $$
begin
 begin perform public.claim_pilot_owner(current_setting('test.code')::uuid);
 raise exception 'wrong user joined'; exception when raise_exception then assert sqlerrm='Invitation unavailable'; end;
 perform public.claim_pilot_owner(current_setting('test.solar')::uuid);
 assert (select count(*)=1 from public.customers);
 assert (select name='B' from public.customers);
end;
$$;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
do $$
begin
 assert not has_function_privilege(current_user,'public.create_business_workspace(text,text,text,text)','execute');
 assert not has_function_privilege(current_user,'public.pilot_change(uuid,text,uuid,integer,jsonb)','execute');
 assert not has_table_privilege(current_user,'public.pilot_setups','select');
 perform public.claim_pilot_owner(current_setting('test.code')::uuid);
 assert (select count(*)=1 from public.customers);
 assert (select name='A' from public.customers);
 begin perform public.claim_pilot_owner(current_setting('test.code')::uuid);
 raise exception 'replay'; exception when raise_exception then assert sqlerrm='Invitation unavailable'; end;
 begin insert into public.leads(business_id,summary,customer_id) values(current_setting('test.a')::uuid,'test',current_setting('test.foreign_id')::uuid);
 raise exception 'wrong tenant'; exception when raise_exception then assert sqlerrm='Invalid workspace link'; end;
 insert into public.business_invitations(business_id,email,role,invited_by)
 values(current_setting('test.a')::uuid,'staff@example.invalid','staff',auth.uid());
end;
$$;
reset role;
insert into auth.users(id,email) values('10000000-0000-4000-8000-000000000004','staff@example.invalid');
do $$begin assert not exists(select from public.business_members where user_id='10000000-0000-4000-8000-000000000004');end;$$;
update auth.users set email_confirmed_at=now() where email='staff@example.invalid';
set local role authenticated;
do $$begin
 assert (select count(*)=2 from public.business_members);
 begin update public.business_members set role='owner' where role='staff';
 raise exception 'escalation';exception when insufficient_privilege then null; end;
 update public.business_members set role='admin' where role='staff';
 assert (select count(*)=1 from public.business_members where role='admin');
end;$$;
set local role service_role;
do $$
declare a uuid:=current_setting('test.a')::uuid; actor uuid:='10000000-0000-4000-8000-000000000001';
begin
 begin perform public.pilot_change(actor,'verify',a,5,'{}');
 raise exception 'stale edit'; exception when raise_exception then assert sqlerrm='stale setup';end;
 perform public.pilot_change(actor,'verify',a,6,'{"tested":true,"provider":true,"business":true,"terms":true,"evidence":"SQL simulation only"}');
 perform public.pilot_change(actor,'activate',a,7,'{}');
 assert (select status='active' from public.agents where business_id=a);
 perform public.pilot_change(actor,'pause',a,8,'{}');
 assert (select status='paused' from public.agents where business_id=a);
 assert (select verified_at is null from public.pilot_setups where business_id=a);
end;$$;
rollback;
