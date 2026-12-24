import { createAdminClient } from '@/lib/supabase/admin';
import { checkGoogleWindow, writeTestAppointment } from './google';
import { times, type Caller } from './rehearsal';

type Slot = (typeof times)[number];
type Status =
  'confirmed' | 'busy' | 'processing' | 'review' | 'unknown' | 'disabled';
type Result = { status: Status; message: string };
const result = (status: Status, message: string): Result => ({
  status,
  message,
});

async function context(business: string) {
  if (!business || business !== process.env.CALLWELL_TEST_BUSINESS_ID)
    return null;
  const db = createAdminClient();
  const key = process.env.GOOGLE_CALENDAR_SERVICE_ACCOUNT_JSON;
  if (!db || !key) return null;
  const { data, error } = await db
    .from('pilot_setups')
    .select('settings')
    .eq('business_id', business)
    .single();
  const calendar: string | undefined = data?.settings?.calendar;
  if (error || !calendar || calendar !== process.env.CALLWELL_TEST_CALENDAR_ID)
    return null;
  return { db, calendar, key };
}

function startAt(date: string, slot: Slot) {
  return new Date(date + 'T' + slot + ':00+05:30');
}

export async function availableTestSlots(business: string, date: string) {
  const ctx = await context(business);
  if (!ctx) throw Error('Test calendar unavailable');
  const { data, error } = await ctx.db
    .from('calendar_test_bookings')
    .select('slot')
    .eq('calendar_id', ctx.calendar)
    .in(
      'slot',
      times.map((slot) => startAt(date, slot).toISOString()),
    );
  if (error) throw Error('Reservations unavailable');
  const held = new Set(data.map((row) => Date.parse(row.slot)));
  const slots = await Promise.all(
    times.map(async (slot) => {
      const start = startAt(date, slot);
      if (held.has(+start)) return null;
      const availability = await checkGoogleWindow(
        ctx.calendar,
        start,
        new Date(+start + 1800000),
        ctx.key,
      );
      return availability === 'free' ? slot : null;
    }),
  );
  return slots.filter((slot) => slot !== null);
}

export async function bookTestSlot(
  business: string,
  caller: Caller,
  date: string,
  slot: Slot,
  timeout = false,
): Promise<Result> {
  const ctx = await context(business);
  if (!ctx)
    return result(
      'disabled',
      'Enable this test workspace and calendar in the server settings.',
    );
  const start = startAt(date, slot);
  const lease = crypto.randomUUID();
  const { data: claim, error } = await ctx.db.rpc('claim_calendar_test', {
    p_business: business,
    p_calendar: ctx.calendar,
    p_slot: start.toISOString(),
    p_caller: caller,
    p_lease: lease,
  });
  if (error || !claim)
    return result('unknown', 'Could not verify the reservation.');
  if (claim.status === 'confirmed')
    return result(
      'confirmed',
      'Already confirmed. Open Calls → Test calls for the receipt.',
    );
  if (claim.status === 'taken')
    return result('busy', 'Slot already reserved. Choose another time.');
  if (claim.status !== 'claimed')
    return result(
      'processing',
      'Another check is in progress. Retry in two minutes.',
    );
  let outcome: 'confirmed' | 'busy' | 'review' = 'review';
  try {
    if (!timeout)
      outcome = await writeTestAppointment(
        ctx.calendar,
        claim.id,
        start,
        ctx.key,
      );
  } catch {
    /* Persist a staff review for uncertain calendar responses. */
  }
  const { error: finishError } = await ctx.db.rpc('finish_calendar_test', {
    p_id: claim.id,
    p_lease: lease,
    p_result: outcome,
  });
  if (finishError)
    return result(
      'unknown',
      'Booking status unknown. Retry the same caller and slot in two minutes.',
    );
  if (outcome === 'busy')
    return result(outcome, 'Calendar conflict. Choose another slot.');
  if (outcome === 'review')
    return result(
      outcome,
      'Booking needs review. Open Follow-ups for the test request.',
    );
  return result(
    outcome,
    'Confirmed in Google Calendar. Open Calls → Test calls for the receipt.',
  );
}

export async function requestTestCallback(
  business: string,
  key: string,
  reason: string,
  caller: Caller,
) {
  const ctx = await context(business);
  if (!ctx) return 'disabled';
  const { data, error } = await ctx.db.rpc('request_test_callback', {
    p_business: business,
    p_key: key,
    p_reason: reason,
    p_caller: caller,
  });
  return error || !data ? 'unknown' : 'callback_recorded';
}
