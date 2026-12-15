'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { Check, Headphones, Link2, X } from 'lucide-react';
import { connectSarvamAgent } from '@/app/actions';

export default function AgentConnection({
  canManage,
  demoMode,
  linkedCount,
}: {
  canManage: boolean;
  demoMode: boolean;
  linkedCount: number;
}) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState<{
    kind: 'error' | 'success';
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setMessage(null);
    startTransition(async () => {
      const result = await connectSarvamAgent(formData);
      if (result.error) {
        setMessage({ kind: 'error', text: result.error });
        return;
      }
      setMessage({
        kind: 'success',
        text: result.success ?? 'Sarvam agent linked.',
      });
      form.reset();
      setIsOpen(false);
      router.refresh();
    });
  }

  return (
    <section className="agent-link-panel" aria-labelledby="agent-link-title">
      <div className="agent-link-summary">
        <span className="agent-link-icon">
          <Headphones size={18} />
        </span>
        <div className="agent-link-copy">
          <h2 id="agent-link-title">Sarvam voice agent</h2>
          <p>
            {linkedCount
              ? `${linkedCount} agent${linkedCount === 1 ? '' : 's'} linked to this business.`
              : 'Link the agent you already configured in Sarvam.'}
          </p>
        </div>
        <span className={`agent-link-state ${linkedCount ? 'linked' : ''}`}>
          <i />
          {linkedCount ? 'Linked in Callwell' : 'Not linked'}
        </span>
        {!demoMode && canManage && (
          <button
            className="primary-button agent-link-button"
            type="button"
            onClick={() => {
              setMessage(null);
              setIsOpen(!isOpen);
            }}
          >
            {isOpen ? <X size={15} /> : <Link2 size={15} />}
            {isOpen
              ? 'Close'
              : linkedCount
                ? 'Link or update agent'
                : 'Connect agent'}
          </button>
        )}
      </div>

      {demoMode ? (
        <p className="agent-link-note">
          Sign in to a connected business workspace to link its Sarvam agent.
        </p>
      ) : !canManage ? (
        <p className="agent-link-note">
          Ask a business owner or admin to manage voice agent connections.
        </p>
      ) : (
        <p className="agent-link-note">
          Callwell matches completed calls using the Sarvam agent ID. If you
          specify a deployment ID, inbound calls must match it. Submit the same
          agent ID to update the link.
        </p>
      )}

      {message && (
        <p className={`agent-link-message ${message.kind}`} role="status">
          {message.kind === 'success' && <Check size={14} />}
          {message.text}
        </p>
      )}

      {isOpen && !demoMode && canManage && (
        <form className="agent-link-form" onSubmit={submit}>
          <div className="agent-link-form-heading">
            <div>
              <strong>Connect an existing agent</strong>
              <span>Copy its ID from Sarvam Voice Agents.</span>
            </div>
          </div>
          <div className="agent-link-fields">
            <label>
              Agent name
              <input
                name="name"
                autoComplete="off"
                placeholder="Malabar Dental Receptionist"
                minLength={2}
                maxLength={120}
                required
              />
            </label>
            <label>
              Sarvam agent ID
              <input
                name="provider_agent_id"
                autoComplete="off"
                placeholder="Paste the agent ID"
                minLength={3}
                maxLength={200}
                required
              />
            </label>
            <label>
              Deployment ID <span className="optional-label">Optional</span>
              <input
                name="provider_deployment_id"
                autoComplete="off"
                placeholder="Add it after registering a phone number"
                maxLength={200}
              />
            </label>
          </div>
          <fieldset className="agent-language-options">
            <legend>Supported languages</legend>
            <label>
              <input
                type="checkbox"
                name="supported_languages"
                value="Malayalam"
                defaultChecked
              />{' '}
              Malayalam
            </label>
            <label>
              <input
                type="checkbox"
                name="supported_languages"
                value="English"
                defaultChecked
              />{' '}
              English
            </label>
          </fieldset>
          <div className="agent-link-form-footer">
            <p>
              Linking saves the ID in Callwell. Live call sync is confirmed when
              a matching Sarvam event arrives.
            </p>
            <button className="primary-button" type="submit" disabled={pending}>
              {pending ? 'Saving…' : 'Save agent link'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
