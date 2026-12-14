import crypto from 'node:crypto';

export interface SignatureVerificationResult {
  verified: boolean;
  reason: string;
  mode: 'live_verified' | 'test_mode' | 'rejected';
}

const MAX_TIMESTAMP_DRIFT_SECONDS = 300; // 5 minutes per sarvam://playbooks/webhooks

export function computeSarvamSignature(
  signingSecret: string,
  timestampHeader: string,
  rawBody: string | Buffer
): string {
  const payloadPrefix = Buffer.from(`${timestampHeader}.`, 'utf8');
  const bodyBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8');
  const signedPayload = Buffer.concat([payloadPrefix, bodyBuffer]);
  const digest = crypto
    .createHmac('sha256', signingSecret)
    .update(signedPayload)
    .digest('hex');
  return `sha256=${digest}`;
}

export function verifySarvamWebhookSignature(params: {
  rawBody: string | Buffer;
  signatureHeader: string | null;
  timestampHeader: string | null;
  signingSecret?: string | null;
  nowSeconds?: number;
  allowTestMode?: boolean;
}): SignatureVerificationResult {
  const secret = params.signingSecret?.trim();
  const hasLiveSecret = Boolean(
    secret && !secret.includes('your_sarvam_webhook_signing_secret')
  );

  if (!hasLiveSecret) {
    if (params.allowTestMode) {
      return {
        verified: false,
        mode: 'test_mode',
        reason: 'SARVAM_WEBHOOK_SECRET is not configured; accepted in explicit test mode.',
      };
    }
    return {
      verified: false,
      mode: 'rejected',
      reason: 'SARVAM_WEBHOOK_SECRET is not configured on the server.',
    };
  }

  if (!params.signatureHeader || !params.timestampHeader) {
    return {
      verified: false,
      mode: 'rejected',
      reason: 'Missing Sarvam-Signature or Sarvam-Timestamp header.',
    };
  }

  const requestTimestamp = Number(params.timestampHeader);
  if (!Number.isFinite(requestTimestamp)) {
    return {
      verified: false,
      mode: 'rejected',
      reason: 'Invalid Sarvam-Timestamp header.',
    };
  }

  const now = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - requestTimestamp) > MAX_TIMESTAMP_DRIFT_SECONDS) {
    return {
      verified: false,
      mode: 'rejected',
      reason: 'Webhook timestamp outside 5-minute replay window.',
    };
  }

  const expectedSignature = computeSarvamSignature(
    secret!,
    params.timestampHeader,
    params.rawBody
  );

  const expectedBuf = Buffer.from(expectedSignature, 'utf8');
  const actualBuf = Buffer.from(params.signatureHeader.trim(), 'utf8');

  if (expectedBuf.length !== actualBuf.length) {
    return {
      verified: false,
      mode: 'rejected',
      reason: 'Webhook signature mismatch.',
    };
  }

  const matches = crypto.timingSafeEqual(expectedBuf, actualBuf);
  return matches
    ? {
        verified: true,
        mode: 'live_verified',
        reason: 'Signature verified using HMAC-SHA256.',
      }
    : {
        verified: false,
        mode: 'rejected',
        reason: 'Webhook signature mismatch.',
      };
}
