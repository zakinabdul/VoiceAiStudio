-- Apply after the initial and analysis migrations in a staging project first.
begin;

-- Fail the transaction on ambiguous legacy bindings. Never silently reassign them.
create unique index agents_sarvam_global on public.agents(provider_agent_id)
 where provider='sarvam';
create unique index agents_sarvam_deployment on public.agents(provider_deployment_id)
 where provider='sarvam' and provider_deployment_id is not null;
create unique index agents_sarvam_number on public.agents((configuration->>'pilot_phone'))
 where provider='sarvam' and configuration ? 'pilot_phone';

create table public.pilot_setups (
 business_id uuid primary key references public.businesses on delete cascade,
 revision integer not null default 1,
 state text not null default 'draft' check(state in ('draft','active','paused')),
 settings jsonb not null default '{}',
 agent_id uuid unique references public.agents(id) on delete no action deferrable initially deferred,
 owner_email text,
 owner_code uuid unique,
 expires_at timestamptz,
 accepted_by uuid references public.profiles on delete set null,
 verified_at timestamptz,
 evidence text,
 updated_at timestamptz not null default now()
);
alter table public.pilot_setups enable row level security;
revoke all on public.pilot_setups from public,anon,authenticated;
grant select,insert,update,delete on public.pilot_setups to service_role;

-- Only the operator backend provisions workspaces and routes.
revoke execute on function public.create_business_workspace(text,text,text,text) from public,anon,authenticated;
drop policy agents_manage_admins on public.agents;
drop policy members_manage_admins on public.business_members;
drop policy invitations_manage_admins on public.business_invitations;
drop policy invitations_select_members on public.business_invitations;
create policy pilot_team_invites on public.business_invitations for all to authenticated
 using(public.has_business_role(business_id,array['owner']))
 with check(public.has_business_role(business_id,array['owner']) and invited_by=auth.uid());
revoke insert,delete,update on public.business_members from public,anon,authenticated;
grant update(role) on public.business_members to authenticated;
create policy pilot_team_roles on public.business_members for update to authenticated
 using(role <> 'owner' and public.has_business_role(business_id,array['owner']))
 with check(role in ('staff','admin') and public.has_business_role(business_id,array['owner']));
-- Clients may not manufacture imported calls or change signed facts.
drop policy calls_insert_members on public.calls;
drop policy calls_update_members on public.calls;
drop policy audit_logs_insert_members on public.audit_logs;

-- Existing foreign keys check existence but not whether the parent belongs to this business.
create function public.check_pilot_links() returns trigger
language plpgsql set search_path='' as $$
begin
 if (new.assigned_to is not null and not exists(select from public.business_members where user_id=new.assigned_to and business_id=new.business_id))
 or (new.customer_id is not null and not exists(select from public.customers where id=new.customer_id and business_id=new.business_id))
 or (new.call_id is not null and not exists(select from public.calls where id=new.call_id and business_id=new.business_id and provider<>'sarvam_test'))
 then raise exception 'Invalid workspace link'; end if;
 if tg_table_name='follow_up_tasks' then
   if new.lead_id is not null and not exists(select from public.leads where id=new.lead_id and business_id=new.business_id)
   then raise exception 'Invalid workspace lead'; end if;
 end if;
 return new;
end;
$$;
create trigger leads_pilot_links before insert or update of business_id,assigned_to,customer_id,call_id on public.leads
 for each row execute function public.check_pilot_links();
create trigger tasks_pilot_links before insert or update of business_id,assigned_to,customer_id,call_id,lead_id on public.follow_up_tasks
 for each row execute function public.check_pilot_links();

-- Never join a team before email verification. Owner invitations use a separate code.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles (id,full_name,email)
 values(new.id,coalesce(new.raw_user_meta_data->>'full_name',split_part(new.email,'@',1)),new.email)
 on conflict(id) do update set email=excluded.email;
 if new.email_confirmed_at is not null
 and not exists(select from public.business_members where user_id=new.id)
 and (select count(*) from public.business_invitations where lower(email)=lower(new.email) and status='pending')=1
 and not exists(select from public.pilot_setups where owner_email=lower(new.email) and owner_code is not null and expires_at>now()) then
   with accepted as (
     update public.business_invitations set status='accepted'
     where lower(email)=lower(new.email) and status='pending' returning business_id,role
   ) insert into public.business_members(business_id,user_id,role)
     select business_id,new.id,role from accepted;
 end if;
 return new;
end;
$$;
create trigger pilot_verified_signup after update of email_confirmed_at on auth.users
 for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
 execute function public.handle_new_user();

