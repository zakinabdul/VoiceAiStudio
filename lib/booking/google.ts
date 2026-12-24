import { sign } from 'node:crypto';
import { z } from 'zod';

const tokenEndpoint = 'https://oauth2.googleapis.com/token';
const freeBusyEndpoint = 'https://www.googleapis.com/calendar/v3/freeBusy';
const instant = z.iso.datetime({ offset: true });
const responseSchema = z.object({
  timeMin: instant,
  timeMax: instant,
  calendars: z.record(
    z.string(),
    z.object({
      errors: z.array(z.unknown()).optional(),
      busy: z.array(z.object({ start: instant, end: instant })),
    }),
  ),
});
const encode = (v: object) =>
  Buffer.from(JSON.stringify(v)).toString('base64url');

async function accessToken(credentials: string, signal: AbortSignal) {
  const { client_email, private_key } = z
    .object({
      client_email: z.email().endsWith('.iam.gserviceaccount.com'),
      private_key: z.string().min(1),
    })
    .parse(JSON.parse(credentials));
  const now = Math.floor(Date.now() / 1000);
  const body =
    encode({ alg: 'RS256', typ: 'JWT' }) +
    '.' +
    encode({
      iss: client_email,
      aud: tokenEndpoint,
      iat: now,
      exp: now + 600,
      scope: 'https://www.googleapis.com/auth/calendar.events.freebusy',
    });
  const assertion =
    body +
    '.' +
    sign('RSA-SHA256', Buffer.from(body), private_key).toString('base64url');
  const res = await fetch(tokenEndpoint, {
    method: 'POST',
    signal,
    cache: 'no-store',
    redirect: 'error',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!res.ok) throw Error('Calendar authorization failed');
  return z
    .string()
    .min(1)
    .parse((await res.json()).access_token);
}

export async function checkGoogleWindow(
  id: string,
  start: Date,
  end: Date,
  credentials: string,
) {
  const signal = AbortSignal.timeout(7000);
  const token = await accessToken(credentials, signal);
  const res = await fetch(freeBusyEndpoint, {
    method: 'POST',
    signal,
    redirect: 'error',
    cache: 'no-store',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      timeMin: start.toISOString(),
      timeMax: end.toISOString(),
      items: [{ id }],
    }),
  });
  if (!res.ok) throw Error('Calendar unavailable');
  return readAvailability(await res.json(), id, start, end);
}

export function readAvailability(
  value: unknown,
  id: string,
  start: Date,
  end: Date,
) {
  const result = responseSchema.parse(value);
  const calendar = result.calendars[id];
  if (
    !calendar ||
    calendar.errors?.length ||
    !(start < end) ||
    Date.parse(result.timeMin) > start.getTime() ||
    Date.parse(result.timeMax) < end.getTime()
  )
    throw Error('Incomplete calendar response');
  for (const block of calendar.busy) {
    const from = Date.parse(block.start),
      to = Date.parse(block.end);
    if (!(from < to)) throw Error('Invalid busy interval');
    if (from < end.getTime() && to > start.getTime()) return 'busy';
  }
  return 'free';
}
