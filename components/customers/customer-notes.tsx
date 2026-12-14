'use client';

import { useState, useTransition } from 'react';
import { saveCustomerNotes } from '@/app/actions';

export default function CustomerNotes({ customerId, initialNotes }: { customerId: string; initialNotes: string }) {
  const [notes, setNotes] = useState(initialNotes);
  const [message, setMessage] = useState('');
  const [pending, startTransition] = useTransition();
  return <form className="customer-notes-form" onSubmit={(event) => { event.preventDefault(); const form = new FormData(); form.set('notes', notes); startTransition(async () => { const result = await saveCustomerNotes(customerId, form); setMessage(result.error ?? result.success ?? ''); }); }}><textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Add context that helps your team serve this customer." rows={5} /><div>{message && <span className="notes-message" role="status">{message}</span>}<button className="primary-button" disabled={pending}>{pending ? 'Saving…' : 'Save notes'}</button></div></form>;
}
