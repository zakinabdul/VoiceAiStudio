'use server';

import { normalizePhoneNumber } from '@/lib/utils/format';
import { dispatchN8nWorkflowEvent } from '@/lib/n8n/dispatcher';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

export async function signIn(formData: FormData) {
  const supabase = await createClient();
  if (!supabase)
    return { error: 'Add your Supabase URL and anon key to enable sign in.' };
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  if (!email || !password) return { error: 'Enter your email and password.' };
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error)
    return {
      error: 'We could not sign you in. Check your details and try again.',
    };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: membership } = await supabase
    .from('business_members')
    .select('id')
    .eq('user_id', user?.id ?? '')
    .limit(1)
    .maybeSingle();
  redirect(membership ? '/' : '/onboarding');
}

export async function signUp(formData: FormData) {
  const supabase = await createClient();
  if (!supabase)
    return {
      error: 'Add your Supabase URL and anon key to enable account creation.',
    };
  const fullName = String(formData.get('full_name') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  if (!fullName || !email || password.length < 8)
    return {
      error:
        'Enter your name, a valid email, and a password with at least 8 characters.',
    };
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${baseUrl}/auth/callback?next=/onboarding`,
    },
  });
  if (error) return { error: error.message };
  if (!data.session)
    return {
      success:
        'Check your email to confirm your account, then sign in to create your workspace.',
    };
  redirect('/onboarding');
}

export async function requestPasswordReset(formData: FormData) {
  const supabase = await createClient();
  if (!supabase)
    return {
      error: 'Add your Supabase URL and anon key to enable password recovery.',
    };
  const email = String(formData.get('email') ?? '').trim();
  if (!email) return { error: 'Enter the email address for your account.' };
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${baseUrl}/auth/callback?next=/reset-password`,
  });
  if (error)
    return {
      error:
        'We could not send the recovery email. Check the address and try again.',
    };
  return {
    success:
      'If an account exists for this address, a password reset link is on its way.',
  };
}

export async function updatePassword(formData: FormData) {
  const supabase = await createClient();
  if (!supabase)
    return { error: 'Connect Supabase before resetting your password.' };
  const password = String(formData.get('password') ?? '');
  if (password.length < 8)
    return { error: 'Use at least 8 characters for your new password.' };
  const { error } = await supabase.auth.updateUser({ password });
  if (error)
    return {
      error:
        'We could not update your password. Request a new recovery link and try again.',
    };
  redirect('/login?reset=1');
}

export async function createBusinessWorkspace(formData: FormData) {
  const supabase = await createClient();
  if (!supabase)
    return { error: 'Connect Supabase before creating a workspace.' };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const name = String(formData.get('business_name') ?? '').trim();
  if (name.length < 2)
    return { error: 'Enter a business name with at least 2 characters.' };
  const { error } = await supabase.rpc('create_business_workspace', {
    p_name: name,
    p_industry: String(formData.get('industry') ?? '').trim() || null,
  });
  if (error)
    return {
      error:
        'Could not create the workspace. Run the Supabase migration and try again.',
    };
  redirect('/');
}

export async function signOut() {
  const supabase = await createClient();
  await supabase?.auth.signOut();
  redirect('/login');
}

export async function createWorkspaceRecord(
  section: string,
  formData: FormData,
) {
  const supabase = await createClient();
  if (!supabase)
    return { error: 'Connect Supabase to save workspace records.' };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Sign in to save workspace records.' };
  const { data: membership } = await supabase
    .from('business_members')
    .select('business_id,role')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (!membership)
    return { error: 'Your account is not connected to a business workspace.' };
  const businessId = membership.business_id;
  const value = (key: string) => String(formData.get(key) ?? '').trim();

  if (section === 'settings') {
    if (!['owner', 'admin'].includes(membership.role))
      return { error: 'Only an owner or admin can edit the profile.' };
    const name = value('Business');
    const email = value('Email');
    if (
      !name ||
      name.length > 120 ||
      [...formData.values()].some((v) => String(v).length > 250)
    )
      return { error: 'Check the business name and field lengths.' };
    if (email && !/^[^@\s]+@[^@\s]+$/.test(email))
      return { error: 'Check the email address.' };
    const { error } = await supabase
      .from('businesses')
      .update({
        name,
        email: email || null,
        industry: value('Industry') || null,
        address: value('Address') || null,
        phone: value('Phone') || null,
        website: value('Website') || null,
      })
      .eq('id', businessId)
      .select('id')
      .single();
    if (error)
      return {
        error: 'Profile could not be saved. Check your workspace permissions.',
      };
    revalidatePath('/', 'layout');
    return { success: 'Profile saved.' };
  }
  if (section === 'customers') {
    const name = value('name');
    const rawPhone = value('phone');
    if (!/^\+?[0-9 ()-]+$/.test(rawPhone))
      return { error: 'Enter a valid phone number.' };
    const phone = normalizePhoneNumber(rawPhone);
    if (!/^\+[1-9]\d{6,14}$/.test(phone))
      return { error: 'Enter a customer phone number.' };
    const { error } = await supabase
      .from('customers')
      .insert({ business_id: businessId, name: name || null, phone });
    if (error?.code === '23505')
      return { error: 'A customer with this phone number already exists.' };
    if (error)
      return {
        error:
          'Could not save the customer. Check your workspace access and try again.',
      };
    return { success: 'Customer added.' };
  }

  if (section === 'leads') {
    const summary = value('summary');
    if (!summary) return { error: 'Enter a short enquiry summary.' };
    const { data: record, error } = await supabase
      .from('leads')
      .insert({
        business_id: businessId,
        category: 'general_enquiry',
        summary,
        source: 'manual',
      })
      .select('id')
      .single();
    if (error || !record)
      return {
        error:
          'Could not save the lead. Check your workspace access and try again.',
      };
    const delivery = await dispatchN8nWorkflowEvent('lead.created', {
      business_id: businessId,
      lead_id: record.id,
    });
    if (process.env.N8N_WEBHOOK_URL && !delivery.dispatched)
      console.warn('Automation delivery failed for lead', record.id);
    return { success: 'Lead added.' };
  }

  if (section === 'follow-ups') {
    const title = value('title');
    const dueDate = value('due_date') + '+05:30';
    if (!title || !Number.isFinite(Date.parse(dueDate)))
      return { error: 'Enter a task title and due date.' };
    const { data: record, error } = await supabase
      .from('follow_up_tasks')
      .insert({
        business_id: businessId,
        title,
        due_date: new Date(dueDate).toISOString(),
        status: 'pending',
      })
      .select('id')
      .single();
    if (error || !record)
      return {
        error:
          'Could not save the follow-up. Check your workspace access and try again.',
      };
    const delivery = await dispatchN8nWorkflowEvent('follow_up.created', {
      business_id: businessId,
      follow_up_task_id: record.id,
    });
    if (process.env.N8N_WEBHOOK_URL && !delivery.dispatched)
      console.warn('Automation delivery failed for follow_up', record.id);
    return { success: 'Follow-up added.' };
  }

  return { error: 'This record type cannot be created here.' };
}

