# Callwell local acceptance checks

Start at [localhost](http://localhost:3000). Run `bun run dev` if needed. The local app still uses the Supabase project in .env.local. Use a separate test workspace and fictional records because a local edit can change hosted data. Use a unique test contact you control. Avoid importing private recordings into a shared test workspace.

Staff use **My work** in the website. No external workflow is needed for this checklist. Keep N8N_ENABLED unset. Supabase may still send its own signup and recovery messages. Use two browser profiles for owner and staff, and a different business account for isolation checks.

## Phase 1 — CRM and team

- [ ] In [Settings](http://localhost:3000/settings) as owner, add an invitation for a new staff email. Revoke it. Verify the pending row disappears. Invite it again. Under Staff signup link, click Copy signup link and verify the pasted URL opens /signup on the intended site. Share it yourself. Local and public signup must use the same Supabase project. Complete signup with the exact email in another browser profile. Check the new account joins the same business. Use confirmed email signup before trusting this flow.
- [ ] Verify staff cannot manage roles through Settings. As owner, change a non-owner between staff and admin and confirm after reload.
- [ ] Create a customer, edit the name, location and tags, save a note, then reload. Try the same number with and without +91. Expect a duplicate warning.
- [ ] From the profile, create a pricing lead. Assign it to the staff account. Open it from the board and add a note. Verify the customer, assignment and notes persist.
- [ ] From that lead, schedule a high priority callback for ten minutes from now in IST. Check customer and assignee are preselected. Verify the task appears on the customer profile and the lead shows the next open deadline.
- [ ] Open the task, record a result and change its due time. Mark it completed using the list status control. Mark the lead converted separately. Check both leave the open queues.
- [ ] From another business account try the same profile URL and record URLs. Expect no record information. Assignment filters organize shared work. They do not hide other staff's records inside the same business.

## Phase 2 — Call handling

- [ ] Run `bun test lib/crm/work.test.js lib/sarvam/webhook.test.js`. These use fixtures. No Sarvam call or webhook tunnel is needed.
- [ ] Check [Test calls](http://localhost:3000/calls?source=test). The six existing tests should have no live lead or task shortcuts, and should stay out of the overview.
- [ ] When a staging deployment or approved local tunnel is available, send a signed call from a linked staging agent. Use the following output variables with a future time. The webhook URL must point to this version of the code. The current production site still runs the previous release.

```json
{
  "category": "pricing_enquiry",
  "summary": "Requested a callback about pricing.",
  "is_lead": true,
  "lead_priority": "high",
  "follow_up_required": true,
  "follow_up_at": "2027-01-03T10:00:00+05:30"
}
```

- [ ] Expect one customer, one call, a linked lead and an unassigned follow-up for 10 AM IST. Retry the exact event and check counts stay unchanged. An invalid time produces a deadline for staff review. An explicit false follow-up flag suppresses the task.
- [ ] Try an opening-hours question with is_lead false and follow_up_required false. Expect the call and contact only. A complaint with human_assistance_required true and is_lead false should create a task without a lead. Check the live call links.

## Phase 3 — Website inbox and reminders

- [ ] Open [Follow-ups](http://localhost:3000/follow-ups) and create one unassigned task and one assigned to the staff account. Verify the shared unassigned queue and each person's **My work** counts.
- [ ] Put the assigned task ten minutes ahead. Check **Next 15 minutes**. Move it into the past and check **Overdue**. Complete or cancel it and confirm it disappears from active counts. **Due today** includes overdue tasks from today.
- [ ] Leave Overview visible in another browser while changing a task. Expect counts within about one minute. Refresh manually via My work if editing, in Settings or returning from a background tab. Check mobile task status without horizontal scrolling.
- [ ] Confirm the workflow sends no business email, WhatsApp, browser push or n8n notification. Closing the website stops the on-screen refresh.

## Phase 4 — Operator access and usage

- [ ] With CALLWELL_OPERATOR_USER_IDS unset, visit [/operator](http://localhost:3000/operator) as an ordinary business owner. Expect no platform information.
- [ ] For a local operator test only, set the server-only CALLWELL_OPERATOR_USER_IDS to your trusted operator's Supabase Auth user UUID and restart Next. Use an account with a workspace membership. Check the business list, member and active mapping counts, current month call counts and last verified event. No recordings, transcripts or contact numbers belong here.
- [ ] Check another user still cannot view it. Remove the setting after testing and restart. Subscription management, invoices and payment collection are outside this read-only view.

## Phase 5 — Website reporting and handoffs

- [ ] Create an appointment request lead and mark a follow-up urgent. In [Analytics](http://localhost:3000/analytics), check both queue links find the records. The appointment request is for staff to confirm manually.
- [ ] Check the daily report counts new leads, new contacts and completed tasks since midnight IST. Confirm yesterday's records and imported test calls do not count. Open queues can include older work.
- [ ] Mark the lead converted and the task completed. Check the appointment and priority queues clear. Check no calendar booking or outgoing call was triggered.

## Phase 2 extension — local n8n analysis

1. Use a test Supabase project. Apply supabase/migrations/202612200001_call_analysis.sql once after the initial schema. The new tables are service-role only. Leave AI off for real patient data until disclosure, consent, retention and provider policies are reviewed. Basic email and number masking cannot anonymize conversation text.
2. In .env.local set N8N_WEBHOOK_URL=http://127.0.0.1:5678/webhook/callwell/post-call and N8N_WEBHOOK_SECRET to the Webhook Header Auth value for X-Webhook-Secret. Set N8N_CALLBACK_SECRET to the HTTP Request Header Auth value for X-Callwell-Secret. Use distinct random values, never credential names. Set N8N_ENABLED=true and restart bun run dev. Plain HTTP works only on development loopback. Enabling global dispatch can also send minimal event IDs for all workspaces. Only opted-in workspaces send conversations.
3. Publish the n8n workflow with immediate response. The IF node must require body.event = call.completed, body.data.status = completed, and a nonempty body.data.transcript. Map request_id from {{ $json.body.data.request_id }} and call_time from {{ $json.body.data.call_time }} in Prepare Conversation. Preserve business_id, call_id and request_id from that node, never the model. Use the exact fields in lib/n8n/analysis.ts. In Prepare Analysis Result set request_id to {{ $('Prepare Conversation').item.json.request_id }}. Send JSON to http://172.19.0.1:3000/api/n8n/call-analysis from the currently configured local Docker network. The gateway may change after recreation. Ensure Next listens on the Docker bridge and restrict access to trusted interfaces.
4. In HTTP Request use the following JSON expression with the separate callback credential.

```js
{{ { business_id: $json.business_id, call_id: $json.call_id, request_id: $json.request_id, analysis: $json.analysis } }}
```

5. As owner, enable Post-call intelligence in Settings. Only new verified completed Sarvam calls with transcript turns create jobs. A hand-crafted n8n test without a real pending job cannot save a result. Hosted Sarvam needs a reachable signed webhook endpoint for local development. Do not expose n8n publicly.
6. Confirm server checks with bun test. With fictional data test a confirmed appointment (no task), callback (task), completed reschedule (explicit false), and requested change (true, requested slot visible). Check Calls → call details for Processing and the returned review. Check staff can read the review but cannot enable processing or retry. Confirm no test import, duplicate result, booking change or outgoing notification.
7. Stop the workflow and send a fresh event. Verify CRM still works, re-enable workflow and retry the failed job from the owner account. Accepted jobs missing callbacks time out after five minutes. Retry changes request_id. An old or mismatched callback gets 409. Wrong secret gets 401. Invalid analysis gets 422. Disable the workspace switch to stop future transcript dispatch. Set N8N_ENABLED=false and restart to stop all n8n events.
