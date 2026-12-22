// Run from the project root with Node 22+. Only the local gateway reads .env.local.
import { createServer } from 'node:http';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { parseEnv } from 'node:util';

const secret = parseEnv(readFileSync('.env.local', 'utf8')).N8N_WEBHOOK_SECRET?.trim();
if (!secret) throw new Error('Missing local N8N_WEBHOOK_SECRET');
const file='.env.demo.local';
if (!existsSync(file)) writeFileSync(file,'N8N_WEBHOOK_SECRET='+randomBytes(32).toString('hex')+'\n',{mode:0o600,flag:'wx'});
const publicSecret=parseEnv(readFileSync(file,'utf8')).N8N_WEBHOOK_SECRET;
if(!publicSecret || publicSecret.length<32) throw new Error('Check .env.demo.local');
const path = '/webhook/callwell/post-call';
const hash = s => createHash('sha256').update(s).digest();
const expected = hash(publicSecret);
const gateway = createServer({ requestTimeout: 10000 }, async (req,res) => {
  const end = code => { res.writeHead(code, {'Cache-Control':'no-store'}); res.end(); };
  if (req.method !== 'POST' || req.url !== path) return end(404);
  if (!timingSafeEqual(expected,hash(req.headers['x-webhook-secret'] || ''))) return end(401);
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') return end(415);
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 524288) return end(413);
      chunks.push(chunk);
    }
    const event = JSON.parse(Buffer.concat(chunks).toString());
    if (event?.event !== 'call.completed' || event.data?.status !== 'completed' ||
        !event.data?.request_id || typeof event.data.transcript !== 'string' ||
        !event.data.transcript.trim()) return end(204);
    const response = await fetch('http://127.0.0.1:5678' + path, {
      method:'POST',redirect:'error',signal:AbortSignal.timeout(4000),
      headers:{'Content-Type':'application/json','X-Webhook-Secret':secret},
      body:JSON.stringify(event)
    });
    await response.body?.cancel();
    end(response.ok ? 204 : 502);
  } catch (err) { end(err instanceof SyntaxError ? 400 : 502); }
});
gateway.listen(8787,'127.0.0.1',()=>{
  console.log('Callwell gateway listening on 127.0.0.1:8787');
  if (process.argv.includes('--local-only')) return;
  const tunnel=spawn('docker',['run','--rm','--name','callwell-demo-tunnel','--network','host',
    'cloudflare/cloudflared:latest','tunnel','--no-autoupdate','--url','http://127.0.0.1:8787'],
    {stdio:['ignore','pipe','pipe']});
  let printed=false;
  function log(chunk){
    const url=String(chunk).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i)?.[0];
    if (url&&!printed) {printed=true;console.log('Vercel N8N_WEBHOOK_URL=' + url + path);}
    if (/ERR|error|failed|denied/i.test(String(chunk))) process.stderr.write(chunk);
  }
  tunnel.stdout.on('data',log);
  tunnel.stderr.on('data',log);
  tunnel.on('exit',code=>{gateway.close();process.exitCode=code??0});
  for (const sig of ['SIGINT','SIGTERM']) process.once(sig,()=>{gateway.close();tunnel.kill('SIGTERM')});
});
