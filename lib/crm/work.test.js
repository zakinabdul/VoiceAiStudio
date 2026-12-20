import { test, expect } from 'bun:test';
import { parseDue, workWindow, istInput } from './work';
import { planCall } from '../sarvam/decisions';
import { normalizeSarvamWebhookPayload } from '../sarvam/mapper';
import { SAMPLE_SARVAM_INBOUND_ENGLISH as example } from '../sarvam/sample-events';

const now = Date.parse('2026-12-15T18:30:00Z');
const event = (vars) =>
  normalizeSarvamWebhookPayload({
    ...example,
    output_agent_variables: vars,
    final_agent_variables: {},
    metadata: {},
  }).data;
test('IST midnight, due today and near deadlines', () => {
  const bounds = workWindow(now);
  expect(bounds.start).toBe(new Date(now).toISOString());
  expect(bounds.end).toBe('2026-12-16T18:30:00.000Z');
  expect(bounds.soon).toBe('2026-12-15T18:45:00.000Z');
  expect(parseDue('2026-02-30T09:00')).toBeNull();
  expect(parseDue(istInput(bounds.soon))).toBe(bounds.soon);
});
test('routine questions and complaints do not become leads', () => {
  expect(
    planCall(
      event({ intent: 'opening hours', summary: 'Asked about timings' }),
      now,
    ).createLead,
  ).toBe(false);
  expect(planCall(event({ category: 'support_request' }), now).createLead).toBe(
    false,
  );
  expect(planCall(event({ is_lead: 'true' }), now).createLead).toBe(true);
  expect(
    planCall(event({ is_lead: false, category: 'pricing_enquiry' }), now)
      .createLead,
  ).toBe(false);
  expect(planCall(event({ category: 'pricing_enquiry' }), now).createLead).toBe(
    true,
  );
});
test('request with an explicit offset sets due time and an invalid time gets a visible fallback', () => {
  const callback = event({
    follow_up_at: '2026-12-16T10:00:00+05:30',
    is_lead: false,
  });
  expect(callback.follow_up_required).toBe(true);
  expect(planCall(callback, now).due).toBe('2026-12-16T04:30:00.000Z');
  const fallback = planCall(event({ follow_up_at: 'tomorrow morning' }), now);
  expect(fallback.description).toContain('Check the requested time');
  expect(fallback.due).toBe('2026-12-16T18:30:00.000Z');
  expect(
    event({ follow_up_required: false, follow_up_at: 'tomorrow' })
      .follow_up_required,
  ).toBe(false);
});

test('appointment requests and human handoffs reach staff even without a sales summary', () => {
  const appointment = event({
    appointment_requested: true,
    human_assistance_required: false,
  });
  expect(appointment.category).toBe('appointment_request');
  expect(appointment.follow_up_required).toBe(true);
  expect(planCall(appointment, now).createLead).toBe(true);
  const help = event({ human_assistance_required: true, is_lead: false });
  expect(help.follow_up_required).toBe(true);
  expect(planCall(help, now).createLead).toBe(false);
});

test('website only is the default even if an old workflow URL exists', async () => {
  const { dispatchN8nWorkflowEvent } = await import('../n8n/dispatcher');
  const original = {
    enabled: process.env.N8N_ENABLED,
    url: process.env.N8N_WEBHOOK_URL,
  };
  try {
    delete process.env.N8N_ENABLED;
    process.env.N8N_WEBHOOK_URL = 'https://example.invalid';
    expect(await dispatchN8nWorkflowEvent('lead.created', {})).toEqual({
      dispatched: false,
      reason: 'Website only',
    });
  } finally {
    if (original.enabled === undefined) delete process.env.N8N_ENABLED;
    else process.env.N8N_ENABLED = original.enabled;
    if (original.url === undefined) delete process.env.N8N_WEBHOOK_URL;
    else process.env.N8N_WEBHOOK_URL = original.url;
  }
});
test('dental string flags and blank flags respect the requested action', () => {
  const confirm = event({
    call_outcome: 'confirmed',
    follow_up_required: ' false ',
    is_lead: 'false',
    human_assistance_required: 'false',
  });
  expect(confirm.follow_up_required).toBe(false);
  expect(planCall(confirm, now).createLead).toBe(false);
  expect(
    event({ call_outcome: 'callback_requested', follow_up_required: '' })
      .follow_up_required,
  ).toBe(true);
  expect(
    event({ call_outcome: 'rescheduled', follow_up_required: 'false' })
      .follow_up_required,
  ).toBe(false);
  expect(
    event({ human_assistance_required: ' TRUE ' }).follow_up_required,
  ).toBe(true);
  expect(
    event({ call_outcome: 'cancelled', follow_up_required: 'true' })
      .follow_up_required,
  ).toBe(true);
});
