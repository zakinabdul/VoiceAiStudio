import ActivitySync from '@/components/dashboard/activity-sync';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Clock3,
  MapPin,
  Phone,
  UserRound,
} from 'lucide-react';
import CustomerNotes from '@/components/customers/customer-notes';
import { getCustomerDetail } from '@/lib/dashboard/customer-detail';

export default function CustomerDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={<div className="route-loading">Loading customer details…</div>}
    >
      <CustomerDetails params={params} />
    </Suspense>
  );
}

async function CustomerDetails({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = await getCustomerDetail(id);
  if (!detail) notFound();
  const { customer } = detail;
  const date = (value: string | null) =>
    value
      ? new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(value))
      : '—';
  return (
    <main className="detail-page">
      <ActivitySync business={detail.business} revision={detail.revision} />
      <header className="detail-header">
        <Link className="back-link" href="/customers">
          <ArrowLeft size={15} />
          Customers
        </Link>
        <span>Customer profile</span>
      </header>
      <div className="detail-content">
        <div className="detail-title">
          <div>
            <p className="greeting">Customer record · {customer.status}</p>
            <h1>{customer.name || 'Unnamed customer'}</h1>
            <p className="page-subtitle">{customer.phone}</p>
          </div>
          <span className="record-badge active">
            {customer.total_calls} calls
          </span>
        </div>
        <nav className="work-tabs">
          <Link href={'/customers?record=' + customer.id}>Edit profile</Link>
          <Link href={'/leads?create=1&customer=' + customer.id}>
            Create lead
          </Link>
          <Link href={'/follow-ups?create=1&customer=' + customer.id}>
            Schedule follow-up
          </Link>
        </nav>
        <div className="customer-profile-grid">
          <section className="panel detail-panel customer-profile">
            <div className="customer-profile-top">
              <span className="customer-profile-avatar">
                {(customer.name || customer.phone).slice(0, 1).toUpperCase()}
              </span>
              <div>
                <h2>{customer.name || 'Unnamed customer'}</h2>
                <span>{customer.phone}</span>
              </div>
            </div>
            <div className="customer-info-row">
              <span>
                <UserRound size={14} />
                Email
              </span>
              <strong>{customer.email || 'Not provided'}</strong>
            </div>
            <div className="customer-info-row">
              <span>
                <MapPin size={14} />
                Location
              </span>
              <strong>{customer.location || 'Not provided'}</strong>
            </div>
            <div className="customer-info-row">
              <span>
                <CalendarDays size={14} />
                First interaction
              </span>
              <strong>{date(customer.first_interaction_at)}</strong>
            </div>
            <div className="customer-info-row">
              <span>
                <Clock3 size={14} />
                Last interaction
              </span>
              <strong>{date(customer.last_interaction_at)}</strong>
            </div>
            <div className="detail-tags">
              {customer.tags?.length ? (
                customer.tags.map((tag: string) => <span key={tag}>{tag}</span>)
              ) : (
                <span>No tags</span>
              )}
            </div>
          </section>
          <section className="panel detail-panel">
            <div className="panel-heading">
              <div>
                <h2>Internal notes</h2>
                <p>Visible only to your business team</p>
              </div>
            </div>
            <CustomerNotes
              customerId={customer.id}
              initialNotes={customer.notes || ''}
            />
          </section>
        </div>
        <section className="panel detail-panel customer-history">
          <div className="panel-heading">
            <div>
              <h2>Call history</h2>
              <p>{detail.calls.length} recent interactions</p>
            </div>
            <Link className="text-link" href="/calls">
              View all calls <ArrowUpRight size={14} />
            </Link>
          </div>
          {detail.calls.length ? (
            <div className="history-list">
              {detail.calls.map((call) => (
                <Link
                  className="history-row"
                  href={`/calls/${call.id}`}
                  key={call.id}
                >
                  <span className="history-icon">
                    <Phone size={14} />
                  </span>
                  <span className="history-main">
                    <strong>
                      {call.category?.replaceAll('_', ' ') || 'Customer call'}
                    </strong>
                    <small>{call.summary || 'No call summary provided'}</small>
                  </span>
                  <span className="history-meta">
                    <strong>{date(call.start_time)}</strong>
                    <small>
                      {call.duration_seconds
                        ? `${Math.floor(call.duration_seconds / 60)}m ${call.duration_seconds % 60}s`
                        : '—'}{' '}
                      · {call.language}
                    </small>
                  </span>
                  <ArrowUpRight size={14} />
                </Link>
              ))}
            </div>
          ) : (
            <div className="detail-empty">
              No calls are linked to this customer yet.
            </div>
          )}
        </section>
        <div className="customer-related-grid">
          <section className="panel detail-panel">
            <div className="panel-heading">
              <div>
                <h2>Enquiries</h2>
                <p>Associated leads</p>
              </div>
              <Link href="/leads" className="text-link">
                View leads <ArrowUpRight size={14} />
              </Link>
            </div>
            {detail.leads.length ? (
              detail.leads.map((lead) => (
                <Link
                  href={'/leads?record=' + lead.id}
                  className="related-row"
                  key={lead.id}
                >
                  <strong>{lead.category.replaceAll('_', ' ')}</strong>
                  <span>{lead.summary}</span>
                  <em>{lead.status.replaceAll('_', ' ')}</em>
                </Link>
              ))
            ) : (
              <div className="detail-empty">No enquiries linked yet.</div>
            )}
          </section>
          <section className="panel detail-panel">
            <div className="panel-heading">
              <div>
                <h2>Follow-up history</h2>
                <p>Tasks for this customer</p>
              </div>
              <Link href="/follow-ups" className="text-link">
                View tasks <ArrowUpRight size={14} />
              </Link>
            </div>
            {detail.followUps.length ? (
              detail.followUps.map((task) => (
                <Link
                  href={'/follow-ups?record=' + task.id}
                  className="related-row"
                  key={task.id}
                >
                  <strong>{task.title}</strong>
                  <span>
                    {date(task.due_date)}{' '}
                    {task.description && ' · ' + task.description}
                  </span>
                  <em>{task.status.replaceAll('_', ' ')}</em>
                </Link>
              ))
            ) : (
              <div className="detail-empty">No follow-up tasks yet.</div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
