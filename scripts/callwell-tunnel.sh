#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077
cd "$(dirname "$0")/.."
dir="$HOME/.config/callwell-tunnel"
mkdir -p "$dir"
chmod 700 "$dir"
case "${1:-connect}" in
gateway)
  # Copy only the two webhook secrets, never the database or Sarvam credentials.
  node --input-type=module - "$dir" <<'JS'
import {parseEnv} from 'node:util'
import {readFileSync,writeFileSync} from 'node:fs'
for(const file of ['.env.local','.env.demo.local']){
 const key=parseEnv(readFileSync(file,'utf8')).N8N_WEBHOOK_SECRET
 if(!key||/[\r\n"]/.test(key))throw Error('Check N8N_WEBHOOK_SECRET in '+file)
 writeFileSync(process.argv[2]+'/'+file,'N8N_WEBHOOK_SECRET="'+key+'"\n',{mode:0o600})
}
JS
  sed 's/8787/8788/g' scripts/callwell-demo.mjs > "$dir/gateway.mjs"
  docker run -d --name callwell-named-gateway --restart unless-stopped --network host --user "$(id -u):$(id -g)" --read-only --cap-drop ALL --security-opt no-new-privileges -w /gateway \
    -v "$dir/gateway.mjs:/gateway/gateway.mjs:ro" -v "$dir/.env.local:/gateway/.env.local:ro" -v "$dir/.env.demo.local:/gateway/.env.demo.local:ro" node:24-alpine node gateway.mjs --local-only
  ;;
connect)
  docker inspect -f '{{.State.Running}}' callwell-named-gateway | grep -qx true
  if docker inspect callwell-named-tunnel >/dev/null 2>&1; then
    docker start callwell-named-tunnel
    exit
  fi
  read -rs -p 'Paste the copied Cloudflare Docker command or just the token (hidden), then press Enter: ' raw
  echo
  token="${raw##*--token }"
  unset raw
  if [[ ! "$token" =~ ^[A-Za-z0-9_+/=-]{60,}$ ]]; then echo 'Invalid token format. Copy the Docker command again.'; exit 1; fi
  printf '%s' "$token" > "$dir/token"
  unset token
  docker run -d --name callwell-named-tunnel --restart unless-stopped --network host --user "$(id -u):$(id -g)" --read-only --cap-drop ALL --security-opt no-new-privileges \
    -v "$dir/token:/run/token:ro" cloudflare/cloudflared:latest tunnel --no-autoupdate run --token-file /run/token
  ;;
*) exit 2;;
esac
