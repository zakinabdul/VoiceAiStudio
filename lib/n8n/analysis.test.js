import { test, expect } from 'bun:test';
import { allowedWebhook } from './dispatcher';
import { dashboardSettings, sendAnalysis } from './analysis';
import { POST } from '../../app/api/n8n/call-analysis/route';
test('HTTP only for local development', () => {
  expect(allowedWebhook('http://127.0.0.1:5678', true)).toBe(true);
  expect(allowedWebhook('http://localhost:5678', false)).toBe(false);
  expect(allowedWebhook('http://localhost.example.com', true)).toBe(false);
  expect(allowedWebhook('https://automation.example.org', false)).toBe(true);
});
test('analysis opt in, masked delivery, callback validation, binding and replay', async () => {
  const config = {
    NEXT_PUBLIC_SUPABASE_URL: 'https://db.invalid',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'fixture',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture',
    N8N_ENABLED: 'true',
    N8N_WEBHOOK_SECRET: 'out',
    N8N_CALLBACK_SECRET: 'in',
    N8N_WEBHOOK_URL: 'https://automation.invalid',
  };
  const saved = Object.fromEntries(
    Object.keys(config).map((k) => [k, process.env[k]]),
  );
  const original = globalThis.fetch;
  const business_id = crypto.randomUUID(),
    call_id = crypto.randomUUID();
  let enabled = false,
    job,
    sent;
  try {
    Object.assign(process.env, config);
    globalThis.fetch = async (url, init) => {
      const u = new URL(url);
      const row = init.body ? JSON.parse(init.body) : null;
      if (u.host === 'automation.invalid') {
        sent = row.data;
        return Response.json({});
      }
      if (u.pathname.endsWith('analysis_settings'))
        return Response.json([{ enabled }]);
      if (u.pathname.endsWith('/calls'))
        return Response.json([
          {
            transcript: [
              { role: 'user', en_text: 'Call 9012345678 or a@example.com' },
            ],
          },
        ]);
      if (u.pathname.endsWith('/call_analysis') && u.searchParams.has('order')) {
        expect(u.searchParams.get('select')).toBe('call_id,state,requested_at');
        return Response.json(job && u.searchParams.get('business_id') === 'eq.' + job.business_id
          ? [{ call_id: job.call_id, state: job.state, requested_at: job.requested_at }] : []);
      }
      if (init.method === 'POST') {
        job = row;
        return Response.json(row);
      }
      const match = ['business_id', 'call_id', 'request_id'].every(
        (k) => u.searchParams.get(k) === 'eq.' + job[k],
      );
      if (init.method === 'PATCH') {
        if (!match || job.state === 'complete') return Response.json([]);
        Object.assign(job, row);
        return Response.json([job]);
      }
      return Response.json(match ? [job] : []);
    };
    expect(await sendAnalysis(business_id, call_id)).toBe(false);
    expect(sent).toBeUndefined();
    expect((await dashboardSettings(business_id)).latest).toBeNull();
    enabled = true;
    expect(await sendAnalysis(business_id, call_id)).toBe(true);
    expect(sent.transcript).toBe('user: Call [number] or [email]');
    const analysis = {
      intent: 'callback',
      summary: 'Requested callback',
      sentiment: 'neutral',
      buying_interest: 'none',
      lead_score: 0,
      priority: 'medium',
      resolution: 'unresolved',
      customer_requirements: [],
      products_requested: [],
      follow_up_required: true,
      human_assistance_required: true,
      complaint_detected: false,
      recommended_action: 'Call back',
    };
    const send = async (changes = {}, key = 'in') =>
      (
        await POST(
          new Request('http://localhost/api/n8n/call-analysis', {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'X-Callwell-Secret': key,
            },
            body: JSON.stringify({
              business_id,
              call_id,
              request_id: sent.request_id,
              analysis,
              ...changes,
            }),
          }),
        )
      ).status;
    expect(await send({}, 'wrong')).toBe(401);
    expect(await send({ analysis: { ...analysis, lead_score: 101 } })).toBe(
      422,
    );
    expect(await send({ business_id: crypto.randomUUID() })).toBe(409);
    expect(await send({ request_id: crypto.randomUUID() })).toBe(409);
    expect(await send()).toBe(200);
    expect(await send({ analysis: { ...analysis, lead_score: 90 } })).toBe(200);
    expect(job.result.lead_score).toBe(0);
    expect((await dashboardSettings(business_id)).latest.state).toBe('complete');
    expect((await dashboardSettings(crypto.randomUUID())).latest).toBeNull();
  } finally {
    globalThis.fetch = original;
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
