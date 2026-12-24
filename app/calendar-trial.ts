'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { bookTestSlot } from '@/lib/booking/test-calendar';
import { demoDate, times } from '@/lib/booking/rehearsal';

export async function calendarTrial(_previous: string, form: FormData) {
  const input = z.object({ caller: z.enum(['A','B']), slot: z.enum(times), date: z.string() }).safeParse(Object.fromEntries(form));
  if (!input.success || input.data.date !== demoDate(Date.now())) return 'Refresh to see the current rehearsal date.';
  const db = await createClient();
  const user = (await db?.auth.getUser())?.data.user;
  if (!user || !db) return 'Sign in again.';
  const { data: member } = await db.from('business_members').select('business_id,role').eq('user_id',user.id).single();
  if (!member || !['admin','owner'].includes(member.role)) return 'Owner or admin access required.';
  const { caller, date, slot } = input.data;
  const result = await bookTestSlot(member.business_id, caller, date, slot, form.has('timeout'));
  revalidatePath('/calls');
  revalidatePath('/follow-ups');
  return result.message;
}
