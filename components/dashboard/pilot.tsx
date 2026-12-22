'use client';
import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { changePilot } from '@/app/operator/actions';
import type { PilotSetup, SetupFields } from '@/lib/pilot/setup';

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button className="primary-button" disabled={pending}>
      {pending ? 'Saving…' : children}
    </button>
  );
}
function Change({
  action,
  setup,
  children,
}: {
  action: string;
  setup?: PilotSetup;
  children: React.ReactNode;
}) {
  const [message, submit] = useActionState(changePilot, '');
  return (
    <form action={submit}>
      <input type="hidden" name="action" value={action} />
      {setup && (
        <>
          <input type="hidden" name="business" value={setup.business_id} />
          <input type="hidden" name="revision" value={setup.revision} />
        </>
      )}
      {children}
      <span role="status">{message}</span>
    </form>
  );
}
export function CreatePilot() {
  return (
    <section className="panel pilot-card">
      <h2>New business</h2>
      <p>Create a private draft. No invitations or calls are sent.</p>
      <Change action="create">
        <div className="pilot-grid">
          <label>
            Business name
            <input
              name="name"
              required
              minLength={2}
              maxLength={120}
              placeholder="Bright Smile Dental"
            />
          </label>
          <label>
            Industry
            <input
              name="industry"
              required
              minLength={2}
              maxLength={100}
              placeholder="Dental clinic"
            />
          </label>
        </div>
        <Submit>Create draft</Submit>
      </Change>
    </section>
  );
}
const inputs = [
  ['hours', 'Business hours · IST', 'Include holidays and closed hours'],
  ['fallback', 'Staff fallback number', '+91…'],
  [
    'faq',
    'Approved questions and answers',
    'Use only business-approved answers',
  ],
  [
    'booking',
    'Booking and handoff rules',
    'When to offer a callback or send a request to staff',
  ],
  ['calendar', 'Calendar reference', 'Calendar ID or staff-managed schedule'],
  ['workspace', 'Sarvam workspace ID', 'Verified workspace'],
  ['agent', 'Sarvam agent ID', 'Unique agent'],
  ['deployment', 'Deployment ID', 'Inbound deployment'],
  ['phone', 'Receptionist phone number', 'Full number with country code'],
] as const;
function Field({
  entry,
  settings,
}: {
  entry: (typeof inputs)[number];
  settings: Partial<SetupFields>;
}) {
  const [name, label, placeholder] = entry;
  const props = { name, placeholder, defaultValue: settings[name] ?? '' };
  return (
    <label>
      {label}
      {['faq', 'booking', 'hours'].includes(name) ? (
        <textarea {...props} rows={3} />
      ) : (
        <input {...props} />
      )}
    </label>
  );
}
function Invite({ setup }: { setup: PilotSetup }) {
  const [feedback, setFeedback] = useState('');
  const code = setup.owner_code;
  return (
    <section className="panel pilot-card">
      <h2>Owner access</h2>
      {setup.accepted_by ? (
        <p>Accepted by {setup.owner_email}</p>
      ) : (
        <>
          <p>
            Use the owner’s email. New and existing accounts without a workspace
            can join. We’ll email instructions and a private invitation code.
          </p>
          <Change action="invite" setup={setup}>
            <label>
              Owner email
              <input
                type="email"
                name="email"
                defaultValue={setup.owner_email ?? ''}
                required
              />
            </label>
            <Submit>
              {code ? 'Replace and email new code' : 'Send invitation'}
            </Submit>
          </Change>
          {code && (
            <>
              <p>
                Expires{' '}
                {new Date(setup.expires_at!).toLocaleString('en-IN', {
                  timeZone: 'Asia/Kolkata',
                })}{' '}
                IST. Replacement invalidates the previous code.
              </p>
              <label>
                One-time code
                <input
                  readOnly
                  value={code}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <button
                className="range-button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(code);
                    setFeedback('Invitation code copied.');
                  } catch {
                    setFeedback(
                      'Copy the code above and share the signup address manually.',
                    );
                  }
                }}
              >
                Copy invitation code
              </button>
              <span role="status">{feedback}</span>
              <p>
                Do not share codes
                in public channels.
              </p>
              <Change action="revoke" setup={setup}>
                <Submit>Revoke invitation</Submit>
              </Change>
            </>
          )}
        </>
      )}
    </section>
  );
}
export function Pilot({ setup: s }: { setup: PilotSetup }) {
  const active = s.state === 'active';
  const complete =
    inputs.every(([key]) => s.settings[key]) && s.settings.languages?.length;
  return (
    <div className="pilot-columns">
      <section className="panel pilot-card">
        <h2>Receptionist setup</h2>
        <p>
          Record the approved setup here. Configure Sarvam separately. Never
          enter API keys, tokens or patient details.
        </p>
        <Change setup={s} action="save">
          <fieldset disabled={active}>
            <legend>Languages</legend>
            {['Malayalam', 'English'].map((lang) => (
              <label className="pilot-check" key={lang}>
                <input
                  name="languages"
                  type="checkbox"
                  value={lang}
                  defaultChecked={
                    !s.settings.languages ||
                    s.settings.languages.some((v) => v === lang)
                  }
                />
                {lang}
              </label>
            ))}
            {inputs.slice(0, 5).map((entry) => (
              <Field key={entry[0]} entry={entry} settings={s.settings} />
            ))}
            <h3>Provider routing</h3>
            <div className="pilot-grid">
              {inputs.slice(5).map((entry) => (
                <Field key={entry[0]} entry={entry} settings={s.settings} />
              ))}
            </div>
          </fieldset>
          {!active && (
            <>
              <p>
                Save before inviting or reviewing. Changes reset verification.
              </p>
              <Submit>Save draft</Submit>
            </>
          )}
        </Change>
      </section>
      <div className="pilot-side">
        <Invite setup={s} />
        <section className="panel pilot-card">
          <h2>Readiness · {s.state}</h2>
          <p>
            {complete
              ? 'Configuration recorded.'
              : 'Complete all setup fields for activation.'}{' '}
            {s.accepted_by
              ? 'Owner verified.'
              : 'Waiting for owner acceptance.'}
          </p>
          {!s.verified_at && complete ? (
            <Change setup={s} action="verify">
              <p>
                Confirm only completed checks. Simulations alone do not verify
                live service.
              </p>
              {Object.entries({
                business: 'Owner approved instructions and staff fallback',
                provider:
                  'Verified Sarvam workspace, agent, deployment and number',
                terms: 'Commercial and telephony requirements confirmed',
                tested:
                  'Supervised Malayalam and English checks passed with approval',
              }).map(([key, label]) => (
                <label key={key} className="pilot-check">
                  <input type="checkbox" required name={key} />
                  {label}
                </label>
              ))}
              <label>
                Test evidence
                <textarea
                  required
                  name="evidence"
                  minLength={10}
                  maxLength={800}
                  placeholder="Test date and references, without personal details"
                />
              </label>
              <Submit>Record verification</Submit>
            </Change>
          ) : null}
          {s.verified_at && <p>Verification recorded · {s.evidence}</p>}
          <p>
            These controls affect Callwell webhook routing only. Manage
            telephone service separately in Sarvam.
          </p>
          {active ? (
            <Change action="pause" setup={s}>
              <Submit>Pause routing</Submit>
            </Change>
          ) : s.accepted_by && s.verified_at ? (
            <Change action="activate" setup={s}>
              <Submit>Activate routing</Submit>
            </Change>
          ) : null}
        </section>
      </div>
    </div>
  );
}
