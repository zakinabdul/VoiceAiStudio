import { timingSafeEqual, createHash } from 'node:crypto';
import { callback, settings, ready } from '@/lib/n8n/analysis';
import { createAdminClient } from '@/lib/supabase/admin';

const hash = (s: string) => createHash('sha256').update(s).digest();
export async function POST(req: Request) {
  const secret = process.env.N8N_CALLBACK_SECRET?.trim();
  if (
    !ready() ||
    !secret ||
    !timingSafeEqual(
      hash(secret),
      hash(req.headers.get('X-Callwell-Secret') || ''),
    )
  )
    return new Response(null, { status: 401 });
  if (!req.headers.get('content-type')?.startsWith('application/json'))
    return new Response(null, { status: 415 });
  const reader = req.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 65536) {
      await reader.cancel();
      return new Response(null, { status: 413 });
    }
    chunks.push(value);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = callback.safeParse(body);
  if (!parsed.success)
    return Response.json(
      { error: 'Invalid analysis or identifiers' },
      { status: 422 },
    );
  const { business_id, call_id, request_id, analysis } = parsed.data;
  const db = createAdminClient();
  if (!db || !(await settings(business_id))?.enabled)
    return new Response(null, { status: 403 });
  const ids = { business_id, call_id, request_id };
  const { data, error } = await db
    .from('call_analysis')
    .update({ state: 'complete', result: analysis })
    .match(ids)
    .in('state', ['pending', 'failed'])
    .select('call_id');
  if (error) return new Response(null, { status: 503 });
  if (!data?.length) {
    const existing = await db
      .from('call_analysis')
      .select('state')
      .match(ids)
      .maybeSingle();
    if (existing.data?.state !== 'complete')
      return new Response(null, { status: 409 });
  }
  return Response.json({ ok: true });
}
