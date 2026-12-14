'use client';

import Link from 'next/link';
import { useMemo, useState, useTransition } from 'react';
import { usePathname } from 'next/navigation';
import { useRouter } from 'next/navigation';
import { createWorkspaceRecord, updateRecordStatus } from '@/app/actions';
import { Bell, CalendarDays, ChevronDown, CircleHelp, Command, Download, LayoutDashboard, LayoutGrid, List, ListFilter, MoreHorizontal, Phone, Search, Settings2, UserRoundPlus, UsersRound, Headphones, Plus, Clock3, X } from 'lucide-react';
import AccountMenu from '@/components/auth/account-menu';
import type { SectionData } from '@/lib/dashboard/sections';

const nav = [
  { group: 'Workspace', items: [{ name: 'Overview', href: '/', icon: LayoutDashboard }, { name: 'Calls', href: '/calls', icon: Phone }, { name: 'Customers', href: '/customers', icon: UsersRound }, { name: 'Leads', href: '/leads', icon: UserRoundPlus }, { name: 'Follow-ups', href: '/follow-ups', icon: CalendarDays }] },
  { group: 'Manage', items: [{ name: 'AI receptionist', href: '/agents', icon: Headphones }, { name: 'Analytics', href: '/analytics', icon: Clock3 }, { name: 'Settings', href: '/settings', icon: Settings2 }] },
];

