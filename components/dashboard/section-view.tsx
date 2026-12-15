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
import Workspace from './workspace';
import { useSearchParams } from 'next/navigation';
import HistoryControls from '@/components/agents/history-controls';
import AgentConnection from '@/components/agents/agent-connection';
import type { SectionData } from '@/lib/dashboard/sections';

export default function SectionView({
  section,
  data,
}: {
  section: string;
  data: SectionData;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All records');
  const [showFilter, setShowFilter] = useState(false);
  const [showCreate, setShowCreate] = useState(
    section === 'follow-ups' && params.get('create') === '1',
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
          Object.values(row).some((value) =>
            String(value ?? '')
              .toLowerCase()
              .includes(search.toLowerCase()),
          ) &&
          (filter === 'All records' ||
            String(row.Status ?? '')
              .toLowerCase()
              .replaceAll('_', ' ') === filter.toLowerCase()),
      ),
    [data.rows, filter, search],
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
    <Workspace data={data}>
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
        {section === 'agents' && (
          <AgentConnection
            canManage={data.canManageAgents}
            demoMode={data.demoMode}
            linkedCount={data.rows.length}
          />
        )}
        {section === 'agents' &&
          data.canManageAgents &&
          data.rows.length > 0 && <HistoryControls agents={data.rows} />}
        {section === 'calls' && (
          <nav className="batch-links">
            <Link href="/calls">All calls</Link>
            <Link href="/calls?source=test">Test calls only</Link>
          </nav>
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
                  <Link
                    href={`/${section}?${params.get('source') === 'test' ? 'source=test&' : ''}batch=${Number(data.batch) - 1}`}
                  >
                    Previous 100
                  </Link>
                )}
                <span>
                  Set {data.batch} · Search and export apply to this set
                </span>
                {data.hasMore && (
                  <Link
                    href={`/${section}?${params.get('source') === 'test' ? 'source=test&' : ''}batch=${Number(data.batch) + 1}`}
                  >
                    Next 100
                  </Link>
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
                <table className="calls-table section-table">
                  <thead>
                    <tr>
                      {data.columns.map((column) => (
                        <th key={column}>{column}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length ? (
                      visibleRows.map((row, index) => (
                        <tr key={String(row.id ?? index)}>
                          {data.columns.map((column) => (
                            <td key={column}>
                              <CellValue
                                value={row[column]}
                                column={column}
                                section={section}
                                recordId={String(row.id ?? '')}
                                editable={!data.demoMode}
                                onUpdated={() => router.refresh()}
                              />
                            </td>
                          ))}
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={data.columns.length}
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
              const result = await createWorkspaceRecord(
                section,
                new FormData(event.currentTarget),
              );
              setSaving(false);
              setFormMessage(result.error ?? result.success ?? '');
              if (result.success) {
                router.refresh();
                setTimeout(() => setShowCreate(false), 600);
              }
            }}
          >
            <div className="modal-heading">
              <div>
                <h2 id="create-title">
                  Add a{' '}
                  {section === 'follow-ups'
                    ? 'follow-up'
                    : section === 'customers'
                      ? 'customer'
                      : 'lead'}
                </h2>
                <p>
                  {data.demoMode
                    ? 'Preview only. Sign in to save records.'
                    : 'New records are saved to your business workspace.'}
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
            {section === 'customers' && (
              <>
                <label>
                  Customer name
                  <input name="name" placeholder="Full name (optional)" />
                </label>
                <label>
                  Phone number
                  <input
                    name="phone"
                    type="tel"
                    placeholder="+91 98765 43210"
                    required
                  />
                </label>
              </>
            )}
            {section === 'leads' && (
              <label>
                Enquiry summary
                <input
                  name="summary"
                  placeholder="What does the customer need?"
                  required
                />
              </label>
            )}
            {section === 'follow-ups' && (
              <>
                <label>
                  Task title
                  <input
                    name="title"
                    placeholder="What needs to happen?"
                    required
                  />
                </label>
                <label>
                  Due date (IST)
                  <input name="due_date" type="datetime-local" required />
                </label>
              </>
            )}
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
    </Workspace>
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
  const router = useRouter();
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
      : ['pending', 'completed', 'overdue', 'cancelled'];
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
            router.refresh();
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
