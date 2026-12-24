import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import {
  availableTestSlots,
  bookTestSlot,
  requestTestCallback,
} from '@/lib/booking/test-calendar';
import { demoDate, times } from '@/lib/booking/rehearsal';

const input = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('availability') }),
  z.strictObject({
    action: z.literal('callback'),
    caller: z.enum(['A', 'B']),
    reason: z.enum(['medical', 'callback']),
    interaction_id: z.string().regex(/^[a-zA-Z0-9_:/.-]{1,200}$/),
  }),
  z.strictObject({
    action: z.literal('book'),
    caller: z.enum(['A', 'B']),
    date: z.iso.date(),
    slot: z.enum(times),
  }),
]);
const digest = (value: string) => createHash('sha256').update(value).digest();
export async function POST(request: Request) {
  const secret = process.env.SARVAM_TEST_BOOKING_SECRET;
  if (
    !secret ||
    !timingSafeEqual(
      digest(secret),
      digest(request.headers.get('X-Callwell-Booking-Secret') ?? ''),
    )
  )
    return Response.json({ status: 'unauthorized' }, { status: 401 });
  if (
    request.headers.get('content-type')?.split(';')[0].trim() !==
    'application/json'
  )
    return Response.json({ status: 'invalid_content_type' }, { status: 415 });
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ status: 'invalid_request' }, { status: 400 });
  const business = process.env.CALLWELL_TEST_BUSINESS_ID ?? '';
  const date = demoDate(Date.now());
  try {
    if (parsed.data.action === 'availability') {
      const slots = await availableTestSlots(business, date);
      return Response.json({
        status: 'availability',
        date,
        timezone: 'Asia/Kolkata',
        slots,
      });
    }
    if (parsed.data.action === 'callback') {
      const { caller, reason, interaction_id } = parsed.data;
      const status = await requestTestCallback(
        business,
        digest(interaction_id).toString('hex'),
        reason,
        caller,
      );
      return Response.json({ status });
    }
    if (parsed.data.date !== date)
      return Response.json({ status: 'refresh_availability' });
    const { caller, slot } = parsed.data;
    const { status } = await bookTestSlot(business, caller, date, slot);
    return Response.json({ status, date, slot, timezone: 'Asia/Kolkata' });
  } catch {
    return Response.json({ status: 'unknown' }, { status: 503 });
  }
}
