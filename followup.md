# Callwell — Business Communication Dashboard

Living project handoff for the current workspace. Update this file whenever implementation, configuration, or project priorities change. Keep completed work, known limitations, and planned work clearly separated; do not describe an integration as live until it has been verified end to end.

**Latest handoff — 20 December 2026.** See sections 23–24 and the [Cloudflare setup and recovery guide](CLOUDFLARE.md). These supersede earlier n8n setup notes.

## 1. Product purpose

Callwell is a business-facing dashboard for organizing customer conversations handled by AI phone receptionists. The first planned voice provider is Sarvam AI, which handles the Malayalam and English voice conversation. Callwell is the management and reporting layer for the resulting calls, customers, leads, and follow-up tasks; it is not a voice-agent builder.

The intended first release supports a business workspace and its team. Each business's data is tenant-scoped. A separate Callwell platform-operator console for managing every customer business is a distinct product area and has **not** been built.

## 2. Current status

- The local app is built with Bun, Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui-style components, Lucide icons, and Recharts.
- Supabase browser/server clients, Auth flows, a multi-tenant SQL schema, RLS policies, and a first-workspace onboarding RPC are present in the codebase.
- The business dashboard, section pages, record detail pages, and a Sarvam webhook ingestion pipeline are implemented to varying levels described below.
- Supabase and Vercel production deployment have not been verified from this workspace. Do not assume the migration has been applied to the remote project or that Sarvam is connected.
- Local Next development uses `http://localhost:3000` and reads ignored `.env.local`. Never copy secret values into this document or commit them.

## 3. People, roles, and workspaces

There are two different admin concepts:

1. **Business team roles:** `owner`, `admin`, and `staff` are roles within one business workspace. The signed-in user who creates a workspace through onboarding is inserted as its `owner`. The migration provides role-aware RLS helpers and policies. The product intends owners/admins to manage team access and staff to have less access.
2. **Callwell platform administration:** managing all client businesses from a central operator dashboard. This is not implemented. A business `owner` is not automatically a platform administrator.

The database has a `business_invitations` table and a trigger that accepts matching pending invitations when a user signs up. However, the app UI/actions for inviting people, assigning roles, and removing members are not complete. Role enforcement and user-facing team management need a deliberate end-to-end review before relying on them operationally.

## 4. Technology and architecture

- **App:** Next.js 16.5.1 App Router, React, TypeScript, Cache Components and partial prefetching enabled in `next.config.ts`.
- **Package manager:** Bun (`bun@1.4.2` in `package.json`; `bun.lock`).
- **UI:** Tailwind CSS 4, reusable UI primitives in `components/ui`, Lucide React, Recharts.
- **Data/auth:** Supabase PostgreSQL and Supabase Auth. Server-side access lives under `lib/supabase`; public browser configuration uses only the URL and anon/publishable key. The service-role key must remain server-side.
- **Backend:** Next.js Server Actions, route handlers, and server-only data modules.
- **Voice provider:** Sarvam webhook endpoint and provider-to-internal mapping under `lib/sarvam`.
- **Optional automation:** n8n dispatcher helper exists; no complete workflow/notification product is verified.
- **Deployment target:** Vercel is planned, not confirmed deployed.

### Main folders

```text
app/
  page.tsx                       Business dashboard overview
  [section]/page.tsx             Calls, customers, leads, follow-ups, agents, analytics, settings
  calls/[id]/page.tsx             Call detail
  customers/[id]/page.tsx         Customer detail and notes
  (login/signup/recovery/onboarding routes)
  actions.ts                      Auth and workspace-record Server Actions
  api/webhooks/sarvam/route.ts     Sarvam GET status and POST ingestion endpoint
  auth/callback/route.ts           Supabase auth callback
components/
  auth/                           Auth, onboarding, sign-out forms/buttons
  dashboard/                      Dashboard and common section UI
  customers/                      Customer notes UI
  ui/                              Reusable UI primitives
lib/
  dashboard/                       Business-scoped dashboard, section, and detail queries
  supabase/                        Browser, server, admin clients and configuration
  sarvam/                          Schemas, mapper, signature verification, ingestion
  integrations/                     Integration status display
  n8n/                              Optional dispatcher helper
  validations/                      Zod schemas
supabase/
  migrations/                       Initial schema, functions, indexes, triggers, and RLS
  seed.sql                          Optional fictional development sample (do not run on production)
```

