'use client';
import { useActionState } from 'react';
import { createWorkspaceRecord } from '@/app/actions';
import type { SectionRecord } from '@/lib/dashboard/sections';

export default function Profile({
  row,
  editable,
}: {
  row: SectionRecord;
  editable: boolean;
}) {
  const [message, action, pending] = useActionState(
    async (_: string, form: FormData) => {
      const result = await createWorkspaceRecord('settings', form);
      return result.error ?? result.success ?? '';
    },
    '',
  );
  return (
    <form className="panel business-form" action={action}>
      <div className="panel-heading">
        <h2>Business profile</h2>
      </div>
      <fieldset disabled={!editable || pending}>
        {['Business', 'Industry', 'Phone', 'Email', 'Website', 'Address'].map(
          (field) => (
            <label key={field}>
              {field}
              <input
                name={field}
                defaultValue={row[field] ?? ''}
                required={field === 'Business'}
                maxLength={250}
                type={field === 'Email' ? 'email' : 'text'}
              />
            </label>
          ),
        )}
      </fieldset>
      {editable && (
        <button className="primary-button" disabled={pending}>
          {pending ? 'Saving…' : 'Save changes'}
        </button>
      )}
      <p role="status">{message}</p>
    </form>
  );
}
