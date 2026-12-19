import Link from 'next/link';
import type { Brief } from '@/lib/dashboard/brief';

export function DailyBrief({ brief }: { brief: Brief }) {
  return (
    <section className="panel daily-brief">
      <div className="panel-heading">
        <div>
          <h2>Today’s team report</h2>
          <p>Since midnight IST · Excludes test calls</p>
        </div>
      </div>
      <dl>
        {Object.entries(brief).map(([label, count]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{count ?? '—'}</dd>
          </div>
        ))}
      </dl>
      <nav className="work-tabs">
        <Link href="/leads?queue=appointments">Open appointment requests</Link>
        <Link href="/follow-ups?queue=priority">High priority callbacks</Link>
      </nav>
    </section>
  );
}