## 5. Authentication and data flow

1. A user signs up or signs in at `/signup` or `/login` using email/password. A Supabase dashboard login is a separate identity; it does not automatically create an app user.
2. The migration's `on_auth_user_created` trigger creates a profile and accepts matching pending invitations.
3. A signed-in user without a business membership is sent to `/onboarding`.
4. Onboarding calls `create_business_workspace`; the security-definer RPC creates the business, adds the current user as `owner`, and records an audit event.
5. The proxy refreshes/checks Supabase sessions and routes unauthenticated users to login. Server queries use the signed-in identity and business membership; RLS is the database enforcement layer.
6. The dashboard and management pages query Supabase when configured. Clearly labeled demo fallback/sample content is still present in some data paths; demo values are not production analytics.

## 6. Database model

The initial migration defines:

- `businesses`, `profiles`, `business_members`, and `business_invitations`
- `agents`
- `customers` (unique by `(business_id, phone)`; includes future communication preference/opt-in fields)
- `calls` (unique by `(business_id, provider, provider_call_id)`)
- `leads` and `follow_up_tasks`
- `webhook_events` and `audit_logs`

Business-owned records include `business_id`. The migration adds supporting indexes, updated-at triggers, the auth-profile trigger, workspace-creation RPC, RLS helpers, and policies. Review the exact migration before applying it to a live database. It contains unguarded `CREATE POLICY` statements, so treat it as a one-time migration rather than pasting it repeatedly into SQL Editor.

### Seed data warning

`supabase/seed.sql` inserts fictional Malabar Dental records and example calls/leads/tasks. It is marked for development only. Its comment mentions replacing an owner user ID, but the SQL currently does not create a `business_members` owner row; seeded records may therefore be inaccessible through normal RLS. Do not run this seed against the production branch. If realistic demo data is needed later, fix the owner linkage and make a separate, explicit demo-only process.

## 7. Implemented product surface and limits

### Dashboard overview (`/`)

- Premium responsive shell with dark sidebar, navigation, metric cards, call activity chart, outcomes panel, recent calls, recent leads, and follow-up reminders.
- Supabase-backed aggregation/query logic exists. Empty workspace data correctly produces zero/empty states; demo fallback values are examples and must remain labeled as demo.
- Date range UI includes Today, Last 7 days, and Last 30 days. Verify date boundaries and every metric against real rows before production use.
- The dashboard takes one request-time timestamp after `io()` and uses IST calendar days. Request-time reads needed by Supabase auth occur behind the existing Suspense boundaries.

### Calls (`/calls`, `/calls/[id]`)

- Call list uses the shared section table with search/filter controls, CSV download, and pagination over fetched rows.
- Detail page displays provider-supplied summary, status, call facts, transcript when available, optional recording URL, and a linked lead.
- The detail page does not invent unavailable provider data. Full filter coverage, robust server-side pagination, signed recording access, and authorization policy for transcript/audio access still need validation.

### Customers (`/customers`, `/customers/[id]`)

- Customer list, manual create, and detail view are present. Detail view includes profile fields, internal notes, related calls, leads, and follow-ups.
- Database uniqueness prevents duplicate phone numbers per business. Validate number normalization and upsert behavior against actual provider payloads.
- Editing profile fields, tag assignment controls, and broader customer workflow polish remain incomplete.

### Leads (`/leads`)

- Table and simple Kanban/status views are present; manual lead creation and status updates use Server Actions.
- Assignment, rich notes/history, robust category filters, and end-to-end automated lead extraction need more work/verification.

### Follow-ups (`/follow-ups`)

- List, manual task creation, and status updates are present.
- Full edit/assignment flows, overdue/today views, reminders/notifications, and lead/call creation shortcuts need completion and verification.

### AI receptionist (`/agents`)

