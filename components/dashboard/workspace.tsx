'use client';
import { usePathname } from 'next/navigation';
import Link, { useLinkStatus } from 'next/link';
import {
  LayoutDashboard,
  Phone,
  UsersRound,
  UserRoundPlus,
  CalendarDays,
  Headphones,
  ChartColumn,
  Settings2,
  ArrowUpRight,
} from 'lucide-react';
import { Brand, Signal } from '../brand';

const links = [
  ['Overview', '/', LayoutDashboard],
  ['Calls', '/calls', Phone],
  ['Customers', '/customers', UsersRound],
  ['Leads', '/leads', UserRoundPlus],
  ['Follow-ups', '/follow-ups', CalendarDays],
  ['AI receptionist', '/agents', Headphones],
  ['Analytics', '/analytics', ChartColumn],
  ['Settings', '/settings', Settings2],
] as const;
function Feedback() {
  const { pending } = useLinkStatus();
  return pending ? <i className="nav-pending" aria-label="Opening" /> : null;
}
export default function Workspace({
  header,
  children,
}: {
  header: React.ReactNode;
  children: React.ReactNode;
}) {
  const path = usePathname();
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <nav className="sidebar-nav" aria-label="Workspace">
          {links.map(([name, href, Icon]) => (
            <Link
              key={href}
              aria-label={name}
              title={name}
              aria-current={path === href ? 'page' : undefined}
              className={path === href ? 'nav-link active' : 'nav-link'}
              href={href}
            >
              <Icon size={18} />
              <Feedback />
              <span>{name}</span>
            </Link>
          ))}
        </nav>
        <Link href="/agents" className="voice-link">
          <Signal />
          Receptionist setup <ArrowUpRight size={16} />
        </Link>
      </aside>
      <main className="main-area">
        <header className="topbar">{header}</header>
        {children}
      </main>
    </div>
  );
}
