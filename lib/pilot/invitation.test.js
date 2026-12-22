import { test, expect } from 'bun:test';
import { invitationContent } from './invitation';

const base = 'https://example.invalid';
const recipient = { email: 'test@example.invalid', business: '<a>Clinic & Co</a>' };

test('owner receives private code and existing-account instructions', () => {
  const mail = invitationContent({ ...recipient, role: 'owner', code: 'secret-code' }, base);
  for (const body of [mail.text, mail.html]) {
    expect(body).toContain('secret-code');
    expect(body).toContain(base + '/onboarding');
    expect(body).toContain('seven days');
  }
  expect(mail.html).not.toContain('<a>Clinic');
  expect(mail.html).not.toMatch(/href="[^"]*secret-code/);
});

for (const role of ['admin', 'staff']) {
  test(role + ' signup contains no owner code', () => {
    const mail = invitationContent({ ...recipient, role, code: 'secret-code' }, base);
    expect(mail.subject).toContain(role);
    expect(mail.html).toContain(base + '/signup');
    expect(JSON.stringify(mail)).not.toContain('secret-code');
  });
}
