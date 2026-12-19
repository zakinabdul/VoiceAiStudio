'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  Phone,
  PhoneMissed,
  Plus,
  Search,
  Sparkles,
  UsersRound,
  UserRoundPlus,
} from 'lucide-react';
import { Attention } from './inbox';
import Workspace from './workspace';
import type { DashboardData, DashboardCall } from '@/lib/dashboard/data';
const metricConfig = [
  {
    key: 'calls',
    label: 'Total calls',
    icon: Phone,
    tone: 'slate',
    note: 'Across all channels',
  },
  { key: 'answered', label: 'Answered', icon: Check, tone: 'green', note: '' },
  {
    key: 'missed',
    label: 'Missed calls',
    icon: PhoneMissed,
    tone: 'amber',
    note: 'Needs attention',
  },
  {
    key: 'customers',
    label: 'Customers',
    icon: UsersRound,
    tone: 'blue',
    note: 'All customers',
  },
  {
    key: 'leads',
    label: 'New leads',
    icon: UserRoundPlus,
    tone: 'purple',
    note: 'In this period',
  },
  {
    key: 'followUps',
    label: 'Follow-ups',
    icon: CalendarDays,
    tone: 'rose',
    note: 'Pending tasks',
  },
] as const;

function formatNumber(value: number) {
  return new Intl.NumberFormat('en-IN').format(value);
}
function formatTime(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}
function formatDuration(seconds: number) {
  return seconds
    ? `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`
    : '—';
}
function relativeTime(value: string, now: string) {
  const mins = Math.max(
    0,
    Math.floor((new Date(now).getTime() - new Date(value).getTime()) / 60000),
  );
  return mins < 60
    ? `${mins} min ago`
    : mins < 1440
      ? `${Math.floor(mins / 60)} hr ago`
      : `${Math.floor(mins / 1440)} days ago`;
}

