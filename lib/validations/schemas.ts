import { z } from 'zod';

export const businessProfileSchema = z.object({
  name: z.string().trim().min(2, 'Business name is required').max(120),
  industry: z.string().trim().max(100).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email('Enter a valid email').or(z.literal('')).optional().nullable(),
  website: z.string().trim().url('Enter a valid URL').or(z.literal('')).optional().nullable(),
  logo_url: z.string().trim().url('Enter a valid logo URL').or(z.literal('')).optional().nullable(),
});

export const notificationPreferencesSchema = z.object({
  follow_up_reminders: z.boolean(),
  new_lead_alerts: z.boolean(),
  call_completion_alerts: z.boolean(),
  digest_frequency: z.enum(['realtime', 'hourly', 'daily']),
});

export const customerSchema = z.object({
  name: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().min(6, 'Phone number is required').max(30),
  email: z.string().trim().email('Invalid email address').or(z.literal('')).optional().nullable(),
  location: z.string().trim().max(160).optional().nullable(),
  tags: z.array(z.string().trim().min(1).max(40)).default([]),
  status: z.enum(['active', 'vip', 'inactive', 'blocked']).default('active'),
  notes: z.string().trim().max(4000).optional().nullable(),
  preferred_channel: z.enum(['phone', 'whatsapp', 'email']).default('phone'),
  whatsapp_opt_in: z.boolean().default(false),
});

export const leadSchema = z.object({
  customer_id: z.string().uuid().optional().nullable(),
  customer_phone: z.string().trim().optional().nullable(),
  customer_name: z.string().trim().optional().nullable(),
  call_id: z.string().uuid().optional().nullable(),
  category: z.enum([
    'product_enquiry',
    'service_enquiry',
    'pricing_enquiry',
    'installation_enquiry',
    'appointment_request',
    'general_enquiry',
    'support_request',
  ]),
  summary: z.string().trim().min(3, 'Summary is required').max(1000),
  source: z.enum(['ai_voice_call', 'manual', 'whatsapp', 'web']).default('manual'),
  status: z
    .enum([
      'new',
      'contacted',
      'interested',
      'follow_up_required',
      'converted',
      'not_interested',
      'closed',
    ])
    .default('new'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  assigned_to: z.string().uuid().optional().nullable(),
  notes: z.string().trim().max(4000).optional().nullable(),
  next_follow_up_at: z.string().optional().nullable(),
});

export const followUpTaskSchema = z.object({
  customer_id: z.string().uuid().optional().nullable(),
  lead_id: z.string().uuid().optional().nullable(),
  call_id: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(2, 'Task title is required').max(200),
  description: z.string().trim().max(2000).optional().nullable(),
  due_date: z.string().min(1, 'Due date is required'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  status: z.enum(['pending', 'completed', 'overdue', 'cancelled']).default('pending'),
  assigned_to: z.string().uuid().optional().nullable(),
  notification_channel: z.enum(['dashboard', 'whatsapp', 'email']).default('dashboard'),
});

export const agentConfigSchema = z.object({
  business_name: z.string().trim().min(1).max(150),
  business_description: z.string().trim().max(2000).optional().default(''),
  business_location: z.string().trim().max(300).optional().default(''),
  operating_hours: z.string().trim().max(300).optional().default(''),
  services_offered: z.array(z.string().trim().min(1)).default([]),
  faqs: z
    .array(
      z.object({
        question: z.string().trim().min(1),
        answer: z.string().trim().min(1),
      })
    )
    .default([]),
  contact_info: z
    .object({
      phone: z.string().trim().optional().default(''),
      email: z.string().trim().optional().default(''),
      whatsapp: z.string().trim().optional().default(''),
    })
    .default({ phone: '', email: '', whatsapp: '' }),
});

export const teamInviteSchema = z.object({
  email: z.string().trim().email('Valid email address is required'),
  role: z.enum(['admin', 'staff']).default('staff'),
});