create function public.claim_pilot_owner(p_code uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 verified text;
 bid uuid;
begin
 select lower(email) into verified from auth.users
 where id=uid and email_confirmed_at is not null for update;
 if verified is null or exists(select from public.business_members where user_id=uid)
 then raise exception 'Invitation unavailable'; end if;
 update public.pilot_setups set accepted_by=uid,owner_code=null,expires_at=null,
 revision=revision+1,updated_at=now()
 where owner_code=p_code and owner_email=verified and accepted_by is null and expires_at>now()
 returning business_id into bid;
 if bid is null then raise exception 'Invitation unavailable'; end if;
 insert into public.business_members(business_id,user_id,role) values(bid,uid,'owner');
 insert into public.audit_logs(business_id,user_id,action,resource_type) values(bid,uid,'owner.accept','pilot');
 return bid;
end;
$$;
revoke all on function public.claim_pilot_owner(uuid) from public,anon;
grant execute on function public.claim_pilot_owner(uuid) to authenticated;

-- Executable by the service role only after the server verifies the operator allowlist.
create function public.pilot_change(p_actor uuid,p_action text,p_business uuid,p_revision integer,p_data jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
 s public.pilot_setups%rowtype;
 bid uuid:=p_business;
 cfg jsonb;
 agent uuid;
begin
 if p_action='create' then
   insert into public.businesses(name,industry) values(p_data->>'name',p_data->>'industry') returning id into bid;
   insert into public.pilot_setups(business_id) values(bid);
 else
   select * into s from public.pilot_setups where business_id=bid for update;
   if not found or s.revision is distinct from p_revision then raise exception 'stale setup'; end if;
   if p_action='save' and s.state<>'active' then
     cfg:=p_data;
     agent:=s.agent_id;
     if coalesce(cfg->>'agent','')<>'' then
       if agent is null then
         insert into public.agents(business_id,provider,provider_agent_id,name,status)
         values(bid,'sarvam',cfg->>'agent','AI receptionist','draft') returning id into agent;
       end if;
       update public.agents set provider_agent_id=cfg->>'agent',
         provider_deployment_id=nullif(cfg->>'deployment',''),
         configuration=jsonb_strip_nulls(jsonb_build_object('pilot_workspace',nullif(cfg->>'workspace',''),'pilot_phone',nullif(cfg->>'phone',''))),
         supported_languages=array(select jsonb_array_elements_text(cfg->'languages')),status='draft'
         where id=agent and business_id=bid;
     elsif agent is not null then raise exception 'agent required'; end if;
     update public.pilot_setups set settings=cfg,agent_id=agent,state='draft',verified_at=null,evidence=null where business_id=bid;
   elsif p_action='invite' and s.accepted_by is null then
     if exists(select from public.profiles p join public.business_members m on m.user_id=p.id where lower(p.email)=p_data->>'email')
     then raise exception 'existing member'; end if;
     update public.pilot_setups set owner_email=p_data->>'email',owner_code=gen_random_uuid(),expires_at=now()+interval '7 days' where business_id=bid;
   elsif p_action='revoke' and s.accepted_by is null then
     update public.pilot_setups set owner_code=null,expires_at=null,owner_email=null where business_id=bid;
   elsif p_action='verify' and s.state<>'active' then
     if s.agent_id is null or exists(select from unnest(array['agent','workspace','deployment','phone','hours','faq','booking','calendar','fallback']) k
       where nullif(trim(s.settings->>k),'') is null)
       or coalesce(jsonb_array_length(s.settings->'languages'),0)=0
       or coalesce(length(trim(p_data->>'evidence')),0)<10
       or not (p_data @> '{"provider":true,"terms":true,"business":true,"tested":true}'::jsonb)
     then raise exception 'incomplete verification'; end if;
     update public.pilot_setups set verified_at=now(),evidence=p_data->>'evidence' where business_id=bid;
   elsif p_action='activate' and s.state<>'active' and s.verified_at is not null
     and exists(select from public.business_members where business_id=bid and user_id=s.accepted_by and role='owner') then
     update public.agents set status='active' where id=s.agent_id and business_id=bid
       and provider='sarvam' and provider_agent_id=s.settings->>'agent'
       and provider_deployment_id=s.settings->>'deployment'
       and configuration->>'pilot_workspace'=s.settings->>'workspace'
       and configuration->>'pilot_phone'=s.settings->>'phone';
     if not found then raise exception 'mapping changed'; end if;
     update public.pilot_setups set state='active' where business_id=bid;
   elsif p_action='pause' and s.state='active' then
     update public.agents set status='paused' where id=s.agent_id and business_id=bid;
     update public.pilot_setups set state='paused',verified_at=null,evidence=null where business_id=bid;
   else raise exception 'invalid transition';
   end if;
   update public.pilot_setups set revision=revision+1,updated_at=now() where business_id=bid;
 end if;
 insert into public.audit_logs(business_id,user_id,action,resource_type) values(bid,p_actor,'operator.'||p_action,'pilot');
 return bid;
end;
$$;
revoke all on function public.pilot_change(uuid,text,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.pilot_change(uuid,text,uuid,integer,jsonb) to service_role;
commit;