export default function Dashboard({ data }: { data: DashboardData }) {
  const router = useRouter();
  const period = data.period;
  const [search, setSearch] = useState('');
  const [periodOpen, setPeriodOpen] = useState(false);
  const rangeOptions = ['Today', 'Last 7 days', 'Last 30 days'];
  const filteredCalls = useMemo(
    () =>
      data.calls.filter((call) =>
        `${call.customer} ${call.phone} ${call.category}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
    [data.calls, search],
  );
  const answeredPercent = data.totals.calls
    ? Math.round((data.totals.answered / data.totals.calls) * 100)
    : 0;
  return (
    <Workspace data={data}>
      <div className="dashboard-content">
        <div className="page-heading">
          <div>
            <p className="greeting">
              {new Intl.DateTimeFormat('en-IN', {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
                timeZone: 'Asia/Kolkata',
              }).format(new Date(data.now))}
            </p>
            <h1>Welcome, {data.userName.split(/\s+/)[0]}</h1>
            <p className="page-subtitle">
              Here’s what’s happening with your customer conversations.
            </p>
          </div>
          <div className="heading-actions">
            <div className="range-wrap">
              <button
                className="range-button"
                disabled={data.demoMode}
                title={data.demoMode ? 'Demo shows one sample week' : undefined}
                onClick={() => setPeriodOpen(!periodOpen)}
              >
                <CalendarDays size={15} />
                {period}
                <ChevronDown size={14} />
              </button>
              {periodOpen && (
                <div className="range-menu">
                  {rangeOptions.map((option) => (
                    <button
                      key={option}
                      onClick={() => {
                        setPeriodOpen(false);
                        const range =
                          option === 'Today'
                            ? 'today'
                            : option === 'Last 30 days'
                              ? '30days'
                              : '7days';
                        router.push(`/?range=${range}`);
                      }}
                    >
                      {option}
                      {period === option && <Check size={14} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Link className="primary-button" href="/follow-ups?create=1">
              <Plus size={16} />
              New follow-up
            </Link>
          </div>
        </div>

        {data.demoMode && (
          <div className="demo-notice">
            <span className="demo-icon">
              <Sparkles size={15} />
            </span>
            <span>
              <strong>Demo workspace</strong> — sample data shown. Connect
              Supabase and sign in to view your business records.
            </span>
          </div>
        )}

        {data.inbox && <Attention inbox={data.inbox} />}
        <section className="metrics-grid" aria-label="Business metrics">
          {metricConfig.map(({ key, label, icon: Icon, tone, note }) => (
            <article className="metric-card" key={key}>
              <div className="metric-top">
                <span className={`metric-icon ${tone}`}>
                  <Icon size={17} />
                </span>
              </div>
              <div className="metric-value">
                {formatNumber(data.totals[key])}
              </div>
              <div className="metric-label">{label}</div>
              <div className="metric-note">
                <span className={`note-dot ${tone}`} />
                {key === 'answered' ? `${answeredPercent}% answer rate` : note}
              </div>
            </article>
          ))}
        </section>

        {data.totals.calls > 1000 && (
          <p>
            Charts cover the latest 1,000 calls. Totals cover the full period.
          </p>
        )}
        <section className="overview-grid">
          <article className="panel activity-panel">
            <div className="panel-heading">
              <div>
                <h2>Call activity</h2>
                <p>Total calls and successful connections</p>
              </div>
            </div>
            <div className="chart-legend">
              <span>
                <i className="legend incoming" /> Total calls
              </span>
              <span>
                <i className="legend answered" /> Answered
              </span>
              <span className="chart-total">
                {formatNumber(data.totals.calls)}
                <small>total calls</small>
              </span>
            </div>
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data.activity}
                  margin={{ top: 12, right: 8, left: -20, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="incomingFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#6454df"
                        stopOpacity={0.17}
                      />
                      <stop offset="100%" stopColor="#6454df" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="#edf0ee"
                    strokeDasharray="3 5"
                  />
                  <XAxis
                    dataKey="day"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#929b98', fontSize: 11 }}
                    dy={10}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#929b98', fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      border: '1px solid #e8edeb',
                      borderRadius: 9,
                      boxShadow: '0 5px 18px #102b2414',
                      fontSize: 12,
                    }}
                  />
                  <Area
                    isAnimationActive={false}
                    type="monotone"
                    dataKey="incoming"
                    name="Total calls"
                    stroke="#6454df"
                    strokeWidth={2.4}
                    fill="url(#incomingFill)"
                    activeDot={{ r: 4, strokeWidth: 2, fill: '#fff' }}
                  />
                  <Area
                    isAnimationActive={false}
                    type="monotone"
                    dataKey="answered"
                    name="Answered"
                    stroke="#20aa99"
                    strokeWidth={1.8}
                    fill="transparent"
                    activeDot={{ r: 3, strokeWidth: 2, fill: '#fff' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </article>

          <article className="panel outcome-panel">
            <div className="panel-heading">
              <div>
                <h2>Call outcomes</h2>
                <p>How conversations were resolved</p>
              </div>
            </div>
            {data.outcomes.length ? (
              <>
                <div className="outcome-summary">
                  <div
                    className="outcome-ring"
                    style={{
                      background: `conic-gradient(${data.outcomes.map((item, index) => `${item.color} ${data.outcomes.slice(0, index).reduce((sum, entry) => sum + entry.value, 0)}% ${data.outcomes.slice(0, index + 1).reduce((sum, entry) => sum + entry.value, 0)}%`).join(', ')})`,
                    }}
                  >
                    <div>
                      <strong>{Math.min(1000, data.totals.calls)}</strong>
                      <span>calls</span>
                    </div>
                  </div>
                  <div className="outcome-legend">
                    {data.outcomes.map((item) => (
                      <div className="outcome-row" key={item.name}>
                        <span>
                          <i style={{ background: item.color }} />
                          {item.name}
                        </span>
                        <strong>{item.value}%</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="empty-chart">
                <div>
                  <Activity size={21} />
                  <strong>No outcomes yet</strong>
                  <span>Completed calls will appear here.</span>
                </div>
              </div>
            )}
            <Link className="panel-footer-link" href="/analytics">
              View call analytics <ArrowUpRight size={14} />
            </Link>
          </article>
        </section>

        <section className="lower-grid">
          <article className="panel calls-panel">
            <div className="panel-heading calls-heading">
              <div>
                <h2>Recent calls</h2>
                <p>The latest customer conversations</p>
              </div>
              <Link href="/calls" className="text-link">
                View all calls <ArrowUpRight size={14} />
              </Link>
            </div>
            <div className="table-toolbar">
              <label className="table-search">
                <Search size={14} />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search calls"
                />
              </label>
            </div>
            <div className="table-scroll">
              <table className="calls-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Time</th>
                    <th>Duration</th>
                    <th>Language</th>
                    <th>Category</th>
                    <th>Outcome</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredCalls.length ? (
                    filteredCalls.map((call) => (
                      <CallRow demo={data.demoMode} call={call} key={call.id} />
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="no-results">
                        {search
                          ? 'No calls match this search.'
                          : 'No calls in this period.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </article>

          <div className="side-panels">
            <article className="panel compact-panel">
              <div className="panel-heading">
                <div>
                  <h2>Follow-up reminders</h2>
                  <p>Stay on top of customer requests</p>
                </div>
                <Link
                  href="/follow-ups"
                  className="subtle-icon"
                  aria-label="View follow-ups"
                >
                  <ArrowUpRight size={16} />
                </Link>
              </div>
              <div className="reminder-list">
                {!data.followUps.length && (
                  <p className="no-results">No open follow-ups.</p>
                )}
                {data.followUps.slice(0, 3).map((item) => (
                  <Link
                    href={
                      data.demoMode
                        ? '/follow-ups'
                        : '/follow-ups?record=' + item.id
                    }
                    className="reminder-row"
                    key={item.id}
                  >
                    <span className={`reminder-priority ${item.priority}`}>
                      <Clock3 size={15} />
                    </span>
                    <div className="reminder-copy">
                      <strong>{item.title}</strong>
                      <span>{item.customer}</span>
                    </div>
                    <time>{formatTime(item.dueDate)}</time>
                  </Link>
                ))}
              </div>
              <Link className="panel-footer-link" href="/follow-ups">
                Open follow-up list <ArrowUpRight size={14} />
              </Link>
            </article>
            <article className="panel compact-panel leads-panel">
              <div className="panel-heading">
                <div>
                  <h2>Recent leads</h2>
                  <p>Enquiries identified by your receptionist</p>
                </div>
                <Link
                  href="/leads"
                  className="subtle-icon"
                  aria-label="View leads"
                >
                  <ArrowUpRight size={16} />
                </Link>
              </div>
              <div className="lead-list">
                {!data.leads.length && (
                  <p className="no-results">No leads in this period.</p>
                )}
                {data.leads.slice(0, 3).map((lead) => (
                  <Link
                    href={data.demoMode ? '/leads' : '/leads?record=' + lead.id}
                    className="lead-row"
                    key={lead.id}
                  >
                    <span className="lead-avatar">
                      {lead.name
                        .split(' ')
                        .map((part) => part[0])
                        .join('')
                        .slice(0, 2)}
                    </span>
                    <div className="lead-copy">
                      <strong>{lead.name}</strong>
                      <span>{lead.category}</span>
                    </div>
                    <time>{relativeTime(lead.createdAt, data.now)}</time>
                  </Link>
                ))}
              </div>
              <Link className="panel-footer-link" href="/leads">
                Open lead pipeline <ArrowUpRight size={14} />
              </Link>
            </article>
          </div>
        </section>
      </div>
    </Workspace>
  );
}

function CallRow({ call, demo }: { call: DashboardCall; demo: boolean }) {
  const isAnswered = ['completed', 'answered'].includes(call.status);
  return (
    <tr>
      <td>
        <div className="customer-cell">
          <span className="customer-avatar">
            {call.customer
              .split(' ')
              .map((part) => part[0])
              .join('')
              .slice(0, 2)}
          </span>
          <span>
            <strong>{call.customer}</strong>
            <small>{call.phone}</small>
          </span>
        </div>
      </td>
      <td>
        <span className="time-cell">{formatTime(call.startTime)}</span>
      </td>
      <td>{formatDuration(call.duration)}</td>
      <td>
        <span className="language-cell">
          {call.language === 'Malayalam' ? 'മ' : 'EN'}
          <span>{call.language}</span>
        </span>
      </td>
      <td>
        <span className="category-pill">{call.category}</span>
      </td>
      <td>
        <span className={`status-pill ${isAnswered ? 'success' : 'missed'}`}>
          <i />
          {(isAnswered ? call.outcome : call.status).replaceAll('_', ' ')}
        </span>
      </td>
      <td>
        {!demo && (
          <Link
            className="row-action"
            href={`/calls/${call.id}`}
            aria-label="Open call"
          >
            <ArrowUpRight size={17} />
          </Link>
        )}
      </td>
    </tr>
  );
}