- Owners and admins can link agents and inspect signed delivery history. There is no visual agent builder. Agent provisioning and advanced configuration remain administrator-managed.

### Analytics (`/analytics`)

- Section and CSV export surfaces exist, but the full analytics specification (aggregated call/customer/lead charts, conversion and completion calculations, and date-filter correctness) is not complete or verified. Do not present unsupported/fabricated rates as facts.

### Settings (`/settings`)

- Owners and admins can edit business details. Team management and notification preferences remain pending.

## 8. Sarvam integration status

- Endpoint: `POST /api/webhooks/sarvam`; `GET` reports endpoint status/mode.
- HMAC verification expects `Sarvam-Signature` and `Sarvam-Timestamp` when `SARVAM_WEBHOOK_SECRET` is set. The configured secret must be server-only.
- Provider schemas and a mapping layer normalize the supported inbound/outbound event shapes; ingestion handles event storage, duplicate handling, customer association, and available lead/follow-up creation.
- POST requires a signature and configured server storage. GET reports configuration only.
- Sarvam MCP can help configure/manage Sarvam resources; it does not host this Next.js webhook. Sarvam needs a public HTTPS deployment URL for direct calls. Local webhook testing from Sarvam would require a secure public tunnel.
- Real provider payload compatibility, signature generation, retries/idempotency, database writes, and a real completed call still require an end-to-end test.

## 9. Environment variables

See `.env.example` for names. Configure values in ignored `.env.local` for local use and in Vercel's server/environment settings for deployment.

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` — server-only; never expose with `NEXT_PUBLIC_`
- `NEXT_PUBLIC_APP_URL`
- `SARVAM_WEBHOOK_SECRET` — server-only signing secret
- `SARVAM_API_KEY` — optional, server-only
- `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET` — optional server-side automation

Set Supabase Auth site/redirect URLs for localhost during local development and the exact Vercel domain after deploy. Never put actual credentials in `followup.md`, source control, browser code, or screenshots.

## 10. Recommended end-to-end work order

1. **Local access:** use the local app with the intended Supabase project in `.env.local`; sign up/sign in through the app. Confirm Auth callback redirects.
2. **Database foundation:** review the initial migration. If using a Supabase project with only its production branch, understand that this is its live database; apply the migration once only when ready. Do not run the sample seed there.
3. **First owner setup:** sign in, create a business via `/onboarding`, confirm an owner membership and business record exist, then inspect the business dashboard.
4. **Business iteration:** verify empty states, then manually add a customer, lead, and follow-up; update statuses; inspect details; confirm workspace scoping and that counts reflect stored rows.
5. **Core data quality:** validate duplicate phone handling, call/customer linkage, real date filters, CSV exports, RLS isolation, and error/loading states.
6. **Webhook tests** — run `bun test` with fixtures, then verify a signed event against a staging workspace.
7. **Vercel deployment:** deploy only after local auth and database setup work. Add environment variables without exposing secrets, set Supabase redirects, then verify deployed sign-in, onboarding, and workspace queries.
8. **Sarvam live setup:** configure Sarvam's webhook with `https://<vercel-domain>/api/webhooks/sarvam`; no custom static auth header is expected because the app verifies Sarvam signature/timestamp headers. Add the returned signing secret to Vercel server env and redeploy.
9. **Live call validation:** make a controlled real call, verify signature and ingestion, confirm no duplicate records on retry, and inspect dashboard/call/customer/lead/task records. Only then mark Sarvam connected.
10. **Broader phases:** finish business analytics/settings/team flows, harden permissions and operational error visibility, then design a separate platform-admin console. WhatsApp CRM remains a later phase.

## 11. Next planned phases

### Near term: iterate on the business workspace

- Sign in with the app's Supabase Auth user and inspect the live authenticated dashboard.
- Correct any data/schema/query mismatches found through manual testing.
- Complete core CRUD and status workflows; improve filtering and pagination.
- Add authorization checks for every Server Action and detail view; verify that staff/admin/owner permissions match product expectations.
- Finish meaningful analytics from actual records; avoid hardcoded performance claims.

### Integration and deployment

