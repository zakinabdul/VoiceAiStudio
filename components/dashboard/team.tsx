'use client';
import { useActionState, useRef, useState, useSyncExternalStore } from 'react';
import { Copy } from 'lucide-react';
import { manageTeam } from '@/app/team-actions';
import type { SectionData } from '@/lib/dashboard/sections';

export function Team({ data }: { data: SectionData }) {
  const [message, submit, busy] = useActionState(
    (_: string, form: FormData) => manageTeam(form),
    '',
  );
  const owner = data.userRole === 'Owner';
  return (
    <section className="panel team-list">
      <div className="panel-heading">
        <h2>Workspace team</h2>
        <span>
          {data.members?.length}{' '}
          {data.members?.length === 1 ? 'member' : 'members'}
        </span>
      </div>
      {data.members?.map((member) => (
        <form action={submit} key={member.id}>
          <strong>{member.name}</strong>
          {owner && member.role !== 'owner' ? (
            <>
              <input type="hidden" name="id" value={member.id} />
              <select
                aria-label={'Role for ' + member.name}
                name="role"
                defaultValue={member.role}
              >
                <option value="staff">Staff</option>
                <option value="admin">Admin</option>
              </select>
              <button
                className="filter-button"
                name="action"
                value="role"
                disabled={busy}
              >
                Update role
              </button>
            </>
          ) : (
            <span>{member.role}</span>
          )}
        </form>
      ))}
      {owner && (
        <>
          <h3>Invite a new user</h3>
          <p>
            We’ll email signup instructions. New team members must sign up with the
            exact invited email address. Existing accounts cannot join this way.
          </p>
          <form action={submit}>
            <input
              aria-label="New team member email"
              name="email"
              type="email"
              placeholder="name@company.com"
              required
            />
            <select name="role" aria-label="New member role">
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
            <button
              className="primary-button"
              name="action"
              value="invite"
              disabled={busy}
            >
              Send invitation
            </button>
          </form>
          {message && <p role="status">{message}</p>}
          <SignupLink />
          {data.invitations?.map((item) => (
            <form action={submit} key={item.id}>
              <input name="id" type="hidden" value={item.id} />
              <strong>{item.email}</strong>
              <span>Pending · {item.role}</span>
              <button
                className="filter-button"
                disabled={busy}
                name="action"
                value="revoke"
              >
                Revoke
              </button>
            </form>
          ))}
        </>
      )}
    </section>
  );
}

const subscribe = () => () => {};
function SignupLink() {
  const input = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState('');
  const origin = useSyncExternalStore(
    subscribe,
    () => window.location.origin,
    () => process.env.NEXT_PUBLIC_APP_URL || '',
  );
  const url =
    process.env.NEXT_PUBLIC_SIGNUP_URL?.trim() ||
    (origin ? origin + '/signup' : '');
  const local = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/)/i.test(url);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback('Signup link copied.');
    } catch {
      input.current?.focus();
      input.current?.select();
      setFeedback('Copy the selected link manually.');
    }
  }
  return (
    <div className="signup-share">
      <label htmlFor="staff-signup">Staff signup link</label>
      <div>
        <input
          id="staff-signup"
          ref={input}
          value={url}
          readOnly
          onFocus={(event) => event.target.select()}
        />
        <button
          type="button"
          className="primary-button"
          onClick={copy}
          disabled={!url}
        >
          <Copy size={16} />
          Copy signup link
        </button>
      </div>
      <p>
        {local
          ? 'This address only works on this device. Configure NEXT_PUBLIC_SIGNUP_URL to share a public link.'
          : 'If needed, share this backup link privately. The invitation stays pending until signup.'}
      </p>
      <span role="status">{feedback}</span>
    </div>
  );
}
