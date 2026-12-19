'use server';

import { categories, priorities, parseDue } from '@/lib/crm/work';
import { z } from 'zod';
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
  const id = value('id');
  if (id && !z.uuid().safeParse(id).success)
    return { error: 'Invalid record.' };
  if (section === 'customers') {
    const phone = normalizePhoneNumber(value('phone'));
    const email = value('email') || null;
    if (
      !/^\+?[0-9 ()-]+$/.test(value('phone')) ||
      !/^\+[1-9]\d{6,14}$/.test(phone)
    )
      return { error: 'Enter a valid phone number.' };
    if (email && !z.email().safeParse(email).success)
      return { error: 'Enter a valid email.' };
    const changes = {
      name: value('name') || null,
      phone,
      email,
      location: value('location') || null,
      tags: [
        ...new Set(
          value('tags')
            .split(',')
            .map((tag) => tag.trim())
            .filter(Boolean),
        ),
      ],
    };
    const table = supabase.from('customers');
    const result = await (
      id
        ? table.update(changes).eq('business_id', businessId).eq('id', id)
        : table.insert({ ...changes, business_id: businessId })
    )
      .select('id')
      .single();
    if (result.error)
      return {
        error:
          result.error.code === '23505'
            ? 'This phone number already exists.'
            : 'Customer could not be saved.',
      };
    revalidatePath('/', 'layout');
    return { success: 'Customer saved.' };
  }
  if (!['leads', 'follow-ups'].includes(section))
    return { error: 'Unknown record type.' };
  const lead = section === 'leads';
  const table = lead ? 'leads' : 'follow_up_tasks';
  const priority = value('priority') || 'medium';
  const assigned_to = value('assigned_to') || null;
  let customer_id = value('customer_id') || null;
  let call_id = value('call_id') || null;
  const lead_id = value('lead_id') || null;
  const due = parseDue(value('due_date'));
  if (!priorities.includes(priority)) return { error: 'Choose a priority.' };
  if (assigned_to) {
    const { data } = await supabase
      .from('business_members')
      .select('id')
      .eq('business_id', businessId)
      .eq('user_id', assigned_to)
      .maybeSingle();
    if (!data) return { error: 'Choose a current team member.' };
  }
  if (lead_id && !lead) {
    const { data } = await supabase
      .from('leads')
      .select('customer_id,call_id')
      .eq('business_id', businessId)
      .eq('id', lead_id)
      .maybeSingle();
    if (!data) return { error: 'Lead unavailable.' };
    if (data.customer_id && customer_id && customer_id !== data.customer_id)
      return { error: 'Choose the customer linked to this lead.' };
    customer_id = data.customer_id || customer_id;
    call_id = data.call_id || call_id;
  }
  if (call_id) {
    const { data } = await supabase
      .from('calls')
      .select('customer_id')
      .eq('business_id', businessId)
      .eq('id', call_id)
      .neq('provider', 'sarvam_test')
      .maybeSingle();
    if (
      !data ||
      (data.customer_id && customer_id && data.customer_id !== customer_id)
    )
      return { error: 'Choose the customer linked to the live call.' };
    customer_id = data.customer_id || customer_id;
  }
  if (customer_id) {
    const { data } = await supabase
      .from('customers')
      .select('id')
      .eq('business_id', businessId)
      .eq('id', customer_id)
      .maybeSingle();
    if (!data) return { error: 'Customer unavailable.' };
  }
  const category = value('category') || 'general_enquiry';
  if (lead && (!value('summary') || !categories.includes(category)))
    return { error: 'Enter a summary and choose a category.' };
  if (!lead && (!value('title') || !due))
    return { error: 'Enter a title and valid due date in IST.' };
  const common = { assigned_to, customer_id, call_id, priority };
  const changes = lead
    ? {
        ...common,
        category,
        summary: value('summary'),
        notes: value('notes') || null,
      }
    : {
        ...common,
        title: value('title'),
        description: value('description') || null,
        due_date: due,
        lead_id,
      };
  const query = supabase.from(table);
  const { data: record, error } = await (
    id
      ? query
          .update(changes)
          .eq('business_id', businessId)
          .eq('id', id)
          .eq('updated_at', value('version'))
      : query.insert({ ...changes, business_id: businessId })
  )
    .select('id')
    .single();
  if (error || !record)
    return {
      error: id
        ? 'Record changed or unavailable. Refresh before editing.'
        : 'Could not save this record.',
    };
  if (!id) {
    const delivery = await dispatchN8nWorkflowEvent(
      lead ? 'lead.created' : 'follow_up.created',
      {
        business_id: businessId,
        [lead ? 'lead_id' : 'follow_up_task_id']: record.id,
      },
    );
    if (
      process.env.N8N_ENABLED === 'true' &&
      process.env.N8N_WEBHOOK_URL &&
      !delivery.dispatched
    )
      console.warn('Workflow dispatch failed', record.id);
  }
  revalidatePath('/', 'layout');
  return { success: lead ? 'Lead saved.' : 'Follow-up saved.' };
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
      .eq('business_id', membership.business_id)
      .select('id')
      .single();
    if (!error) revalidatePath('/', 'layout');
    return error
      ? { error: 'Could not update this lead.' }
      : { success: 'Lead status updated.' };
  }
  if (section === 'follow-ups') {
    const valid = ['pending', 'completed', 'cancelled'];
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
      .eq('business_id', membership.business_id)
      .select('id')
      .single();
    if (!error) revalidatePath('/', 'layout');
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
