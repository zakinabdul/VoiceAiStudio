export type BusinessRole = 'owner' | 'admin' | 'staff';

export type CallDirection = 'incoming' | 'outgoing';

export type CallStatus =
  | 'unknown'
  | 'completed'
  | 'answered'
  | 'missed'
  | 'failed'
  | 'partial'
  | 'no_answer'
  | 'busy';

export type CallOutcome =
  | 'successfully_handled'
  | 'enquiry_received'
  | 'appointment_requested'
  | 'follow_up_required'
  | 'unresolved';

export type LeadCategory =
  | 'product_enquiry'
  | 'service_enquiry'
  | 'pricing_enquiry'
  | 'installation_enquiry'
  | 'appointment_request'
  | 'general_enquiry'
  | 'support_request';

export type LeadStatus =
  | 'new'
  | 'contacted'
  | 'interested'
  | 'follow_up_required'
  | 'converted'
  | 'not_interested'
  | 'closed';

export type PriorityLevel = 'low' | 'medium' | 'high' | 'urgent';

export type FollowUpStatus = 'pending' | 'completed' | 'overdue' | 'cancelled';

export type CustomerStatus = 'active' | 'vip' | 'inactive' | 'blocked';

export interface InteractionTurn {
  role: 'user' | 'agent';
  en_text: string;
  indic_text?: string | null;
}

export interface BusinessNotificationPreferences {
  follow_up_reminders: boolean;
  new_lead_alerts: boolean;
  call_completion_alerts: boolean;
  digest_frequency: 'realtime' | 'hourly' | 'daily';
}

export interface Business {
  id: string;
  name: string;
  industry: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logo_url: string | null;
  notification_preferences: BusinessNotificationPreferences;
  created_at: string;
  updated_at?: string;
}

export interface Profile {
  id: string;
  full_name: string | null;
  email: string;
  avatar_url?: string | null;
  created_at: string;
}

export interface BusinessMember {
  id: string;
  business_id: string;
  user_id: string;
  role: BusinessRole;
  created_at: string;
  profile?: Profile | null;
}

export interface BusinessInvitation {
  id: string;
  business_id: string;
  email: string;
  role: Exclude<BusinessRole, 'owner'>;
  invited_by: string | null;
  status: 'pending' | 'accepted' | 'revoked';
  created_at: string;
}

export interface AgentConfiguration {
  business_name?: string;
  business_description?: string;
  business_location?: string;
  operating_hours?: string;
  services_offered?: string[];
  faqs?: Array<{ question: string; answer: string }>;
  contact_info?: {
    phone?: string;
    email?: string;
    whatsapp?: string;
  };
}

export interface Agent {
  id: string;
  business_id: string;
  provider: string;
  provider_agent_id: string;
  provider_deployment_id: string | null;
  name: string;
  status: 'active' | 'inactive' | 'draft' | 'paused';
  supported_languages: string[];
  configuration: AgentConfiguration;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  business_id: string;
  name: string | null;
  phone: string;
  email: string | null;
  location: string | null;
  tags: string[];
  status: CustomerStatus;
  notes: string | null;
  preferred_channel: 'phone' | 'whatsapp' | 'email';
  whatsapp_opt_in: boolean;
  first_interaction_at: string;
  last_interaction_at: string;
  total_calls: number;
  created_at: string;
  updated_at: string;
}

export interface CallRecord {
  id: string;
  business_id: string;
  agent_id: string | null;
  provider: string;
  provider_call_id: string;
  provider_interaction_id: string | null;
  provider_deployment_id: string | null;
  provider_campaign_id: string | null;
  customer_id: string | null;
  customer_phone: string;
  direction: CallDirection;
  language: string;
  start_time: string | null;
  end_time: string | null;
  duration_seconds: number;
  status: CallStatus;
  category: string | null;
  intent: string | null;
  outcome: CallOutcome | null;
  summary: string | null;
  extracted_requirements: Record<string, unknown> | null;
  transcript: InteractionTurn[] | null;
  recording_url: string | null;
  follow_up_required: boolean;
  raw_metadata: Record<string, unknown> | null;
  created_at: string;
  customer?: Pick<Customer, 'id' | 'name' | 'phone' | 'email' | 'location' | 'status'> | null;
  agent?: Pick<Agent, 'id' | 'name' | 'provider' | 'provider_agent_id'> | null;
}

export interface Lead {
  id: string;
  business_id: string;
  customer_id: string | null;
  call_id: string | null;
  category: LeadCategory;
  summary: string;
  source: 'ai_voice_call' | 'manual' | 'whatsapp' | 'web';
  status: LeadStatus;
  priority: PriorityLevel;
  assigned_to: string | null;
  notes: string | null;
  next_follow_up_at: string | null;
  created_at: string;
  updated_at: string;
  customer?: Pick<Customer, 'id' | 'name' | 'phone' | 'location'> | null;
  assignee?: Pick<Profile, 'id' | 'full_name' | 'email'> | null;
}

export interface FollowUpTask {
  id: string;
  business_id: string;
  customer_id: string | null;
  lead_id: string | null;
  call_id: string | null;
  title: string;
  description: string | null;
  due_date: string;
  priority: PriorityLevel;
  status: FollowUpStatus;
  assigned_to: string | null;
  notification_channel: 'dashboard' | 'whatsapp' | 'email';
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  customer?: Pick<Customer, 'id' | 'name' | 'phone'> | null;
  lead?: Pick<Lead, 'id' | 'category' | 'summary' | 'status'> | null;
  assignee?: Pick<Profile, 'id' | 'full_name' | 'email'> | null;
}

export interface WebhookEventRecord {
  id: string;
  business_id: string | null;
  provider: string;
  event_id: string | null;
  event_type: string;
  payload: Record<string, unknown>;
  signature_verified: boolean;
  processing_status: 'received' | 'processed' | 'duplicate' | 'failed';
  error_message: string | null;
  received_at: string;
  processed_at: string | null;
}

export interface AuditLog {
  id: string;
  business_id: string;
  user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

/**
 * Normalized internal call event produced by any voice AI provider adapter
 * (starting with Sarvam AI).
 */
export interface NormalizedCallEvent {
  business_id: string | null;
  provider: 'sarvam';
  provider_event_type: 'inbound_call' | 'outbound_attempt';
  provider_agent_id: string;
  provider_app_version: number;
  provider_call_id: string;
  provider_interaction_id: string | null;
  provider_deployment_id: string | null;
  provider_campaign_id: string | null;
  customer_phone: string;
  agent_phone: string | null;
  customer_name: string | null;
  direction: CallDirection;
  language: string;
  start_time: string | null;
  end_time: string | null;
  duration_seconds: number;
  status: CallStatus;
  summary: string | null;
  category: LeadCategory | null;
  intent: string | null;
  outcome: CallOutcome | null;
  follow_up_required: boolean;
  extracted_requirements: Record<string, unknown> | null;
  transcript: InteractionTurn[] | null;
  recording_url: string | null;
  raw_metadata: Record<string, unknown> | null;
}
