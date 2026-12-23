# Phase 2 · Call intake and recovery

This guide follows Callwell-Pilot.md. Phase 3 is clinic booking. A request for an appointment in Phase 2 is a request for staff review.

## Check locally first

With Docker running, use the repository root.

```sh
bun test
bash scripts/check-call-intake.sh
```

The first command includes signed synthetic requests with mocked storage and automation. The second loads the migrations in a temporary PostgreSQL 16 container with synthetic identities. It runs the clinic and solar checks, simulates a rollback, submits eight concurrent deliveries, checks the counts and removes the container. Expect the final line to start with “Passed rollback”. Never paste the test SQL into Supabase. Neither command calls Sarvam or writes hosted customer data.

## Release order for the shared test project

1. Back up the database. Confirm the Phase 1 migration is present. Arrange a quiet window. The new column permissions affect the old call detail query immediately and the new handler requires the database function.
2. In Supabase SQL Editor run only [202612230001_call_intake.sql](supabase/migrations/202612230001_call_intake.sql) once, in full. Deploy the matching app revision immediately afterwards. Keep n8n disabled for synthetic data. Verify both local and Vercel settings independently.
3. Use existing call records for a read-only smoke check. In Calls, open a record as owner on a phone. Check caller, language, status, intent, summary, category, outcome and links to the right customer, lead and task. Missing information may be unknown. Imported test calls stay out of totals and live CRM shortcuts.
4. As staff, open the same workspace record. Expect the summary and follow-up, with transcript and recording hidden. Try the call link from another workspace. Expect no record. Owners and admins can read private details within their workspace.
5. In the shared test project, keep fictional drafts inactive. Use the local fixtures above for signed delivery and concurrency. The fixtures do not populate the hosted dashboard. Check a real provider payload only during a separately approved supervised test.

## Interrupted delivery

A verified delivery stores a receipt before processing. Redelivery after interruption retries it. If no retry arrives, run the following on a trusted server with the project's server environment. The first command lists up to 50 verified Phase 2 receipts pending more than two minutes. Check the workspace before supplying one UUID to the second command.

```sh
bun scripts/recover-calls.mjs
bun scripts/recover-calls.mjs RECEIPT_UUID
```

A changed or paused mapping blocks recovery. Replaying a pending delivery can trigger enabled automation. No credentials or raw payloads are needed on the command line. Pre-migration receipts require manual review. Optional n8n delivery remains best effort after commit. A committed call is safe if n8n is unavailable, but replaying that receipt will not resend a lost automation event.
