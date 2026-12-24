'use server';
import { sendInvitation } from '@/lib/pilot/invitation';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { operatorAllowed, parseChange } from '@/lib/pilot/setup';
import { checkGoogleWindow } from '@/lib/booking/google';
import { z, ZodError } from 'zod';

export async function changePilot(_previous: string, form: FormData) {
  const db = await createClient();
  const user = (await db?.auth.getUser())?.data.user;
  if (!user || !operatorAllowed(user.id)) return 'Operator access required.';
  const admin = createAdminClient();
  if (!admin) return 'Configure server storage.';
  let change;
  try {
    change = parseChange(form);
  } catch (error) {
    if (error instanceof ZodError) {
      const issue = error.issues[0];
      return [issue.path.join(' '), issue.message].filter(Boolean).join(' · ');
    }
    return 'Complete every verification check.';
  }
  const { data, error } = await admin.rpc('pilot_change', {
    p_actor: user.id,
    ...change,
  });
  if (error) {
    if (error.code === '23505')
      return 'This agent, deployment or number is already linked. Check your mappings.';
    if (error.message.includes('existing member'))
      return 'This email already belongs to a workspace. Use a verified account without a membership.';
    if (error.message.includes('stale setup'))
      return 'This setup changed. Refresh before trying again.';
    if (error.message.includes('incomplete verification'))
      return 'Save all business and routing fields before verification.';
    return 'Change rejected. Refresh and check the setup, pending invitation and database migration.';
  }
  revalidatePath('/operator');
  if (change.p_action === 'create') redirect('/operator?business=' + data);
  if (change.p_action === 'invite') {
    const { data: setup } = await admin
      .from('pilot_setups')
      .select('owner_code,owner_email,businesses(name)')
      .eq('business_id', change.p_business)
      .eq('revision', Number(change.p_revision) + 1)
      .eq('owner_email', change.p_data.email)
      .single();
    const business = Array.isArray(setup?.businesses)
      ? setup.businesses[0]
      : setup?.businesses;
    if (!setup?.owner_code || !business?.name)
      return 'Invitation changed or unavailable. Refresh before sending again.';
    return sendInvitation({
      email: setup.owner_email,
      role: 'owner',
      business: business.name,
      code: setup.owner_code,
    });
  }
  return 'Saved.';
}

export async function previewCalendar(_previous: string, form: FormData) {
  const db = await createClient();
  const user = (await db?.auth.getUser())?.data.user;
  if (!user || !operatorAllowed(user.id)) return 'Operator access required.';
  const business = z.uuid().safeParse(form.get('business'));
  const time = z.iso
    .datetime({ local: true, precision: -1 })
    .safeParse(form.get('time'));
  if (!business.success || !time.success || time.data.endsWith('Z'))
    return 'Choose a valid local time.';
  const start = new Date(time.data + ':00+05:30');
  if (!Number.isFinite(start.getTime())) return 'Choose a valid local time.';
  const admin = createAdminClient();
  if (!admin) return 'Storage unavailable.';
  const { data } = await admin
    .from('pilot_setups')
    .select('settings')
    .eq('business_id', business.data)
    .single();
  const id = z.email().safeParse(data?.settings?.calendar);
  if (!id.success)
    return 'Save the clinic’s Google Calendar ID in Calendar reference first.';
  const key = process.env.GOOGLE_CALENDAR_SERVICE_ACCOUNT_JSON;
  if (!key)
    return 'Configure the Google Calendar service account on the server first.';
  try {
    const status = await checkGoogleWindow(
      id.data,
      start,
      new Date(start.getTime() + 1800000),
      key,
    );
    return (
      time.data.replace('T', ' ') +
      ' IST · ' +
      (status === 'busy' ? 'Busy' : 'No calendar conflict') +
      '. No booking was made.'
    );
  } catch {
    return 'Availability unknown. Check calendar sharing, credentials and the saved calendar ID.';
  }
}

export async function recordProviderCost(_previous: string, form: FormData) {
  const db = await createClient();
  const user = (await db?.auth.getUser())?.data.user;
  if (!user || !operatorAllowed(user.id)) return 'Operator access required.';
  const input = z.object({
    business: z.uuid(), month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    amount: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/),
  }).safeParse(Object.fromEntries(form));
  if (!input.success) return 'Enter a month and a valid amount in rupees.';
  const admin = createAdminClient();
  if (!admin) return 'Storage unavailable.';
  const { business, month, amount } = input.data;
  const { error } = await admin.from('monthly_provider_costs').upsert({
    business_id: business, month: month + '-01', amount_inr: amount,
  }, { onConflict: 'business_id,month' });
  if (error) return 'Could not save provider cost.';
  revalidatePath('/operator');
  return 'Provider cost saved for ' + month + '.';
}
