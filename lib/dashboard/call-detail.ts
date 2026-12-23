import { readJob } from '@/lib/n8n/analysis';
import 'server-only';

import { createClient } from '@/lib/supabase/server';

export type CallDetail = {
  job: Awaited<ReturnType<typeof readJob>>;
  business: string;
  owner: boolean;
  slot: string | null;
  test: boolean;
  transcriptText: string | null;
  id: string;
  customerName: string;
  customerPhone: string;
  customerId: string | null;
  startedAt: string | null;
  endedAt: string | null;
  duration: number;
  direction: string;
  language: string;
  status: string;
  category: string | null;
  outcome: string | null;
  summary: string | null;
  intent: string | null;
  canReadTranscript: boolean;
  tasks: { id: string; title: string; status: string }[];
  transcript:
    { role: string; en_text?: string; indic_text?: string | null }[] | null;
  recordingUrl: string | null;
  followUpRequired: boolean;
  lead: {
    id: string;
    category: string;
    summary: string;
    status: string;
  } | null;
};

export async function getCallDetail(id: string): Promise<CallDetail | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: membership } = await supabase
    .from('business_members')
    .select('business_id,role')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) return null;
  const { data: row, error } = await supabase
    .from('calls')
    .select(
      'id, provider, intent, follow_up_tasks(id,title,status), customer_phone, customer_id, direction, language, start_time, end_time, duration_seconds, status, category, outcome, summary, follow_up_required, customers(name), leads(id, category, summary, status)',
    )
    .eq('business_id', membership.business_id)
    .eq('id', id)
    .maybeSingle();
  if (error || !row) return null;
  const canReadTranscript = ['owner', 'admin'].includes(membership.role);
  const details = canReadTranscript
    ? await supabase
        .rpc('call_private_details', {
          p_business: membership.business_id,
          p_id: id,
        })
        .maybeSingle()
    : null;
  if (details?.error) throw Error('Private call details unavailable');
  const privateFields = details?.data as {
    transcript?: unknown[];
    raw_metadata?: Record<string, unknown>;
    extracted_requirements?: Record<string, unknown>;
    recording_url?: string;
  } | null;
  const call = { ...row, ...privateFields };
  const customerRelation = Array.isArray(call.customers)
    ? call.customers[0]
    : call.customers;
  const leadRelation = Array.isArray(call.leads) ? call.leads[0] : call.leads;
  const transcript = Array.isArray(call.transcript)
    ? call.transcript.filter(
        (
          turn,
        ): turn is {
          role: string;
          en_text?: string;
          indic_text?: string | null;
        } => Boolean(turn && typeof turn === 'object' && 'role' in turn),
      )
    : null;
  let recordingUrl: string | null = null;
  if (call.recording_url) {
    try {
      const parsed = new URL(call.recording_url);
      if (parsed.protocol === 'https:') recordingUrl = parsed.toString();
    } catch {
      recordingUrl = null;
    }
  }
  return {
    business: membership.business_id,
    owner: membership.role === 'owner',
    job:
      call.provider === 'sarvam'
        ? await readJob(membership.business_id, id)
        : null,
    slot:
      typeof call.extracted_requirements?.preferred_reschedule_slot === 'string'
        ? call.extracted_requirements.preferred_reschedule_slot
        : null,
    test: call.provider === 'sarvam_test',
    transcriptText:
      typeof call.raw_metadata?.transcript_text === 'string'
        ? call.raw_metadata.transcript_text
        : null,
    id: call.id,
    customerName:
      customerRelation?.name ||
      (call.provider === 'sarvam_test' ? 'Test caller' : 'Unknown caller'),
    customerPhone: call.customer_phone,
    customerId: call.customer_id,
    startedAt: call.start_time,
    endedAt: call.end_time,
    duration: call.duration_seconds,
    direction: call.direction,
    language: call.language,
    status: call.status,
    category: call.category,
    outcome:
      typeof call.extracted_requirements?.call_outcome === 'string'
        ? call.extracted_requirements.call_outcome
        : call.outcome,
    summary: call.summary,
    intent: call.intent,
    canReadTranscript,
    tasks: row.follow_up_tasks ?? [],
    transcript,
    recordingUrl,
    followUpRequired: call.follow_up_required,
    lead: leadRelation
      ? {
          id: leadRelation.id,
          category: leadRelation.category,
          summary: leadRelation.summary,
          status: leadRelation.status,
        }
      : null,
  };
}
