'use client';

import Link from 'next/link';
import { useMemo, useState, useTransition } from 'react';

import { useRouter } from 'next/navigation';
import { createWorkspaceRecord, updateRecordStatus } from '@/app/actions';
import {
  ChevronDown,
  Download,
  LayoutGrid,
  List,
  ListFilter,
  Search,
  Settings2,
  Plus,
  X,
  RefreshCw,
} from 'lucide-react';
import Profile from './profile';
import { useSearchParams } from 'next/navigation';
import AgentConnection from '@/components/agents/agent-connection';
import HistoryControls from '@/components/agents/history-controls';

import { RecordFields } from './record-fields';
import { DailyBrief } from './brief';
import { AutomationSettings } from './analysis';
import { BookingRehearsal, CalendarTrial } from './booking-rehearsal';
import { Team } from './team';
import type { SectionData, SectionRecord } from '@/lib/dashboard/sections';

export default function SectionView({
  section,
  data,
}: {
  section: string;
  data: SectionData;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const [search, setSearch] = useState(params.get('search') || '');
  const editable = ['customers', 'leads', 'follow-ups'].includes(section);
  const queue = params.get('queue') || 'all';
  const task = section === 'follow-ups';
  const [editing, setEditing] = useState<SectionRecord | undefined>(
    params.has('record') ? data.rows[0] : undefined,
  );
  function edit(row: SectionRecord) {
    setFormMessage('');
    setEditing(row);
    setShowCreate(true);
  }
  function batchUrl(batch: number) {
    const next = new URLSearchParams(params);
    next.set('batch', String(batch));
    next.delete('create');
    return '/' + section + '?' + next;
  }

  const [filter, setFilter] = useState('All records');
  const [showFilter, setShowFilter] = useState(false);
  const [showCreate, setShowCreate] = useState(
    editable &&
      (params.get('create') === '1' ||
        (params.has('record') && !!data.rows[0])),
  );
  const [formMessage, setFormMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [requestedPage, setPage] = useState(1);
  const [leadView, setLeadView] = useState<'table' | 'board'>('table');
  const statuses = Array.from(
    new Set(
      data.rows
        .map((row) => String(row.Status ?? '').replaceAll('_', ' '))
        .filter(Boolean),
    ),
  );
  const rows = useMemo(
    () =>
      data.rows.filter(
        (row) =>
          data.columns
            .map((column) => row[column])
            .some((value) =>
              String(value ?? '')
                .toLowerCase()
                .includes(search.toLowerCase()),
            ) &&
          (filter === 'All records' ||
            String(row.Status ?? '')
              .toLowerCase()
              .replaceAll('_', ' ') === filter.toLowerCase()),
      ),
    [data.columns, data.rows, filter, search],
  );
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(requestedPage, pageCount);
  const visibleRows = rows.slice((page - 1) * pageSize, page * pageSize);

  function exportCsv() {
    const escape = (value: unknown) =>
      `"${String(value ?? '')
        .replace(/^(?=\s*[=+@-])/, "'")
        .replaceAll('"', '""')}"`;
    const csv = [
      data.columns.map(escape).join(','),
      ...rows.map((row) =>
        data.columns.map((column) => escape(row[column])).join(','),
      ),
    ].join('\n');
    const url = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${section}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="dashboard-content section-content">
        <div className="page-heading">
          <div>
            <p className="greeting">
              {data.businessName} · {data.userName}
            </p>
            <h1>{data.title}</h1>
            <p className="page-subtitle">{data.description}</p>
          </div>
          <div className="heading-actions">
            {['customers', 'leads', 'follow-ups'].includes(section) && (
              <button
                className="primary-button"
                onClick={() => {
                  setEditing(undefined);
                  setFormMessage('');
                  setShowCreate(true);
                }}
              >
                <Plus size={16} />
                Add{' '}
                {section === 'follow-ups' ? 'follow-up' : section.slice(0, -1)}
              </button>
            )}
            {section === 'analytics' && (
              <button className="range-button" onClick={exportCsv}>
                <Download size={15} /> Export CSV
              </button>
            )}
          </div>
        </div>
        {data.demoMode && (
          <div className="demo-notice">
            <span className="demo-icon">
              <Settings2 size={15} />
            </span>
            <span>
              <strong>Demo workspace</strong> — these records are examples.
              Connect Supabase and sign in to view your business data.
            </span>
          </div>
        )}
        {section === 'agents' && <AgentConnection />}
        {section === 'agents' &&
          data.canManageAgents &&
          data.rows.length > 0 && <HistoryControls agents={data.rows} />}
        {section === 'calls' && (
          <nav className="batch-links">
            <Link href="/calls">All calls</Link>
            <Link href="/calls?source=test">Test calls only</Link>
          </nav>
        )}
        {data.appointments !== undefined && (
          <TestAppointments rows={data.appointments} />
        )}
        {data.rehearsalDate && (
          <>
            <BookingRehearsal date={data.rehearsalDate} />
            <CalendarTrial date={data.rehearsalDate} />
          </>
        )}
        {section === 'agents' && data.diagnostics && (
          <section className="panel diagnostics">
            <div>
              <strong>Live webhook delivery</strong>
              <p>
                Only signed webhook events confirm live delivery. Syncing tests
                leaves this status unchanged.
              </p>
              <p>{data.diagnostics}</p>
            </div>
            <button className="range-button" onClick={() => router.refresh()}>
              <RefreshCw size={15} />
              Refresh
            </button>
          </section>
        )}
        {data.monthly !== undefined && (
          <section className="panel daily-brief">
            <h2>Monthly operations</h2>
            {data.monthly ? <dl>{Object.entries(data.monthly).map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}</dl> : <p>Monthly report unavailable.</p>}
          </section>
        )}
        {data.brief && <DailyBrief brief={data.brief} />}
        {section === 'analytics' && (
          <div className="panel breakdown">
            <h2>Call status · {rows.length} matching calls</h2>
            {statuses.map((status) => {
              const count = rows.filter(
                (row) => String(row.Status).replaceAll('_', ' ') === status,
              ).length;
              return (
                <div key={status}>
                  <span>{status}</span>
                  <progress max={rows.length || 1} value={count} />
                  <strong>
                    {count} ·{' '}
                    {rows.length ? Math.round((100 * count) / rows.length) : 0}%
                  </strong>
                </div>
              );
            })}
          </div>
        )}
        {(task || section === 'leads') && (
          <nav className="work-tabs" aria-label="Work queue">
            {Object.entries({
              all: 'All',
              mine: 'My open work',
              unassigned: 'Unassigned',
              open: 'Open',
              ...(task
                ? {
                    overdue: 'Overdue',
                    today: 'Due today',
                    upcoming: 'Next 15 minutes',
                    priority: 'High priority',
                  }
                : { appointments: 'Appointment requests' }),
              completed: task ? 'Completed' : 'Converted',
            }).map(([key, label]) => (
              <Link
                aria-current={
                  queue === key && !params.has('record') ? 'page' : undefined
                }
                href={'/' + section + (key === 'all' ? '' : '?queue=' + key)}
                key={key}
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
        {section === 'settings' && data.automation && (
          <AutomationSettings {...data.automation} />
        )}
        {section === 'settings' && !data.demoMode && <Team data={data} />}
        {section === 'settings' && data.rows[0] ? (
          <Profile
            row={data.rows[0]}
            editable={data.canManageAgents && !data.demoMode}
          />
        ) : (
          <div className="panel section-table-panel">
            {(data.hasMore || Number(data.batch) > 1) && (
              <nav className="batch-links" aria-label="Record sets">
                {Number(data.batch) > 1 && (
                  <Link href={batchUrl(Number(data.batch) - 1)}>
                    Previous 100
                  </Link>
                )}
                <span>
                  Set {data.batch} · Search and export apply to this set
                </span>
                {data.hasMore && (
                  <Link href={batchUrl(Number(data.batch) + 1)}>Next 100</Link>
                )}
              </nav>
            )}
            <div className="section-toolbar">
              <label className="table-search">
                <Search size={14} />
                <input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder={`Search ${data.title.toLowerCase()}`}
                />
              </label>
              {statuses.length > 0 && (
                <div className="filter-wrap">
                  <button
                    className="filter-button"
                    onClick={() => setShowFilter(!showFilter)}
                  >
                    <ListFilter size={14} />
                    {filter === 'All records' ? 'Filter' : filter}
                    <ChevronDown size={13} />
                  </button>
                  {showFilter && (
                    <div className="range-menu">
                      {['All records', ...statuses].map((option) => (
                        <button
                          key={option}
                          onClick={() => {
                            setFilter(option);
                            setPage(1);
                            setShowFilter(false);
                          }}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {section === 'leads' && (
                <div className="view-toggle">
                  <button
                    className={leadView === 'table' ? 'selected' : ''}
                    onClick={() => setLeadView('table')}
                    aria-label="List view"
                  >
                    <List size={14} />
                  </button>
                  <button
                    className={leadView === 'board' ? 'selected' : ''}
                    onClick={() => setLeadView('board')}
                    aria-label="Board view"
                  >
                    <LayoutGrid size={14} />
                  </button>
                </div>
              )}
              <button
                className="filter-button icon-only"
                onClick={exportCsv}
                aria-label="Download CSV"
              >
                <Download size={15} />
              </button>
            </div>
            {section === 'leads' && leadView === 'board' ? (
              <div className="lead-board">
                {[
                  ['new', 'New'],
                  ['contacted', 'Contacted'],
                  ['interested', 'Interested'],
                  ['follow_up_required', 'Follow-up'],
                  ['converted', 'Converted'],
                  ['not_interested', 'Not interested'],
                  ['closed', 'Closed'],
                ].map(([status, label]) => (
                  <section className="lead-board-column" key={status}>
                    <h3>
                      {label}
                      <span>
                        {
                          rows.filter(
                            (row) =>
                              String(row.Status)
                                .toLowerCase()
                                .replaceAll(' ', '_')
                                .replaceAll('-', '_') === status,
                          ).length
                        }
                      </span>
                    </h3>
                    {rows
                      .filter(
                        (row) =>
                          String(row.Status)
                            .toLowerCase()
                            .replaceAll(' ', '_')
                            .replaceAll('-', '_') === status,
                      )
                      .map((row) => (
                        <article
                          className="lead-board-card"
                          key={String(row.id ?? row.Summary)}
                        >
                          <div className="lead-board-card-top">
                            <span>
                              {String(row.Enquiry).replaceAll('_', ' ')}
                            </span>
                          </div>
                          <strong>{String(row.Summary)}</strong>
                          <p>{row['Assigned to']}</p>
                          {row.id && (
                            <button
                              className="record-link"
                              onClick={() => edit(row)}
                            >
                              Open lead
                            </button>
                          )}
                          <div className="lead-board-card-foot">
                            <CellValue
                              value={row.Priority}
                              column="Priority"
                              section={section}
                              recordId={String(row.id)}
                              editable={!data.demoMode}
                              onUpdated={() => router.refresh()}
                            />
                            <CellValue
                              value={row.Status}
                              column="Status"
                              section={section}
                              recordId={String(row.id)}
                              editable={!data.demoMode}
                              onUpdated={() => router.refresh()}
                            />
                          </div>
                        </article>
                      ))}
                  </section>
                ))}
              </div>
            ) : (
              <div className="table-scroll">
                <table
                  className={`calls-table section-table ${task || section === 'leads' ? 'queue-table' : ''}`}
                >
                  <thead>
                    <tr>
                      {editable && <th>Details</th>}
                      {data.columns.map((column) => (
                        <th key={column}>{column}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length ? (
                      visibleRows.map((row, index) => (
                        <tr key={String(row.id ?? index)}>
                          {editable && (
                            <td>
                              <button
                                className="filter-button"
                                disabled={data.demoMode}
                                onClick={() => edit(row)}
                              >
                                {task
                                  ? 'Edit task'
                                  : section === 'customers'
                                    ? 'Edit'
                                    : 'Open lead'}
                              </button>
                            </td>
                          )}
                          {data.columns.map((column) => (
                            <td data-field={column} key={column}>
                              {column === 'Customer' && row.customer_id ? (
                                <Link
                                  href={'/customers/' + row.customer_id}
                                  className="record-link"
                                >
                                  {row.Customer}
                                </Link>
                              ) : (
                                <CellValue
                                  value={row[column]}
                                  column={column}
                                  section={section}
                                  recordId={String(row.id ?? '')}
                                  editable={!data.demoMode}
                                  onUpdated={() => router.refresh()}
                                />
                              )}
                            </td>
                          ))}
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={data.columns.length + Number(editable)}
                          className="no-results"
                        >
                          {search || filter !== 'All records'
                            ? 'No records match these filters.'
                            : `No ${data.title.toLowerCase()} yet. New records will appear here.`}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
            {leadView === 'table' && (
              <div className="table-footer">
                <span>
                  Showing{' '}
                  <strong>
                    {rows.length ? (page - 1) * pageSize + 1 : 0}–
                    {Math.min(page * pageSize, rows.length)}
                  </strong>{' '}
                  of {rows.length} records
                </span>
                <div>
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                    aria-label="Previous page"
                  >
                    ‹
                  </button>
                  <span>
                    {page} / {pageCount}
                  </span>
                  <button
                    disabled={page >= pageCount}
                    onClick={() => setPage(page + 1)}
                    aria-label="Next page"
                  >
                    ›
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {showCreate && (
        <dialog
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={() => setShowCreate(false)}
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowCreate(false);
          }}
        >
          <form
            className="create-modal"
            aria-labelledby="create-title"
            onSubmit={async (event) => {
              event.preventDefault();
              setSaving(true);
              setFormMessage('');
              try {
                const result = await createWorkspaceRecord(
                  section,
                  new FormData(event.currentTarget),
                );
                if (result.error) setFormMessage(result.error);
                else {
                  setShowCreate(false);
                  if (params.has('create')) router.replace('/' + section);
                  else router.refresh();
                }
              } catch {
                setFormMessage('Could not save this record. Try again.');
              } finally {
                setSaving(false);
              }
            }}
          >
            <div className="modal-heading">
              <div>
                <h2 id="create-title">
                  {editing ? 'Edit' : 'Add'}{' '}
                  {section === 'follow-ups'
                    ? 'follow-up'
                    : section === 'customers'
                      ? 'customer'
                      : 'lead'}
                </h2>
                <p>
                  {data.demoMode
                    ? 'Preview only. Sign in to save records.'
                    : 'Changes are shared with your team.'}
                </p>
              </div>
              <button
                type="button"
                className="subtle-icon"
                onClick={() => setShowCreate(false)}
                aria-label="Close"
              >
                <X size={17} />
              </button>
            </div>
            <RecordFields
              section={section}
              row={editing}
              data={data}
              customer={params.get('customer')}
              call={params.get('call')}
            />
            {formMessage && (
              <p
                className={`form-message ${formMessage.endsWith('.') && !formMessage.includes('added') ? 'error' : 'success'}`}
                role="status"
              >
                {formMessage}
              </p>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="filter-button"
                onClick={() => setShowCreate(false)}
              >
                Cancel
              </button>
              <button
                className="primary-button"
                disabled={saving || data.demoMode}
              >
                {saving ? 'Saving…' : 'Save record'}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}

function CellValue({
  value,
  column,
  section,
  recordId,
  editable,
  onUpdated,
}: {
  value: unknown;
  column: string;
  section: string;
  recordId: string;
  editable: boolean;
  onUpdated: () => void;
}) {
  if (value == null || value === '')
    return <span className="muted-cell">Not provided</span>;
  const text = ['Status', 'Category', 'Enquiry', 'Outcome'].includes(column)
    ? String(value).replaceAll('_', ' ')
    : String(value);
  if (column === 'Customer phone' && section === 'calls' && recordId)
    return (
      <Link className="record-link" href={`/calls/${recordId}`}>
        {text}
      </Link>
    );
  if (column === 'Customer' && section === 'customers' && recordId)
    return (
      <Link className="record-link" href={`/customers/${recordId}`}>
        {text}
      </Link>
    );
  if (column === 'Status' && ['leads', 'follow-ups'].includes(section))
    return (
      <StatusControl
        section={section}
        recordId={recordId}
        value={text}
        editable={editable}
        onUpdated={onUpdated}
      />
    );
  if (['Status', 'Priority'].includes(column))
    return (
      <span
        className={`record-badge ${text.toLowerCase().replaceAll(' ', '-')}`}
      >
        {text}
      </span>
    );
  if (column === 'Customer')
    return <strong className="record-name">{text}</strong>;
  if (column === 'Summary' || column === 'Description')
    return <span className="summary-cell">{text}</span>;
  return text;
}

function StatusControl({
  section,
  recordId,
  value,
  editable,
  onUpdated,
}: {
  section: string;
  recordId: string;
  value: string;
  editable: boolean;
  onUpdated: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const options =
    section === 'leads'
      ? [
          'new',
          'contacted',
          'interested',
          'follow_up_required',
          'converted',
          'not_interested',
          'closed',
        ]
      : [
          'pending',
          'completed',
          ...(value === 'overdue' ? ['overdue'] : []),
          'cancelled',
        ];
  const normalized = value.toLowerCase().replaceAll(' ', '_');
  return (
    <select
      className="record-status-select"
      aria-label={`Status: ${value}`}
      disabled={!editable || pending}
      value={normalized}
      onChange={(event) => {
        const next = event.target.value;
        startTransition(async () => {
          const result = await updateRecordStatus(section, recordId, next);
          if (result.error) window.alert(result.error);
          else {
            onUpdated();
          }
        });
      }}
    >
      {options.map((option) => (
        <option value={option} key={option}>
          {option.replaceAll('_', ' ')}
        </option>
      ))}
    </select>
  );
}

function TestAppointments({ rows }: { rows: SectionData['appointments'] }) {
  return (
    <section className="panel pilot-card">
      <h2>Google test appointments</h2>
      {rows === null ? (
        <p>Appointment history unavailable.</p>
      ) : !rows?.length ? (
        <p>No test appointments yet.</p>
      ) : (
        rows.map((row) => (
          <article key={row.booking_id} className="pilot-card">
            <strong>
              {new Date(row.starts_at).toLocaleString('en-IN', {
                timeZone: 'Asia/Kolkata',
                dateStyle: 'medium',
                timeStyle: 'short',
              })}{' '}
              IST · Caller {row.caller}
            </strong>
            <p>
              {row.state === 'confirmed'
                ? 'Confirmed'
                : row.task
                  ? 'Needs staff review'
                  : 'Checking calendar'}
            </p>
            {row.receipt && (
              <p>
                {row.cancelled
                  ? 'Reminder skipped for simulated cancellation'
                  : row.consent
                    ? 'Reminder permission saved'
                    : 'Reminder permission required'}
              </p>
            )}
            {row.reminder_summary && <p>{row.reminder_summary}</p>}
            <nav className="work-tabs">
              {row.receipt && (
                <Link href={'/calls/' + row.receipt}>Booking receipt</Link>
              )}
              {row.task && row.state !== 'confirmed' && (
                <Link href={'/follow-ups?record=' + row.task}>
                  Review booking
                </Link>
              )}
              {row.reminder && (
                <Link href={'/calls/' + row.reminder}>
                  {row.review_required ? 'Review request' : 'Reminder result'}
                </Link>
              )}
            </nav>
          </article>
        ))
      )}
    </section>
  );
}
