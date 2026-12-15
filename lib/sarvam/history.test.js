import { test, expect } from 'bun:test';
import {
  historyFingerprint,
  fetchInteractions,
  testCall,
  readHistory,
} from './history';

const agent = {
  business_id: 'business',
  id: 'agent-row',
  provider_agent_id: 'provider',
};
const config = {
  agent,
  org: 'org',
  workspace: 'workspace',
  apiKey: 'fixture',
  sync: true,
};
const call = {
  interaction_id: '20261214/123',
  is_debug_call: 1,
  start_datetime: '2026-12-14T01:02:03',
  end_datetime: '2026-12-14T01:02:53',
  duration_in_seconds: 50.1,
  user_contact_masked: 'masked',
  user_contact: 'private',
  original_transcript: {
    messages: [
      { role: 'assistant', content: 'Hello' },
      { role: 'user', content: 'Hi' },
    ],
  },
  audio_url: 'https://agents.sarvam.ai/media',
};
test('a changed tenant or agent cannot reuse the approved binding', async () => {
  const digest = historyFingerprint(agent, 'org', 'workspace');
  for (const key of Object.keys(agent))
    expect(
      historyFingerprint({ ...agent, [key]: 'different' }, 'org', 'workspace'),
    ).not.toBe(digest);
  await expect(readHistory(agent, true)).rejects.toThrow(
    /not approved|Set SARVAM/,
  );
});
test('only explicit debug calls are imported and contact masking is preserved', () => {
  for (const flag of [0, false, 'false', '0', null, undefined])
    expect(testCall({ ...call, is_debug_call: flag }, agent)).toBeNull();
  const row = testCall(call, agent);
  expect(row.provider).toBe('sarvam_test');
  expect(row.provider_call_id).toBe(call.interaction_id);
  expect(row.customer_phone).toBe('masked');
  expect(row.transcript.map((turn) => turn.role)).toEqual(['agent', 'user']);
  expect(row.recording_url).toBe(call.audio_url);
  expect(row.start_time).toBe('2026-12-14T01:02:03.000Z');
  expect(
    testCall({ ...call, audio_url: 'https://sarvam.ai.other.invalid' }, agent)
      .recording_url,
  ).toBeNull();
});
test('fetch uses fixed origin, deduplicates paged results and reports bad credentials safely', async () => {
  const saved = globalThis.fetch;
  try {
    let requests = 0;
    globalThis.fetch = async (url, init) => {
      const target = new URL(url);
      expect(target.hostname).toBe('apps.sarvam.ai');
      expect(target.searchParams.get('offset')).toBe(String(requests++));
      expect(init.headers['X-API-Key']).toBe('fixture');
      expect(init.redirect).toBe('error');
      return Response.json({
        items: [call],
        total: 2,
        next_page_uri: 'https://other.invalid',
      });
    };
    const result = await fetchInteractions(config);
    expect(requests).toBe(2);
    expect(result.items.length).toBe(1);
    globalThis.fetch = async () => new Response('private', { status: 401 });
    await expect(fetchInteractions(config)).rejects.toThrow(/401/);
  } finally {
    globalThis.fetch = saved;
  }
});
