'use client';
import { calendarTrial } from '@/app/calendar-trial';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { runRehearsal } from '@/app/rehearsal-actions';
import { times, type Scenario } from '@/lib/booking/rehearsal';

export function BookingRehearsal({ date }: { date: string }) {
  const [scenario, setScenario] = useState<Scenario>('booking');
  const [caller, setCaller] = useState('A');
  const [slot, setSlot] = useState<string>(times[0]);
  const [result, submit, busy] = useActionState(
    (_: { id: string | null; message: string }, form: FormData) =>
      runRehearsal(form),
    { id: null, message: '' },
  );
  return (
    <details className="panel pilot-card booking-rehearsal">
      <summary>Rehearse a clinic call</summary>
      <p>
        Use fictional callers and a sample schedule. Only a test call is saved
        in this workspace. No phone call, real booking or staff task is created.
      </p>
      <form action={submit}>
        <input type="hidden" name="date" value={date} />
        <div className="pilot-grid">
          <label>
            Caller
            <select
              name="caller"
              value={caller}
              onChange={(e) => setCaller(e.target.value)}
            >
              <option value="A">Caller A · ending 0131</option>
              <option value="B">Caller B · ending 0132</option>
            </select>
          </label>
          <label>
            Scenario
            <select
              name="scenario"
              value={scenario}
              onChange={(e) => setScenario(e.target.value as Scenario)}
            >
              <option value="booking">Appointment request</option>
              <option value="timeout">Calendar timeout</option>
              <option value="medical">Medical question</option>
            </select>
          </label>
        </div>
        <label
          hidden={scenario !== 'booking'}
          style={scenario !== 'booking' ? { display: 'none' } : undefined}
        >
          Caller’s choice · {date} · IST
          <select
            name="slot"
            value={slot}
            onChange={(e) => setSlot(e.target.value)}
          >
            {times.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <button className="primary-button" disabled={busy}>
          {busy ? 'Checking…' : 'Run simulation'}
        </button>
        <div role="status">
          {result.message}{' '}
          {result.id && (
            <Link href={'/calls/' + result.id}>View test call</Link>
          )}
        </div>
      </form>
    </details>
  );
}

export function CalendarTrial({ date }: { date: string }) {
  const [message, submit, pending] = useActionState(calendarTrial, '');
  return <details className="panel pilot-card booking-rehearsal">
    <summary>Book on the Google test calendar</summary>
    <p>Create a 30-minute fictional appointment on {date} IST.</p>
    <form action={submit}>
      <input type="hidden" name="date" value={date} />
      <label>Fictional caller<select name="caller"><option>A</option><option>B</option></select></label>
      <label>Appointment time · IST<select name="slot">{times.map(t => <option key={t}>{t}</option>)}</select></label>
      <label><input type="checkbox" name="timeout" /> Simulate a calendar timeout</label>
      <button disabled={pending} className="primary-button">Book test appointment</button>
      <div role="status">{message}</div>
    </form>
  </details>;
}
