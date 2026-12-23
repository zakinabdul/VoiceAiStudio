// Server console only. Default to listing receipts. Never log caller data.
import { createAdminClient } from '../lib/supabase/admin';
import { ingestSarvamWebhook } from '../lib/sarvam/ingest';
import { z } from 'zod';

const db = createAdminClient();
if (!db) throw Error('Configure server storage.');
const id = process.argv[2];
if (id && !z.uuid().safeParse(id).success)
  throw Error('Expected a receipt UUID.');
const pending = db
  .from('webhook_events')
  .select(
    id ? 'id,event_id,payload' : 'id,business_id,received_at,error_message',
  )
  .eq('provider', 'sarvam')
  .eq('signature_verified', true)
  .eq('processing_status', 'received')
  .like('event_id', 'sarvam:v2:%')
  .lt('received_at', new Date(Date.now() - 120000).toISOString());
if (!id) {
  const { data, error } = await pending.order('received_at').limit(50);
  if (error) throw Error('Cannot list pending receipts.');
  console.table(data);
} else {
  const { data, error } = await pending.eq('id', id).single();
  if (error || !data)
    throw Error('No matching verified pending receipt older than two minutes.');
  const result = await ingestSarvamWebhook({
    rawPayload: data.payload,
    headersObj: {},
    signatureVerified: true,
    mode: 'live_verified',
    recoveryKey: data.event_id,
  });
  console.log(result.statusCode, result.message);
  if (!result.ok) process.exitCode = 1;
}
