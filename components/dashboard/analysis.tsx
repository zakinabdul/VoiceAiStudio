'use client';
import { useActionState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { changeAnalysis } from '@/app/analysis-actions';
import type { SectionData } from '@/lib/dashboard/sections';
import type { CallDetail } from '@/lib/dashboard/call-detail';

function Control({
  business,
  action,
  id,
}: {
  business: string;
  action: 'enable' | 'disable' | 'retry';
  id?: string;
}) {
  const [feedback, submit, busy] = useActionState(changeAnalysis, '');
  return (
    <form action={submit}>
      <input type="hidden" name="business" value={business} />
      <input type="hidden" name="action" value={action} />
      {id && <input type="hidden" name="id" value={id} />}
      <button className="primary-button" disabled={busy}>
        {busy
          ? 'Working…'
          : action === 'retry'
            ? 'Retry analysis'
            : action === 'enable'
              ? 'Enable analysis'
              : 'Disable analysis'}
      </button>
      <small role="status">{feedback}</small>
    </form>
  );
}
export function AutomationSettings({
  business,
  config,
  checkedAt,
}: NonNullable<SectionData['automation']>) {
  const router = useRouter();
  const latest = config?.latest;
  const timedOut = latest?.state === 'pending' && Date.parse(latest.requested_at) + 300_000 < Date.parse(checkedAt);
  useEffect(() => {
    if (latest?.state !== 'pending' || timedOut) return;
    const timer = window.setTimeout(() => router.refresh(),
      Math.max(0, Date.parse(latest.requested_at) + 300_001 - Date.now()));
    return () => window.clearTimeout(timer);
  }, [latest?.state, latest?.requested_at, timedOut, router]);
  return (
    <section className="panel detail-panel cw-analysis">
      <div className="panel-heading">
        <h2>Post-call intelligence</h2>
        <strong>
          {config?.enabled ? (config.ready ? 'Enabled' : 'Paused') : 'Off'}
        </strong>
      </div>
      <p>
        Send new completed calls with transcripts to n8n and Groq for suggested
        next steps. Transcripts and summaries may include personal or health
        information. Enable only with permission to share this data. Imported
        tests are excluded.
      </p>
      {!config ? (
        <p>Check server storage and apply the call analysis migration.</p>
      ) : !config.ready ? (
        <p>
          Configure the n8n URL and both secrets, then enable n8n on the server.
        </p>
      ) : null}
      {config && <div aria-live="polite">
        <strong>Latest workflow run</strong>
        <p>{!config.historyAvailable ? 'Workflow history unavailable.'
          : !latest ? 'Awaiting the first eligible call with a transcript.'
          : latest.state === 'complete' ? 'Analysis received from n8n.'
          : latest.state === 'failed' ? 'Delivery failed. Check the tunnel and published workflow, then retry from the call.'
          : timedOut ? 'No result after five minutes. Check the n8n execution and callback, then retry from the call.'
          : 'Awaiting the n8n callback.'}</p>
        {latest && <Link href={'/calls/' + latest.call_id}>
          Open call · Requested {new Date(latest.requested_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
        </Link>}
      </div>}
      {config && (config.enabled || config.ready) && (
        <Control
          business={business}
          action={config.enabled ? 'disable' : 'enable'}
        />
      )}
    </section>
  );
}
export function AnalysisPanel({
  job,
  business,
  id,
  owner,
}: {
  job: NonNullable<CallDetail['job']>;
  business: string;
  id: string;
  owner: boolean;
}) {
  const router = useRouter();
  useEffect(() => {
    if (job.state !== 'pending') return;
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 15000);
    return () => clearInterval(timer);
  }, [job.state, router]);
  const a = job.result;
  return (
    <section className="panel detail-panel cw-analysis">
      <div className="panel-heading">
        <h2>Call intelligence</h2>
        <strong>
          {a
            ? 'AI review'
            : job.state === 'pending'
              ? 'Processing'
              : job.state === 'timeout'
                ? 'Timed out'
                : 'Delivery failed'}
        </strong>
      </div>
      {a ? (
        <>
          <p>{a.summary}</p>
          <div className="detail-tags">
            {[
              a.intent,
              a.sentiment,
              a.resolution,
              a.priority + ' priority',
              a.buying_interest + ' interest',
              'Lead score ' + a.lead_score + '/100',
              a.complaint_detected && 'Complaint',
              a.follow_up_required && 'Follow-up suggested',
              a.human_assistance_required && 'Staff assistance',
            ].map((x) => x && <span key={x}>{x.replaceAll('_', ' ')}</span>)}
          </div>
          {a.customer_requirements.length > 0 && (
            <p>
              <b>Requirements</b> · {a.customer_requirements.join(' · ')}
            </p>
          )}
          {a.products_requested.length > 0 && (
            <p>
              <b>Requested services</b> · {a.products_requested.join(' · ')}
            </p>
          )}
          <aside>
            <b>Suggested next step</b>
            <p>{a.recommended_action}</p>
          </aside>
          <small>
            Verify AI suggestions before acting. This review does not change
            bookings or tasks.
          </small>
        </>
      ) : job.state === 'pending' ? (
        <p>Waiting for n8n. This view refreshes automatically.</p>
      ) : owner ? (
        <Control action="retry" business={business} id={id} />
      ) : (
        <p>Ask the workspace owner to retry.</p>
      )}
    </section>
  );
}