- Apply/verify the migration on the chosen Supabase project.
- Configure and verify Vercel and Supabase redirect URLs.
- Test webhook mapping using real Sarvam payloads and then a real signed event.
- Add operational visibility for webhook failures/retries and confirm audio/transcript authorization.
- Verify optional n8n notifications only after secure configuration.

### Later product work

- Complete team invitation, role assignment, and member removal for business owners/admins.
- Editable business profile, agent details/configuration fields, and notification preferences.
- Full call/customer/lead analytics and CSV export authorization.
- Separate Callwell platform-admin console for managing client businesses and platform support tasks.
- WhatsApp integration only through the official Business Platform or an authorized provider; unify interactions around the customer profile.

## 12. Recent implementation note

For the Next.js blocking-current-time Insight, `/` and `/onboarding` now await `io()` inside their existing Suspense-wrapped content before request-time Supabase auth/data work. The cached timestamp was subsequently replaced in section 18. The Next dev MCP reported no runtime errors after browser reload; the browser was unauthenticated and therefore redirected to `/login`, so authenticated content and fallback resolution remain to be checked after signing in.

## 13. Living-document update rule

For every future code/configuration change, update this file in the same work session with:

- What changed and why
- Files/areas affected
- Any new environment variables or migration steps
- How the change was verified and what could not be verified
- Updated implementation status and remaining work

Keep these notes factual and concise. Do not record real secrets, passwords, customer data, or unverified claims.


## 14. Follow-up: section route prerender Insight (2026-12-14)

- Added `await io()` inside the existing Suspense-wrapped `SectionContent` before `getSectionData()` performs its Supabase session and business-membership reads. This keeps request-specific auth/data work out of prerendering for `/[section]`.
- Updated file: `app/[section]/page.tsx`. No schema or environment-variable changes.
- Reloaded `/calls` in Chrome; the unauthenticated session redirected to `/login`. Next MCP compiled `/[section]` with no issues and reported no runtime errors. Authenticated section content and its streamed fallback resolving to the real page remain unverified until a signed-in browser session is available.


## 15. Navigation and account menu UX (2026-12-14)

- Removed the non-page `Workspace` label from the top breadcrumb on overview and section pages; each header now names only the current page. The sidebar's `Workspace` group remains a navigation category.
- Added a top-bar account menu on the overview and section pages with the signed-in user's name and business role, plus a visible sign-out action. Demo mode is labeled and does not offer a misleading sign-out action.
- The account menu uses the existing shadcn DropdownMenu primitive. Added Magic UI's GlareHover component as a restrained pointer-triggered highlight on the avatar, with reduced-motion handling.
- Files updated: `components/dashboard/dashboard.tsx`, `components/dashboard/section-view.tsx`, `components/auth/account-menu.tsx`, `components/ui/glare-hover.tsx`, and `app/globals.css`. No schema or environment changes.
- Verification: `bun run typecheck` and `git diff --check` passed; Next MCP reported no compilation issues or runtime errors. Chrome opened `/calls` but redirected to `/login` because its browser session is unauthenticated, so the signed-in menu, keyboard interaction, and sign-out action still need verification in an authenticated session. No additional package dependencies were added.


## 16. Account dropdown runtime fix (2026-12-14)

- Wrapped `DropdownMenuLabel` in `DropdownMenuGroup` in `components/auth/account-menu.tsx`. The local shadcn dropdown wrapper maps labels to Base UI `Menu.GroupLabel`, which requires a `Menu.Group` context.
- No behavior or database changes. `bun run typecheck` passed, and Next MCP reports no current compilation issues or runtime errors. The authenticated account menu itself could not be opened in the browser automation session because it is signed out.


## 17. Sarvam agent linking UI (2026-12-14)

