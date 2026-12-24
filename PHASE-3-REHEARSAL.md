# Phase 3 · Clinic appointments

The local rehearsal uses fictional callers and a fixed sample schedule. The Google Calendar check reads free/busy data separately. Neither feature creates a real appointment.

## Rehearse with the owner and staff

1. Run `bun run dev`. As owner, open [Test calls](http://localhost:3000/calls?source=test) and expand **Rehearse a clinic call**.
2. Choose Caller A and 10:00. Run the simulation twice. Expect one test record for that workspace, day and slot. Open it and check the summary and fictional transcript.
3. Try Caller B at 10:00 on the same date. Expect a conflict. Choose an available time and retry. The sample schedule uses IST and skips Sunday.
4. Try Calendar timeout and Medical question. Check that the result requires staff review and never confirms an appointment. These examples create no real tasks.
5. In a second browser profile sign in as staff for the same business. Refresh Test calls. Expect the same summaries and restricted transcripts. A different business must not see these records. Live call totals should stay unchanged.

Localhost shares Supabase with the deployed app. The examples persist as test calls. Do not count these as proof of Sarvam delivery or live calendar access.

## Connect a Google test calendar

1. Create a dedicated Google Calendar named Callwell Testing using Asia/Kolkata. In its settings, copy the Calendar ID under Integrate calendar.
2. Enable the [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) in your Google Cloud project. Create a [service account](https://developers.google.com/workspace/guides/create-credentials) for Callwell. No project-wide editor role is needed.
3. Share only the test calendar with the service account's client_email. Select **See only free/busy**. See [Google Calendar sharing](https://support.google.com/calendar/answer/37082).
4. For local setup keep the downloaded service account JSON outside the repository. Store the compact JSON on a single line in the server's ignored `.env.local` under `GOOGLE_CALENDAR_SERVICE_ACCOUNT_JSON`. Use single quotes around the JSON value so escaped newlines in the private key are preserved. Never share the key or put it in a browser variable. Restart the dev server.
5. As operator open the clinic draft and save its Google Calendar ID in **Calendar reference**. Saving a draft resets verification. Use a test workspace. Do not activate it.
6. Add a fictional busy event from 10:00 to 10:30 IST in Google Calendar. In the operator's Google Calendar panel check 10:00 and then an empty half hour at 10:30. Expect Busy and No calendar conflict respectively. Unavailable calendars or insufficient access should produce Availability unknown.

The [free/busy query](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query) only checks conflicts. The 30-minute window is a rehearsal default. Before enabling live booking, agree on clinic hours, appointment duration, staff fallback and who can change the schedule. Add the Sarvam booking tool, durable reservation and calendar reconciliation. Test concurrent choices, failures and retries. A free slot alone never proves a booking.

## Phase 4 · Outgoing confirmation rehearsal

Apply `supabase/migrations/202612240001_reminder_rehearsal.sql` to the test Supabase project and start the updated local app. As an owner or admin open Calls → Test calls, run an appointment rehearsal and open its incoming test call.

1. Expand **Rehearse an outgoing reminder**. Run the workspace rehearsal before granting permission. Expect a skip.
2. Select permission and **Booking cancelled**, save, then run again. Expect a skip. Clear cancellation, select a response and save. Try a simulated time at or after the slot. Expect a skip.
3. Select **Reschedule requested** and check identity verification. Save. Choose an IST time before the appointment and within 24 hours. Run twice. Both results should link to the same outgoing test call.
4. As staff open that outgoing test call and complete the test review. Refresh to verify completion. Check that the clinic schedule still shows the original event. The simulated review lives on the test call.
5. Use fresh rehearsal bookings for the remaining responses. Check confirmation, no answer, wrong person and cancellation request. Try confirmation without verifying identity. Expect an unverified outcome. Each booking allows one attempt for its immutable scheduled slot, so a retry cannot replace the first response.
6. Run as a second workspace. Only its own configured fictional bookings should be processed.

One manual scheduler checks all configured test bookings in the workspace using the selected simulated clock. Saving settings only configures the rehearsal. Staff may review requests and only owners/admins can run the scheduler. Live appointment storage, background scheduling, telephony and delivery reconciliation are separate pilot milestones.

## Full pilot test

After Phase 3, walk through the incoming call and booking. After Phase 4, rehearse the complete journey including outgoing reminders with a simulated dialer. In Phase 5, verify owner and staff operations, permissions, costs and failure recovery. Obtain explicit approval before one supervised Malayalam and one English live test.

## Phase 5 operations acceptance

1. Apply the monthly operations migration in the test Supabase project. Start the local app and open Analytics as an owner. Record the month, inbound calls, outbound calls and recorded minutes.
2. Repeat an incoming booking and outgoing reminder rehearsal. In Test calls open the resulting records. Refresh Analytics. The monthly live usage totals should match step 1.
3. As staff open Analytics on a phone. Open the appointment requests and priority callback links. Check the workspace name and the staff transcript restrictions on a call. Appointment requests represent enquiries until a durable booking exists.
4. As operator open a test business. Enter an invoice month and INR amount. Reload, revise the same month and check that one monthly entry shows the revised total. A recorded zero represents a reconciled zero charge. Open a second business and check its own cost history.
5. In the operator business page compare failed analysis IDs with the call detail processing status for that workspace. When there are no failures the list should be empty.
6. Before a paying pilot, verify actual Google booking writes, recovery after calendar timeouts, autonomous reminder scheduling and provider delivery. Obtain explicit approval for each supervised Malayalam and English call.

## Sarvam booking API rehearsal

Use a draft dental test agent. Both API tools send JSON by POST to `/api/sarvam/test-booking` on the HTTPS Callwell deployment. Set the static header `X-Callwell-Booking-Secret` from the server variable `SARVAM_TEST_BOOKING_SECRET`. Keep that value in tool credentials. The deployment needs the same Google service account JSON, test business ID and test calendar ID as the local booking trial.

- **check_test_slots** sends `{"action":"availability"}`. Offer the returned date and slots in Asia/Kolkata. An empty list means there are no available rehearsal slots that day.
- **book_test_slot** sends `{"action":"book","caller":"A","date":"YYYY-MM-DD","slot":"11:30"}`. Set action and fictional caller as static values. Bind date to the availability result and slot to the caller's explicit selection. The sample date and time are placeholders.
- Tell the agent to confirm only on `confirmed`. For `busy` or `refresh_availability`, check availability again. For `review`, tell the caller that staff will check. For `processing`, `unknown`, HTTP errors or timeouts, say that confirmation is pending. Never infer a reservation from availability or conversation text.

Rehearse with the tool editor or synthetic HTTP requests before any supervised call. A successful request writes to CallWell Testing and appears under Calls → Test calls. The signed Sarvam post-call webhook remains a separate verification step.
