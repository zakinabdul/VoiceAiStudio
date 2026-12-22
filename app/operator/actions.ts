'use server';
import { sendInvitation } from '@/lib/pilot/invitation';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { operatorAllowed, parseChange } from '@/lib/pilot/setup';
import { ZodError } from 'zod';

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
    const { data: setup } = await admin.from('pilot_setups')
      .select('owner_code,owner_email,businesses(name)')
      .eq('business_id', change.p_business)
      .eq('revision', Number(change.p_revision) + 1)
      .eq('owner_email', change.p_data.email)
      .single();
    const business = Array.isArray(setup?.businesses) ? setup.businesses[0] : setup?.businesses;
    if (!setup?.owner_code || !business?.name)
      return 'Invitation changed or unavailable. Refresh before sending again.';
    return sendInvitation({ email: setup.owner_email, role: 'owner',
      business: business.name, code: setup.owner_code });
  }
  return 'Saved.';
}
