# Callwell Cloudflare Tunnel guide

## Why we use it

Callwell runs on Vercel. During demos, the published n8n workflow runs in Docker on the developer's Linux laptop. A named Cloudflare Tunnel gives Vercel a stable HTTPS address without opening an inbound router port. The laptop must be awake, online and running Docker. The hostname depends on retaining the domain, DNS route and tunnel. Move the workflow to always-on hosting before relying on it for paying customers.

**Status on 20 December 2026** — The named route is reachable over HTTPS. Both named containers and n8n are running. The root, editor API, unrelated POST and webhook GET returned 404. The webhook POST returned 401 without a secret and 204 with the gateway secret and an empty JSON object. This verified the gateway only. After cutover a signed fictional event posted to Vercel produced a completed analysis in Supabase. The permanent tunnel recorded an additional 204 while the temporary connector count stayed unchanged. Real Sarvam delivery and the dashboard display still need verification.

## Request flow

1. Sarvam delivers signed calls to `https://callwell-dev.vercel.app/api/webhooks/sarvam`. This endpoint stays on Vercel. Imported Sarvam test calls are excluded from automatic analysis.
2. Callwell saves the call and CRM records. For eligible completed calls with transcripts in opted-in workspaces it creates a pending analysis request and sends an HTTPS POST to the target below.
3. Cloudflare forwards through the connector to the local gateway on port 8788. The gateway checks the method, exact path, secret, JSON type and size (512 KiB). It forwards only completed call analysis events with a request ID and transcript. Other valid JSON events can return 204 without invoking n8n.
4. The gateway replaces the external credential with the local n8n credential and forwards to `http://127.0.0.1:5678/webhook/callwell/post-call`. The n8n editor and unrelated workflows have no route through this gateway.
5. n8n uses Groq for analysis, then posts the result directly to Vercel. Callwell validates the response, workspace, call and request ID before saving. Staff read results in Calls → call details. AI suggestions do not change bookings or send notifications.

## Named route configuration

Namecheap remains the registrar. Cloudflare manages DNS after activation. Keep existing website and mail records. The website A and www CNAME can stay DNS only. The tunnel hostname uses Cloudflare proxying.

1. Open Cloudflare → Networking → Tunnels. Select **callwell-local** by name. The list only shows route counts.
2. Open **Routes → Add route → Published application**. If the domain is unavailable, check the zone overview and wait for activation. Do not create a second tunnel.
3. Enter subdomain `automation`, domain `borraflow.me`, path blank, Service URL `http://127.0.0.1:8788`. Save. The gateway enforces the path. Never point this route at port 5678. The connector uses Linux host networking.
4. Verify DNS and HTTPS using the checks below. Confirm the new hostname works before changing Vercel or stopping the temporary tunnel.

[Cloudflare route instructions](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/)

## Deployment settings

Target Vercel production environment variables:

```dotenv
N8N_ENABLED=true
N8N_WEBHOOK_URL=https://automation.borraflow.me/webhook/callwell/post-call
```

| Credential | Where it belongs |
| --- | --- |
| Public gateway secret | Copy the value of N8N_WEBHOOK_SECRET from the ignored project file .env.demo.local into Vercel N8N_WEBHOOK_SECRET. Sent as X-Webhook-Secret. |
| Local workflow secret | The project's .env.local N8N_WEBHOOK_SECRET matches the n8n Webhook Header Auth value for X-Webhook-Secret. Keep this separate from the gateway secret. |
| Callback secret | Vercel N8N_CALLBACK_SECRET must match the n8n HTTP Request Header Auth value for X-Callwell-Secret. |
| Cloudflare connector token | Stored in ~/.config/callwell-tunnel/token and mounted read-only into the connector. Never use as a webhook secret. |

Redeploy Vercel after changing its environment. Keep the local development URL pointed at 127.0.0.1:5678 for direct local testing. Publish the workflow with an immediate webhook response and no pinned data. Set the final HTTP Request to POST `https://callwell-dev.vercel.app/api/n8n/call-analysis` with business_id, call_id, request_id and analysis. Preserve all three IDs from the incoming event. Enable Post-call intelligence in the intended workspace.

Never commit credentials, post them in chat or log workflow payloads. Transcripts may include sensitive information even after masking. Use fictional data for demos and verify permission before sending client data to external providers.

## Startup and recovery

Docker is enabled at boot. Run from the repository root. Existing containers restart after Docker starts unless manually stopped. No local Next.js server is needed for the deployed path.

```bash
docker ps --format 'table {{.Names}}\t{{.Status}}'
# Only if manually stopped
docker start n8n callwell-named-gateway callwell-named-tunnel
```

For a fresh machine, provision n8n and its credentials first. Install Docker and Node 22+ and restore .env.local and .env.demo.local securely. Run the following once with the container names free.

```bash
bash scripts/callwell-tunnel.sh gateway
bash scripts/callwell-tunnel.sh
```

The second command prompts privately for the Cloudflare Docker command or token. An existing connector is simply started. The gateway installer copies [the gateway source](scripts/callwell-demo.mjs) and the two webhook keys into ~/.config/callwell-tunnel with port 8788 substituted. Changes to the project files do not update the running copy. For gateway upgrades or key rotation, recreate only the named gateway from the updated files during planned downtime. For connector rotation use Cloudflare's token rotation and replace the connector using the new token. Keep the local config private.

The temporary Quick Tunnel uses port 8787 and a changing trycloudflare.com address. After a successful permanent test stop it with `docker stop callwell-demo-tunnel`. The temporary container is auto-removed. To roll back, run `node scripts/callwell-demo.mjs`, copy its newly printed URL to Vercel and redeploy.

## Acceptance checks

```bash
base=https://automation.borraflow.me
curl -i "$base/"
curl -i -X POST "$base/webhook/other"
curl -i -X POST "$base/webhook/callwell/post-call"
```

- Expect 404, 404 and 401 respectively. Never bypass TLS validation. A missing hostname can mean pending DNS or a missing route. Check connector health and local port 8788 if Cloudflare reports an origin error.
- Trigger a controlled eligible call with fictional content and a real pending job. Confirm one n8n execution, callback 200, completed analysis in the correct workspace and no duplicate results. An HTTP 204 from the gateway alone cannot verify this.
- Callback 401 indicates missing or incorrect authentication or server configuration. Check workspace enablement for 403, request matching for 409 and schema for 422. Owners can retry failed requests or pending jobs older than five minutes.
- Verify the named URL again after restarting Docker. Separately verify a signed Sarvam delivery. A healthy connector alone cannot prove either business flow.
