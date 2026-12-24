begin;
-- Read-only evidence. Match the verified receipt to the original tenant, agent,
-- deployment and interaction or campaign attempt. Never expose raw payloads.
create function public.signed_delivery_history(p_business uuid, p_call uuid default null)
returns table (id uuid, event_type text, received_at timestamptz, processed_at timestamptz,
  processing_status text, call_id uuid)
language sql stable security definer set search_path='' as $$
  select e.id, e.event_type, e.received_at, e.processed_at, e.processing_status, c.id
  from public.webhook_events e
  left join public.calls c on c.business_id=e.business_id and c.provider='sarvam'
    and c.provider_call_id=case e.event_type
      when 'inbound_call' then e.payload->>'interaction_id'
      when 'outbound_attempt' then e.payload->>'attempt_id' end
    and c.direction=case e.event_type when 'inbound_call' then 'incoming' else 'outgoing' end
    and (c.direction='outgoing' or c.provider_deployment_id=e.payload->>'deployment_id')
    and exists (select 1 from public.agents a where a.id=c.agent_id
      and a.business_id=c.business_id and a.provider_agent_id=e.payload->>'app_id')
    and e.processing_status='processed'
  where e.business_id=p_business and e.provider='sarvam' and e.signature_verified
    and e.event_id like 'sarvam:v2:%'
    and (p_call is null or c.id=p_call)
    and (current_setting('role', true)='service_role' or exists (
      select 1 from public.business_members m where m.business_id=p_business and m.user_id=auth.uid()
    ))
  order by e.received_at desc,e.id limit 20;
$$;
revoke all on function public.signed_delivery_history(uuid,uuid) from public,anon;
grant execute on function public.signed_delivery_history(uuid,uuid) to authenticated,service_role;
commit;
