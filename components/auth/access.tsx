import { Brand, Signal } from '../brand';
import AuthForm from './auth-form';
export default function Access({
  mode,
}: {
  mode: 'login' | 'signup' | 'forgot' | 'reset';
}) {
  return (
    <div className="auth-shell">
      <aside className="auth-story">
        <Brand />
        <div className="auth-story-copy">
          <p>
            Every call has
            <br />a next step.
          </p>
          <span>
            Review conversations, track leads and plan callbacks with your team.
          </span>
        </div>
        <Signal />
        <div className="auth-story-footer">
          Callwell &nbsp; / &nbsp; Voice workspace
        </div>
      </aside>
      <main className="auth-main">
        <div className="auth-mobile-brand">
          <Brand />
        </div>
        <AuthForm mode={mode} />
      </main>
    </div>
  );
}
