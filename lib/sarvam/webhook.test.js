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

test('signed delivery routes only to the linked agent, dispatches minimal events and ignores a retry', async () => {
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
        if (table === 'webhook_events' && processed)
          return Response.json([
            { id: 'event', processing_status: 'processed' },
          ]);
        return Response.json([]);
      }
      writes.push({ table, body });
      if (table === 'webhook_events' && body.processing_status === 'processed')
        processed = true;
      return Response.json({ id: table });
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
    expect(writes.every((row) => row.table === 'webhook_events')).toBe(true);
    agent.provider_deployment_id = inbound.deployment_id;
    agent.configuration = { pilot_phone: '+12025550177' };
    expect((await send()).status).toBe(422);
    agent.configuration.pilot_phone = inbound.agent_phone_number;
    agent.status = 'draft';
    expect((await send()).status).toBe(422);
    agent.status = 'paused';
    expect((await send()).status).toBe(422);
    expect(writes.every((row) => row.table === 'webhook_events')).toBe(true);
    agent.status = 'active';
    expect((await send()).status).toBe(200);
    expect((await (await send()).json()).duplicate).toBe(true);
    expect(
      writes
        .filter((row) => row.table === 'calls')
        .map((row) => row.body.business_id),
    ).toEqual(['linked']);
    const task = writes.find((row) => row.table === 'follow_up_tasks').body;
    const lead = writes.find((row) => row.table === 'leads').body;
    expect(task.due_date).toBe('2027-01-01T04:30:00.000Z');
    expect(lead.next_follow_up_at).toBe(task.due_date);
    expect(task.priority).toBe('urgent');
    expect(task.lead_id).toBe('leads');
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
});
