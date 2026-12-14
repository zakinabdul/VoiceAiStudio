# Callwell — Business Communication Dashboard

Living project handoff for the current workspace. Update this file whenever implementation, configuration, or project priorities change. Keep completed work, known limitations, and planned work clearly separated; do not describe an integration as live until it has been verified end to end.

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
- The dashboard's current timestamp is produced in a `use cache` function for deterministic prerendering. Request-time reads needed by Supabase auth occur behind the existing Suspense boundaries.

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

- Read-only agent/provider display is present. There is no visual agent builder. Agent provisioning and advanced configuration remain administrator-managed.

### Analytics (`/analytics`)

- Section and CSV export surfaces exist, but the full analytics specification (aggregated call/customer/lead charts, conversion and completion calculations, and date-filter correctness) is not complete or verified. Do not present unsupported/fabricated rates as facts.

### Settings (`/settings`)

- Basic business/integration presentation exists. Business profile editing, team invitations/role management/removal, and notification preference editing remain future work.

## 8. Sarvam integration status

- Endpoint: `POST /api/webhooks/sarvam`; `GET` reports endpoint status/mode.
- HMAC verification expects `Sarvam-Signature` and `Sarvam-Timestamp` when `SARVAM_WEBHOOK_SECRET` is set. The configured secret must be server-only.
- Provider schemas and a mapping layer normalize the supported inbound/outbound event shapes; ingestion handles event storage, duplicate handling, customer association, and available lead/follow-up creation.
- When the signing secret is absent, the endpoint reports/uses test mode. That is not evidence of a live, verified Sarvam connection.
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
- `SARVAM_DEFAULT_BUSINESS_ID` — optional provider-to-business mapping fallback
- `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET` — optional server-side automation

Set Supabase Auth site/redirect URLs for localhost during local development and the exact Vercel domain after deploy. Never put actual credentials in `followup.md`, source control, browser code, or screenshots.

## 10. Recommended end-to-end work order

1. **Local access:** use the local app with the intended Supabase project in `.env.local`; sign up/sign in through the app. Confirm Auth callback redirects.
2. **Database foundation:** review the initial migration. If using a Supabase project with only its production branch, understand that this is its live database; apply the migration once only when ready. Do not run the sample seed there.
3. **First owner setup:** sign in, create a business via `/onboarding`, confirm an owner membership and business record exist, then inspect the business dashboard.
4. **Business iteration:** verify empty states, then manually add a customer, lead, and follow-up; update statuses; inspect details; confirm workspace scoping and that counts reflect stored rows.
5. **Core data quality:** validate duplicate phone handling, call/customer linkage, real date filters, CSV exports, RLS isolation, and error/loading states.
6. **Webhook test mode:** exercise the webhook with documented sample events locally or through an approved public tunnel; verify raw event, normalized call, customer, lead, and follow-up behavior. Keep test mode visibly identified.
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

For the Next.js blocking-current-time Insight, `/` and `/onboarding` now await `io()` inside their existing Suspense-wrapped content before request-time Supabase auth/data work. Dashboard display/date calculations use a timestamp from a cached producer so server/client rendering is deterministic. The Next dev MCP reported no runtime errors after browser reload; the browser was unauthenticated and therefore redirected to `/login`, so authenticated content and fallback resolution remain to be checked after signing in.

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
