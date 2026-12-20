export async function dispatchN8nWorkflowEvent(
  eventType: 'call.completed' | 'lead.created' | 'follow_up.created',
  payload: Record<string, unknown>,
): Promise<{ dispatched: boolean; reason?: string }> {
  if (process.env.N8N_ENABLED !== 'true')
    return { dispatched: false, reason: 'Website only' };
  const webhookUrl = process.env.N8N_WEBHOOK_URL?.trim();
  if (!webhookUrl) {
    return { dispatched: false, reason: 'N8N_WEBHOOK_URL not configured' };
  }

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const secret = process.env.N8N_WEBHOOK_SECRET?.trim();
    if (!secret || !allowedWebhook(webhookUrl))
      return { dispatched: false, reason: 'HTTPS and webhook secret required' };
    if (secret) {
      headers['X-Webhook-Secret'] = secret;
    }

    const res = await fetch(webhookUrl, {
      method: 'POST',
      redirect: 'error',
      headers,
      body: JSON.stringify({
        event: eventType,
        timestamp: new Date().toISOString(),
        data: payload,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return {
        dispatched: false,
        reason: `n8n responded with HTTP ${res.status}`,
      };
    }
    return { dispatched: true };
  } catch (error) {
    return {
      dispatched: false,
      reason: error instanceof Error ? error.message : 'n8n dispatch failed',
    };
  }
}

export function allowedWebhook(
  value: string,
  development = process.env.NODE_ENV === 'development',
) {
  try {
    const u = new URL(value);
    return (
      !u.username &&
      !u.password &&
      (u.protocol === 'https:' ||
        (development &&
          u.protocol === 'http:' &&
          ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)))
    );
  } catch {
    return false;
  }
}
