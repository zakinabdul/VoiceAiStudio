import { createHash } from 'node:crypto';
import { z } from 'zod';

// Server-managed allowlist. An editable agent ID alone cannot authorize a history read.
const approved = new Set([
  '78667d23d9aebf9946245404e7b581d4fe34c509b579e8507988c722cff13eea',
]);
export type HistoryAgent = {
  business_id: string;
  id: string;
  provider_agent_id: string;
};
export function historyFingerprint(
  agent: HistoryAgent,
  org: string,
  workspace: string,
) {
  const key = JSON.stringify([
    org,
    workspace,
    agent.business_id,
    agent.id,
    agent.provider_agent_id,
  ]);
  return createHash('sha256').update(key).digest('hex');
}

const interaction = z.object({
  interaction_id: z.string().min(1),
  is_debug_call: z.union([z.boolean(), z.number(), z.string()]).nullish(),
  start_datetime: z.string().nullish(),
  attempted_at: z.string().nullish(),
  end_datetime: z.string().nullish(),
  duration_in_seconds: z.number().nullish(),
  channel_direction: z.string().nullish(),
  user_contact: z.string().nullish(),
  user_contact_masked: z.string().nullish(),
  language_name: z.string().nullish(),
  audio_url: z.string().nullish(),
  original_transcript: z.unknown().optional(),
  translate_transcript: z.unknown().optional(),
  agent_variables: z.record(z.string(), z.unknown()).nullish(),
  failure_reason: z.string().nullish(),
});
const page = z.object({
  items: z.array(interaction),
  total: z.number().int().nonnegative(),
});
type Interaction = z.infer<typeof interaction>;
export class HistoryError extends Error {}

export async function readHistory(agent: HistoryAgent, sync: boolean) {
  const org = process.env.SARVAM_ORG_ID?.trim();
  const workspace = process.env.SARVAM_WORKSPACE_ID?.trim();
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!org || !workspace || !apiKey)
    throw new HistoryError(
      'Set SARVAM_ORG_ID, SARVAM_WORKSPACE_ID and SARVAM_API_KEY on the server.',
    );
  if (!approved.has(historyFingerprint(agent, org, workspace)))
    throw new HistoryError(
      'This workspace and agent are not approved for history access. Check the server mapping.',
    );
  return fetchInteractions({ agent, org, workspace, apiKey, sync });
}
export async function fetchInteractions({
  agent,
  org,
  workspace,
  apiKey,
  sync,
}: {
  agent: HistoryAgent;
  org: string;
  workspace: string;
  apiKey: string;
  sync: boolean;
}) {
  const path = [org, workspace, agent.provider_agent_id]
    .map(encodeURIComponent)
    .join('/');
  const end = Date.now();
  const params = new URLSearchParams({
    start_datetime: new Date(end - 30 * 86400000).toISOString(),
    end_datetime: new Date(end).toISOString(),
    sort_order: 'desc',
    limit: sync ? '50' : '1',
    include_transcript: String(sync),
  });
  const items = new Map<string, Interaction>();
  let offset = 0;
  const signal = AbortSignal.timeout(20000);
  while (true) {
    params.set('offset', String(offset));
    const response = await fetch(
      'https://apps.sarvam.ai/api/analytics/v1/' +
        path +
        '/interactions?' +
        params,
      {
        headers: { 'X-API-Key': apiKey },
        cache: 'no-store',
        redirect: 'error',
        signal,
      },
    );
    if (response.status === 401)
      throw new HistoryError(
        'Sarvam rejected the API key (401). Check the Voice Agents workspace key on the server.',
      );
    if (response.status === 403 || response.status === 404)
      throw new HistoryError(
        'Check the Sarvam organization, workspace, agent ID and API permissions (' +
          response.status +
          ').',
      );
    if (!response.ok)
      throw new HistoryError(
        'Sarvam returned HTTP ' + response.status + '. Try again later.',
      );
    const result = page.safeParse(await response.json());
    if (!result.success)
      throw new HistoryError(
        'Sarvam returned an unexpected call format. No records were saved.',
      );
    const { items: rows, total } = result.data;
    for (const row of rows) items.set(row.interaction_id, row);
    offset += rows.length;
    if (!sync || offset >= total)
      return { total, items: Array.from(items.values()) };
    if (!rows.length || offset >= 500)
      throw new HistoryError(
        'The 30-day history could not be loaded in full. No records were saved.',
      );
  }
}

function timestamp(raw?: string | null) {
  if (!raw) return null;
  const date = new Date(/(Z|[+-]\d\d:?\d\d)$/i.test(raw) ? raw : raw + 'Z');
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}
function turns(value: unknown) {
  if (value && typeof value === 'object' && 'messages' in value)
    return value.messages;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed?.messages ?? parsed;
    } catch {
      return value;
    }
  }
  return value;
}
function transcript(row: Interaction) {
  const original = turns(row.original_transcript);
  const english = turns(row.translate_transcript);
  const source = Array.isArray(original) ? original : english;
  if (!Array.isArray(source)) return null;
  const text = (turn: unknown) => {
    if (typeof turn === 'string') return turn;
    if (!turn || typeof turn !== 'object') return '';
    const item = turn as Record<string, unknown>;
    return (
      [
        item.text,
        item.content,
        item.message,
        item.indic_text,
        item.en_text,
      ].find((v): v is string => typeof v === 'string' && !!v) || ''
    );
  };
  return source.flatMap((turn, index) => {
    const role = String(turn?.role ?? turn?.speaker ?? '').toLowerCase();
    if (!['user', 'customer', 'agent', 'assistant', 'bot'].includes(role))
      return [];
    const originalText = text(turn);
    const translation = Array.isArray(english) ? text(english[index]) : '';
    if (!originalText && !translation) return [];
    return [
      {
        role: ['customer', 'user'].includes(role) ? 'user' : 'agent',
        en_text: translation || originalText,
        indic_text:
          translation && translation !== originalText ? originalText : null,
      },
    ];
  });
}

export function testCall(row: Interaction, agent: HistoryAgent) {
  if (![true, 1, '1', 'true'].includes(row.is_debug_call ?? false)) return null;
  const start = timestamp(row.start_datetime ?? row.attempted_at);
  const end = timestamp(row.end_datetime);
  let recording = null;
  if (row.audio_url && URL.canParse(row.audio_url)) {
    const url = new URL(row.audio_url);
    if (
      url.protocol === 'https:' &&
      url.hostname.endsWith('.sarvam.ai') &&
      !url.username &&
      !url.password
    )
      recording = url.href;
  }
  const summary =
    row.agent_variables?.summary ?? row.agent_variables?.call_summary;
  const rawText = turns(row.original_transcript);
  return {
    business_id: agent.business_id,
    agent_id: agent.id,
    provider: 'sarvam_test',
    provider_call_id: row.interaction_id,
    provider_interaction_id: row.interaction_id,
    customer_phone:
      row.user_contact_masked || row.user_contact || 'Test caller',
    direction: row.channel_direction === 'inbound' ? 'incoming' : 'outgoing',
    language: row.language_name || 'Unknown',
    start_time: start,
    end_time: end,
    duration_seconds: Math.max(0, Math.round(row.duration_in_seconds ?? 0)),
    status:
      row.failure_reason && row.failure_reason !== 'NO_FAILURE_REASON'
        ? 'failed'
        : end
          ? 'completed'
          : 'partial',
    summary: typeof summary === 'string' ? summary : null,
    transcript: transcript(row),
    recording_url: recording,
    raw_metadata: {
      source: 'sarvam_test',
      transcript_text: typeof rawText === 'string' ? rawText : null,
    },
  };
}
