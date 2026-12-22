'use client';
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Inbox as Tray, RefreshCw, ArrowUpRight } from 'lucide-react';
import type { Inbox } from '@/lib/dashboard/inbox';

const links = [
  ['mine', 'My follow-ups', 'follow-ups?queue=mine'],
  ['leads', 'My leads', 'leads?queue=mine'],
  ['overdue', 'Overdue', 'follow-ups?queue=overdue'],
  ['soon', 'Next 15 min', 'follow-ups?queue=upcoming'],
  ['today', 'Due today', 'follow-ups?queue=today'],
  ['unassigned', 'Unassigned tasks', 'follow-ups?queue=unassigned'],
  ['newLeads', 'Unassigned leads', 'leads?queue=unassigned'],
] as const;

function QueueLinks({ inbox }: { inbox: Inbox }) {
  return (
    <>
      {links.map(([key, label, target], index) => (
        <div key={key}>
          {(index === 0 || index === 2) && (
            <h3>{index === 0 ? 'Assigned to me' : 'Team queues'}</h3>
          )}
          <Link
            prefetch={false}
            href={'/' + target}
            className={key === 'overdue' && inbox.counts[key] ? 'late' : ''}
          >
            <span>{label}</span>
            <strong>{inbox.counts[key] ?? '—'}</strong>
            <ArrowUpRight size={13} />
          </Link>
        </div>
      ))}
    </>
  );
}
export function InboxMenu({ inbox }: { inbox: Inbox }) {
  const router = useRouter();
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    let last = Date.now();
    function refresh() {
      if (
        Date.now() - last >= 55000 &&
        document.visibilityState === 'visible' &&
        !document.querySelector(
          'dialog[open],input:focus,textarea:focus,select:focus',
        ) &&
        !location.pathname.startsWith('/settings')
      ) {
        last = Date.now();
        router.refresh();
      }
    }
    function outside(e: Event) {
      if (box.current && !box.current.contains(e.target as Node))
        box.current.open = false;
    }
    const timer = setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    document.addEventListener('pointerdown', outside);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      document.removeEventListener('pointerdown', outside);
    };
  }, [router]);
  const count =
    inbox.counts.mine === null || inbox.counts.leads === null
      ? '—'
      : inbox.counts.mine + inbox.counts.leads;
  return (
    <details
      className="inbox-menu"
      ref={box}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.currentTarget.open = false;
      }}
    >
      <summary>
        <Tray size={17} />
        My work <strong>{count}</strong>
      </summary>
      <nav
        aria-label="Work inbox"
        className="inbox-dropdown"
        onClick={(event) => {
          if ((event.target as Element).closest('a') && box.current)
            box.current.open = false;
        }}
      >
        <QueueLinks inbox={inbox} />
        <button onClick={() => router.refresh()}>
          <RefreshCw size={14} />
          Refresh ·{' '}
          {new Date(inbox.updated).toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: 'numeric',
            minute: '2-digit',
          })}{' '}
          IST
        </button>
      </nav>
    </details>
  );
}

export function Attention({ inbox }: { inbox: Inbox }) {
  return (
    <section className="attention" aria-label="Current work">
      <div>
        <h2>Today’s work</h2>
        <p>Live queues · IST</p>
      </div>
      {links.slice(2).map(([key, label, target]) => (
        <Link
          key={key}
          prefetch={false}
          className={key === 'overdue' && inbox.counts[key] ? 'late' : ''}
          href={'/' + target}
        >
          <span>{label}</span>
          <strong>{inbox.counts[key] ?? '—'}</strong>
        </Link>
      ))}
    </section>
  );
}
