# Callwell managed client onboarding

Use one copy per business. For the recorded rehearsal, use a real pilot phone line, inboxes you control, a dedicated test calendar, and fictional conversations. Record the workspace name, operator, date, service scope, and proof of each check. Pause screen recording for credentials, OTPs, invite codes, payment, and personal numbers.

## 1. Agree on what the receptionist handles

- [ ] Collect the business name, industry, owner and staff contacts, languages, address, hours and holidays in IST, approved FAQs, staff fallback number, and who monitors callbacks during and after hours.
- [ ] Have the owner approve the greeting, permitted answers, appointment and escalation rules, and what happens when a staff member is unavailable. Route medical questions to staff. For a solar business, rehearse a site-visit enquiry.
- [ ] Agree on number rental, usage charges, support contact, billing and the supervised test budget. Record permission for any transcript processing with n8n and Groq. Leave analysis off until approved. Use only fictional customer details in this rehearsal.

## 2. Prepare access and a clean workspace

- [ ] Check the deployed app and Supabase project match, migrations through workspace activity are applied, the separate operator can open /operator, and signup and confirmation links open the deployed site. Verify invitation delivery through Resend and confirmation delivery through Supabase SMTP. [Email setup](RESEND.md)
- [ ] Inspect existing workspaces after the Auth reset. Old mappings, data and pending invitations can survive. Resolve conflicting invitations before reusing emails. Prefer a distinct agent, number and calendar for the new client.
- [ ] In Operator create a private business draft. Save the approved receptionist setup. Invite the owner. Have them confirm the invited email and claim the workspace using the invitation code. Verify the business and Owner role.
- [ ] From owner Settings invite staff. In a separate browser profile confirm the exact invited email and verify the Staff role, workspace, access to follow-ups and restricted transcript access. Keep the operator, owner and staff sessions separate.

## 3. Connect the calendar

- [ ] Use the Callwell Google Cloud project with Calendar API enabled and the service account configured. The business owner creates or selects a dedicated calendar in their Google account. For this rehearsal, create a fresh testing calendar, especially if earlier bookings used the previous one.
- [ ] Share that calendar with the service account's client_email. Use free/busy access for availability alone, or “Make changes to events” for the booking rehearsal. Copy the Calendar ID from Integrate calendar and save it under the draft's Calendar reference. The operator can test a saved calendar. The owner does not need a Cloud project.
- [ ] Keep GOOGLE_CALENDAR_SERVICE_ACCOUNT_JSON on the server. For the existing rehearsal booking tools set CALLWELL_TEST_BUSINESS_ID to the **new Callwell business UUID** and CALLWELL_TEST_CALENDAR_ID to the exact saved calendar ID. These settings select one test workspace for the deployment. Retire the booking tools on the previous test agent before switching, and rotate SARVAM_TEST_BOOKING_SECRET for the new agent. Redeploy changed Vercel settings.
- [ ] In Operator check one known busy and one free 30-minute window in IST. If the result is unknown, recheck sharing, credentials and the saved ID. In the dedicated test calendar, confirm one test booking produces one event and receipt. Repeat to check duplicate protection. [Calendar and tool rehearsal](PHASE-3-REHEARSAL.md)

## 4. Bind the voice agent and telephone line

- [ ] Configure the dedicated Sarvam agent with the approved Malayalam and English instructions, variables, fallback and business rules. Review its draft and publish the intended version for the test deployment. Check provider terms and number eligibility before renting. Record the purchased inbound number and verify its routing to that deployment.
- [ ] Save the Sarvam workspace, agent ID, deployment ID and exact international-format business phone in the **same** Callwell draft. Cross-check them in Sarvam. Keep the line private during setup.
- [ ] In Sarvam configure the signed webhook for https://callwell-dev.vercel.app/api/webhooks/sarvam and select that saved webhook on the inbound deployment. Match the signing secret to SARVAM_WEBHOOK_SECRET on Vercel. The booking credential is separate.
- [ ] If demonstrating booking or medical callbacks, configure check_test_slots, book_test_slot and request_test_callback as conversation tools. Use POST /api/sarvam/test-booking on the deployed Callwell origin, JSON content type, and a fixed X-Callwell-Booking-Secret credential. Use synthetic caller A or B and the actual interaction ID for callback retries. Offer only returned slots and confirm only after the tool returns confirmed. [Tool fields and expected results](PILOT-ACCEPTANCE.md)