export default function SectionView({ section, data }: { section: string; data: SectionData }) {
  const pathname = usePathname();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All records');
  const [showFilter, setShowFilter] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [formMessage, setFormMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [leadView, setLeadView] = useState<'table' | 'board'>('table');
  const profileInitials = data.userName.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
  const rows = useMemo(() => data.rows.filter((row) => Object.values(row).some((value) => String(value ?? '').toLowerCase().includes(search.toLowerCase())) && (filter === 'All records' || String(row.Status ?? '').toLowerCase().replaceAll('_', ' ') === filter.toLowerCase())), [data.rows, filter, search]);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const visibleRows = rows.slice((page - 1) * pageSize, page * pageSize);

  function exportCsv() {
    const escape = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const csv = [data.columns.map(escape).join(','), ...rows.map((row) => data.columns.map((column) => escape(row[column])).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${section}.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  return <div className="app-shell"><aside className="sidebar"><Link className="brand" href="/"><span className="brand-mark"><Phone size={17} /></span><span className="brand-name">callwell<span>.</span></span></Link><button className="workspace-switcher"><span className="workspace-avatar">{data.businessName.slice(0, 1)}</span><span className="workspace-copy"><strong>{data.businessName}</strong><small>Business workspace</small></span><ChevronDown size={15} /></button><div className="sidebar-nav">{nav.map((group) => <div className="nav-group" key={group.group}><p className="nav-label">{group.group}</p>{group.items.map(({ name, href, icon: Icon }) => <Link className={`nav-link ${pathname === href ? 'active' : ''}`} href={href} key={href}><Icon size={17} /><span>{name}</span></Link>)}</div>)}</div><div className="sidebar-bottom"><div className="agent-mini"><div className="agent-mini-head">Voice agent settings</div><div className="agent-mini-name"><span className="agent-icon"><Headphones size={16} /></span><div><strong>Manage your agent</strong><small>Provider and languages</small></div></div><div className="agent-mini-foot"><span>View details</span><strong>→</strong></div></div><div className="profile-button"><span className="profile-avatar">{profileInitials}</span><span className="profile-copy"><strong>{data.userName}</strong><small>{data.userRole}</small></span></div></div></aside>
    <main className="main-area"><header className="topbar"><div className="breadcrumbs"><strong>{data.title}</strong></div><div className="topbar-actions"><label className="global-search"><Search size={15} /><input placeholder="Search anything..." /><kbd><Command size={11} /> K</kbd></label><button className="icon-button" aria-label="Notifications"><Bell size={18} /></button><span className="topbar-divider" /><button className="help-button"><CircleHelp size={16} /><span>Help</span></button><AccountMenu name={data.userName} role={data.userRole} demoMode={data.demoMode} /></div></header>
      <div className="dashboard-content section-content"><div className="page-heading"><div><p className="greeting">{data.businessName} · {data.userName}</p><h1>{data.title}</h1><p className="page-subtitle">{data.description}</p></div><div className="heading-actions">{['customers', 'leads', 'follow-ups'].includes(section) && <button className="primary-button" onClick={() => setShowCreate(true)}><Plus size={16} />Add {section === 'follow-ups' ? 'follow-up' : section.slice(0, -1)}</button>}{section === 'analytics' && <button className="range-button" onClick={exportCsv}><Download size={15} /> Export CSV</button>}</div></div>
        {data.demoMode && <div className="demo-notice"><span className="demo-icon"><Settings2 size={15} /></span><span><strong>Demo workspace</strong> — these records are examples. Connect Supabase and sign in to view your business data.</span></div>}
        {section === 'agents' && <div className="agent-connection"><span className="agent-icon"><Headphones size={18} /></span><span><strong>Provider configuration</strong><small>Review the agent details in the table below.</small></span><span className="connection-state">Credentials stay server-side</span></div>}
        {section === 'settings' && <div className="settings-note"><strong>Business profile</strong><span>Profile edits and team access will be available once your workspace is connected.</span></div>}
        <div className="panel section-table-panel"><div className="section-toolbar"><label className="table-search"><Search size={14} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder={`Search ${data.title.toLowerCase()}`} /></label><div className="filter-wrap"><button className="filter-button" onClick={() => setShowFilter(!showFilter)}><ListFilter size={14} />{filter === 'All records' ? 'Filter' : filter}<ChevronDown size={13} /></button>{showFilter && <div className="range-menu">{['All records', 'New', 'Pending', 'Completed', 'High', 'Active'].map((option) => <button key={option} onClick={() => { setFilter(option); setPage(1); setShowFilter(false); }}>{option}</button>)}</div>}</div>{section === 'leads' && <div className="view-toggle"><button className={leadView === 'table' ? 'selected' : ''} onClick={() => setLeadView('table')} aria-label="List view"><List size={14} /></button><button className={leadView === 'board' ? 'selected' : ''} onClick={() => setLeadView('board')} aria-label="Board view"><LayoutGrid size={14} /></button></div>}<button className="filter-button icon-only" onClick={exportCsv} aria-label="Download CSV"><Download size={15} /></button><button className="filter-button icon-only" aria-label="More options"><MoreHorizontal size={16} /></button></div>{section === 'leads' && leadView === 'board' ? <div className="lead-board">{[['new', 'New'], ['contacted', 'Contacted'], ['interested', 'Interested'], ['follow_up_required', 'Follow-up'], ['converted', 'Converted'], ['not_interested', 'Not interested'], ['closed', 'Closed']].map(([status, label]) => <section className="lead-board-column" key={status}><h3>{label}<span>{rows.filter((row) => String(row.Status).toLowerCase().replaceAll(' ', '_').replaceAll('-', '_') === status).length}</span></h3>{rows.filter((row) => String(row.Status).toLowerCase().replaceAll(' ', '_').replaceAll('-', '_') === status).map((row) => <article className="lead-board-card" key={String(row.id)}><div className="lead-board-card-top"><span>{String(row.Enquiry).replaceAll('_', ' ')}</span><MoreHorizontal size={14} /></div><strong>{String(row.Summary)}</strong><div className="lead-board-card-foot"><CellValue value={row.Priority} column="Priority" section={section} recordId={String(row.id)} editable={!data.demoMode} onUpdated={() => router.refresh()} /><CellValue value={row.Status} column="Status" section={section} recordId={String(row.id)} editable={!data.demoMode} onUpdated={() => router.refresh()} /></div></article>)}</section>)}</div> : <div className="table-scroll"><table className="calls-table section-table"><thead><tr>{data.columns.map((column) => <th key={column}>{column}</th>)}<th /></tr></thead><tbody>{rows.length ? visibleRows.map((row, index) => <tr key={String(row.id ?? index)}>{data.columns.map((column) => <td key={column}><CellValue value={row[column]} column={column} section={section} recordId={String(row.id ?? '')} editable={!data.demoMode} onUpdated={() => router.refresh()} /></td>)}<td><button className="row-action" aria-label="Open record"><MoreHorizontal size={17} /></button></td></tr>) : <tr><td colSpan={data.columns.length + 1} className="no-results">{search || filter !== 'All records' ? 'No records match these filters.' : `No ${data.title.toLowerCase()} yet. New records will appear here.`}</td></tr>}</tbody></table></div>}<div className="table-footer"><span>Showing <strong>{rows.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, rows.length)}</strong> of {rows.length} records{rows.length === 100 ? ' · first 100 loaded' : ''}</span><div><button disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</button><button className="current-page">{page} / {pageCount}</button><button disabled={page >= pageCount} onClick={() => setPage(page + 1)} aria-label="Next page">›</button></div></div></div>
        <footer className="dashboard-footer"><span>Callwell · Business communication, in one place.</span><span><i className="online-dot" /> Data stays within your business workspace</span></footer>
      </div>
    </main>
    {showCreate && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowCreate(false); }}><form className="create-modal" aria-labelledby="create-title" onSubmit={async (event) => { event.preventDefault(); setSaving(true); setFormMessage(''); const result = await createWorkspaceRecord(section, new FormData(event.currentTarget)); setSaving(false); setFormMessage(result.error ?? result.success ?? ''); if (result.success) { router.refresh(); setTimeout(() => setShowCreate(false), 600); } }}><div className="modal-heading"><div><h2 id="create-title">Add a {section === 'follow-ups' ? 'follow-up' : section === 'customers' ? 'customer' : 'lead'}</h2><p>New records are saved to your business workspace.</p></div><button type="button" className="subtle-icon" onClick={() => setShowCreate(false)} aria-label="Close"><X size={17} /></button></div>{section === 'customers' && <><label>Customer name<input name="name" placeholder="Full name (optional)" /></label><label>Phone number<input name="phone" type="tel" placeholder="+91 98765 43210" required /></label></>}{section === 'leads' && <label>Enquiry summary<input name="summary" placeholder="What does the customer need?" required /></label>}{section === 'follow-ups' && <><label>Task title<input name="title" placeholder="What needs to happen?" required /></label><label>Due date<input name="due_date" type="datetime-local" required /></label></>}{formMessage && <p className={`form-message ${formMessage.endsWith('.') && !formMessage.includes('added') ? 'error' : 'success'}`} role="status">{formMessage}</p>}<div className="modal-actions"><button type="button" className="filter-button" onClick={() => setShowCreate(false)}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? 'Saving…' : 'Save record'}</button></div></form></div>}
  </div>;
}

