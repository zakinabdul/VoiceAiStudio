import Link from 'next/link';
import AuthForm from '@/components/auth/auth-form';

export default function LoginPage() {
  return <div className="auth-shell"><div className="auth-story"><Link href="/" className="brand auth-brand"><span className="brand-mark"><span>↗</span></span><span className="brand-name">callwell<span>.</span></span></Link><div className="auth-story-copy"><div className="auth-wave"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div><p>Every conversation,<br />moving your business forward.</p><span>One clear view of the calls, people, and promises that keep your business growing.</span></div><div className="auth-story-footer"><span><i className="online-dot" /> Built for everyday conversations</span><span>© 2026 Callwell</span></div></div><main className="auth-main"><div className="auth-mobile-brand"><span className="brand-mark">↗</span><span className="brand-name">callwell<span>.</span></span></div><AuthForm mode="login" /><p className="auth-footnote">By continuing, you agree to our <a href="#terms">Terms of Service</a> and <a href="#privacy">Privacy Policy</a>.</p></main></div>;
}
