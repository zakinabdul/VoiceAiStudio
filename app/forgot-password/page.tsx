import Link from 'next/link';
import AuthForm from '@/components/auth/auth-form';

export default function ForgotPasswordPage() {
  return <div className="auth-shell"><div className="auth-story"><Link href="/" className="brand auth-brand"><span className="brand-mark">↗</span><span className="brand-name">callwell<span>.</span></span></Link><div className="auth-story-copy"><div className="auth-wave"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div><p>Your workspace<br />is right where you left it.</p><span>We’ll help you get back to the work that matters.</span></div><div className="auth-story-footer"><span><i className="online-dot" /> Secure account recovery</span><span>© 2026 Callwell</span></div></div><main className="auth-main"><div className="auth-mobile-brand"><span className="brand-mark">↗</span><span className="brand-name">callwell<span>.</span></span></div><AuthForm mode="forgot" /></main></div>;
}
