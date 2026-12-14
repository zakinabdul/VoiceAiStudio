import Link from 'next/link';
import AuthForm from '@/components/auth/auth-form';

export default function ResetPasswordPage() {
  return <div className="auth-shell"><div className="auth-story"><Link href="/" className="brand auth-brand"><span className="brand-mark">↗</span><span className="brand-name">callwell<span>.</span></span></Link><div className="auth-story-copy"><div className="auth-wave"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div><p>Your account,<br />back in your hands.</p><span>Choose a new password to return to your workspace.</span></div><div className="auth-story-footer"><span><i className="online-dot" /> Secure password reset</span><span>© 2026 Callwell</span></div></div><main className="auth-main"><div className="auth-mobile-brand"><span className="brand-mark">↗</span><span className="brand-name">callwell<span>.</span></span></div><AuthForm mode="reset" /></main></div>;
}
