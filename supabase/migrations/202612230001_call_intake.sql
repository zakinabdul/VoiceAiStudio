begin;

-- Only the verified server path may commit a delivery. Receipt and call locks
-- live for the transaction, so a disconnected worker cannot strand a lease.
create or replace function public.commit_sarvam_call(
  p_receipt uuid, p_agent uuid, p_business uuid, p_call jsonb, p_plan jsonb
) returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  r webhook_events;
  a agents;
  c calls;
  customer uuid;
  lead uuid;
  task uuid;
  fresh boolean;
  richer boolean;
  first_transcript boolean;
  created_lead boolean := false;
  created_task boolean := false;
  seen timestamptz := coalesce((p_call->>'end_time')::timestamptz,(p_call->>'start_time')::timestamptz);
  due timestamptz := (p_plan->>'due')::timestamptz;
  priority_value text := p_plan->>'priority';
begin
  select * into strict r from webhook_events where id=p_receipt and provider='sarvam'
    and signature_verified and business_id=p_business for update;
  if r.processing_status='processed' then return '{"duplicate":true}'; end if;
  if r.processing_status <> 'received' then raise exception 'inactive receipt'; end if;
  select * into strict a from agents where id=p_agent and business_id=p_business
    and provider='sarvam' and status='active' and provider_agent_id=p_call->>'provider_agent_id'
    and (p_call->>'direction'='outgoing' or provider_deployment_id is null
         or provider_deployment_id=p_call->>'provider_deployment_id')
    and (not (configuration ? 'pilot_phone') or configuration->>'pilot_phone'=p_call->>'agent_phone')
    for share;
  if (p_call->>'customer_phone') !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'invalid caller'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_business::text || ':' || (p_call->>'provider_call_id'),0));
  select * into c from calls where business_id=p_business and provider='sarvam'
    and provider_call_id=p_call->>'provider_call_id' for update;
  fresh := not found;
  if not fresh and (c.agent_id is distinct from p_agent or c.customer_phone<>p_call->>'customer_phone'
      or c.direction<>p_call->>'direction') then raise exception 'call binding changed'; end if;
  seen := coalesce(seen,c.start_time,r.received_at);
  insert into customers as old(business_id,phone,name,first_interaction_at,last_interaction_at)
    values(p_business,p_call->>'customer_phone',p_call->>'customer_name',seen,seen)
    on conflict(business_id,phone) do update set name=coalesce(old.name,excluded.name),
       first_interaction_at=least(old.first_interaction_at,excluded.first_interaction_at),
       last_interaction_at=greatest(old.last_interaction_at,excluded.last_interaction_at)
    returning id into customer;
  if c.customer_id is not null and c.customer_id<>customer then raise exception 'customer conflict'; end if;

  first_transcript := coalesce(jsonb_array_length(nullif(p_call->'transcript','null')),0)>0
    and coalesce(jsonb_array_length(nullif(c.transcript,'null')),0)=0;
  if fresh then
    insert into calls(business_id,agent_id,provider,provider_call_id,provider_interaction_id,
      provider_deployment_id,provider_campaign_id,customer_id,customer_phone,direction,language,
      start_time,end_time,duration_seconds,status,category,intent,outcome,summary,
      extracted_requirements,transcript,recording_url,follow_up_required,raw_metadata)
    select p_business,p_agent,'sarvam',x.provider_call_id,x.provider_interaction_id,
      x.provider_deployment_id,x.provider_campaign_id,customer,x.customer_phone,x.direction,x.language,
      coalesce(x.start_time,seen),x.end_time,x.duration_seconds,x.status,x.category,x.intent,x.outcome,x.summary,
      x.extracted_requirements,x.transcript,x.recording_url,x.follow_up_required,x.raw_metadata
    from jsonb_populate_record(null::calls,p_call) x returning * into c;
  else
    richer := c.status<>'completed' and p_call->>'status'='completed';
    update calls t set customer_id=customer,
      provider_interaction_id=coalesce(t.provider_interaction_id,x.provider_interaction_id),
      language=case when t.language='Unknown' then x.language else t.language end,
      start_time=least(t.start_time,x.start_time),end_time=greatest(t.end_time,x.end_time),
      duration_seconds=greatest(t.duration_seconds,x.duration_seconds),
      status=case when richer or t.status='unknown' then x.status else t.status end,
      intent=coalesce(t.intent,x.intent),summary=coalesce(t.summary,x.summary),
      category=coalesce(nullif(t.category,'general_enquiry'),x.category,t.category),
      outcome=case when t.status='completed' and x.status in ('missed','failed','busy','no_answer') then t.outcome
                   when richer or t.outcome is null or (x.follow_up_required and not t.follow_up_required)
                   then coalesce(x.outcome,t.outcome) else t.outcome end,
      extracted_requirements=jsonb_strip_nulls(coalesce(x.extracted_requirements,'{}')) ||
                             jsonb_strip_nulls(coalesce(t.extracted_requirements,'{}')),
      recording_url=coalesce(t.recording_url,x.recording_url),
      transcript=case when coalesce(jsonb_array_length(x.transcript),0)>coalesce(jsonb_array_length(t.transcript),0)
                      then x.transcript else t.transcript end,
      follow_up_required=t.follow_up_required or (x.follow_up_required and
        (t.status<>'completed' or x.status not in ('missed','failed','busy','no_answer')))
    from jsonb_populate_record(null::calls,p_call) x where t.id=c.id returning t.* into c;
  end if;
  -- The customer upsert serializes different calls to the same number.
  update customers set total_calls=(select count(*) from calls where business_id=p_business
    and customer_id=customer and provider<>'sarvam_test') where id=customer;

  select id into lead from leads where business_id=p_business and call_id=c.id order by created_at limit 1;
  if lead is null and (p_plan->>'createLead')::boolean then
    insert into leads(business_id,customer_id,call_id,category,summary,status,priority,next_follow_up_at)
    values(p_business,customer,c.id,coalesce(c.category,'general_enquiry'),coalesce(c.summary,c.intent,'Voice enquiry'),
      case when c.follow_up_required then 'follow_up_required' else 'new' end,priority_value,
      case when c.follow_up_required then due end) returning id into lead;
    created_lead:=true;
  end if;
  select id into task from follow_up_tasks where business_id=p_business and call_id=c.id order by created_at limit 1;
  if task is null and c.follow_up_required then
    insert into follow_up_tasks(business_id,customer_id,lead_id,call_id,title,description,due_date,priority)
    values(p_business,customer,lead,c.id,p_plan->>'title',p_plan->>'description',due,priority_value)
    returning id into task;
    created_task:=true;
  end if;
  update webhook_events set processing_status='processed',processed_at=now(),error_message=null where id=r.id;
  return jsonb_build_object('call_id',c.id,'customer_id',customer,'lead_id',lead,'follow_up_task_id',task,
    'new_call',fresh,'new_lead',created_lead,'new_task',created_task,'status',c.status,
    'analyze',c.status='completed' and (fresh or first_transcript or richer));
