import Link from 'next/link';
import AuthForm from '@/components/auth/auth-form';

export default function SignupPage() {
  return <div className="auth-shell"><div className="auth-story"><Link href="/" className="brand auth-brand"><span className="brand-mark"><span>↗</span></span><span className="brand-name">callwell<span>.</span></span></Link><div className="auth-story-copy"><div className="auth-wave"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div><p>Let every call<br />find its next step.</p><span>Bring your calls, customer enquiries, and follow-ups into one calm workspace.</span></div><div className="auth-story-footer"><span><i className="online-dot" /> Set up in a few minutes</span><span>© 2026 Callwell</span></div></div><main className="auth-main"><div className="auth-mobile-brand"><span className="brand-mark">↗</span><span className="brand-name">callwell<span>.</span></span></div><AuthForm mode="signup" /><p className="auth-footnote">By creating an account, you agree to our <a href="#terms">Terms of Service</a> and <a href="#privacy">Privacy Policy</a>.</p></main></div>;
}
