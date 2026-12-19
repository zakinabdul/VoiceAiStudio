import { z } from 'zod';
import { priorities } from '@/lib/crm/work';
import type { NormalizedCallEvent } from '@/types/database';

const instant = z.iso.datetime({ offset: true });
export function callbackAt(value: unknown) {
  return instant.safeParse(value).success
    ? new Date(String(value)).toISOString()
    : null;
}
export function planCall(call: NormalizedCallEvent, now: number) {
  const variables = call.extracted_requirements || {};
  const requested = variables.follow_up_at ?? variables.callback_at;
  const timestamp = callbackAt(requested);
  const appointment =
    call.category === 'appointment_request' ||
    call.outcome === 'appointment_requested';
  const missed = ['missed', 'no_answer', 'failed', 'busy'].includes(
    call.status,
  );
  const commercial =
    !!call.category &&
    [
      'product_enquiry',
      'service_enquiry',
      'pricing_enquiry',
      'installation_enquiry',
    ].includes(call.category);
  const flag = String(variables.is_lead).trim().toLowerCase();
  const createLead =
    !missed &&
    (flag === 'true' || (flag !== 'false' && (commercial || appointment)));
  const priority = String(variables.lead_priority ?? variables.priority ?? '')
    .trim()
    .toLowerCase();
  const due =
    timestamp ??
    new Date(now + (appointment || missed ? 4 : 24) * 3600000).toISOString();
  const instructions =
    call.summary ||
    call.intent ||
    'Review the original call before contacting the customer.';
  const reason = timestamp
    ? 'Requested callback time supplied by the agent.'
    : requested
      ? 'Check the requested time. A default deadline was used.'
      : 'Default callback deadline. Confirm timing with the customer.';
  return {
    createLead,
    due,
    priority: priorities.includes(priority)
      ? priority
      : appointment || missed || call.follow_up_required
        ? 'high'
        : 'medium',
    description: instructions + '\n' + reason,
  };
}
