import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { allowedWebhook, dispatchN8nWorkflowEvent } from './dispatcher';

const label = z.string().trim().min(1).max(250);
export const analysis = z.strictObject({
  intent: label,
  summary: z.string().trim().min(1).max(1500),
  sentiment: z.enum(['positive', 'neutral', 'negative', 'mixed']),
  buying_interest: z.enum(['none', 'low', 'medium', 'high']),
  lead_score: z.number().int().min(0).max(100),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  resolution: z.enum([
    'resolved',
    'partially_resolved',
    'unresolved',
    'unclear',
  ]),
  customer_requirements: z.array(label).max(20),
  products_requested: z.array(label).max(20),
  follow_up_required: z.boolean(),
  human_assistance_required: z.boolean(),
  complaint_detected: z.boolean(),
  recommended_action: z.string().trim().min(1).max(1000),
});
export const callback = z.strictObject({
  business_id: z.uuid(),
  call_id: z.uuid(),
  request_id: z.uuid(),
  analysis,
});
export type Insight = z.infer<typeof analysis>;
export function ready() {
  const secret = process.env.N8N_CALLBACK_SECRET?.trim();
  return Boolean(
    process.env.N8N_ENABLED === 'true' &&
    allowedWebhook(process.env.N8N_WEBHOOK_URL?.trim() || '') &&
    secret &&
    process.env.N8N_WEBHOOK_SECRET?.trim() &&
    secret !== process.env.N8N_WEBHOOK_SECRET.trim(),
  );
}
export async function settings(business: string) {
  const db = createAdminClient();
  if (!db) return null;
  const { data, error } = await db
    .from('analysis_settings')
    .select('enabled')
    .eq('business_id', business)
    .maybeSingle();
  return error ? null : { enabled: data?.enabled === true, ready: ready() };
}
// The owner dashboard reports the last actual callback without sending a transcript or
// consuming model credits just to test connectivity.
export async function dashboardSettings(business: string) {
  const db = createAdminClient();
  if (!db) return null;
  const [config, latest] = await Promise.all([
    settings(business),
    db.from('call_analysis')
      .select('call_id,state,requested_at')
      .eq('business_id', business)
      .order('requested_at', { ascending: false })
      .order('call_id')
      .limit(1)
      .maybeSingle(),
  ]);
  if (!config) return null;
  return { ...config, latest: latest.data, historyAvailable: !latest.error };
}
export function expired(time: string) {
  return Date.parse(time) < Date.now() - 300000;
}
export async function readJob(business: string, id: string) {
  const db = createAdminClient();
  if (!db) return null;
  const { data } = await db
    .from('call_analysis')
    .select('state,requested_at,result')
    .eq('business_id', business)
    .eq('call_id', id)
    .maybeSingle();
  if (!data) return null;
  return {
    state:
      data.state === 'pending' && expired(data.requested_at)
        ? 'timeout'
        : String(data.state),
    result: analysis.safeParse(data.result).data || null,
  };
}
function mask(text: unknown) {
  return typeof text === 'string'
    ? text
        .replace(/[\w.+-]+@[\w.-]+/g, '[email]')
        .replace(/\+?\d[\d ()-]{7,}\d/g, '[number]')
    : '';
}
export async function sendAnalysis(
  business: string,
  id: string,
  retry = false,
) {
  const db = createAdminClient();
  if (!db || !ready() || !(await settings(business))?.enabled) return false;
  const { data: call } = await db
    .from('calls')
    .select(
      'transcript,summary,language,end_time,start_time,extracted_requirements,businesses(industry)',
    )
    .eq('business_id', business)
    .eq('id', id)
    .eq('provider', 'sarvam')
    .eq('status', 'completed')
    .maybeSingle();
  if (!call || !Array.isArray(call.transcript)) return false;
  const transcript = call.transcript
    .map((turn) => {
      const message = mask(turn?.en_text || turn?.indic_text).trim();
      return message ? String(turn.role) + ': ' + message : '';
    })
    .filter(Boolean)
    .join('\n')
    .slice(0, 30000);
  if (!transcript) return false;
  const request_id = crypto.randomUUID();
  const row = {
    business_id: business,
    call_id: id,
    request_id,
    state: 'pending',
    requested_at: new Date().toISOString(),
  };
  const jobs = db.from('call_analysis');
  const { data } = await (
    retry
      ? jobs
          .update(row)
          .eq('business_id', business)
          .eq('call_id', id)
          .or(
            'state.eq.failed,and(state.eq.pending,requested_at.lt.' +
              new Date(Date.now() - 300000).toISOString() +
              ')',
          )
      : jobs.insert(row)
  )
    .select('request_id')
    .maybeSingle();
  if (!data) return false;
  const org = Array.isArray(call.businesses)
    ? call.businesses[0]
    : call.businesses;
  const delivery = await dispatchN8nWorkflowEvent('call.completed', {
    business_id: business,
    call_id: id,
    request_id,
    status: 'completed',
    transcript,
    business_type: org?.industry || 'General',
    language: call.language,
    timezone: 'Asia/Kolkata',
    call_time: call.end_time || call.start_time,
    summary: mask(call.summary),
    call_outcome: mask(call.extracted_requirements?.call_outcome),
  });
  if (!delivery.dispatched)
    await db
      .from('call_analysis')
      .update({ state: 'failed' })
      .eq('request_id', request_id)
      .eq('state', 'pending');
  return true;
}
