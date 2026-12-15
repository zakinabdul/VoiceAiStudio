import { createAdminClient } from '@/lib/supabase/admin';
import { dispatchN8nWorkflowEvent } from '@/lib/n8n/dispatcher';
import type { NormalizedCallEvent } from '@/types/database';
import { normalizeSarvamWebhookPayload } from './mapper';

export interface IngestResult {
  ok: boolean;
  statusCode: number;
  mode: 'live_verified' | 'test_mode';
  duplicate?: boolean;
  dryRun?: boolean;
  message: string;
  eventId?: string;
  businessId?: string | null;
  callId?: string | null;
  customerId?: string | null;
  leadId?: string | null;
  followUpTaskId?: string | null;
  normalized?: NormalizedCallEvent;
}

export async function ingestSarvamWebhook(params: {
  rawPayload: unknown;
  headersObj: Record<string, string>;
  signatureVerified: boolean;
  mode: 'live_verified' | 'test_mode';
}): Promise<IngestResult> {
  if (!params.signatureVerified || params.mode !== 'live_verified')
    return {
      ok: false,
      statusCode: 401,
      mode: params.mode,
      message: 'Signature required',
    };
  const normalizedResult = normalizeSarvamWebhookPayload(params.rawPayload);

  if (!normalizedResult.ok) {
    const admin = createAdminClient();
    if (admin) {
      await admin.from('webhook_events').insert({
        provider: 'sarvam',
        event_id: null,
        event_type: 'invalid_payload',
        payload:
          typeof params.rawPayload === 'object' && params.rawPayload !== null
            ? (params.rawPayload as Record<string, unknown>)
            : { raw: String(params.rawPayload) },
        headers: params.headersObj,
        signature_verified: params.signatureVerified,
        processing_status: 'failed',
        error_message: normalizedResult.error,
        processed_at: new Date().toISOString(),
      });
    }

    return {
      ok: false,
      statusCode: 400,
      mode: params.mode,
      message: `Invalid Sarvam webhook payload: ${normalizedResult.error}`,
    };
  }

  const normalized = normalizedResult.data;
  const eventId = `sarvam:${normalized.provider_event_type}:${normalized.provider_call_id}`;
  const admin = createAdminClient();

  if (!admin)
    return {
      ok: false,
      statusCode: 503,
      mode: params.mode,
      message: 'Call storage unavailable',
    };
  // 1. Idempotency check against webhook_events
  const { data: existingEvent } = await admin
    .from('webhook_events')
    .select('id, processing_status, business_id')
    .eq('provider', 'sarvam')
    .eq('event_id', eventId)
    .neq('processing_status', 'failed')
    .maybeSingle();

  if (existingEvent) {
    return {
      ok: true,
      statusCode: 200,
      mode: params.mode,
      duplicate: true,
      eventId,
      businessId: existingEvent.business_id,
      normalized,
      message: `Duplicate webhook event ${eventId} ignored safely.`,
    };
  }

  // 2. Insert raw event record first for audit/troubleshooting
  const { data: webhookRow, error: webhookInsertError } = await admin
    .from('webhook_events')
    .insert({
      provider: 'sarvam',
      event_id: eventId,
      event_type: normalized.provider_event_type,
      payload: params.rawPayload as Record<string, unknown>,
      headers: params.headersObj,
      signature_verified: params.signatureVerified,
      processing_status: 'received',
    })
    .select('id')
    .single();

  if (webhookInsertError) {
    // Handle race condition duplicate unique constraint (23505)
    if (webhookInsertError.code === '23505') {
      return {
        ok: true,
        statusCode: 200,
        mode: params.mode,
        duplicate: true,
        eventId,
        normalized,
        message: `Duplicate webhook event ${eventId} detected by unique index.`,
      };
    }
    return {
      ok: false,
      statusCode: 500,
      mode: params.mode,
      eventId,
      message: `Failed to log webhook event: ${webhookInsertError.message}`,
    };
  }

  const webhookEventRowId = webhookRow.id;

  const markFailed = async (
    errorMessage: string,
    statusCode = 422,
  ): Promise<IngestResult> => {
    await admin
      .from('webhook_events')
      .update({
        processing_status: 'failed',
        error_message: errorMessage,
        processed_at: new Date().toISOString(),
      })
      .eq('id', webhookEventRowId);

    return {
      ok: false,
      statusCode,
      mode: params.mode,
      eventId,
      message: errorMessage,
      normalized,
    };
  };

  try {
    // Only an unambiguous active mapping can route a signed call.
    const { data: agent, error: lookupError } = await admin
      .from('agents')
      .select('id,business_id,provider_deployment_id,status')
      .eq('provider', 'sarvam')
      .eq('provider_agent_id', normalized.provider_agent_id)
      .maybeSingle();
    if (lookupError) return markFailed('Agent lookup failed or ambiguous', 503);
    if (
      !agent ||
      agent.status !== 'active' ||
      (normalized.direction === 'incoming' &&
        agent.provider_deployment_id &&
        agent.provider_deployment_id !== normalized.provider_deployment_id)
    )
      return markFailed('No active agent matches this delivery');
    const businessId = agent.business_id;
    const agentId = agent.id;

    // 4. Upsert customer without creating duplicates on (business_id, phone)
    const nowIso =
      normalized.end_time ?? normalized.start_time ?? new Date().toISOString();
    const { data: existingCustomer } = await admin
      .from('customers')
      .select('id, name, total_calls')
      .eq('business_id', businessId)
      .eq('phone', normalized.customer_phone)
      .maybeSingle();

    let customerId: string;
    if (existingCustomer) {
      customerId = existingCustomer.id;
      const { error: customerUpdateError } = await admin
        .from('customers')
        .update({
          name: existingCustomer.name ?? normalized.customer_name,
          last_interaction_at: nowIso,
          total_calls: (existingCustomer.total_calls ?? 0) + 1,
        })
        .eq('id', customerId);
      if (customerUpdateError) return markFailed('Customer update failed', 500);
    } else {
      const { data: insertedCustomer, error: customerError } = await admin
        .from('customers')
        .insert({
          business_id: businessId,
          name: normalized.customer_name,
          phone: normalized.customer_phone,
          first_interaction_at: nowIso,
          last_interaction_at: nowIso,
          total_calls: 1,
          status: 'active',
          preferred_channel: 'phone',
        })
        .select('id')
        .single();

      if (customerError || !insertedCustomer) {
        return await markFailed(
          `Failed to upsert customer: ${customerError?.message}`,
          500,
        );
      }
      customerId = insertedCustomer.id;
    }

    // 5. Insert call record (unique on business_id, provider, provider_call_id)
    const { data: callRow, error: callError } = await admin
      .from('calls')
      .insert({
        business_id: businessId,
        agent_id: agentId,
        provider: 'sarvam',
        provider_call_id: normalized.provider_call_id,
        provider_interaction_id: normalized.provider_interaction_id,
        provider_deployment_id: normalized.provider_deployment_id,
        provider_campaign_id: normalized.provider_campaign_id,
        customer_id: customerId,
        customer_phone: normalized.customer_phone,
        direction: normalized.direction,
        language: normalized.language,
        start_time: normalized.start_time,
        end_time: normalized.end_time,
        duration_seconds: normalized.duration_seconds,
        status: normalized.status,
        category: normalized.category,
        intent: normalized.intent,
        outcome: normalized.outcome,
        summary: normalized.summary,
        extracted_requirements: normalized.extracted_requirements,
        transcript: normalized.transcript,
        recording_url: normalized.recording_url,
        follow_up_required: normalized.follow_up_required,
        raw_metadata: normalized.raw_metadata,
      })
      .select('id')
      .single();

    if (callError || !callRow) {
      if (callError?.code === '23505') {
        await admin
          .from('webhook_events')
          .update({
            business_id: businessId,
            processing_status: 'duplicate',
            processed_at: new Date().toISOString(),
          })
          .eq('id', webhookEventRowId);

        return {
          ok: true,
          statusCode: 200,
          mode: params.mode,
          duplicate: true,
          eventId,
          businessId,
          customerId,
          normalized,
          message: 'Call already recorded for this provider_call_id.',
        };
      }
      return await markFailed(
        `Failed to insert call: ${callError?.message}`,
        500,
      );
    }

    const callId = callRow.id;

    // 6. Auto-create Lead when meaningful enquiry details exist
    let leadId: string | null = null;
    const shouldCreateLead = Boolean(
      normalized.category ||
      normalized.intent ||
      (normalized.summary &&
        normalized.status !== 'no_answer' &&
        normalized.status !== 'busy' &&
        normalized.status !== 'failed'),
    );

    if (shouldCreateLead) {
      const leadSummary =
        normalized.summary ??
        normalized.intent ??
        `Voice enquiry received via ${normalized.language} AI receptionist`;

      const { data: leadRow } = await admin
        .from('leads')
        .insert({
          business_id: businessId,
          customer_id: customerId,
          call_id: callId,
          category: normalized.category ?? 'general_enquiry',
          summary: leadSummary,
          source: 'ai_voice_call',
          status: normalized.follow_up_required ? 'follow_up_required' : 'new',
          priority:
            normalized.category === 'appointment_request' ||
            normalized.follow_up_required
              ? 'high'
              : 'medium',
          next_follow_up_at: normalized.follow_up_required
            ? new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString()
            : null,
        })
        .select('id')
        .single();

      if (!leadRow)
        return markFailed('Lead creation failed after saving the call', 500);
      leadId = leadRow.id;
    }

    // 7. Auto-create Follow-up Task when follow_up_required is true
    let followUpTaskId: string | null = null;
    if (normalized.follow_up_required) {
      const hoursAhead =
        normalized.category === 'appointment_request' ||
        normalized.status === 'missed'
          ? 4
          : 24;
      const dueDate = new Date(
        Date.now() + hoursAhead * 60 * 60 * 1000,
      ).toISOString();
      const callerLabel = normalized.customer_name || normalized.customer_phone;
      const taskTitle =
        normalized.status === 'no_answer' || normalized.status === 'missed'
          ? `Call back ${callerLabel} (unanswered call)`
          : normalized.category === 'appointment_request'
            ? `Confirm appointment request for ${callerLabel}`
            : `Follow up with ${callerLabel}`;

      const { data: taskRow } = await admin
        .from('follow_up_tasks')
        .insert({
          business_id: businessId,
          customer_id: customerId,
          lead_id: leadId,
          call_id: callId,
          title: taskTitle,
          description:
            normalized.summary ??
            normalized.intent ??
            'Created automatically from Sarvam call event.',
          due_date: dueDate,
          priority:
            normalized.category === 'appointment_request' ? 'high' : 'medium',
          status: 'pending',
          notification_channel: 'dashboard',
        })
        .select('id')
        .single();

      if (!taskRow)
        return markFailed('Task creation failed after saving the call', 500);
      followUpTaskId = taskRow.id;
    }

    // 8. Mark webhook processed
    const { error: completionError } = await admin
      .from('webhook_events')
      .update({
        business_id: businessId,
        processing_status: 'processed',
        processed_at: new Date().toISOString(),
      })
      .eq('id', webhookEventRowId);

    if (completionError) return markFailed('Could not finalize webhook', 500);
    const ids = {
      business_id: businessId,
      call_id: callId,
      customer_id: customerId,
      lead_id: leadId,
      follow_up_task_id: followUpTaskId,
    };
    const deliveries = await Promise.all([
      dispatchN8nWorkflowEvent('call.completed', {
        ...ids,
        status: normalized.status,
      }),
      ...(leadId ? [dispatchN8nWorkflowEvent('lead.created', ids)] : []),
      ...(followUpTaskId
        ? [dispatchN8nWorkflowEvent('follow_up.created', ids)]
        : []),
    ]);
    if (
      process.env.N8N_WEBHOOK_URL &&
      deliveries.some((item) => !item.dispatched)
    )
      console.warn('Automation delivery incomplete', eventId);

    return {
      ok: true,
      statusCode: 200,
      mode: params.mode,
      eventId,
      businessId,
      callId,
      customerId,
      leadId,
      followUpTaskId,
      normalized,
      message: 'Sarvam call webhook processed successfully.',
    };
  } catch (error) {
    return await markFailed(
      error instanceof Error
        ? error.message
        : 'Unexpected webhook ingestion error',
      500,
    );
  }
}
