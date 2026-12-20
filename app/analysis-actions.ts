'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { ready, sendAnalysis } from '@/lib/n8n/analysis';

export async function changeAnalysis(_prev: string, form: FormData) {
  const db = await createClient();
  const admin = createAdminClient();
  const user = (await db?.auth.getUser())?.data.user;
  if (!user || !db || !admin)
    return 'Check your session and server configuration.';
  const { data: member } = await db
    .from('business_members')
    .select('business_id,role')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (member?.role !== 'owner' || member.business_id !== form.get('business'))
    return 'Workspace owner access required.';
  const action = form.get('action');
  if (action === 'retry') {
    const id = z.uuid().safeParse(form.get('id'));
    if (!id.success || !(await sendAnalysis(member.business_id, id.data, true)))
      return 'Unable to retry. Refresh to check the status and workspace settings.';
    revalidatePath('/calls/' + id.data);
    return 'Retry attempted. Check the current status above.';
  }
  if (action !== 'enable' && action !== 'disable') return 'Unknown action.';
  if (action === 'enable' && !ready())
    return 'Set up the n8n connection first.';
  const { error } = await admin
    .from('analysis_settings')
    .upsert({ business_id: member.business_id, enabled: action === 'enable' });
  if (error) return 'Could not save. Check the analysis migration.';
  revalidatePath('/settings');
  return 'Workspace preference saved.';
}
