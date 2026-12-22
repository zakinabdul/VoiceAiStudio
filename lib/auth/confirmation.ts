import { createHmac, timingSafeEqual } from 'node:crypto';

const lifetime = 10 * 60 * 1000;

function signature(payload: string, key: string) {
  return createHmac('sha256', key)
    .update('callwell/signup-status/v1/' + payload)
    .digest('base64url');
}

// This receipt grants only a short-lived confirmation status check, never a session.
export function signupReceipt(id: string, key: string, now = Date.now()) {
  const payload = id + '.' + (now + lifetime);
  return payload + '.' + signature(payload, key);
}

export function receiptUser(receipt: string, key: string, now = Date.now()) {
  if (!key || typeof receipt !== 'string' || receipt.length > 110) return null;
  const parts = receipt.split('.');
  const [id, expires, mac] = parts;
  if (parts.length !== 3 || !/^[a-f0-9-]{36}$/i.test(id) || !(Number(expires) > now))
    return null;
  const expected = Buffer.from(signature(id + '.' + expires, key));
  const actual = Buffer.from(mac);
  return actual.length === expected.length && timingSafeEqual(actual, expected) ? id : null;
}