end;
$$;
revoke all on function public.commit_sarvam_call(uuid,uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.commit_sarvam_call(uuid,uuid,uuid,jsonb,jsonb) to service_role;

alter table calls drop constraint calls_status_check;
alter table calls add constraint calls_status_check check(status in
 ('completed','answered','missed','failed','partial','no_answer','busy','unknown'));

-- Prevent direct API reads of raw conversations by staff.
revoke select on public.calls from public,anon,authenticated;
grant select(id,business_id,agent_id,provider,provider_call_id,provider_interaction_id,provider_deployment_id,
 provider_campaign_id,customer_id,customer_phone,direction,language,start_time,end_time,duration_seconds,
 status,category,intent,outcome,summary,follow_up_required,created_at) on public.calls to authenticated;
create function public.call_private_details(p_business uuid,p_id uuid)
returns table(transcript jsonb,raw_metadata jsonb,recording_url text,extracted_requirements jsonb)
language sql stable security definer set search_path=public,pg_temp as $$
 select c.transcript,c.raw_metadata,c.recording_url,c.extracted_requirements from calls c
 where c.business_id=p_business and c.id=p_id and public.has_business_role(p_business,array['owner','admin'])
$$;
revoke all on function public.call_private_details(uuid,uuid) from public,anon;
grant execute on function public.call_private_details(uuid,uuid) to authenticated;
commit;
