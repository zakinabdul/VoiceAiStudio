import { z } from 'zod';

/**
 * Official Sarvam Voice Agents Webhook Schemas
 * Derived directly from sarvam://schemas/webhook-payload
 */

export const sarvamInteractionTurnSchema = z.object({
  role: z.enum(['user', 'agent']),
  en_text: z.string(),
  indic_text: z.string().nullable().optional(),
});

export const sarvamInboundWebhookSchema = z.object({
  app_id: z.string().min(1),
  app_version: z.number().int(),
  deployment_id: z.string().min(1),
  interaction_id: z.string().min(1),
  user_phone_number: z.string().min(1),
  agent_phone_number: z.string().min(1),
  duration: z.number().optional().default(0),
  recording_url: z.string().nullable().optional(),
  start_datetime: z.string().nullable().optional(),
  end_datetime: z.string().nullable().optional(),
  final_agent_variables: z.record(z.string(), z.unknown()).nullable().optional(),
  output_agent_variables: z.record(z.string(), z.unknown()).nullable().optional(),
  interaction_transcript: z.array(sarvamInteractionTurnSchema).nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

export const sarvamWebhookExperimentSchema = z.object({
  experiment_id: z.string(),
  variant_id: z.string(),
});

export const sarvamOutboundWebhookSchema = z.object({
  app_id: z.string().min(1),
  app_version: z.number().int(),
  experiment: sarvamWebhookExperimentSchema.nullable().optional(),
  attempt_id: z.string().min(1),
  campaign_id: z.string().min(1),
  cohort_id: z.string().min(1),
  completion_status: z.enum(['failed', 'partial', 'completed']),
  connectivity_status: z
    .enum(['busy', 'failed', 'connected', 'no_answer'])
    .nullable()
    .optional(),
  next_action_status: z
    .enum([
      'retry',
      'reschedule',
      'business_retry',
      'short_duration_retry',
      'provider_error_retry',
      'internal_error_retry',
    ])
    .nullable()
    .optional(),
  failure_reason: z.string().nullable().optional(),
  user_identifier: z.string().min(1),
  user_phone_number: z.string().min(1),
  agent_phone_number: z.string().nullable().optional(),
  duration: z.number().nullable().optional(),
  interaction_id: z.string().nullable().optional(),
  recording_url: z.string().nullable().optional(),
  retry_attempt: z.number().int().optional().default(0),
  executed_at: z.string().nullable().optional(),
  start_datetime: z.string().nullable().optional(),
  end_datetime: z.string().nullable().optional(),
  initial_agent_variables: z.record(z.string(), z.unknown()).nullable().optional(),
  final_agent_variables: z.record(z.string(), z.unknown()).nullable().optional(),
  output_agent_variables: z.record(z.string(), z.unknown()).nullable().optional(),
  interaction_transcript: z.array(sarvamInteractionTurnSchema).nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

export const sarvamWebhookPayloadSchema = z.union([
  sarvamInboundWebhookSchema,
  sarvamOutboundWebhookSchema,
]);

export type SarvamInboundWebhookPayload = z.infer<typeof sarvamInboundWebhookSchema>;
export type SarvamOutboundWebhookPayload = z.infer<typeof sarvamOutboundWebhookSchema>;
export type SarvamWebhookPayload = z.infer<typeof sarvamWebhookPayloadSchema>;
