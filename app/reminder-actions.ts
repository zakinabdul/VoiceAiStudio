'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';

export async function rehearseReminder(form: FormData) {
  const fail = (message: string) => ({ id: null, message });
  const db = await createClient();
  if (!db || !(await db.auth.getUser()).data.user) return fail('Sign in again.');
  const booking = z.uuid().safeParse(form.get('booking'));
  const action = form.get('action');
  const clock = z.iso.datetime({ local: true, precision: -1 }).safeParse(form.get('clock'));
  if (!booking.success || (action !== 'save' && action !== 'run'))
    return fail('Choose a rehearsal booking.');
  if (action === 'run' && (!clock.success || clock.data.endsWith('Z')))
    return fail('Choose the simulated reminder time in IST.');
  const { data, error } = action === 'save'
    ? await db.rpc('save_rehearsal_reminder', {
      p_booking: booking.data, p_consent: form.has('consent'), p_cancelled: form.has('cancelled'),
      p_answer: form.get('answer'), p_verified: form.has('verified'),
    })
    : await db.rpc('run_rehearsal_reminders', {
      p_booking: booking.data, p_clock: clock.success ? clock.data + ':00+05:30' : null,
    });
  if (error) return fail(error.code === 'PGRST202'
    ? 'Apply the Phase 4 reminder migration to the test database.'
    : 'Could not access this rehearsal booking. Check the booking and your workspace role.');
  revalidatePath('/calls');
  revalidatePath('/calls/' + booking.data);
  return { id: data.id as string | undefined, message: String(data.message) };
}

export async function reviewReminder(_message: string, form: FormData) {
  const db = await createClient();
  const id = z.uuid().safeParse(form.get('attempt'));
  if (!id.success || !db || !(await db.auth.getUser()).data.user) return 'Sign in again.';
  const { data, error } = await db.rpc('review_rehearsal_reminder', { p_attempt: id.data });
  if (error) return 'Could not save review.';
  revalidatePath('/calls/' + id.data);
  return data ? 'Test review completed.' : 'No pending test review.';
}
