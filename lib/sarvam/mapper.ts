import type {
  CallOutcome,
  CallStatus,
  InteractionTurn,
  LeadCategory,
  NormalizedCallEvent,
} from '@/types/database';
import { normalizePhoneNumber } from '@/lib/utils/format';
import {
  sarvamWebhookPayloadSchema,
  type SarvamInboundWebhookPayload,
  type SarvamOutboundWebhookPayload,
} from './schemas';

const MALAYALAM_UNICODE_REGEX = /[\u0D00-\u0D7F]/;

const VALID_CATEGORIES: LeadCategory[] = [
  'product_enquiry',
  'service_enquiry',
  'pricing_enquiry',
  'installation_enquiry',
  'appointment_request',
  'general_enquiry',
  'support_request',
];

const VALID_OUTCOMES: CallOutcome[] = [
  'successfully_handled',
  'enquiry_received',
  'appointment_requested',
  'follow_up_required',
  'unresolved',
];

function pickString(
  sources: Array<Record<string, unknown> | null | undefined>,
  keys: string[],
): string | null {
  for (const source of sources) {
    if (!source) continue;
    for (const key of keys) {
      const value = source[key];
      if (typeof value === 'string' && value.trim().length > 0) {
        return value.trim();
      }
    }
  }
  return null;
}

function pickBoolean(
  sources: Array<Record<string, unknown> | null | undefined>,
  keys: string[],
): boolean | null {
  for (const source of sources) {
    if (!source) continue;
    for (const key of keys) {
      const value = source[key];
      if (typeof value === 'boolean') return value;
      if (typeof value === 'string') {
        if (value.trim().toLowerCase() === 'true') return true;
        if (value.trim().toLowerCase() === 'false') return false;
      }
    }
  }
  return null;
}

function detectLanguage(
  variables: Array<Record<string, unknown> | null | undefined>,
  transcript: InteractionTurn[] | null | undefined,
): string {
  const explicit = pickString(variables, [
    'language',
    'preferred_language',
    'detected_language',
  ]);
  if (explicit) {
    const lower = explicit.toLowerCase();
    if (/^ml($|[-_])/.test(lower) || lower.includes('malayalam'))
      return 'Malayalam';
    if (/^en($|[-_])/.test(lower) || lower.includes('english'))
      return 'English';
    return explicit;
  }

  if (transcript && transcript.length > 0) {
    const hasMalayalam = transcript.some(
      (turn) =>
        turn.indic_text && MALAYALAM_UNICODE_REGEX.test(turn.indic_text),
    );
    const hasEnglishUser = transcript.some(
      (turn) =>
        turn.role === 'user' &&
        !turn.indic_text &&
        turn.en_text.trim().length > 0,
    );
    if (hasMalayalam && hasEnglishUser) return 'Malayalam & English';
    if (hasMalayalam) return 'Malayalam';
    if (hasEnglishUser) return 'English';
  }

  return 'Unknown';
}

function normalizeCategory(raw: string | null): LeadCategory | null {
  if (!raw) return null;
  const slug = raw.toLowerCase().replace(/[\s-]+/g, '_');
  if (VALID_CATEGORIES.includes(slug as LeadCategory)) {
    return slug as LeadCategory;
  }
  if (
    slug.includes('appoint') ||
    slug.includes('booking') ||
    slug.includes('slot')
  ) {
    return 'appointment_request';
  }
  if (
    slug.includes('price') ||
    slug.includes('cost') ||
    slug.includes('quote')
  ) {
    return 'pricing_enquiry';
  }
  if (slug.includes('site_visit') || slug.includes('install'))
    return 'installation_enquiry';
  if (slug.includes('product')) return 'product_enquiry';
  if (slug.includes('service')) return 'service_enquiry';
  if (
    slug.includes('support') ||
    slug.includes('complaint') ||
    slug.includes('issue')
  ) {
    return 'support_request';
  }
  return 'general_enquiry';
}

