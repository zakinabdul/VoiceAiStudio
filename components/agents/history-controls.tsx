'use client';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { CloudDownload, PlugZap } from 'lucide-react';
import { agentHistory } from '@/app/history-actions';
import type { SectionRecord } from '@/lib/dashboard/sections';
export default function HistoryControls({
  agents,
}: {
  agents: SectionRecord[];
}) {
  const [selected, setSelected] = useState(String(agents[0]?.id ?? ''));
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ message?: string; error?: string }>(
    {},
  );
  const [operation, setOperation] = useState('');
  function run(action: 'check' | 'sync') {
    setOperation(action);
    setResult({});
    start(async () => {
      try {
        setResult(await agentHistory(selected, action));
      } catch {
        setResult({ error: 'Request interrupted. Refresh and try again.' });
      }
    });
  }
  return (
    <section className="panel history-controls">
      <div className="panel-heading">
        <h2>Test call history</h2>
        <Link className="record-link" href="/calls?source=test">
          View test calls
        </Link>
      </div>
      <p>
        Sync Sarvam Test Agent calls from the last 30 days. Everyone in this
        workspace can view imported calls, transcripts and recording links.
        Tests stay out of analytics and follow-ups.
      </p>
      <div className="history-actions">
        <select
          aria-label="Linked agent"
          disabled={pending}
          value={selected}
          onChange={(event) => {
            setSelected(event.target.value);
            setResult({});
          }}
        >
          {agents.map((row) => (
            <option key={String(row.id)} value={String(row.id)}>
              {row.Agent}
            </option>
          ))}
        </select>
        <button
          className="range-button"
          disabled={pending}
          onClick={() => run('check')}
        >
          <PlugZap size={16} />
          {pending && operation === 'check' ? 'Checking…' : 'Test connection'}
        </button>
        <button
          className="primary-button"
          disabled={pending}
          onClick={() => run('sync')}
        >
          <CloudDownload size={16} />
          {pending && operation === 'sync' ? 'Syncing…' : 'Sync test calls'}
        </button>
      </div>
      <div role="status" className={result.error ? 'history-error' : ''}>
        {result.error || result.message}
      </div>
    </section>
  );
}
