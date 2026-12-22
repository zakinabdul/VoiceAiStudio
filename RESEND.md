# Callwell email setup

Supabase Auth sends confirmation and recovery messages via SMTP. Callwell sends owner, admin and staff invitations through Resend’s HTTP API after the database saves the invitation. Configure both. No new SQL is required beyond Phase 1.

1. In [Resend Domains](https://resend.com/domains) verify a domain you control. For testing use borraflow.me if verified. In Cloudflare DNS match the DKIM and sending records shown by Resend. This domain uses Forge with a DNS-only send CNAME. Check existing entries before adding anything. Preserve inbound mail records. Disable link tracking for authentication messages.
2. Create two sending-only Resend keys scoped to the verified domain, one per integration. Keep keys out of Git, screenshots and client variables.
3. Set these server environment values on Vercel. Use the real public origin serving this version, without a trailing slash. Deploy the new routes before updating the shared Supabase template. Local development can keep localhost with email sending disabled. To exercise email from local code, set the public URL to the updated deployment and restart. Links will open that deployment.

```dotenv
RESEND_API_KEY=replace-with-app-sending-key
CALLWELL_FROM_EMAIL=callwell@borraflow.me
NEXT_PUBLIC_APP_URL=https://callwell-dev.vercel.app
NEXT_PUBLIC_SIGNUP_URL=https://callwell-dev.vercel.app/signup
```

4. In Supabase Authentication → URL Configuration, set Site URL to the public app origin. Allow the app’s /auth/callback?next=/onboarding and /auth/callback?next=/reset-password URLs. Keep local callback entries if used. Enable email confirmation. Under SMTP settings enable custom SMTP with sender name Callwell, address callwell@borraflow.me, host smtp.resend.com, port 587, username resend and the separate SMTP API key as password.
5. In Authentication → Email Templates → Confirm signup, use subject “Confirm your Callwell account” and replace the body with the following. Keep the # fragment. Do not use this template for password recovery.

```html
<div style="max-width:520px;margin:24px auto;padding:28px;font:16px/1.6 Arial,sans-serif;color:#172047">
  <strong style="font-size:22px;color:#5046ce">Callwell</strong>
  <h1 style="font-size:24px">Confirm your email</h1>
  <p>Continue only if you created this account. Confirming can sign you in here and on the device where you started signup.</p>
  <p><a style="display:inline-block;padding:12px 18px;background:#5046ce;color:white;border-radius:8px;text-decoration:none" href="{{ .SiteURL }}/auth/confirm#token_hash={{ .TokenHash }}">Confirm email and sign in</a></p>
  <p>If you didn’t start signup, ignore this email. Never forward this link.</p>
</div>
```

6. Test with inboxes you control. Invite an owner and compare the emailed code to Copy invitation code. Sign up on desktop and open the newest confirmation on a phone. Expect a signed-in Join your workspace screen. Enter the owner code once. Keep the original desktop signup tab open for up to ten minutes. It should sign in independently after confirmation using the original form. Closing, reloading or stopping the wait cancels this. No session is transferred between devices. Check replay in a private window. Invite a new staff member and a new admin separately. Each should receive their own role and land in the correct workspace after confirmation without an owner code. Existing accounts cannot join as staff through the signup trigger. Check Resend logs for delivery and Supabase Auth logs for confirmation errors. If a send fails the invitation remains saved. Replacing an owner invitation invalidates the previous code.

The display name is Callwell. The actual sender domain remains visible. Switch both senders and both scoped keys to a verified Callwell domain for real clients. Update the public origin, signup URL, Site URL and redirects as well if moving the website.

[Resend SMTP](https://resend.com/docs/send-with-smtp) · [Supabase templates](https://supabase.com/docs/guides/auth/auth-email-templates)
