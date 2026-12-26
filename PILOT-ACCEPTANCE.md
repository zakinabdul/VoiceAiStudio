# Callwell pilot · One-session acceptance checklist

Use fictional callers A and B, the existing clinic and a second fictional business. Record the date, workspace, result and receipt link for each failure. Use the same browser profile for each role throughout. Keep the clinic draft inactive and use only CallWell Testing. The first six sections require no phone calls.

## 1. Local setup

- [ ] Confirm your existing test project has the previous calendar test migration. In Supabase SQL Editor run [202612240004_calendar_reminders.sql](supabase/migrations/202612240004_calendar_reminders.sql) once. This adds the appointment list, scheduled rehearsal and callback storage. The SQL does not install a recurring job.
- [ ] Start the updated local app with `bun run dev`. Use your existing Google test configuration. No new environment variables are required.
- [ ] Sign in as the owner and open [Test calls](http://localhost:3000/calls?source=test). The new Google test appointments panel should show recent reservations, including your earlier tests. Check the calendar date and time in IST against Google. An empty panel means no Google reservations for this workspace.
- [ ] Use a separate staff browser profile for the same clinic. Open the same page. Confirm that the staff member can see the appointment and receipt but has no booking or reminder settings form.
- [ ] As a member of a second business, open the first clinic's receipt URL. Expect no record. Check that the second business sees only its own appointments and follow-ups. For a direct database check, use a signed-in member session and call `test_appointments` with another business ID. Expect an empty list. The SQL Editor runs with elevated privileges, so use the app or an authenticated client for this check.

## 2. Booking and recovery

- [ ] In the operator Google Calendar panel, check a busy half hour and an empty half hour. Expect Busy and No calendar conflict respectively.
- [ ] In Test calls expand **Book on the Google test calendar**. Note the displayed rehearsal date. It is the next day in IST, skipping Sundays. Only 10:00, 11:30 and 15:00 are offered. A full day is a valid result. Use an existing confirmed receipt for Section 3 if all times are taken.
- [ ] Choose a free slot for A. Expect one Google event, one confirmed row in Google test appointments and one incoming test receipt. Refresh as staff and open the receipt.
- [ ] Repeat with A. Expect Already confirmed and the same receipt. Repeat with B. Expect Slot already reserved. Check the calendar for one event.
- [ ] For a race, use two owner sessions with different fictional callers and submit the same free slot together. One should win. The loser should get a conflict. A retry by the winner should return the same confirmation.
- [ ] On another free slot, select **Simulate a calendar timeout**. Expect Needs staff review and one task in Follow-ups. Repeat the timeout and verify there is still one task. Retry the same caller and slot with the box cleared. Expect a confirmed receipt and the task under Completed. Use a different date if the three test slots are already occupied.
- [ ] For a Google-only conflict, place a fictional Busy event directly in the test calendar at an unused rehearsal time. Try that time in Callwell. Expect Calendar conflict and no new receipt. Remove only the event you created for this check.

## 3. Appointment to reminder

Open a **Google test appointment → Booking receipt → Rehearse an outgoing reminder** as owner. Existing receipts work. Choose a booking without an outgoing reminder. Use the simulated clock for historical bookings. The manual run checks all configured test bookings in this workspace.

- [ ] Before consent, run at one hour before the appointment. Expect a permission skip.
- [ ] Check Caller permits reminders and Simulate cancellation. Save, then run. Expect a cancellation skip. Clear cancellation and save.
- [ ] Try the appointment start time and a time more than 24 hours before it. Both should skip. Exactly 24 hours before the appointment is eligible.
- [ ] Choose Reschedule requested, verify identity and save. Run one hour before the appointment. Repeat and verify both runs link to the same outgoing test call.
- [ ] As staff refresh Google test appointments. Open Review request and complete the review. Refresh and verify Reminder result replaces Review request. The original calendar appointment stays at the same time.
- [ ] Use a separate unused receipt for each remaining result. You can use the sample schedule under **Rehearse a clinic call** for additional fixtures. Each receipt supports only one attempt.
- [ ] Confirmed with verified identity records confirmation. No answer records no answer and leaves the booking intact. Wrong person and unverified identity show no appointment details in the outgoing summary. A verified cancellation request requires review. A completed review should survive refresh.

## 4. Clock-based rehearsal

This uses the database clock and fictional outgoing records. It checks all eligible Google test bookings in the shared test project. For a predictable result, use one future booking within 24 hours with no previous reminder. Save consent, leave cancellation unchecked and choose No answer. If the rehearsal date is beyond 24 hours, use Section 3 first.

- [ ] In SQL Editor run `select public.run_due_test_reminders();`. Expect one new record for each eligible booking. Repeat immediately. Expect zero new records. Refresh Test calls and inspect the linked outcome.
- [ ] With a separate eligible booking, save cancellation or remove permission. Repeat the SQL. That booking should have no new attempt.
- [ ] Optional recurring rehearsal. If Supabase Cron is enabled, use the SQL below once. Save an eligible booking and wait for a job run. Confirm the outgoing receipt appears automatically and remains single after another run. Stop the job after the test.

```sql
select cron.schedule('callwell-test-reminders', '*/5 * * * *',
  'select public.run_due_test_reminders();');
```

```sql
select cron.unschedule('callwell-test-reminders');
```

## 5. Sarvam tools and staff callback

Deploy the updated code after the migration. Retain the two working tools and their authentication. Use the same draft dental agent. The callback action is available on the existing endpoint after deployment.

- [ ] Open check_test_slots and click Send. Expect availability, date, timezone and slots. If empty, the agent should report no openings. If free, select one time and use the same date and slot in book_test_slot. A successful Send creates a real event on the test calendar.
- [ ] For a request-format test without a write, use an old date such as 2000-01-01 and slot 11:30. Expect refresh_availability. Restore dynamic date and slot afterward.
- [ ] Create a third API tool called `request_test_callback`. Select During the conversation. Use POST, the same URL, secret and JSON header as check_test_slots. Description: “Use when the fictional caller asks for a callback or has a medical question. Refer medical questions to staff.”
- [ ] In Body enter four string fields. Set action to callback and caller to A. For the first editor test use reason medical and interaction_id pilot-medical-001. Click Send twice. Expect callback_recorded both times and exactly one **Test callback · Caller A** under Follow-ups. Complete it as staff.
- [ ] Repeat with reason callback and interaction_id pilot-callback-002. Expect a separate task. Keep the same interaction ID for retries. Do not send medical details, a name or a phone number.
- [ ] Before saving the tool, replace the fixed interaction_id with Sarvam's **Interaction ID** from the @ picker. Set reason to Let agent decide with the instruction “Use medical for a medical question, otherwise callback.” Keep action and caller fixed. For the response use the @ picker to insert status. Tell the agent to acknowledge the request only for callback_recorded.
- [ ] In the agent instructions add “For a medical question, do not give medical advice. Offer a staff callback. When the fictional caller agrees, call tool:request_test_callback. Confirm only that the request was recorded. Never promise a specific callback time.”

## 6. Dashboard, privacy and signed fixtures

- [ ] Check Analytics before and after a test booking and reminder. The live call counts and minutes should stay the same. Test callback tasks appear in the normal Follow-ups queue and completing them affects completed-task totals.
- [ ] On a phone, check that the appointment links, receipt, staff review and queues are usable. Staff should see summaries without private transcripts. Try another workspace's customer URL.
- [ ] In Operator check the business cost history and failed analysis list. Compare against the same business only.
- [ ] At the project root run `bun test`. With Docker running, use `bash scripts/check-call-intake.sh` for the isolated database checks. Confirm the signed synthetic fixtures, duplicate delivery, late updates, tenant isolation, FAQ and solar site-visit cases pass. See [call intake](PHASE-2-REHEARSAL.md). These checks do not send provider requests.

## 7. Signed delivery checks

- [ ] Apply [202612240005_signed_delivery_history.sql](supabase/migrations/202612240005_signed_delivery_history.sql) and deploy the matching app version. The history reads existing verified receipts. No new secrets are required.
- [ ] In Operator open the clinic and inspect **Recent signed Sarvam deliveries**. Check the last 20 incoming or outgoing deliveries. An empty list is expected before the first signed delivery. An awaiting receipt shows its ID for recovery. A processed delivery with a matching call shows the call ID.
- [ ] In Sarvam Settings → Webhooks check that the stored webhook points to `https://callwell-dev.vercel.app/api/webhooks/sarvam`. For an approved test deployment, choose that saved webhook in the inbound line. An inline URL alone does not provide signed delivery. Keep the webhook signing secret separate from the booking tool secret. See [Sarvam webhook setup](https://docs.sarvam.ai/voice-agents/settings/webhooks).
- [ ] After an approved delivery, open the corresponding Calls record in the clinic workspace. Check the signed delivery time, customer, summary and follow-up. A duplicate delivery should leave only one call and one task. A signed event alone does not establish a calendar booking.
- [ ] If the operator sees Awaiting processing, check the mapping and follow the [recovery guide](PHASE-2-REHEARSAL.md). If a processed receipt has no call ID, inspect the agent and deployment mapping. Do not count imported history or a tool response as a signed event.

## 8. Supervised provider checks

These require separate approval and may consume credits. Record the agent version, language, interaction ID, tool result, timestamp and matching Callwell receipt. Use fictitious details and an approved test number only.

- [ ] English. Ask for a new appointment. Select an offered time. Confirm the agent speaks the correct date and time only after confirmed. Check the Google event and receipt.
- [ ] Malayalam. Ask for available times or request a staff callback. Check the language, the tool trace and the resulting task. For a full calendar, expect no booking request.
- [ ] Verify signed post-call delivery separately in the correct workspace. Check the call, customer association, intent, outcome and follow-up. A tool receipt alone is not evidence of webhook delivery. Verify the actual provider callback contract and routing before activation.
- [ ] Before the first paying clinic, verify a real appointment workflow with clinic hours, appointment duration, patient identity, explicit reminder consent, cancellation handling and a separately approved outbound delivery. The current reminder job writes fictional records only.

## Automatic dashboard updates before phone testing

1. Apply `supabase/migrations/202612260001_workspace_activity.sql` before deploying this version. No new environment variable or Realtime publication is required.
2. Leave Calls open as staff. In a second session as owner, create a synthetic call using the rehearsal panel. Expect the row to appear on the visible staff page after a change check (every ten seconds) plus network and render time. Keep the second business open separately and verify its records stay isolated.
3. Leave Follow-ups open as staff. Create a synthetic callback as owner, then complete it as staff. Watch the owner's open queue update. Repeat with the receiving tab in the background, then return to it. Finish editing and move focus out of any form field before checking.
4. Compare production navigation to Calls, a call detail, Customers and a customer detail on the same device and network. Record five warm navigation times and one cold load separately. Confirm editing, browser back and links to another workspace still behave correctly.
