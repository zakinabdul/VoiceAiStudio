import type { SarvamInboundWebhookPayload, SarvamOutboundWebhookPayload } from './schemas';

export const SAMPLE_SARVAM_INBOUND_MALAYALAM: SarvamInboundWebhookPayload = {
  app_id: 'Dental-Clin-c55beddd-db1c',
  app_version: 4,
  deployment_id: 'dep_malabar_inbound_01',
  interaction_id: `int_sample_ml_${Date.now()}`,
  user_phone_number: '+919847055667',
  agent_phone_number: '+914842358900',
  duration: 138,
  recording_url: null,
  start_datetime: new Date(Date.now() - 138_000).toISOString(),
  end_datetime: new Date().toISOString(),
  output_agent_variables: {
    customer_name: 'Suresh Babu',
    language: 'Malayalam',
    category: 'appointment_request',
    intent: 'Book root canal consultation',
    outcome: 'appointment_requested',
    summary: 'Caller spoke in Malayalam asking for an evening root canal consultation tomorrow.',
    follow_up_required: true,
    preferred_slot: 'Tomorrow 5:30 PM',
  },
  final_agent_variables: {
    customer_name: 'Suresh Babu',
    preferred_slot: 'Tomorrow 5:30 PM',
    branch: 'Kochi MG Road',
  },
  interaction_transcript: [
    {
      role: 'agent',
      en_text: 'Namaskaram! Welcome to Malabar Dental Centre. How can I help you today?',
      indic_text: 'നമസ്കാരം! മലബാർ ഡെന്റൽ സെന്ററിലേക്ക് സ്വാഗതം. എനിക്ക് എങ്ങനെ സഹായിക്കാം?',
    },
    {
      role: 'user',
      en_text: 'Hello, I have tooth pain and need a root canal consultation tomorrow evening.',
      indic_text: 'ഹലോ, എനിക്ക് പല്ല് വേദനയുണ്ട്. നാളെ വൈകുന്നേരം റൂട്ട് കനാൽ കൺസൾട്ടേഷൻ വേണം.',
    },
    {
      role: 'agent',
      en_text: 'May I know your name so our coordinator can confirm your 5:30 PM slot?',
      indic_text: 'ദയവായി നിങ്ങളുടെ പേര് പറയാമോ? വൈകുന്നേരം 5:30 സ്ലോട്ട് കൺഫേം ചെയ്യാനാണ്.',
    },
    {
      role: 'user',
      en_text: 'My name is Suresh Babu.',
      indic_text: 'എന്റെ പേര് സുരേഷ് ബാബു എന്നാണ്.',
    },
  ],
  metadata: {
    environment: 'test_simulator',
  },
};

export const SAMPLE_SARVAM_INBOUND_ENGLISH: SarvamInboundWebhookPayload = {
  app_id: 'Dental-Clin-c55beddd-db1c',
  app_version: 4,
  deployment_id: 'dep_malabar_inbound_01',
  interaction_id: `int_sample_en_${Date.now()}`,
  user_phone_number: '+919895411220',
  agent_phone_number: '+914842358900',
  duration: 94,
  recording_url: null,
  start_datetime: new Date(Date.now() - 94_000).toISOString(),
  end_datetime: new Date().toISOString(),
  output_agent_variables: {
    customer_name: 'Meera Krishnan',
    language: 'English',
    category: 'pricing_enquiry',
    intent: 'Enquire about teeth whitening package pricing',
    outcome: 'enquiry_received',
    summary: 'Customer asked for laser teeth whitening cost and weekend availability.',
    follow_up_required: true,
  },
  final_agent_variables: {
    customer_name: 'Meera Krishnan',
    service_requested: 'Laser Teeth Whitening',
  },
  interaction_transcript: [
    {
      role: 'agent',
      en_text: 'Hello! Thank you for calling Malabar Dental Centre. How may I assist you?',
      indic_text: null,
    },
    {
      role: 'user',
      en_text: 'Hi, I am Meera Krishnan. Could you share the pricing for laser teeth whitening?',
      indic_text: null,
    },
    {
      role: 'agent',
      en_text: 'Our team can share the detailed package quote and available Saturday slots shortly.',
      indic_text: null,
    },
  ],
  metadata: {
    environment: 'test_simulator',
  },
};

export const SAMPLE_SARVAM_OUTBOUND_UNANSWERED: SarvamOutboundWebhookPayload = {
  app_id: 'Dental-Clin-c55beddd-db1c',
  app_version: 4,
  experiment: null,
  attempt_id: `att_sample_out_${Date.now()}`,
  campaign_id: 'camp_appointment_confirm_01',
  cohort_id: 'cohort_saturday_slots',
  completion_status: 'failed',
  connectivity_status: 'no_answer',
  next_action_status: 'retry',
  failure_reason: 'Recipient did not answer within 30 seconds.',
  user_identifier: 'cust_demo_009',
  user_phone_number: '+919447100299',
  agent_phone_number: '+914842358900',
  duration: null,
  interaction_id: null,
  recording_url: null,
  retry_attempt: 0,
  executed_at: new Date().toISOString(),
  start_datetime: null,
  end_datetime: null,
  initial_agent_variables: {
    customer_name: 'Joseph Thomas',
    language: 'Malayalam',
  },
  final_agent_variables: null,
  output_agent_variables: null,
  interaction_transcript: null,
  metadata: {
    environment: 'test_simulator',
  },
};
