'use server';
import { sendInvitation } from '@/lib/pilot/invitation';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

export async function manageTeam(form: FormData) {
  const db = await createClient();
  if (!db) return 'Sign in to manage team access.';
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return 'Sign in again.';
  const { data: member } = await db
    .from('business_members')
    .select('business_id,role')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (member?.role !== 'owner')
    return 'Only the workspace owner can change access.';
  const business = member.business_id;
  const email = String(form.get('email') || '')
    .trim()
    .toLowerCase();
  const role = String(form.get('role') || 'staff');
  const action = form.get('action');
  if (!['admin', 'staff'].includes(role)) return 'Invalid role.';
  let message = '';
  if (action === 'invite') {
    if (
      !z.email().safeParse(email).success ||
      user.email?.toLowerCase() === email
    )
      return 'Enter another team member’s email.';
    const { error } = await db.from('business_invitations').upsert(
      {
        business_id: business,
        email,
        role,
        status: 'pending',
        invited_by: user.id,
      },
      { onConflict: 'business_id,email' },
    );
    if (error) return 'Could not prepare the invitation.';
    const { data: workspace } = await db.from('businesses')
      .select('name').eq('id', business).single();
    message = workspace
      ? await sendInvitation({ email, business: workspace.name, role: role === 'admin' ? 'admin' : 'staff' })
      : 'Invitation saved. Could not load the business for email.';
  } else if (action === 'revoke') {
    const { error } = await db
      .from('business_invitations')
      .update({ status: 'revoked' })
      .eq('business_id', business)
      .eq('id', String(form.get('id')))
      .eq('status', 'pending')
      .select('id')
      .single();
    if (error) return 'Could not revoke this invitation.';
    message = 'Invitation revoked.';
  } else if (action === 'role') {
    const { error } = await db
      .from('business_members')
      .update({ role })
      .eq('business_id', business)
      .eq('user_id', String(form.get('id')))
      .neq('role', 'owner')
      .select('id')
      .single();
    if (error) return 'Could not change this role.';
    message = 'Role updated.';
  } else return 'Unknown request.';
  revalidatePath('/', 'layout');
  return message;
}
