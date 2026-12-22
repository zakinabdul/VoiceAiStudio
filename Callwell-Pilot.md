# Callwell | First 2–3 Kerala clients

## Current decision

Sell a managed Malayalam and English receptionist. Zakin handles onboarding, Sarvam configuration, number setup, testing and activation. Business staff log into Callwell for daily work. Manual setup still includes automated reception, bookings and reminders. Keep the core generic. Use a dental clinic to demonstrate appointments and a solar company to test a different enquiry workflow.

## Instructions for Codex

Inspect repository instructions, schema, routes, integrations and tests first. Preserve working features, user edits and existing stack. Report each requirement as working, partial, missing or unverified with file paths and test evidence. Then implement the first missing end-to-end workflow in the order below. Keep code changes small and reversible. Never turn on live calling, spend credits or contact patients during development without explicit approval.

1. **Private onboarding.** Use an admin action or documented server-side setup procedure. Create a business, invite its owner and map verified Sarvam workspace, agent and phone identifiers to it. Record business hours, approved FAQs, language preferences, booking rules, calendar and fallback contact. Test before marking active. Keep secrets server-side. Confirm provider commercial terms and telephony requirements before live launch.
2. **Calls to dashboard.** Use the existing Sarvam agent. Validate callbacks against the documented provider contract and resolve the business from trusted mappings. Reject unknown mappings. Store events reliably, deduplicate retries and update the existing call when later results arrive. Keep call status, intent, summary and outcome separate. Label missing data as unknown. Create one callback when requested. Display recent calls, contacts, leads, notes and unresolved work on mobile. Base metrics on stored records.
3. **Incoming bookings.** During the call, check the clinic’s actual schedule. Ask for the caller’s choice, recheck availability and prevent duplicate or conflicting writes. Speak confirmation only after successful booking. A post-call extraction alone never proves a booking. On failure, offer alternatives or save a staff callback. Route medical questions to staff.
4. **Outgoing confirmations.** Use one scheduler for eligible reminders. Check permissions, appointment status and time immediately before dialing. Deduplicate by business, appointment, scheduled version and reminder window. Distinguish confirmed, no answer, wrong person, cancellation requested and reschedule requested. Keep requests for staff review. Avoid disclosing appointment details to an unverified recipient.
5. **Operations.** Give each business a private mobile-friendly view of calls, appointments, follow-ups and usage. Enforce authorization in the backend and database. Minimize customer data and restrict transcript access. Use n8n only for selected background tasks. Keep billing and onboarding manual initially. Track cost per client, booked appointments, missed calls, failed reminders and staff interventions.

## Pilot acceptance tests

Use synthetic fixtures in development. Never report simulated results as live verification.

- Two businesses sharing a caller number cannot access each other’s records. Test direct requests as well as dashboard pages.
- Replay a completed call twice. Expect one call and one relevant callback. A routine FAQ should create no unnecessary lead.
- Two callers request the same last slot. Only one succeeds. A calendar timeout leaves no false confirmation.
- A cancelled appointment triggers no reminder. Repeated scheduler runs do not duplicate calls. No answer leaves the booking unchanged.
- A solar enquiry creates a site-visit follow-up without dental fields or clinic instructions.
- Run existing build, type checks, lint and relevant tests. Report commands, pass/fail results, changed files, migrations and remaining live checks. Include one supervised Malayalam and one English test in the operator checklist.

## Landing page brief

Suggested headline — Answer calls and book appointments in Malayalam and English.

- Primary action — Book a demo. Secondary action — Listen to a sample. Provide client login separately.
- Show a short founder introduction and a real demo with fictitious customer details. Let visitors hear Malayalam and English and see the booking or callback appear in Callwell. Start with recorded examples to conserve credits. Consider opt-in live demos later.
- Explain assisted setup in three steps. Share business details, test together, then activate. Describe only verified phone options. Show a dental appointment and a solar site visit.
- Offer an optional missed-call estimator. Monthly calls × missed share × recoverable share × booking rate × average collected revenue per booking gives illustrative additional revenue. Use editable inputs and explain assumptions. Show service costs separately. Never call revenue profit or promise recovery.
- Add approved testimonials and measurable pilot results when available. Do not advertise automated activation, WhatsApp or unsupported features.

## After 2–3 paying businesses

Review repeated onboarding steps, support workload, call quality, costs and client feedback. Automate frequent setup tasks first. Revisit self-service agent creation, number provisioning, automated subscriptions, WhatsApp CRM and alternative voice engines only when evidence supports them. Preserve existing work on these features without making them pilot dependencies.
