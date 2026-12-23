import { createHash } from 'node:crypto';
import { normalizePhoneNumber } from '@/lib/utils/format';
import { validBinding } from '@/lib/pilot/setup';
import { sendAnalysis } from '@/lib/n8n/analysis';
import { planCall } from './decisions';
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
  recoveryKey?: string;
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
  const reject = (message: string, statusCode = 503): IngestResult => ({
    ok: false,
    statusCode,
    mode: params.mode,
    message,
    eventId,
  });
  try {
    // Only an unambiguous active mapping can route a signed call.
    const { data: agent, error: lookupError } = await admin
      .from('agents')
      .select('id,business_id,provider_deployment_id,status,configuration')
      .eq('provider', 'sarvam')
      .eq('provider_agent_id', normalized.provider_agent_id)
      .maybeSingle();
    if (lookupError) return reject('Agent lookup failed or ambiguous', 503);
    if (
      !agent ||
      agent.status !== 'active' ||
      !validBinding(agent.configuration, normalized.agent_phone) ||
      (normalized.direction === 'incoming' &&
        agent.provider_deployment_id &&
        agent.provider_deployment_id !== normalized.provider_deployment_id)
    )
      return reject('No active agent matches this delivery', 422);
    const businessId = agent.business_id;
    const agentId = agent.id;

    if (!/^\+[1-9]\d{6,14}$/.test(normalized.customer_phone))
      return reject('Invalid caller number', 400);

    // Each distinct payload can enrich the same call. The raw receipt survives
    // process termination. Concurrent workers serialize on its row in Postgres.
    const key = createHash('sha256')
      .update(
        JSON.stringify([businessId, agentId, params.rawPayload], (_, value) =>
          value && typeof value === 'object' && !Array.isArray(value)
            ? Object.fromEntries(
                Object.keys(value)
                  .sort()
                  .map((k) => [k, value[k]]),
              )
            : value,
        ),
      )
      .digest('hex');
    const delivery = 'sarvam:v2:' + key;
    if (params.recoveryKey && params.recoveryKey !== delivery)
      return reject(
        'Stored delivery no longer matches the active mapping',
        422,
      );
    const lookup = () =>
      admin
        .from('webhook_events')
        .select('id,processing_status')
        .eq('provider', 'sarvam')
        .eq('business_id', businessId)
        .eq('event_id', delivery)
        .neq('processing_status', 'failed')
        .maybeSingle();
    const previous = await lookup();
    if (previous.error) return reject('Receipt lookup failed');
    let receipt = previous.data;
    if (!receipt && !params.recoveryKey) {
      const inserted = await admin
        .from('webhook_events')
        .insert({
          business_id: businessId,
          provider: 'sarvam',
          event_id: delivery,
          event_type: normalized.provider_event_type,
          payload: params.rawPayload,
          headers: params.headersObj,
          signature_verified: true,
          processing_status: 'received',
        })
        .select('id,processing_status')
        .single();
      receipt =
        inserted.error?.code === '23505'
          ? (await lookup()).data
          : inserted.data;
    }
    if (!receipt) return reject('Receipt unavailable');
    const duplicate: IngestResult = {
      ok: true,
      statusCode: 200,
      mode: params.mode,
      eventId,
      businessId,
      duplicate: true,
      message: 'Delivery already processed.',
    };
    if (receipt.processing_status === 'processed') return duplicate;
    const plan = planCall(normalized, Date.now());
    const caller = normalized.customer_name || normalized.customer_phone;
    const title = ['missed', 'no_answer', 'busy', 'failed'].includes(
      normalized.status,
    )
      ? 'Call back ' + caller + ' (unanswered call)'
      : normalized.category === 'appointment_request'
        ? 'Review appointment request for ' + caller
        : 'Follow up with ' + caller;
    const { data, error } = await admin.rpc('commit_sarvam_call', {
      p_receipt: receipt.id,
      p_agent: agentId,
      p_business: businessId,
      p_call: {
        ...normalized,
        business_id: businessId,
        agent_phone: normalized.agent_phone
          ? normalizePhoneNumber(normalized.agent_phone)
          : null,
      },
      p_plan: { ...plan, title },
    });
    if (error || !data) {
      await admin
        .from('webhook_events')
        .update({
          error_message:
            'Call transaction failed: ' + (error?.code || 'unavailable'),
        })
        .eq('id', receipt.id)
        .eq('processing_status', 'received');
      return reject('Call transaction unavailable. Retry delivery.');
    }
    if (data.duplicate) return duplicate;
    const {
      call_id: callId,
      customer_id: customerId,
      lead_id: leadId,
      follow_up_task_id: followUpTaskId,
    } = data;
    // Optional automation cannot undo a committed receipt.
    const ids = {
      business_id: businessId,
      call_id: callId,
      customer_id: customerId,
      lead_id: leadId,
      follow_up_task_id: followUpTaskId,
    };
    const sent =
      data.analyze &&
      (await sendAnalysis(businessId, callId).catch(() => false));
    const deliveries = await Promise.allSettled([
      ...(data.new_call && !sent
        ? [
            dispatchN8nWorkflowEvent('call.completed', {
              ...ids,
              status: data.status,
            }),
          ]
        : []),
      ...(data.new_lead ? [dispatchN8nWorkflowEvent('lead.created', ids)] : []),
      ...(data.new_task
        ? [dispatchN8nWorkflowEvent('follow_up.created', ids)]
        : []),
    ]);
    if (
      process.env.N8N_ENABLED === 'true' &&
      deliveries.some(
        (result) => result.status === 'rejected' || !result.value.dispatched,
      )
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
      message: 'Sarvam call recorded.',
    };
  } catch {
    return reject('Storage unavailable. Retry delivery.');
  }
}
