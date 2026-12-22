# Callwell pilot priorities

Read [Callwell-Pilot.md](Callwell-Pilot.md) first. It is the current product roadmap. See [PILOT-AUDIT.md](PILOT-AUDIT.md) for baseline gaps, tests and implementation order. Treat older handoff notes as historical context. Follow the user's latest instructions. Keep a requested audit or review separate from application changes.

- Serve the first 2–3 paying Kerala businesses with managed Malayalam and English reception. Zakin handles onboarding, Sarvam configuration, phone setup, supervised testing, activation and billing. Preserve working features, local edits and the existing Bun, Next.js, React, TypeScript, Tailwind, Supabase and Sarvam stack. Make small reversible changes. Keep clinic and solar workflows configurable.
- Use synthetic customers, signed simulated webhooks and fake calendar and dialer adapters in development. Never enable live calling, spend credits, place a paid or test call or contact patients without explicit approval for that action. Never count simulation or imported debug history as live verification. Keep credentials server-side and private. Do not send real customer data through optional integrations without authorization.
- First establish private operator provisioning, verified owner access, tenant-scoped Sarvam workspace, agent, deployment and phone mappings, approved business instructions, fallback and readiness checks. Verify provider terms and telephony requirements before activation.
- Next deliver reliable calls through the owner dashboard. Authenticate callbacks, reject unknown or ambiguous mappings, deduplicate and recover partial writes, merge later results and keep status, intent, summary and outcome distinct. Label unknowns honestly. Identify customers within the business and create one relevant callback. Enforce authorization in server code and Postgres. Restrict transcripts.
- During booking, check the real schedule, collect a choice, recheck availability and prevent conflicts. Confirm only after durable success. Never treat extracted text as booking proof. Offer alternatives or a staff callback on failure. Route medical questions to staff.
- Use one reminder scheduler. Verify permission, timing, identity and booking state. Deduplicate by business, appointment, scheduled version and reminder window. Record confirmation, no answer, wrong person, cancellation request and reschedule request separately. Protect details until identity is verified. Leave changes for staff review.
- Keep mobile calls, customers, appointments, follow-ups, usage and costs grounded in stored records. Use n8n for selected background tasks only. Defer self-service provisioning, automated billing, WhatsApp CRM and new voice engines. Use recorded fictitious demos and verified claims.
- Test direct requests and pages for tenant isolation, replay and late delivery, FAQ handling, final-slot races, calendar timeouts, cancelled and duplicate reminders, and a solar site visit without clinic fields. Include supervised Malayalam and English checks in the operator checklist subject to approval. Run bun test, bun run typecheck, bun run lint and bun run build. Report results, changed files, migrations, remaining risks and unverified live checks.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
