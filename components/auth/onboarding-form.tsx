'use client';

import { useState, useTransition } from 'react';
import { createBusinessWorkspace } from '@/app/actions';

export default function OnboardingForm() {
  const [errorMessage, setErrorMessage] = useState('');
  const [pending, startTransition] = useTransition();
  return <form className="onboarding-form" onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); setErrorMessage(''); startTransition(async () => { const result = await createBusinessWorkspace(form); if (result?.error) setErrorMessage(result.error); }); }}><label>Business name<input name="business_name" placeholder="e.g. Malabar Dental & Implant Centre" minLength={2} required /></label><label>Industry <select name="industry" defaultValue=""><option value="">Choose an industry</option><option>Healthcare</option><option>Retail</option><option>Professional services</option><option>Hospitality</option><option>Other</option></select></label>{errorMessage && <p className="auth-message error">{errorMessage}</p>}<button className="auth-submit" disabled={pending}>{pending ? 'Creating workspace…' : 'Create workspace'}</button></form>;
}