- Added a “Connect agent” workflow to the AI receptionist page. Business owners and admins can save the agent name, Sarvam agent ID, optional deployment ID, and supported languages for the active business. The server action checks authentication and role before writing through Supabase RLS.
- Existing agent IDs can be submitted again later with a deployment ID to update the business mapping. The page distinguishes an agent linked in Callwell from a live verified call sync; the latter still requires a matching Sarvam webhook event.
- Updated the agent table to show deployment ID and removed the fabricated demo agent row. Existing `agents` schema already supports nullable `provider_deployment_id`; no migration or new environment variables are needed.
- Files changed: `components/agents/agent-connection.tsx`, `components/dashboard/section-view.tsx`, `app/actions.ts`, `lib/dashboard/sections.ts`, `app/globals.css`, and this document.
- Verification: `bun run typecheck` and `git diff --check` pass. Next.js dev diagnostics report no compilation or runtime errors. Browser navigation to `/agents` redirected to `/login`, so the authenticated form state could not be inspected in the current browser session. Live Sarvam event delivery remains unverified until a real event arrives.

## 18. Workspace redesign and rollout (2026-12-15)

- Reusable brand, waveform, account pages, workspace navigation, responsive styles and business profile form live under `components` and `app`. The dashboard opens a follow-up dialog, uses IST day boundaries and surfaces query failures. The customer form normalizes Indian phone numbers. Analytics shows status counts and shares for the filtered set. Sections support sets of 100 records, with search, board and CSV limited to the selected set. Overview charts sample the latest 1,000 calls at most.
- `app/api/webhooks/sarvam`, `lib/sarvam` and `lib/dashboard/sections.ts` now require a valid signature and server storage for ingestion. Routing requires one active mapping by agent ID and matches any configured deployment ID on incoming calls. Metadata and default workspace routing are ignored. No new migration or environment names. Remove obsolete SARVAM_DEFAULT_BUSINESS_ID. The agent page shows recent matching signed processing evidence to owners/admins from up to 100 events.
- Local SUPABASE_SERVICE_ROLE_KEY was a placeholder. Supply the actual server-only value through the deployment's environment manager. Verify the initial migration and workspace permissions. Configure a stored [Sarvam webhook](https://docs.sarvam.ai/voice-agents/api/deployments/webhooks/webhook-payload) targeting the public HTTPS deployment at `/api/webhooks/sarvam`. Attach its webhook_id to the deployment and store the matching SARVAM_WEBHOOK_SECRET. After redeploy, GET should report configured. Complete one controlled call, refresh AI receptionist, check the customer, call and applicable lead/task, then retry the same event and confirm counts stay unchanged.
- Verified locally with TypeScript, production build in an isolated copy, lint (four existing warnings in the Modernize hook), and six Bun tests including mocked database routing, duplicate handling and n8n delivery. Browser checks covered account pages, the demo overview, follow-up dialog and mobile navigation destinations. No live Supabase, provider call, n8n execution or Vercel deployment was verified.
- Before launch, validate authenticated CRUD and tenant isolation, prove agent ownership before accepting links from untrusted workspaces, review recording and transcript access and test concurrent delivery. Ingestion still uses multiple writes. A partial failure can require manual reconciliation before retry. Use a transactional database function and durable delivery queue before relying on automatic recovery. Assignment, team management, full analytics and notification preferences remain open.

### When to add n8n

Core call storage, customer linking, lead and task creation work independently of n8n. Leave both n8n settings empty until an external action is wanted. No n8n workflow has been provisioned.

| Trigger | When to enable | Workflow action |
| --- | --- | --- |
| call.completed | After validating signed calls, if external reporting or missed-call alerts are needed | Route by data.status. The event means processing finished, including unanswered attempts. |
| lead.created | When sales needs a handoff outside Callwell | Notify the responsible team or upsert a CRM record by business_id and lead_id. |
| follow_up.created | When staff need immediate assignment notifications | Use business_id and follow_up_task_id to find the task. Manual and automatic creation both emit events. |
| Scheduled reminder | Before promising due-time or overdue alerts | Run every 10–15 minutes and read currently open tasks through a scoped integration. Skip cancelled, completed or rescheduled items and deduplicate each due-time alert. |
| Scheduled digest | Only if managers want a recurring report | Aggregate the prior business day per workspace at the agreed local time. |

