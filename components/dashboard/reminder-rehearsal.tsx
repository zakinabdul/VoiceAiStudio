'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { rehearseReminder, reviewReminder } from '@/app/reminder-actions';

export function ReminderRehearsal({
  booking,
  date,
  slot,
  consent,
  cancelled,
  answer,
  verified,
}: {
  booking: string;
  date: string;
  slot: string;
  consent: boolean;
  cancelled: boolean;
  answer: string;
  verified: boolean;
}) {
  const [result, submit, pending] = useActionState(
    (_: { id?: string | null; message: string }, form: FormData) =>
      rehearseReminder(form),
    { id: null, message: '' },
  );
  return (
    <details className="panel pilot-card booking-rehearsal">
      <summary>Rehearse an outgoing reminder</summary>
      <p>
        Test appointment · {date} at {slot} IST. Save the fictional consent and
        response. The manual run checks all configured test bookings in this
        workspace at the selected time.
      </p>
      <form action={submit}>
        <input type="hidden" name="booking" value={booking} />
        <label>
          <input type="checkbox" name="consent" defaultChecked={consent} />{' '}
          Caller permits reminders
        </label>
        <label>
          <input type="checkbox" name="cancelled" defaultChecked={cancelled} />{' '}
          Simulate cancellation
        </label>
        <label>
          Simulated response
          <select name="answer" defaultValue={answer}>
            <option value="confirmed">Confirmed</option>
            <option value="no_answer">No answer</option>
            <option value="wrong_person">Wrong person</option>
            <option value="cancellation_requested">
              Cancellation requested
            </option>
            <option value="reschedule_requested">Reschedule requested</option>
          </select>
        </label>
        <label>
          <input type="checkbox" name="verified" defaultChecked={verified} />{' '}
          Recipient verified their identity
        </label>
        <button
          className="primary-button"
          name="action"
          value="save"
          disabled={pending}
        >
          Save test booking settings
        </button>
      </form>
      <form action={submit}>
        <input type="hidden" name="booking" value={booking} />
        <label>
          Simulated time · IST
          <input
            type="datetime-local"
            name="clock"
            defaultValue={date + 'T09:00'}
          />
        </label>
        <button
          className="primary-button"
          name="action"
          value="run"
          disabled={pending}
        >
          Run workspace reminder rehearsal
        </button>
        <div role="status">
          {result.message}{' '}
          {result.id && (
            <Link href={'/calls/' + result.id}>View outgoing test call</Link>
          )}
        </div>
      </form>
    </details>
  );
}

export function ReminderReview({ attempt }: { attempt: string }) {
  const [message, submit, pending] = useActionState(reviewReminder, '');
  return (
    <form action={submit}>
      <input type="hidden" name="attempt" value={attempt} />
      <button className="primary-button" disabled={pending}>
        Complete test review
      </button>
      <span role="status">{message}</span>
    </form>
  );
}
