import { NextResponse, type NextRequest } from 'next/server';
import { ingestSarvamWebhook } from '@/lib/sarvam/ingest';
import { verifySarvamWebhookSignature } from '@/lib/sarvam/signature';

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  if (!rawBody) {
    return NextResponse.json(
      { ok: false, error: 'Empty request body.' },
      { status: 400 }
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Request body must be valid JSON.' },
      { status: 400 }
    );
  }

  const signatureHeader =
    request.headers.get('sarvam-signature') ?? request.headers.get('x-sarvam-signature');
  const timestampHeader =
    request.headers.get('sarvam-timestamp') ?? request.headers.get('x-sarvam-timestamp');

  const signingSecret = process.env.SARVAM_WEBHOOK_SECRET;
  const hasSecret = Boolean(
    signingSecret && !signingSecret.includes('your_sarvam_webhook_signing_secret')
  );

  // Only allow unsigned test mode when no live secret is configured yet
  const verification = verifySarvamWebhookSignature({
    rawBody,
    signatureHeader,
    timestampHeader,
    signingSecret,
    allowTestMode: !hasSecret,
  });

  if (verification.mode === 'rejected') {
    return NextResponse.json(
      { ok: false, error: verification.reason },
      { status: 401 }
    );
  }

  const safeHeaders: Record<string, string> = {
    'content-type': request.headers.get('content-type') ?? '',
    'sarvam-timestamp': timestampHeader ?? '',
    'has-sarvam-signature': signatureHeader ? 'true' : 'false',
    'user-agent': request.headers.get('user-agent') ?? '',
  };

  const result = await ingestSarvamWebhook({
    rawPayload: parsedBody,
    headersObj: safeHeaders,
    signatureVerified: verification.verified,
    mode: verification.mode,
  });

  return NextResponse.json(result, { status: result.statusCode });
}

export async function GET() {
  const signingSecret = process.env.SARVAM_WEBHOOK_SECRET;
  const hasSecret = Boolean(
    signingSecret && !signingSecret.includes('your_sarvam_webhook_signing_secret')
  );

  return NextResponse.json({
    endpoint: '/api/webhooks/sarvam',
    provider: 'sarvam',
    mode: hasSecret ? 'live_verified' : 'test_mode',
    signature_headers: ['Sarvam-Signature', 'Sarvam-Timestamp'],
    supported_payloads: ['InboundWebhookPayload', 'OutboundWebhookPayload'],
  });
}
