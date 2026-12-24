import { operatorAllowed } from '@/lib/pilot/setup';
import { Pilot, CreatePilot, ProviderCosts } from '@/components/dashboard/pilot';
import SignOutButton from '@/components/auth/sign-out-button';
import { z } from 'zod';
import { Suspense } from 'react';
import Link from 'next/link';
import { io } from 'next/cache';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { istInput, parseDue } from '@/lib/crm/work';
import { Brand } from '@/components/brand';

export default function Operator({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; business?: string }>;
}) {
  return (
    <Suspense
      fallback={<div className="route-loading">Loading operations…</div>}
    >
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}

async function Overview({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; business?: string }>;
}) {
  await io();
  const client = await createClient();
  if (!client) notFound();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user || !operatorAllowed(user.id)) notFound();
  const admin = createAdminClient();
  if (!admin) throw Error('Operator storage unavailable');
  const selected = (await searchParams).business;
  if (selected) {
    if (!z.uuid().safeParse(selected).success) notFound();
    const [{ data: record }, { data: company }, costs, failures, deliveries] = await Promise.all([
      admin
        .from('pilot_setups')
        .select('*')
        .eq('business_id', selected)
        .maybeSingle(),
      admin
        .from('businesses')
        .select('name,industry')
        .eq('id', selected)
        .maybeSingle(),
      admin.from('monthly_provider_costs').select('month,amount_inr').eq('business_id', selected).order('month', { ascending: false }).limit(12),
      admin.from('call_analysis').select('call_id,requested_at').eq('business_id', selected).eq('state','failed').order('requested_at',{ascending:false}).limit(20),
      admin.rpc('signed_delivery_history', { p_business: selected }),
    ]);
    if (!record || !company) notFound();
    const history: {
      id: string;
      event_type: string;
      received_at: string;
      processed_at: string | null;
      processing_status: string;
      call_id: string | null;
    }[] | null = Array.isArray(deliveries.data) ? deliveries.data : null;
    return (
      <main className="detail-page">
        <header className="detail-header">
          <Brand />
          <Link href="/operator">All businesses</Link>
        </header>
        <div className="dashboard-content">
          <div className="page-heading">
            <div>
              <h1>{company.name}</h1>
              <p className="page-subtitle">
                {company.industry} · Private setup
              </p>
            </div>
          </div>
          <Pilot
            setup={record}
            key={record.business_id + ':' + record.revision}
          />
          <section className="panel pilot-card">
            <h2>Recent signed Sarvam deliveries</h2>
            {history === null ? (
              <p>Delivery history unavailable. Check the signed delivery migration.</p>
            ) : !history.length ? (
              <p>Waiting for the first signed delivery for this workspace.</p>
            ) : (
              <ul>
                {history.map(event => (
                  <li key={event.id}>
                    <strong>{event.event_type === 'inbound_call' ? 'Incoming call' : event.event_type === 'outbound_attempt' ? 'Outgoing attempt' : event.event_type}</strong>
                    {' · '}{istInput(event.received_at).replace('T', ' ')} IST
                    <p>{event.processing_status === 'received' ? 'Awaiting processing' : event.processing_status}
                      {event.processed_at && ' · ' + istInput(event.processed_at).replace('T', ' ') + ' IST'}
                    </p>
                    {event.call_id ? <p>Call ID {event.call_id}</p> : <p>Receipt ID {event.id}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <ProviderCosts business={selected} month={istInput(new Date().toISOString()).slice(0,7)} costs={costs.error ? null : costs.data} />
          <section className="panel pilot-card"><h2>Failed call analyses</h2>
            {failures.error ? <p>Analysis history unavailable.</p> : failures.data?.length ? <ul>{failures.data.map(job =>
              <li key={job.call_id}>{istInput(job.requested_at).replace('T',' ')} IST · Call {job.call_id}</li>
            )}</ul> : <p>No failed analyses.</p>}
          </section>
        </div>
      </main>
    );
  }
  const page = Math.max(
    1,
    Math.min(100000, Math.floor(Number((await searchParams).page) || 1)),
  );
  const size = 10;
  const { data, error, count } = await admin
    .from('businesses')
    .select('id,name,industry', { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id')
    .range((page - 1) * size, page * size - 1);
  if (error) throw Error('Could not read business list');
  const { data: setups, error: migrationError } = await admin
    .from('pilot_setups')
    .select('business_id,state')
    .in(
      'business_id',
      data.length
        ? data.map((b) => b.id)
        : ['00000000-0000-0000-0000-000000000000'],
    );
  const month = istInput(new Date().toISOString()).slice(0, 7);
  const since = parseDue(month + '-01T00:00')!;
  const rows = await Promise.all(
    data.map(async (business) => {
      const pilot = setups?.find((s) => s.business_id === business.id);
      const scoped = (table: string) =>
        admin
          .from(table)
          .select('id', { count: 'exact', head: true })
          .eq('business_id', business.id);
      const [team, agents, calls, events] = await Promise.all([
        scoped('business_members'),
        scoped('agents').eq('status', 'active'),
        scoped('calls').neq('provider', 'sarvam_test').gte('start_time', since),
        admin
          .from('webhook_events')
          .select('processed_at')
          .eq('provider', 'sarvam')
          .eq('business_id', business.id)
          .eq('signature_verified', true)
          .eq('processing_status', 'processed')
          .order('processed_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      return (
        <tr key={business.id}>
          <td>
            <strong>{business.name}</strong>
          </td>
          <td>
            {pilot ? (
              <Link
                className="record-link"
                href={'/operator?business=' + business.id}
              >
                Manage · {pilot.state}
              </Link>
            ) : (
              'Existing mapping'
            )}
          </td>
          <td>{business.industry || '—'}</td>
          <td>{team.count ?? '—'}</td>
          <td>{agents.count ?? '—'}</td>
          <td>{calls.count ?? '—'}</td>
          <td>
            {events.error
              ? 'Unavailable'
              : events.data?.processed_at
                ? istInput(events.data.processed_at).replace('T', ' ')
                : 'Unconfirmed'}
          </td>
        </tr>
      );
    }),
  );
  return (
    <main className="detail-page">
      <header className="detail-header">
        <Brand />
        <Link href="/">Workspace</Link>
        <SignOutButton />
      </header>
      <div className="dashboard-content">
        <div className="page-heading">
          <div>
            <h1>Business operations</h1>
            <p className="page-subtitle">
              {count} workspaces · Call volume for {month} in IST · Test calls
              excluded
            </p>
          </div>
        </div>
        {migrationError ? (
          <section className="panel pilot-card">
            <h2>Setup unavailable</h2>
            <p>Check the private pilot migration and service role access.</p>
          </section>
        ) : (
          <CreatePilot />
        )}
        <div className="panel">
          <div className="table-scroll">
            <table className="calls-table">
              <thead>
                <tr>
                  {[
                    'Business',
                    'Setup',
                    'Industry',
                    'Team',
                    'Active mappings',
                    'Monthly calls',
                    'Last signed event (IST)',
                  ].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>{rows}</tbody>
            </table>
          </div>
          <nav className="batch-links">
            {page > 1 && (
              <Link href={'/operator?page=' + (page - 1)}>Previous</Link>
            )}
            <span>Page {page}</span>
            {page * size < (count || 0) && (
              <Link href={'/operator?page=' + (page + 1)}>Next</Link>
            )}
          </nav>
        </div>
      </div>
    </main>
  );
}