## 5. Enable post-call analysis and check it in Callwell

- [ ] Keep the laptop awake and online. Check Docker for n8n, callwell-named-gateway and callwell-named-tunnel. Open the local n8n editor. Confirm the production workflow is published, previous sample data is unpinned, and its Groq credential is available.
- [ ] Verify Vercel has N8N_ENABLED=true and N8N_WEBHOOK_URL=https://automation.borraflow.me/webhook/callwell/post-call. Match N8N_WEBHOOK_SECRET to the public gateway credential. The gateway forwards using the local workflow's X-Webhook-Secret. Use the separate N8N_CALLBACK_SECRET for the final node's X-Callwell-Secret. Redeploy after changing Vercel environment settings. [Gateway setup and recovery](CLOUDFLARE.md)
- [ ] Check the workflow in order. The authenticated Webhook accepts the production POST. The filter requires call.completed, completed status, a transcript and the request ID. Edit Fields preserves the business_id, call_id and request_id from the incoming data. The Groq chain produces structured analysis. The final HTTP Request posts those same three IDs plus the analysis object to https://callwell-dev.vercel.app/api/n8n/call-analysis as JSON.
- [ ] As the **new owner**, open Settings → Post-call intelligence → Enable analysis. Each new workspace starts with its own preference. Leave this page open. “Awaiting the first eligible call” is expected at this point.
- [ ] After the first eligible signed completed call with a transcript, expect one analysis execution, a successful callback and “Analysis received from n8n” under Latest workflow run. Open the linked call to see the result. The platform checks saved outcomes automatically. A gateway 204, an imported Test Agent call or an enabled switch alone cannot verify the callback. A completed run proves that particular request succeeded.
- [ ] On failed delivery check the laptop, gateway credential and published webhook. For a pending run older than five minutes, check n8n Executions, Groq output, final URL, headers and matching IDs. After fixing the cause, the owner can retry from that call. The staff callback queue remains usable if analysis is unavailable.

## 6. Supervised checks, activation and handoff

- [ ] With approval, test the provider conversation and fallback in both Malayalam and English using your own number. Record the interaction references and results. Draft Callwell mappings do not accept live intake. After owner acceptance and genuine completion of the readiness checks, record the evidence under Operator → Readiness and activate Callwell routing. Sarvam controls the phone line separately.
- [ ] With the owner watching Calls and staff watching Follow-ups, make one approved inbound callback request to the rented number. In Operator find its processed signed delivery. Match the receipt to the call, customer, language, intent and task. Expect the open dashboards to update after the next visible-tab check plus loading time. Complete the task as staff and verify the owner sees it.
- [ ] Test a routine FAQ and a medical handoff separately. Check the FAQ creates no unnecessary work. Inspect both the tool receipt and post-call record for a handoff and investigate duplicate callbacks before activation for customers. Check workspace isolation and mobile views. Check the n8n result on an eligible call as in section 5.
- [ ] Demonstrate availability, a busy slot, booking and timeout recovery on the dedicated test calendar. Demonstrate outgoing confirmation outcomes with the reminder rehearsal. Current booking tools accept fixed fictional callers and slots, and the reminder scheduler writes simulated calls. Keep real patient booking and automated outbound dialing out of the offered service until their production paths are implemented and verified.
- [ ] Give the owner and staff their login URL, callback responsibilities, support contact, and instructions for an unavailable agent or calendar. Agree who reviews the first calls, incidents and usage costs. Before advertising availability, account for the laptop hosting dependency for analysis. For rollback, pause Callwell routing and separately restore the agreed phone fallback in Sarvam. Disable workspace analysis if external processing must stop.

Record the approved scope, test dates, call and receipt IDs, open issues, and the owner's sign-off. Keep transcripts and secrets out of this checklist. [Detailed acceptance tests](PILOT-ACCEPTANCE.md)
