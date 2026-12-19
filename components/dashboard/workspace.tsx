'use client';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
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
import { InboxMenu } from './inbox';
import type { Inbox } from '@/lib/dashboard/inbox';
import AccountMenu from '../auth/account-menu';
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
type Identity = {
  inbox?: Inbox;
  businessName: string;
  userName: string;
  userRole: string;
  demoMode: boolean;
};
export default function Workspace({
  data,
  children,
}: {
  data: Identity;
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
        <header className="topbar">
          <Link href="/settings" className="business-link">
            <span className="workspace-avatar">{data.businessName[0]}</span>
            <strong>{data.businessName}</strong>
          </Link>
          <div className="topbar-actions">
            {data.inbox ? (
              <InboxMenu inbox={data.inbox} />
            ) : (
              <Link
                href="/follow-ups"
                className="help-button"
                aria-label="Follow-ups"
              >
                <CalendarDays size={17} />
                <span>Follow-ups</span>
              </Link>
            )}
            <AccountMenu
              name={data.userName}
              role={data.userRole}
              demoMode={data.demoMode}
            />
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
