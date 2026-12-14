'use client';

import { useTransition } from 'react';
import { LogOut, Sparkles } from 'lucide-react';
import { signOut } from '@/app/actions';
import GlareHover from '@/components/ui/glare-hover';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type AccountMenuProps = {
  name: string;
  role: string;
  demoMode: boolean;
};

export default function AccountMenu({ name, role, demoMode }: AccountMenuProps) {
  const [pending, startTransition] = useTransition();
  const initials = name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();

  function handleSignOut() {
    startTransition(async () => {
      await signOut();
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="account-trigger" aria-label={`Account menu for ${name}`} title="Account menu">
        <GlareHover className="account-avatar-glare" color="#8dd1ba" opacity={0.18} duration={450} playOnce background="transparent">
          <span className="account-avatar">{initials}</span>
        </GlareHover>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="account-menu-content">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="account-menu-label">
            <strong>{name}</strong>
            <small>{role}{demoMode ? ' · Demo mode' : ' · Business workspace'}</small>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="account-menu-separator" />
        {demoMode ? (
          <DropdownMenuItem disabled className="account-menu-item"><Sparkles size={15} /> Demo mode</DropdownMenuItem>
        ) : (
          <DropdownMenuItem variant="destructive" className="account-menu-item" disabled={pending} onClick={handleSignOut}>
            <LogOut size={15} /> {pending ? 'Signing out…' : 'Sign out'}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
