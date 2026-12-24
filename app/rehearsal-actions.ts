'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { callers, demoDate, rehearse, times } from '@/lib/booking/rehearsal';

export async function runRehearsal(form: FormData) {
  const fail = (message: string) => ({ id: null, message });
  const input = z
    .object({
      caller: z.enum(['A', 'B']),
      scenario: z.enum(['booking', 'timeout', 'medical']),
      slot: z.enum(times),
      date: z.string(),
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success || input.data.date !== demoDate(Date.now()))
    return fail('Refresh to load the current rehearsal schedule.');
  const db = await createClient();
  const user = (await db?.auth.getUser())?.data.user;
  if (!db || !user) return fail('Sign in again.');
  const { data: member } = await db
    .from('business_members')
    .select('business_id,role')
    .eq('user_id', user.id)
    .single();
  if (!member || !['owner', 'admin'].includes(member.role))
    return fail('Only an owner or admin can run a rehearsal.');
  const admin = createAdminClient();
  if (!admin) return fail('Test call storage is unavailable.');
  const { caller, scenario, slot, date } = input.data;
  const phone = callers[caller];
  const find = async (key: string) => {
    const { data, error } = await admin
      .from('calls')
      .select('id,customer_phone')
      .eq('business_id', member.business_id)
      .eq('provider', 'sarvam_test')
      .eq('provider_call_id', key)
      .maybeSingle();
    if (error) throw Error('Lookup failed');
    return data;
  };
  try {
    const result = await rehearse(
      {
        find,
        async reserve(key, summary) {
          const booking = scenario === 'booking';
          const { data, error } = await admin
            .from('calls')
            .insert({
              business_id: member.business_id,
              provider: 'sarvam_test',
              provider_call_id: key,
              customer_phone: phone,
              direction: 'incoming',
              language: 'English',
              duration_seconds: 30,
              start_time: new Date(Date.now() - 30000).toISOString(),
              end_time: new Date().toISOString(),
              status: 'completed',
              category:
                scenario === 'medical'
                  ? 'support_request'
                  : 'appointment_request',
              intent:
                scenario === 'medical'
                  ? 'medical_question'
                  : 'book_appointment',
              outcome: booking ? 'successfully_handled' : 'follow_up_required',
              follow_up_required: !booking,
              summary: 'Rehearsal · ' + summary,
              transcript: [
                {
                  role: 'user',
                  en_text:
                    scenario === 'medical'
                      ? 'I have a medical question.'
                      : "I'd like to schedule a consultation.",
                },
                {
                  role: 'agent',
                  en_text: booking
                    ? 'Which available time works for you?'
                    : 'Clinic staff will need to review your request.',
                },
                ...(booking
                  ? [
                      { role: 'user', en_text: slot + ' please.' },
                      { role: 'agent', en_text: summary },
                    ]
                  : []),
              ],
            })
            .select('id,customer_phone')
            .single();
          if (data && !error) return data;
          if (error?.code === '23505') {
            const winner = await find(key);
            if (winner) return winner;
          }
          throw Error('Test call unavailable');
        },
      },
      caller,
      scenario,
      date,
      slot,
    );
    revalidatePath('/calls');
    return result;
  } catch {
    return fail(
      'The result could not be verified. Check Test calls before retrying.',
    );
  }
}
