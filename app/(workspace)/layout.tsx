import ActivitySync from '@/components/dashboard/activity-sync';
import { operatorAllowed } from '@/lib/pilot/setup';
import { io } from 'next/cache';
import { Suspense } from 'react';
import Workspace from '@/components/dashboard/workspace';
import { InboxMenu } from '@/components/dashboard/inbox';
import { workspaceSession, workspaceInbox } from '@/lib/dashboard/session';
import AccountMenu from '@/components/auth/account-menu';
import Link from 'next/link';
import { CalendarDays } from 'lucide-react';

async function Inbox() {
  const inbox = await workspaceInbox();
  return inbox ? (
    <InboxMenu inbox={inbox} />
  ) : (
    <Link href="/follow-ups" className="help-button">
      <CalendarDays size={17} />
      <span>Follow-ups</span>
    </Link>
  );
}

async function Header() {
  await io();
  const session = await workspaceSession();
  const org = session?.membership.businesses;
  const name =
    (Array.isArray(org) ? org[0] : org)?.name ||
    (session ? 'Your business' : 'Malabar Dental & Implant Centre');
  const user = session?.user;
  const username =
    typeof user?.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name
      : (user?.email?.split('@')[0] ?? 'Alex Morgan');
  const role = session?.membership.role ?? 'owner';
  return (
    <>
      {session && <ActivitySync business={session.membership.business_id} revision={session.revision} />}
      <Link href="/settings" className="business-link">
        <span className="workspace-avatar">{name[0]}</span>
        <strong>{name}</strong>
      </Link>
      <div className="topbar-actions">
        <Suspense fallback={<span>My work…</span>}>
          <Inbox />
        </Suspense>
        <AccountMenu
          operator={!!user && operatorAllowed(user.id)}
          name={username}
          role={
            role === 'owner' ? 'Owner' : role === 'admin' ? 'Admin' : 'Staff'
          }
          demoMode={!session}
        />
      </div>
    </>
  );
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Workspace
      header={
        <Suspense fallback={<span>Callwell</span>}>
          <Header />
        </Suspense>
      }
    >
      {children}
    </Workspace>
  );
}
