import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase/config';

export interface IntegrationStatusItem {
  id: 'sarvam' | 'supabase' | 'n8n' | 'whatsapp';
  name: string;
  description: string;
  status: 'connected' | 'test_mode' | 'requires_configuration' | 'planned';
  details: string;
}

export function getServerIntegrationStatuses(): IntegrationStatusItem[] {
  const supabaseReady = isSupabaseConfigured() && isSupabaseAdminConfigured();
  const sarvamWebhookSecret = process.env.SARVAM_WEBHOOK_SECRET?.trim();
  const sarvamApiKey = process.env.SARVAM_API_KEY?.trim();
  const hasSarvamSecret = Boolean(
    sarvamWebhookSecret && !sarvamWebhookSecret.includes('your_sarvam_webhook')
  );
  const hasSarvamApi = Boolean(sarvamApiKey && !sarvamApiKey.includes('your_sarvam_api'));
  const hasN8n = Boolean(process.env.N8N_WEBHOOK_URL?.trim());

  return [
    {
      id: 'sarvam',
      name: 'Sarvam AI Voice Receptionist',
      description: 'Receives signed call-end webhooks (Inbound & Outbound) in Malayalam and English.',
      status: hasSarvamSecret ? 'connected' : 'test_mode',
      details: hasSarvamSecret
        ? `Webhook HMAC verification active${hasSarvamApi ? ' · API key configured' : ''}`
        : 'Running in Test Mode — add SARVAM_WEBHOOK_SECRET in server environment to enforce live signature verification.',
    },
    {
      id: 'supabase',
      name: 'Supabase PostgreSQL & Auth',
      description: 'Multi-tenant database, Row Level Security, and user session authentication.',
      status: supabaseReady ? 'connected' : 'requires_configuration',
      details: supabaseReady
        ? 'Connected with RLS and service-role webhook ingestion.'
        : 'Add NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY.',
    },
    {
      id: 'n8n',
      name: 'n8n Automation Workflows',
      description: 'Optional outbound triggers for follow-up notifications, reminders, and CRM sync.',
      status: hasN8n ? 'connected' : 'requires_configuration',
      details: hasN8n
        ? 'Outbound workflow webhook configured.'
        : 'Optional: set N8N_WEBHOOK_URL to dispatch follow-up & lead events.',
    },
    {
      id: 'whatsapp',
      name: 'WhatsApp Business Platform',
      description: 'Customer chat threads, automated replies, and follow-up reminders.',
      status: 'planned',
      details: 'Architecture ready (customer preferred_channel & opt-in stored); planned for next release.',
    },
  ];
}
