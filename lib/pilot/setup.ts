import { z } from 'zod';
import { normalizePhoneNumber } from '../utils/format';

export function operatorAllowed(
  id: string,
  ids = process.env.CALLWELL_OPERATOR_USER_IDS,
) {
  return Boolean(id && ids?.split(',').some((value) => value.trim() === id));
}
const text = (max: number) => z.string().trim().max(max);
const identifier = text(200).refine(
  (s) => !s || /^[a-zA-Z0-9_.:-]{3,200}$/.test(s),
  'Use an identifier without spaces.',
);
const phone = text(32)
  .refine((s) => !s || /^\+?[0-9 ()-]+$/.test(s), 'Enter a phone number.')
  .transform((s) => (s ? normalizePhoneNumber(s) : ''))
  .refine(
    (s) => !s || /^\+[1-9]\d{7,14}$/.test(s),
    'Use a full phone number with country code.',
  );
export const setupFields = z.object({
  hours: text(800),
  faq: text(6000),
  booking: text(2000),
  calendar: text(250),
  fallback: phone,
  workspace: identifier,
  agent: identifier,
  deployment: identifier,
  phone,
  languages: z
    .array(z.enum(['Malayalam', 'English']))
    .min(1, 'Choose at least one language.')
    .max(2),
});
export type SetupFields = z.infer<typeof setupFields>;
export type PilotSetup = {
  business_id: string;
  revision: number;
  state: 'draft' | 'active' | 'paused';
  settings: Partial<SetupFields>;
  owner_email: string | null;
  owner_code: string | null;
  accepted_by: string | null;
  expires_at: string | null;
  verified_at: string | null;
  evidence: string | null;
};
const checks = ['provider', 'terms', 'ownerApproval', 'tested'] as const;
export function parseChange(form: FormData) {
  const action = z
    .enum(['create', 'save', 'invite', 'revoke', 'verify', 'activate', 'pause'])
    .parse(form.get('action'));
  const business =
    action === 'create' ? null : z.uuid().parse(form.get('business'));
  const revision =
    action === 'create'
      ? null
      : z.coerce.number().int().positive().parse(form.get('revision'));
  const fields = Object.fromEntries(form);
  let data: Record<string, unknown> = {};
  switch (action) {
    case 'create':
      data = z
        .object({ name: text(120).min(2), industry: text(100).min(2) })
        .parse(fields);
      break;
    case 'save':
      data = setupFields.parse({
        ...fields,
        languages: form.getAll('languages'),
      });
      break;
    case 'invite':
      data = {
        email: z
          .email()
          .max(254)
          .parse(String(form.get('email')).trim().toLowerCase()),
      };
      break;
    case 'verify':
      if (checks.some((key) => form.get(key) !== 'on')) throw Error('checks');
      data = {
        evidence: text(800).min(10).parse(form.get('evidence')),
        provider: true,
        terms: true,
        business: true,
        tested: true,
      };
      break;
  }
  return {
    p_action: action,
    p_business: business,
    p_revision: revision,
    p_data: data,
  };
}
export function validBinding(config: unknown, number: string | null) {
  if (!config || typeof config !== 'object' || !('pilot_phone' in config))
    return true;
  return !!number && config.pilot_phone === normalizePhoneNumber(number);
}