Use one authenticated HTTPS POST receiver with header auth named X-Webhook-Secret matching N8N_WEBHOOK_SECRET. Set N8N_WEBHOOK_URL to the production receiver URL. Switch on body.event. Each request carries event, timestamp and data with business_id and relevant record IDs. Call events include status. Phone numbers, transcripts and recordings are omitted. Route recipients from a trusted business mapping and deduplicate by workspace, event and record ID. Related events may arrive in any order. Return a 2xx within five seconds after accepting the event. Failed dispatches are logged without automatic replay. Scheduled workflows need their own scoped read access and are not triggered by the app.

## 19. Deployment and Test Agent checks

- Production URL supplied by the owner is https://callwell-dev.vercel.app. Before this release the public webhook GET returned HTTP 200 with the old live_verified label, which checked secret presence alone. New code reports configured or configuration_required. Check the deployed URL after publishing.
- A read-only Supabase check with the updated local key found one active agent, zero calls linked to it and zero signed, processed events for its business. Vercel environment values are separate. Set NEXT_PUBLIC_APP_URL to the public origin in Production, verify the two public Supabase variables, SUPABASE_SERVICE_ROLE_KEY and SARVAM_WEBHOOK_SECRET there, then deploy. Keep localhost in local development.
- Previous calls were made through Sarvam Test Agent. Use Monitor → Agent Analytics → Call Logs and filter for test calls. Section 20 covers the subsequent test-call importer. Sarvam's interactions API requires organization, workspace and agent IDs plus a workspace API key. Keep debug calls separate from customer reporting and automation.

## 20. Sarvam Test Agent history

- Added owner/admin connection testing and manual test-call sync under AI receptionist. Server settings are SARVAM_ORG_ID, SARVAM_WORKSPACE_ID and SARVAM_API_KEY. Changing Vercel settings requires a new deployment. The signing secret is separate.
- The allowlist in lib/sarvam/history.ts uses a SHA-256 fingerprint of the JSON array containing organization ID, workspace ID, business ID, internal agent row ID and provider agent ID. Review ownership before approving another mapping. Key rotation alone preserves the mapping.
- The server action in app/history-actions.ts reads the last 30 days, up to 500 interactions, and saves only explicit debug calls under provider sarvam_test using existing database uniqueness. No migration required. All business members can view imported tests in Calls, including available transcripts and Sarvam recording links. No customers, leads, follow-ups, n8n notifications or signed delivery confirmations are generated. Overview and analytics exclude these tests.
- After key rotation, the local analytics request returned HTTP 200. A read-only run of the history mapper found six test interactions with six transcripts, six recording URLs and five summaries. Recording playback and signed webhook delivery remain unverified. Nine local tests passed including mocked pagination, mapping and credential rejection. Authenticated UI sync still requires verification.
- Imported the six approved test interactions into the linked workspace using the server mapper and duplicate-safe insert. A retry inserted zero rows. All six saved rows matched the approved business and agent. An anonymous Supabase count returned zero visible test calls. A second authenticated workspace session was unavailable. See /calls?source=test.

## 21. Local website-only phases (2026-12-16)

These changes are local. No push, migration, live call, calendar action or notification delivery was performed. See [phase acceptance tests](PHASE-TESTS.md). The hosted Supabase project remains shared by local and deployed clients unless configured separately.

1. CRM — app/actions.ts, team-actions.ts, section queries and dashboard forms now support editing contacts and tags, linked leads, task scheduling, rescheduling, staff assignment, queue filters and owner-managed pre-signup invitations and roles. The customer selector lists the latest 200 plus linked contacts. Start from a profile for older records. The existing signup trigger accepts invitations. Verify email confirmation, role policies and real two-tenant isolation before launch. Existing accounts, removal and a full audit timeline still need work.
2. Voice — lib/sarvam/decisions.ts and mapper/ingest use explicit lead intent, commercial categories, requested callback times with timezone offsets, priority and human assistance flags. Default deadlines remain four hours for missed calls and appointments, otherwise 24 hours. Lead lists read outstanding task dates. No provider configuration changes. Multi-write recovery remains pending.
3. Website reminders — My work, dashboard queues, IST dates and minute refresh while visible. Staff share records within their workspace. No external message delivery. The n8n dispatcher now requires N8N_ENABLED=true in addition to URL and secret. Leave it unset for website-only operation. Earlier external automation plans are deferred.
4. Operations — optional read-only /operator overview guarded by the server-only CALLWELL_OPERATOR_USER_IDS allowlist and authenticated user ID. Disabled by default. Billing, provisioning and subscription actions deferred.
5. Reports — daily summary in Analytics, appointment and high priority queues. Staff confirm requests. External booking, WhatsApp and outbound voice automation deferred.

