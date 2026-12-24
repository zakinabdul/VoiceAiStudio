import { test, expect } from 'bun:test';
import { rehearse, callers, demoDate } from './rehearsal';
import { readAvailability } from './google';

const date = '2026-12-28';
function fixture() {
  const rows = new Map();
  const run = (caller, scenario = 'booking', slot = '10:00') =>
    rehearse(
      {
        async find(key) {
          return rows.get(key) ?? null;
        },
        async reserve(key, summary) {
          if (!rows.has(key))
            rows.set(key, {
              id: key,
              customer_phone: callers[caller],
              summary,
            });
          return rows.get(key);
        },
      },
      caller,
      scenario,
      date,
      slot,
    );
  return { run, rows };
}
test('rehearsal handles simultaneous requests, retries and separate schedules', async () => {
  const { run, rows } = fixture();
  const [a, b] = await Promise.all([run('A'), run('B')]);
  expect(a.id).toBeTruthy();
  expect(b.id).toBeNull();
  expect(b.message).toContain('11:30');
  expect((await run('A')).id).toBe(a.id);
  expect(rows.size).toBe(1);
  expect((await fixture().run('B')).id).toBeTruthy();
  await run('B', 'booking', '11:30');
  await run('A', 'booking', '15:00');
  expect((await run('B')).message).toContain('staff callback');
});
test('medical and timeout cases record a simulated handoff without reserving the slot', async () => {
  const { run } = fixture();
  for (const scenario of ['medical', 'timeout']) {
    const result = await run('A', scenario);
    expect(result.message).toContain('No appointment booked');
  }
  expect((await run('B')).message).toContain('booking confirmed');
  expect(demoDate(Date.parse('2026-12-26T08:00:00Z'))).toBe(date);
});
test('Google free/busy needs a complete response and allows adjacent slots', () => {
  const timeMin = '2026-12-28T04:30:00Z',
    timeMax = '2026-12-28T05:00:00Z';
  const check = (calendar, overrides = {}) =>
    readAvailability(
      { timeMin, timeMax, calendars: { clinic: calendar }, ...overrides },
      'clinic',
      new Date(timeMin),
      new Date(timeMax),
    );
  expect(check({ busy: [] })).toBe('free');
  expect(check({ busy: [{ start: timeMin, end: timeMax }] })).toBe('busy');
  expect(
    check({ busy: [{ start: timeMax, end: '2026-12-28T05:30:00Z' }] }),
  ).toBe('free');
  expect(() => check({ busy: [], errors: [{ reason: 'notFound' }] })).toThrow();
  expect(() => check({ busy: [] }, { timeMax: timeMin })).toThrow();
  expect(() => check({})).toThrow();
});
