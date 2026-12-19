import Link from 'next/link';
import { categories, priorities } from '@/lib/crm/work';
import type { SectionData, SectionRecord } from '@/lib/dashboard/sections';

export function RecordFields({
  section,
  data,
  row,
  customer,
  call,
}: {
  section: string;
  data: SectionData;
  row?: SectionRecord;
  customer: string | null;
  call: string | null;
}) {
  const field = (key: string) => String(row?.[key] ?? '');
  const lead = section === 'leads';
  const linkedLead =
    field('lead_id') || (!row ? data.contextLead?.id : '') || '';
  const contact = row
    ? field('customer_id')
    : data.contextLead?.customer_id || customer || '';
  const source = row ? field('call_id') : call || '';
  const assigned = row
    ? field('assigned_to')
    : data.contextLead?.assigned_to || '';
  return (
    <>
      <input type="hidden" name="id" value={field('id')} />
      <input type="hidden" name="version" value={field('version')} />
      {section === 'customers' ? (
        <>
          <label>
            Customer name
            <input name="name" defaultValue={field('name')} maxLength={160} />
          </label>
          <label>
            Phone number
            <input
              type="tel"
              name="phone"
              required
              defaultValue={field('Phone')}
              placeholder="+91 98765 43210"
            />
          </label>
          <label>
            Email
            <input name="email" type="email" defaultValue={field('email')} />
          </label>
          <label>
            Location
            <input name="location" defaultValue={field('location')} />
          </label>
          <label>
            Tags, separated by commas
            <input name="tags" defaultValue={field('tags')} />
          </label>
        </>
      ) : (
        <>
          <input type="hidden" name="call_id" value={source} />
          <input type="hidden" name="lead_id" value={linkedLead} />
          {linkedLead && (
            <Link href={'/leads?record=' + linkedLead} className="record-link">
              Linked enquiry · {data.contextLead?.summary || 'Open lead'}
            </Link>
          )}
          {source && (
            <Link href={'/calls/' + source} className="record-link">
              Review original call
            </Link>
          )}
          {lead ? (
            <>
              <label>
                Enquiry summary
                <textarea
                  required
                  name="summary"
                  defaultValue={field('Summary')}
                  maxLength={4000}
                />
              </label>
              <label>
                Category
                <select
                  name="category"
                  defaultValue={field('Enquiry') || 'general_enquiry'}
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c.replaceAll('_', ' ')}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <>
              <label>
                Task title
                <input
                  required
                  name="title"
                  maxLength={240}
                  defaultValue={field('Task')}
                />
              </label>
              <label>
                Due date and time (IST)
                <input
                  type="datetime-local"
                  name="due_date"
                  required
                  defaultValue={field('due')}
                />
              </label>
            </>
          )}
          <label>
            Customer
            <select name="customer_id" defaultValue={contact}>
              <option value="">Unlinked</option>
              {data.contacts?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          {contact && (
            <Link className="record-link" href={'/customers/' + contact}>
              Open customer profile
            </Link>
          )}
          <div className="form-pair">
            <label>
              Assigned to
              <select name="assigned_to" defaultValue={assigned}>
                <option value="">Unassigned</option>
                {data.members?.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select
                name="priority"
                defaultValue={field('Priority') || 'medium'}
              >
                {priorities.map((p) => (
                  <option value={p} key={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            {lead ? 'Internal notes' : 'Instructions or result'}
            <textarea
              name={lead ? 'notes' : 'description'}
              maxLength={4000}
              defaultValue={field(lead ? 'notes' : 'description')}
            />
          </label>
          {lead && row && (
            <Link
              href={'/follow-ups?create=1&lead=' + field('id')}
              className="record-link"
            >
              Schedule a follow-up for this lead
            </Link>
          )}
        </>
      )}
    </>
  );
}
