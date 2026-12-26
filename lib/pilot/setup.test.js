import { test, expect } from 'bun:test';
import { parseChange, operatorAllowed, validBinding } from './setup';
function fields(action, values = {}) {
  const f = new FormData();
  for (const [key, value] of Object.entries({
    action,
    business: '20000000-0000-4000-8000-000000000002',
    revision: '7',
    ...values,
  }))
    f.set(key, value);
  return f;
}
test('operator allowlist checks exact user IDs and denies an empty list', () => {
  expect(operatorAllowed('abc', 'a, abc ')).toBe(true);
  expect(operatorAllowed('ab', 'abc')).toBe(false);
  expect(operatorAllowed('abc', '')).toBe(false);
});
test('only known setup transitions and server-approved fields pass validation', () => {
  expect(() => parseChange(fields('delete'))).toThrow();
  expect(() => parseChange(fields('pause', { revision: '0' }))).toThrow();
  expect(
    parseChange(
      fields('invite', {
        email: ' Owner@EXAMPLE.invalid ',
        role: 'admin',
        p_actor: 'other',
      }),
    ).p_data,
  ).toEqual({ email: 'owner@example.invalid' });
  expect(() =>
    parseChange(fields('verify', { tested: 'on', evidence: 'No real tests' })),
  ).toThrow();
});
test('readiness checks preserve the workspace ID and require each approval', () => {
  const form = fields('verify', { evidence: 'Synthetic readiness fixture' });
  const checks = ['ownerApproval', 'provider', 'terms', 'tested'];
  for (const key of checks) form.append(key, 'on');
  const change = parseChange(form);
  expect(change.p_business).toBe('20000000-0000-4000-8000-000000000002');
  expect(change.p_data).toEqual({
    business: true, provider: true, terms: true, tested: true,
    evidence: 'Synthetic readiness fixture',
  });
  for (const key of checks) {
    form.delete(key);
    expect(() => parseChange(form)).toThrow();
    form.append(key, 'on');
  }
});
test('draft stores languages, validated phone and no unrecognized credentials', () => {
  const form = fields('save', {
    workspace: 'workspace-a',
    agent: 'agent-a',
    deployment: 'dep-a',
    phone: '98765 43210',
    hours: '9 to 5',
    faq: 'location',
    booking: 'staff',
    calendar: 'staff',
    fallback: '',
    api_key: 'fixture',
  });
  form.append('languages', 'Malayalam');
  form.append('languages', 'English');
  const { p_data } = parseChange(form);
  expect(p_data.phone).toBe('+919876543210');
  expect(p_data.languages).toEqual(['Malayalam', 'English']);
  expect(p_data.api_key).toBeUndefined();
  form.set('phone', 'not a number');
  expect(() => parseChange(form)).toThrow();
});
test('pilot routing needs the mapped phone, legacy routing remains compatible', () => {
  const cfg = { pilot_phone: '+12025550176' };
  expect(validBinding(cfg, '+1 202 555 0176')).toBe(true);
  expect(validBinding(cfg, '+12025550175')).toBe(false);
  expect(validBinding(cfg, null)).toBe(false);
  expect(validBinding({}, null)).toBe(true);
});
