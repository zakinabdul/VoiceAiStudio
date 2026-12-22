type Invite = { email: string; business: string } & (
  | { role: 'owner'; code: string }
  | { role: 'admin' | 'staff' }
);

export function invitationContent(invite: Invite, origin: string) {
  const owner = invite.role === 'owner';
  const steps = [
    'Create your account using this email address and choose your own password.',
    'Open the confirmation email. Callwell signs you in on the device where you open it.',
    ...(owner ? [
      'Enter the one-time invitation code below on the Join your workspace page. It expires in seven days. Keep it private.',
    ] : ['Your team workspace opens after confirmation. If you already have an account, contact your manager before signing up.']),
  ];
  const intro = `You’ve been invited to join ${invite.business} as ${owner ? 'the owner' : invite.role === 'admin' ? 'an administrator' : 'a staff member'}.`;
  const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const url = escape(origin);
  const footer = 'If you weren’t expecting this invitation, you can ignore this email.';
  return {
    subject: `Your Callwell ${invite.role} invitation`,
    text: [intro, origin + '/signup', ...steps, ...(owner ? [invite.code,
      'Already registered? Sign in and enter the code at ' + origin + '/onboarding'] : []), footer].join('\n\n'),
    html: `<div style="font:16px/1.6 Arial;color:#172047;max-width:540px;margin:auto">
      <h2 style="color:#5046ce">Callwell</h2><p>${escape(intro)}</p>
      <a href="${url}/signup">Create your Callwell account</a>
      <ol>${steps.map(step => '<li>' + escape(step) + '</li>').join('')}</ol>
      ${owner ? `<strong>Invitation code</strong><p style="overflow-wrap:anywhere;background:#f0efff;padding:12px">${escape(invite.code)}</p>
        <p>Already registered? <a href="${url}/login">Sign in</a> and <a href="${url}/onboarding">enter your code</a>.</p>` : ''}
      <small>${footer}</small></div>`,
  };
}

export async function sendInvitation(invite: Invite) {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.CALLWELL_FROM_EMAIL?.trim();
  const fallback = 'Invitation saved. Email was not sent. Check Resend and the public app URL.';
  if (!key || !from) return fallback;
  try {
    const url = new URL(process.env.NEXT_PUBLIC_APP_URL || '');
    if (url.protocol !== 'https:' || url.hostname === 'localhost') return fallback;
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Callwell <' + from + '>',
        to: [invite.email],
        ...invitationContent(invite, url.origin),
      }),
      signal: AbortSignal.timeout(8000),
    });
    return response.ok ? 'Invitation saved. Email queued by Resend.' : fallback;
  } catch {
    return 'Invitation saved. Email delivery is unconfirmed. Check Resend before retrying.';
  }
}