export async function connectSarvamAgent(formData: FormData) {
  const supabase = await createClient();
  if (!supabase)
    return { error: 'Connect Supabase before linking a voice agent.' };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Sign in before linking a voice agent.' };

  const { data: membership } = await supabase
    .from('business_members')
    .select('business_id, role')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (!membership)
    return { error: 'Your account is not connected to a business workspace.' };
  if (!['owner', 'admin'].includes(membership.role)) {
    return { error: 'Only a business owner or admin can link a voice agent.' };
  }

  const agentId = String(formData.get('provider_agent_id') ?? '').trim();
  const name = String(formData.get('name') ?? '').trim();
  const deploymentId = String(
    formData.get('provider_deployment_id') ?? '',
  ).trim();
  const supportedLanguages = formData
    .getAll('supported_languages')
    .filter(
      (value): value is string =>
        typeof value === 'string' && ['Malayalam', 'English'].includes(value),
    );

  if (agentId.length < 3 || agentId.length > 200)
    return { error: 'Enter a valid Sarvam agent ID.' };
  if (name.length < 2 || name.length > 120)
    return { error: 'Enter an agent name between 2 and 120 characters.' };
  if (deploymentId.length > 200)
    return { error: 'Deployment ID must be 200 characters or fewer.' };
  if (supportedLanguages.length === 0)
    return { error: 'Select at least one supported language.' };

  const { error } = await supabase.from('agents').upsert(
    {
      business_id: membership.business_id,
      provider: 'sarvam',
      provider_agent_id: agentId,
      provider_deployment_id: deploymentId || null,
      name,
      status: 'active',
      supported_languages: [...new Set(supportedLanguages)],
    },
    { onConflict: 'business_id,provider,provider_agent_id' },
  );

  if (error?.code === '23505')
    return { error: 'This Sarvam agent is already linked to the business.' };
  if (error)
    return {
      error:
        'Could not link the Sarvam agent. Check your workspace access and try again.',
    };

  revalidatePath('/agents');
  return { success: 'Sarvam agent linked to this business.' };
}

export async function updateRecordStatus(
  section: string,
  recordId: string,
  status: string,
) {
  const supabase = await createClient();
  if (!supabase)
    return { error: 'Connect Supabase to update workspace records.' };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Sign in to update workspace records.' };
  if (section === 'leads') {
    const valid = [
      'new',
      'contacted',
      'interested',
      'follow_up_required',
      'converted',
      'not_interested',
      'closed',
    ];
    if (!valid.includes(status))
      return { error: 'Choose a valid lead status.' };
    const { data: membership } = await supabase
      .from('business_members')
      .select('business_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle();
    if (!membership) return { error: 'Business workspace not found.' };
    const { error } = await supabase
      .from('leads')
      .update({ status })
      .eq('id', recordId)
      .eq('business_id', membership.business_id);
    return error
      ? { error: 'Could not update this lead.' }
      : { success: 'Lead status updated.' };
  }
  if (section === 'follow-ups') {
    const valid = ['pending', 'completed', 'overdue', 'cancelled'];
    if (!valid.includes(status))
      return { error: 'Choose a valid follow-up status.' };
    const { data: membership } = await supabase
      .from('business_members')
      .select('business_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle();
    if (!membership) return { error: 'Business workspace not found.' };
    const completedAt =
      status === 'completed' ? new Date().toISOString() : null;
    const { error } = await supabase
      .from('follow_up_tasks')
      .update({ status, completed_at: completedAt })
      .eq('id', recordId)
      .eq('business_id', membership.business_id);
    return error
      ? { error: 'Could not update this follow-up.' }
      : { success: 'Follow-up updated.' };
  }
  return { error: 'This record status cannot be changed here.' };
}

export async function saveCustomerNotes(
  customerId: string,
  formData: FormData,
) {
  const supabase = await createClient();
  if (!supabase) return { error: 'Connect Supabase to save customer notes.' };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Sign in to save customer notes.' };
  const { data: membership } = await supabase
    .from('business_members')
    .select('business_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) return { error: 'Business workspace not found.' };
  const notes = String(formData.get('notes') ?? '').trim();
  const { error } = await supabase
    .from('customers')
    .update({ notes: notes || null })
    .eq('id', customerId)
    .eq('business_id', membership.business_id);
  return error
    ? { error: 'Could not save customer notes.' }
    : { success: 'Notes saved.' };
}
