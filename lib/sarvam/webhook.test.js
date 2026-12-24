import { test, expect } from 'bun:test';
import {
  computeSarvamSignature,
  verifySarvamWebhookSignature,
} from './signature';
import { normalizeSarvamWebhookPayload } from './mapper';
import {
  SAMPLE_SARVAM_INBOUND_MALAYALAM as inbound,
  SAMPLE_SARVAM_INBOUND_ENGLISH as english,
  SAMPLE_SARVAM_OUTBOUND_UNANSWERED as outbound,
} from './sample-events';
import { POST } from '../../app/api/webhooks/sarvam/route';

const rawBody = JSON.stringify(inbound);
const signingSecret = 'fixture-only';
const timestampHeader = '1700000000';
const signed = {
  rawBody,
  signingSecret,
  timestampHeader,
  nowSeconds: Number(timestampHeader),
  signatureHeader: computeSarvamSignature(
    signingSecret,
    timestampHeader,
    rawBody,
  ),
};
test('signature binds the exact body and timestamp', () => {
  expect(verifySarvamWebhookSignature(signed).verified).toBe(true);
  for (const change of [
    { rawBody: rawBody + ' ' },
    { nowSeconds: signed.nowSeconds + 301 },
    { signatureHeader: null },
    { signingSecret: '' },
  ]) {
    expect(verifySarvamWebhookSignature({ ...signed, ...change }).mode).toBe(
      'rejected',
    );
  }
});
for (const sample of [inbound, english, outbound]) {
  test('maps ' + (sample.interaction_id || sample.attempt_id), () => {
    const result = normalizeSarvamWebhookPayload(sample);
    expect(result.ok).toBe(true);
    expect(result.data.provider_agent_id).toBe(sample.app_id);
    expect(result.data.provider_deployment_id).toBe(
      sample.deployment_id ?? null,
    );
    expect(result.data.follow_up_required).toBe(true);
  });
}
test('HTTP handler rejects unsigned calls and reports missing storage for signed calls', async () => {
  const keys = ['SARVAM_WEBHOOK_SECRET', 'SUPABASE_SERVICE_ROLE_KEY'];
  const saved = keys.map((key) => process.env[key]);
  try {
    process.env.SARVAM_WEBHOOK_SECRET = signingSecret;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const send = (headers) =>
      POST(
        new Request('http://localhost/api/webhooks/sarvam', {
          method: 'POST',
          headers,
          body: rawBody,
        }),
      );
    expect((await send({})).status).toBe(401);
    const oversized = new Request('http://localhost/api/webhooks/sarvam', {
      method: 'POST',
      body: 'x'.repeat(1024 * 1024 + 1),
    });
    expect((await POST(oversized)).status).toBe(413);
    const timestamp = String(Math.floor(Date.now() / 1000));
    expect(
      (
        await send({
          'Sarvam-Signature': computeSarvamSignature(
            signingSecret,
            timestamp,
            rawBody,
          ),
          'Sarvam-Timestamp': timestamp,
        })
      ).status,
    ).toBe(503);
  } finally {
    keys.forEach((key, i) => {
      if (saved[i] === undefined) delete process.env[key];
      else process.env[key] = saved[i];
    });
  }
});

