import ActivitySync from '@/components/dashboard/activity-sync';
import { io } from 'next/cache';
import { AnalysisPanel } from '@/components/dashboard/analysis';
import Link from 'next/link';
import { ReminderRehearsal, ReminderReview } from '@/components/dashboard/reminder-rehearsal';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Clock3,
  Languages,
  Phone,
  UserRound,
} from 'lucide-react';
import { getCallDetail } from '@/lib/dashboard/call-detail';

export default function CallDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={<div className="route-loading">Loading call details…</div>}
    >
      <CallDetails params={params} />
    </Suspense>
  );
}

async function CallDetails({ params }: { params: Promise<{ id: string }> }) {
  await io();
  const { id } = await params;
  const call = await getCallDetail(id);
  if (!call) notFound();
  const date = call.startedAt
    ? new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'full',
        timeStyle: 'short',
      }).format(new Date(call.startedAt))
    : 'Time not provided';
  const duration = call.duration
    ? `${Math.floor(call.duration / 60)}m ${String(call.duration % 60).padStart(2, '0')}s`
    : '—';
  return (
    <main className="detail-page">
      <ActivitySync business={call.business} revision={call.revision} />
      <header className="detail-header">
        <Link className="back-link" href="/calls">
          <ArrowLeft size={15} />
          Call history
        </Link>
        <span>
          {call.simulation
            ? 'Simulation'
            : call.test
              ? 'Sarvam Test Agent'
              : 'Call record'}
        </span>
      </header>
      <div className="detail-content">
        {call.simulation && (
          <p className="demo-notice">
            Fictional call recorded for rehearsal.
          </p>
        )}
        {call.simulation && call.direction === 'outgoing' && call.outcome === 'follow_up_required' && (
          call.followUpRequired ? <ReminderReview attempt={call.id} /> : <p>Test review completed.</p>
        )}
        {call.reminderBooking && <ReminderRehearsal booking={call.id} {...call.reminderBooking} />}
        {call.signedAt && (
          <p className="demo-notice">
            Signed Sarvam delivery processed · {new Date(call.signedAt).toLocaleString('en-IN', {
              timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short',
            })} IST
          </p>
        )}
        <div className="detail-title">
          <div>
            <p className="greeting">
              {call.direction === 'incoming'
                ? 'Incoming call'
                : 'Outgoing call'}{' '}
              · {date}
            </p>
            <h1>{call.customerName}</h1>
            <p className="page-subtitle">{call.customerPhone}</p>
          </div>
          <span
            className={`record-badge ${['completed', 'answered'].includes(call.status) ? 'completed' : 'pending'}`}
          >
            {call.status.replaceAll('_', ' ')}
          </span>
        </div>
        {!call.test && (
          <nav className="work-tabs">
            {call.customerId && (
              <Link href={'/customers/' + call.customerId}>
                Customer profile
              </Link>
            )}
            {!call.lead && (
              <Link
                href={
                  '/leads?create=1&call=' +
                  call.id +
                  '&customer=' +
                  (call.customerId || '')
                }
              >
                Create lead
              </Link>
            )}
            {!call.tasks.length && (
              <Link
                href={
                  '/follow-ups?create=1&call=' +
                  call.id +
                  '&customer=' +
                  (call.customerId || '') +
                  '&lead=' +
                  (call.lead?.id || '')
                }
              >
                Schedule follow-up
              </Link>
            )}
          </nav>
        )}
        <div className="detail-facts">
          <Fact
            icon={<CalendarDays size={16} />}
            label="Started"
            value={date}
          />
          <Fact icon={<Clock3 size={16} />} label="Duration" value={duration} />
          <Fact
            icon={<Languages size={16} />}
            label="Language"
            value={call.language}
          />
          <Fact
            icon={<Phone size={16} />}
            label="Direction"
            value={call.direction}
          />
        </div>
        <section className="panel detail-panel">
          <div className="panel-heading">
            <div>
              <h2>Call summary</h2>
              <p>Conversation notes from the voice agent</p>
            </div>
          </div>
          <p className="detail-summary">
            {call.summary || 'No summary was provided for this call.'}
          </p>
          <div className="detail-tags">
            <span>
              Intent · {call.intent?.replaceAll('_', ' ') || 'Unknown'}
            </span>
            {call.slot && <span>Requested slot · {call.slot}</span>}
            {call.category && <span>{call.category.replaceAll('_', ' ')}</span>}
            <span>
              Outcome · {call.outcome?.replaceAll('_', ' ') || 'Unknown'}
            </span>
            {call.followUpRequired &&
              !call.tasks.length &&
              call.outcome !== 'follow_up_required' && (
                <span>Follow-up required</span>
              )}
          </div>
        </section>
        {call.tasks.map((task) => (
          <section key={task.id} className="panel detail-panel">
            <h2>Follow-up · {task.status}</h2>
            <Link className="back-link" href={'/follow-ups?record=' + task.id}>
              {task.title}
            </Link>
          </section>
        ))}
        {call.job && (
          <AnalysisPanel
            job={call.job}
            business={call.business}
            owner={call.owner}
            id={id}
          />
        )}
        {call.recordingUrl && (
          <section className="panel detail-panel">
            <div className="panel-heading">
              <div>
                <h2>Call recording</h2>
                <p>Provider recording. Sarvam may require sign-in.</p>
              </div>
            </div>
            <a
              className="record-link"
              target="_blank"
              rel="noopener noreferrer"
              href={call.recordingUrl}
            >
              Open recording
            </a>
            <audio controls preload="none" src={call.recordingUrl}>
              Audio playback is not supported in this browser.
            </audio>
          </section>
        )}
        <section className="panel detail-panel">
          <div className="panel-heading">
            <div>
              <h2>Transcript</h2>
              <p>Conversation text supplied with this call</p>
            </div>
          </div>
          {!call.canReadTranscript ? (
            <p>Only the owner and admins can view the transcript.</p>
          ) : call.transcript?.length ? (
            <div className="transcript-list">
              {call.transcript.map((turn, index) => (
                <article className={`transcript-turn ${turn.role}`} key={index}>
                  <span>
                    {turn.role === 'user'
                      ? call.customerName
                      : 'AI receptionist'}
                  </span>
                  {turn.en_text && <p>{turn.en_text}</p>}
                  {turn.indic_text && <p lang="ml">{turn.indic_text}</p>}
                </article>
              ))}
            </div>
          ) : call.transcriptText ? (
            <p style={{ whiteSpace: 'pre-wrap' }}>{call.transcriptText}</p>
          ) : (
            <div className="detail-empty">
              <UserRound size={18} />
              <span>No transcript was provided for this call.</span>
            </div>
          )}
        </section>
        {call.lead && (
          <section className="panel detail-panel linked-record">
            <div>
              <span className="detail-kicker">Linked lead</span>
              <h2>{call.lead.category.replaceAll('_', ' ')}</h2>
              <p>{call.lead.summary}</p>
            </div>
            <Link
              href={`/leads?record=${call.lead.id}`}
              aria-label="Open leads"
            >
              <ArrowUpRight size={16} />
            </Link>
          </section>
        )}
      </div>
    </main>
  );
}

function Fact({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="detail-fact">
      <span>{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </div>
  );
}
