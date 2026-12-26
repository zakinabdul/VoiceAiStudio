import { readJob } from '@/lib/n8n/analysis';
import 'server-only';
import { rehearsalPrefix } from '@/lib/booking/rehearsal';

import { workspaceSession } from './session';

export type CallDetail = {
  revision: number;
  signedAt: string | null;
  job: Awaited<ReturnType<typeof readJob>>;
  business: string;
  owner: boolean;
  slot: string | null;
  simulation: boolean;
  reminderBooking: {
    date: string;
    slot: string;
    consent: boolean;
    cancelled: boolean;
    answer: string;
    verified: boolean;
  } | null;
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
  const session = await workspaceSession();
  if (!session) return null;
  const { supabase, membership, revision } = session;
  const { data: row, error } = await supabase
    .from('calls')
    .select(
      'id, provider, provider_call_id, intent, follow_up_tasks(id,title,status), customer_phone, customer_id, direction, language, start_time, end_time, duration_seconds, status, category, outcome, summary, follow_up_required, customers(name), leads(id, category, summary, status)',
    )
    .eq('business_id', membership.business_id)
    .eq('id', id)
    .maybeSingle();
  if (error || !row) return null;
  const canReadTranscript = ['owner', 'admin'].includes(membership.role);
  const [signed, details, job] = await Promise.all([
    row.provider === 'sarvam'
      ? supabase.rpc('signed_delivery_history', {
          p_business: membership.business_id, p_call: id,
        }).limit(1).maybeSingle<{ processed_at: string }>()
      : null,
    canReadTranscript
      ? supabase.rpc('call_private_details', {
          p_business: membership.business_id, p_id: id,
        }).maybeSingle()
      : null,
    row.provider === 'sarvam' ? readJob(membership.business_id, id) : null,
  ]);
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
  const receipt =
    canReadTranscript && call.provider === 'sarvam_test'
      ? /^callwell-rehearsal:(\d{4}-\d{2}-\d{2}):(10:00|11:30|15:00)$/.exec(
          call.provider_call_id,
        )
      : null;
  let appointmentTime = receipt ? { date: receipt[1], slot: receipt[2] } : null;
  if (
    canReadTranscript &&
    call.provider === 'sarvam_test' &&
    call.provider_call_id.startsWith(rehearsalPrefix + 'calendar:')
  ) {
    const { data: appointment } = await supabase
      .rpc('test_appointments', {
        p_business: membership.business_id,
        p_receipt: call.id,
      })
      .maybeSingle<{ starts_at: string }>();
    if (appointment?.starts_at) {
      const ist = new Date(
        Date.parse(appointment.starts_at) + 330 * 60000,
      ).toISOString();
      appointmentTime = { date: ist.slice(0, 10), slot: ist.slice(11, 16) };
    }
  }
  const config = call.raw_metadata?.reminder_config;
  const settings = config && typeof config === 'object' ? config : {};
  return {
    revision,
    reminderBooking: appointmentTime
      ? {
          ...appointmentTime,
          answer:
            'answer' in settings && typeof settings.answer === 'string'
              ? settings.answer
              : 'no_answer',
          verified: 'verified' in settings && settings.verified === true,
          consent: 'consent' in settings && settings.consent === true,
          cancelled: 'cancelled' in settings && settings.cancelled === true,
        }
      : null,
    signedAt: signed?.data?.processed_at ?? null,
    business: membership.business_id,
    owner: membership.role === 'owner',
    job,
    slot:
      typeof call.extracted_requirements?.preferred_reschedule_slot === 'string'
        ? call.extracted_requirements.preferred_reschedule_slot
        : null,
    simulation:
      call.provider === 'sarvam_test' &&
      String(call.provider_call_id).startsWith(rehearsalPrefix),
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
