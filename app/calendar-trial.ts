'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { demoDate, times } from '@/lib/booking/rehearsal';
import { writeTestAppointment } from '@/lib/booking/google';

export async function calendarTrial(_previous: string, form: FormData) {
  const input = z.object({ caller: z.enum(['A','B']), slot: z.enum(times), date: z.string() }).safeParse(Object.fromEntries(form));
  if (!input.success || input.data.date !== demoDate(Date.now())) return 'Refresh to see the current rehearsal date.';
  const db = await createClient();
  const user = (await db?.auth.getUser())?.data.user;
  if (!user || !db) return 'Sign in again.';
  const { data: member } = await db.from('business_members').select('business_id,role').eq('user_id',user.id).single();
  if (!member || !['admin','owner'].includes(member.role)) return 'Owner or admin access required.';
  const admin = createAdminClient();
  const key = process.env.GOOGLE_CALENDAR_SERVICE_ACCOUNT_JSON;
  if (!admin || !key) return 'Calendar storage or credentials unavailable.';
  const {data: setup} = await admin.from('pilot_setups').select('settings').eq('business_id',member.business_id).single();
  const calendar = setup?.settings?.calendar;
  if (!calendar || calendar !== process.env.CALLWELL_TEST_CALENDAR_ID || member.business_id !== process.env.CALLWELL_TEST_BUSINESS_ID)
    return 'Enable this test workspace and calendar in the server settings.';
  const start = new Date(input.data.date + 'T' + input.data.slot + ':00+05:30');
  const lease = crypto.randomUUID();
  const {data: claim,error} = await admin.rpc('claim_calendar_test',{p_business:member.business_id,p_calendar:calendar,p_slot:start.toISOString(),p_caller:input.data.caller,p_lease:lease});
  if (error || !claim) return 'Could not reserve the slot. Verify the test booking migration.';
  if (claim.status === 'confirmed') return 'Already confirmed. Open Calls → Test calls for the receipt.';
  if (claim.status === 'taken') return 'Slot already reserved. Choose another time.';
  if (claim.status !== 'claimed') return 'Another check is in progress. Retry in two minutes.';
  let outcome: 'confirmed'|'busy'|'review' = 'review';
  try {
    if (!form.has('timeout')) outcome = await writeTestAppointment(calendar,claim.id,start,key);
  } catch { /* An uncertain external result needs staff review and reconciliation. */ }
  const {error: finishError} = await admin.rpc('finish_calendar_test',{p_id:claim.id,p_lease:lease,p_result:outcome});
  if (finishError) return 'Booking status unknown. Retry the same caller and slot in two minutes.';
  revalidatePath('/calls');
  revalidatePath('/follow-ups');
  if (outcome === 'busy') return 'Calendar conflict. Choose another slot.';
  if (outcome === 'review') return 'Booking needs review. Open Follow-ups for the test request.';
  return 'Confirmed in Google Calendar. Open Calls → Test calls for the receipt.';
}