function normalizeOutcome(
  raw: string | null,
  status: CallStatus,
  category: LeadCategory | null,
  followUpFlag: boolean | null,
): CallOutcome | null {
  if (raw) {
    const slug = raw.toLowerCase().replace(/[\s-]+/g, '_');
    if (VALID_OUTCOMES.includes(slug as CallOutcome)) {
      return slug as CallOutcome;
    }
  }
  if (
    status === 'failed' ||
    status === 'missed' ||
    status === 'no_answer' ||
    status === 'busy'
  ) {
    return 'unresolved';
  }
  if (followUpFlag === true) return 'follow_up_required';
  if (category === 'appointment_request') return 'appointment_requested';
  if (raw === 'confirmed') return 'successfully_handled';
  if (category) return 'enquiry_received';
  return null;
}

function extractRequirements(
  outputVars: Record<string, unknown> | null | undefined,
  finalVars: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  const merged = { ...(finalVars ?? {}), ...(outputVars ?? {}) };
  if (Object.keys(merged).length === 0) return null;
  return merged;
}

function mapOutboundStatus(payload: SarvamOutboundWebhookPayload): CallStatus {
  if (payload.connectivity_status === 'no_answer') return 'no_answer';
  if (payload.connectivity_status === 'busy') return 'busy';
  if (payload.connectivity_status === 'failed') return 'failed';
  if (payload.completion_status === 'completed') return 'completed';
  if (payload.completion_status === 'partial') return 'partial';
  return 'failed';
}

export function isInboundSarvamPayload(
  payload: SarvamInboundWebhookPayload | SarvamOutboundWebhookPayload,
): payload is SarvamInboundWebhookPayload {
  return 'deployment_id' in payload && !('campaign_id' in payload);
}