function CellValue({ value, column, section, recordId, editable, onUpdated }: { value: unknown; column: string; section: string; recordId: string; editable: boolean; onUpdated: () => void }) {
  if (value == null || value === '') return <span className="muted-cell">Not provided</span>;
  const text = String(value).replaceAll('_', ' ');
  if (column === 'Customer phone' && section === 'calls' && recordId) return <Link className="record-link" href={`/calls/${recordId}`}>{text}</Link>;
  if (column === 'Customer' && section === 'customers' && recordId) return <Link className="record-link" href={`/customers/${recordId}`}>{text}</Link>;
  if (column === 'Status' && ['leads', 'follow-ups'].includes(section)) return <StatusControl section={section} recordId={recordId} value={text} editable={editable} onUpdated={onUpdated} />;
  if (['Status', 'Priority'].includes(column)) return <span className={`record-badge ${text.toLowerCase().replaceAll(' ', '-')}`}>{text}</span>;
  if (column === 'Customer') return <strong className="record-name">{text}</strong>;
  if (column === 'Summary' || column === 'Description') return <span className="summary-cell">{text}</span>;
  return text;
}

function StatusControl({ section, recordId, value, editable, onUpdated }: { section: string; recordId: string; value: string; editable: boolean; onUpdated: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const options = section === 'leads' ? ['new', 'contacted', 'interested', 'follow_up_required', 'converted', 'not_interested', 'closed'] : ['pending', 'completed', 'overdue', 'cancelled'];
  const normalized = value.toLowerCase().replaceAll(' ', '_');
  return <select className="record-status-select" aria-label={`Status: ${value}`} disabled={!editable || pending} value={normalized} onChange={(event) => { const next = event.target.value; startTransition(async () => { const result = await updateRecordStatus(section, recordId, next); if (result.error) window.alert(result.error); else { onUpdated(); router.refresh(); } }); }}>{options.map((option) => <option value={option} key={option}>{option.replaceAll('_', ' ')}</option>)}</select>;
}