Verification included an isolated local build, typecheck, 17 Bun tests, git diff checks and lint with four pre-existing Modernize warnings. Browser checks used signed-out local routing and an isolated mock Supabase client with fictional staff for mobile views, assignment defaults and inbox navigation. Hosted role changes, authenticated persistence, clock rollover and real delivery remain unverified.

## 22. Local staff signup link
- In Settings, workspace owners see a read-only signup URL and Copy signup link button below Add invitation. If clipboard access fails, the field selects the URL for manual copying. The invitation is matched by email on new account signup.
- Local NEXT_PUBLIC_SIGNUP_URL points at the public Callwell /signup page for use on other devices. Without an override, the browser origin is used. The signup site and inviting site must use the same Supabase project. No deployment, database changes or invitation emails.

## 23. CRM verification and Phase 2 analysis (2026-12-20)

- Owner reports all Phase 1 CRM and staff tests passed. Phase 2 code is present in b67b46b. Owner reports applying supabase/migrations/202612200001_call_analysis.sql and enabling the linked workspace. The service-only analysis_settings and call_analysis tables hold consent settings and per-call jobs.
- Sarvam mapping supports string true/false flags, dental outcomes and preferred reschedule slots. The agent's call_summary, call_outcome and preferred_reschedule_slot are supplemented by follow_up_required, human_assistance_required, is_lead and lead_priority. Explicit false flags suppress fallback tasks. Imported sarvam_test calls stay outside automatic analysis.
- lib/n8n/analysis.ts and dispatcher.ts send eligible transcripts with basic masking and per-attempt request IDs. HTTP loopback is development-only. The callback at app/api/n8n/call-analysis/route.ts checks the separate secret, schema, workspace, call and request ID. Completed results resist replays. Owners control opt-in and retry failed or timed-out jobs. Components in components/dashboard/analysis.tsx display status, scores, sentiment, requirements and suggested actions. Keep business notifications website-only.
- Phase 2 verification included 20 automated tests, typecheck, lint and isolated build. A temporary fictional call completed through local Callwell, published Docker n8n, Groq and Supabase. The test row was removed. This bypassed Sarvam and the public tunnel. The deployed callback later returned 401 to an unauthenticated POST. A signed live Sarvam delivery and authenticated deployed dashboard flow remain unverified.

## 24. Cloudflare named tunnel transition (2026-12-20)

- Follow [CLOUDFLARE.md](CLOUDFLARE.md) for setup, credential mapping, route checks, restart and rollback. Namecheap registration for borraflow.me expires 24 March 2027 per the owner's screenshot. Renew before expiry if retaining the endpoint. Cloudflare imported seven records. Verify website and mail independently if needed. Cloudflare DNS returned davina.ns.cloudflare.com and tadeo.ns.cloudflare.com while Google still cached the previous nameservers during this check.
- scripts/callwell-demo.mjs runs the temporary protected gateway on 8787. The Quick Tunnel was still running at handoff. scripts/callwell-tunnel.sh provisions callwell-named-gateway on 8788 and callwell-named-tunnel via a private token file. Both and n8n are running with Docker unless-stopped. The named gateway returned 401 for a missing secret. The owner added the published application route to callwell-local.
- Verified https://automation.borraflow.me → http://127.0.0.1:8788. Root, editor API, unrelated webhook and GET on the correct path returned 404. POST returned 401 without credentials and 204 with the gateway key and empty JSON. No workflow triggered.
- Cutover configuration reported complete by owner. Set Vercel N8N_WEBHOOK_URL to https://automation.borraflow.me/webhook/callwell/post-call and confirm the external secret. Redeploy and publish n8n with the Vercel callback. Test the deployed path before retiring the temporary tunnel. See the cutover test below. Move off laptop hosting before depending on this for paying customers.