export function normalizeSarvamWebhookPayload(rawPayload: unknown):
  | {
      ok: true;
      data: NormalizedCallEvent;
    }
  | {
      ok: false;
      error: string;
    } {
  const parsed = sarvamWebhookPayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues
        .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
        .join('; '),
    };
  }

  const payload = parsed.data;
  const varSources = [
    payload.output_agent_variables,
    payload.final_agent_variables,
    payload.metadata,
  ];

  const businessId = pickString([payload.metadata], ['business_id']);
  const customerName = pickString(varSources, [
    'customer_name',
    'caller_name',
    'patient_name',
    'name',
    'full_name',
  ]);
  const summary = pickString(varSources, [
    'summary',
    'call_summary',
    'enquiry_summary',
  ]);
  const intent = pickString(varSources, [
    'intent',
    'customer_intent',
    'purpose',
  ]);
  const rawCategory = pickString(varSources, [
    'category',
    'enquiry_category',
    'call_category',
  ]);
  const rawOutcome = pickString(varSources, ['outcome', 'call_outcome']);
  const dentalOutcome = rawOutcome?.trim().toLowerCase();
  const explicitFollowUp =
    pickBoolean(varSources, [
      'follow_up_required',
      'requires_follow_up',
      'callback_requested',
    ]) ??
    ([
      'callback_requested',
      'busy_callback',
      'rescheduled',
      'cancelled',
      'wrong_person',
      'unclear',
    ].includes(dentalOutcome || '')
      ? true
      : null);

  const hasRequest =
    dentalOutcome === 'callback_requested' ||
    dentalOutcome === 'busy_callback' ||
    dentalOutcome === 'appointment_requested' ||
    pickBoolean(varSources.slice(0, 2), ['callback_requested']) === true ||
    /site[ _-]visit/i.test(intent || rawCategory || '') ||
    (explicitFollowUp !== false &&
      !!pickString(varSources.slice(0, 2), ['follow_up_at', 'callback_at'])) ||
    ['human_assistance_required', 'appointment_requested'].some(
      (key) => pickBoolean(varSources.slice(0, 2), [key]) === true,
    );
  const transcript = payload.interaction_transcript ?? null;
  const language = detectLanguage(varSources, transcript);
  const category =
    pickBoolean(varSources.slice(0, 2), ['appointment_requested']) === true
      ? 'appointment_request'
      : normalizeCategory(rawCategory ?? intent);

  if (isInboundSarvamPayload(payload)) {
    const duration = Math.max(0, Math.round(payload.duration ?? 0));
    const status: CallStatus =
      duration > 0 || (transcript && transcript.length > 0)
        ? 'completed'
        : rawPayload &&
            typeof rawPayload === 'object' &&
            'duration' in rawPayload
          ? 'missed'
          : 'unknown';
    const outcome = normalizeOutcome(
      rawOutcome,
      status,
      category,
      explicitFollowUp,
    );
    const followUpRequired =
      hasRequest ||
      (explicitFollowUp ??
        (outcome === 'follow_up_required' ||
          outcome === 'appointment_requested' ||
          status === 'missed'));

    return {
      ok: true,
      data: {
        business_id: businessId,
        provider: 'sarvam',
        provider_event_type: 'inbound_call',
        provider_agent_id: payload.app_id,
        provider_app_version: payload.app_version,
        provider_call_id: payload.interaction_id,
        provider_interaction_id: payload.interaction_id,
        provider_deployment_id: payload.deployment_id,
        provider_campaign_id: null,
        customer_phone: normalizePhoneNumber(payload.user_phone_number),
        agent_phone: payload.agent_phone_number,
        customer_name: customerName,
        direction: 'incoming',
        language,
        start_time: payload.start_datetime ?? null,
        end_time: payload.end_datetime ?? null,
        duration_seconds: duration,
        status,
        summary,
        category,
        intent,
        outcome,
        follow_up_required: followUpRequired,
        extracted_requirements: extractRequirements(
          payload.output_agent_variables,
          payload.final_agent_variables,
        ),
        transcript,
        recording_url: payload.recording_url ?? null,
        raw_metadata: payload.metadata ?? null,
      },
    };
  }

  // Outbound campaign attempt payload
  const status = mapOutboundStatus(payload);
  const duration = Math.max(0, Math.round(payload.duration ?? 0));
  const outcome = normalizeOutcome(
    rawOutcome,
    status,
    category,
    explicitFollowUp,
  );
  const followUpRequired =
    hasRequest ||
    (explicitFollowUp ??
      (outcome === 'follow_up_required' ||
        outcome === 'appointment_requested' ||
        status === 'no_answer' ||
        status === 'failed' ||
        status === 'busy'));

  return {
    ok: true,
    data: {
      business_id: businessId,
      provider: 'sarvam',
      provider_event_type: 'outbound_attempt',
      provider_agent_id: payload.app_id,
      provider_app_version: payload.app_version,
      provider_call_id: payload.attempt_id,
      provider_interaction_id: payload.interaction_id ?? null,
      provider_deployment_id: null,
      provider_campaign_id: payload.campaign_id,
      customer_phone: normalizePhoneNumber(payload.user_phone_number),
      agent_phone: payload.agent_phone_number ?? null,
      customer_name: customerName,
      direction: 'outgoing',
      language,
      start_time: payload.start_datetime ?? payload.executed_at ?? null,
      end_time: payload.end_datetime ?? null,
      duration_seconds: duration,
      status,
      summary: summary ?? payload.failure_reason ?? null,
      category,
      intent,
      outcome,
      follow_up_required: followUpRequired,
      extracted_requirements: extractRequirements(
        payload.output_agent_variables,
        payload.final_agent_variables,
      ),
      transcript,
      recording_url: payload.recording_url ?? null,
      raw_metadata: {
        ...(payload.metadata ?? {}),
        campaign_id: payload.campaign_id,
        cohort_id: payload.cohort_id,
        retry_attempt: payload.retry_attempt,
        next_action_status: payload.next_action_status ?? null,
        failure_reason: payload.failure_reason ?? null,
      },
    },
  };
}