for (const failure of [null, 'transaction', 'receipt race', 'interruption'])
  test(
    failure
      ? 'signed delivery recovers after failure at ' + failure
      : 'signed delivery routes only to the linked agent, dispatches minimal events and ignores a retry',
    async () => {
      const records = new Map();
      let failOnce = failure;
      const config = {
        NEXT_PUBLIC_SUPABASE_URL: 'https://fixture.invalid',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'fixture',
        SUPABASE_SERVICE_ROLE_KEY: 'fixture',
        SARVAM_WEBHOOK_SECRET: signingSecret,
        N8N_ENABLED: 'true',
        N8N_WEBHOOK_URL: 'https://automation.invalid/hook',
        N8N_WEBHOOK_SECRET: 'fixture-secret',
      };
      const saved = Object.fromEntries(
        Object.keys(config).map((key) => [key, process.env[key]]),
      );
      const original = globalThis.fetch;
      const writes = [],
        events = [];
      let agent = null,
        processed = false;
      try {
        Object.assign(process.env, config);
        globalThis.fetch = async (url, init) => {
          const target = new URL(url);
          const body = init.body ? JSON.parse(init.body) : null;
          if (target.hostname === 'automation.invalid') {
            events.push({
              body,
              secret: new Headers(init.headers).get('X-Webhook-Secret'),
            });
            return Response.json({});
          }
          if (target.hostname !== 'fixture.invalid')
            throw Error('Unexpected request');
          const table = target.pathname.split('/').pop();
          if (init.method === 'GET') {
            if (table === 'agents') return Response.json(agent ? [agent] : []);
            if (records.has(table)) return Response.json([records.get(table)]);
            if (table === 'webhook_events' && processed)
              return Response.json([
                { id: 'event', processing_status: 'processed' },
              ]);
            return Response.json([]);
          }
          writes.push({ table, body, method: init.method });
          if (table === 'webhook_events') {
            records.set(table, { id: 'event', processing_status: 'received' });
            if (failOnce === 'receipt race') {
              failOnce = null;
              return Response.json({ code: '23505' }, { status: 409 });
            }
            return Response.json(records.get(table));
          }
          if (table !== 'commit_sarvam_call') throw Error('Unexpected write');
          if (failOnce) {
            const interrupt = failOnce === 'interruption';
            failOnce = null;
            if (interrupt) throw Error('connection interrupted');
            return Response.json({ code: '23514' }, { status: 400 });
          }
          records.delete('webhook_events');
          processed = true;
          return Response.json({
            call_id: 'call',
            customer_id: 'customer',
            lead_id: 'lead',
            follow_up_task_id: 'task',
            new_call: true,
            new_lead: true,
            new_task: true,
            status: 'completed',
            analyze: true,
          });
        };
        const body = JSON.stringify({
          ...inbound,
          output_agent_variables: {
            ...inbound.output_agent_variables,
            follow_up_at: '2027-01-01T10:00:00+05:30',
            lead_priority: 'urgent',
          },
          metadata: { business_id: 'wrong' },
        });
        const stamp = String(Math.floor(Date.now() / 1000));
        const send = () =>
          POST(
            new Request('http://localhost/api/webhooks/sarvam', {
              method: 'POST',
              body,
              headers: {
                'Sarvam-Timestamp': stamp,
                'Sarvam-Signature': computeSarvamSignature(
                  signingSecret,
                  stamp,
                  body,
                ),
              },
            }),
          );
        expect((await send()).status).toBe(422);
        agent = {
          id: 'agent',
          business_id: 'linked',
          status: 'active',
          provider_deployment_id: 'other',
        };
        expect((await send()).status).toBe(422);
        expect(writes.every((row) => row.table === 'webhook_events')).toBe(
          true,
        );
        agent.provider_deployment_id = inbound.deployment_id;
        agent.configuration = { pilot_phone: '+12025550177' };
        expect((await send()).status).toBe(422);
        agent.configuration.pilot_phone = inbound.agent_phone_number;
        agent.status = 'draft';
        expect((await send()).status).toBe(422);
        agent.status = 'paused';
        expect((await send()).status).toBe(422);
        expect(writes.every((row) => row.table === 'webhook_events')).toBe(
          true,
        );
        agent.status = 'active';
        if (failure && failure !== 'receipt race') {
          expect((await send()).status).toBe(503);
          expect(events).toHaveLength(0);
        }
        expect((await send()).status).toBe(200);
        expect((await (await send()).json()).duplicate).toBe(true);
        expect(
          writes.filter(
            (row) => row.table === 'webhook_events' && row.method === 'POST',
          ),
        ).toHaveLength(1);
        const commits = writes.filter(
          (row) => row.table === 'commit_sarvam_call',
        );
        for (const { body } of commits) {
          expect(body.p_receipt).toBe('event');
          expect(body.p_business).toBe('linked');
          expect(body.p_call.business_id).toBe('linked');
          expect(body.p_plan.due).toBe('2027-01-01T04:30:00.000Z');
          expect(body.p_plan.priority).toBe('urgent');
        }
        expect(events.map((event) => event.body.event).sort()).toEqual([
          'call.completed',
          'follow_up.created',
          'lead.created',
        ]);
        for (const event of events) {
          expect(event.secret).toBe(config.N8N_WEBHOOK_SECRET);
          expect(event.body.data.business_id).toBe('linked');
          expect(JSON.stringify(event.body)).not.toContain(
            inbound.user_phone_number,
          );
        }
      } finally {
        globalThis.fetch = original;
        for (const [key, value] of Object.entries(saved)) {
          if (value === undefined) delete process.env[key];
          else process.env[key] = value;
        }
      }
    },
  );

import { planCall } from './decisions';
test('missing evidence never defaults to English or successful completion', () => {
  const call = normalizeSarvamWebhookPayload({
    app_id: 'synthetic',
    app_version: 1,
    interaction_id: 'unknown',
    deployment_id: 'dep',
    user_phone_number: '+12025550101',
    agent_phone_number: '+12025550102',
  }).data;
  expect(call.status).toBe('unknown');
  expect(call.language).toBe('Unknown');
  expect(call.outcome).toBeNull();
  expect(call.follow_up_required).toBe(false);
});
test('FAQ closes without a task while a solar site visit creates work', () => {
  const mapped = (intent) =>
    normalizeSarvamWebhookPayload({
      ...english,
      app_id: 'solar',
      final_agent_variables: null,
      metadata: null,
      output_agent_variables: { intent },
    }).data;
  const faq = mapped('opening hours');
  expect(faq.follow_up_required).toBe(false);
  expect(planCall(faq, 0).createLead).toBe(false);
  const solar = mapped('solar site visit');
  expect(solar.category).toBe('installation_enquiry');
  expect(solar.follow_up_required).toBe(true);
  expect(planCall(solar, 0).createLead).toBe(true);
});

test('a documented busy callback creates work even without an explicit flag', () => {
  const call = normalizeSarvamWebhookPayload({
    ...english,
    interaction_id: '20260828/8448d531-12:47:17-0f1a2cb7',
    final_agent_variables: null,
    output_agent_variables: { call_outcome: 'busy_callback' },
  }).data;
  expect(call.follow_up_required).toBe(true);
  expect(call.outcome).toBe('follow_up_required');
  expect(planCall(call, 0).createLead).toBe(false);
});