## 25. Permanent tunnel cutover test (2026-12-20)

A fictional signed POST to the deployed Sarvam webhook returned 200. Analysis went from pending to complete in Supabase. The Friday appointment confirmation produced score 0 and no callback. Named tunnel metrics showed one additional 204 over the initial gateway probe, with no additional 204 on the temporary connector. Removed the unique test call (analysis cascades), contact and webhook event. This test did not originate from Sarvam. Verify the next genuine signed delivery and the authenticated dashboard separately.

## 26. Phase 0 navigation and rehearsal · 22 December 2026

- Local change only. Workspace routes moved under app/(workspace) without changing URLs. Shared shell, skeletons, pending link feedback, lazy activity chart and separately streamed inbox. Protected reads use render-scoped verified user/membership lookups. Proxy refreshes cookies on these routes. API and write authorization stay independent.
- Seven inbox counts, six daily counters and three overview counts now each use one RLS-scoped embedded-count query. Independent section reads run concurrently. No migrations or persistent private-data cache. Existing membership and business/status indexes cover common filters. Profile authenticated query plans before adding indexes. Public login edge timing cannot establish the Vercel function or database region.
- Synthetic browser checks with 100 ms fixture latency per request across eight destinations measured 368–638 ms in a local production build and 539–808 ms in warm development. These measurements are not deployed performance. Cold development compilation can take several seconds. Recheck authenticated navigation, inbox totals and role changes on real staging before deployment.
- See CLIENT-REHEARSAL.md for the manual rehearsal. Operator provisioning and owner handoff are still pending. No workspace reset or provider changes.

## 27. Private pilot onboarding · 22 December 2026

- See CLIENT-REHEARSAL.md for the separate operator account, shared test project and rollout checklist. Operator access is server-only via CALLWELL_OPERATOR_USER_IDS. No UUID was assigned automatically.
- Local app/operator, lib/pilot and components/dashboard/pilot provide private drafts, manual settings, verified-email owner claim with one-time code, verification evidence and routing activation/pause. The operator never needs to join a client business. Legacy businesses remain listed separately. No provider setup or dialing is automated.
- New 202612220001_private_pilot.sql migration is required with this release. Restricts workspace provisioning, agent changes, roles and signed call writes. Verified staff signup remains separate. New managed mappings require a unique agent, phone and deployment. Workspace is checked manually because current webhook fields do not establish it. Debug imports use the server after role and existing binding checks.
- Migration tested in disposable PostgreSQL with synthetic Auth roles. Production browser preview used a mocked backend. Hosted Supabase, Vercel, existing workspaces, external Sarvam and n8n configurations unchanged. Rehearse against the existing shared Supabase test project with a separate operator login. Use only the Phase 1 migration if pilot_setups is absent. See CLIENT-REHEARSAL.md. Phase 2 reliable event recovery is still pending.

## 28. Email invitations and signup confirmation

See [RESEND.md](RESEND.md). Owner codes are emailed with instructions and can be copied separately. Team invitations email signup instructions for new accounts. Configure both Resend HTTP and Supabase SMTP. Deploy /auth/confirm before changing the signup template. Fresh browser and replay tested with simulated Auth. Live delivery and hosted Auth remain unverified.

## 29. Two-device signup

Keep the original form open for ten minutes. A signed status receipt checks confirmation. The signup browser then authenticates with its original form, independently of the email device. See RESEND.md and supabase/templates/confirm-signup.html. Two synthetic browser profiles passed. Hosted template and real email delivery require verification.

## 30. Phase 2 call intake

See [Phase 2 rehearsal](PHASE-2-REHEARSAL.md) for release order and recovery commands. Local migration 202612230001_call_intake.sql must accompany this release. Signed, scoped receipts support retries and late details. One transaction handles CRM writes. Staff see summaries and tasks. Owners and admins can also read transcripts and recordings. The local synthetic checks used PostgreSQL 16, mocked HTTP delivery and a mobile browser preview with fixture responses. Hosted Supabase, Vercel and live Sarvam delivery still need release verification.
