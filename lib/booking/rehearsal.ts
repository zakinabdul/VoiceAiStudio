// A simulated calendar. Only synthetic test calls use these slot identifiers.
export const rehearsalPrefix = 'callwell-rehearsal:';
export const times = ['10:00', '11:30', '15:00'] as const;
export const callers = { A: '+12025550131', B: '+12025550132' };
export type Caller = keyof typeof callers;
export type Scenario = 'booking' | 'timeout' | 'medical';
export type Receipt = { id: string; customer_phone: string };
export interface RehearsalCalendar {
  find(key: string): Promise<Receipt | null>;
  reserve(key: string, summary: string): Promise<Receipt>;
}

// Choose the next non-Sunday in IST, independent of the server timezone.
export function demoDate(now: number) {
  const date = new Date(now + 330 * 60000 + 86400000);
  if (date.getUTCDay() === 0) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export async function rehearse(
  calendar: RehearsalCalendar,
  caller: Caller,
  scenario: Scenario,
  date: string,
  slot: string,
) {
  const prefix = rehearsalPrefix + date + ':';
  if (scenario !== 'booking') {
    const reason =
      scenario === 'medical'
        ? 'Medical question referred to clinic staff.'
        : 'Calendar timed out. Staff must check availability before confirming.';
    const key = prefix + scenario + ':' + caller;
    const receipt =
      (await calendar.find(key)) ?? (await calendar.reserve(key, reason));
    return { id: receipt.id, message: reason + ' No appointment booked.' };
  }
  if (!times.some((time) => time === slot))
    throw Error('Invalid rehearsal slot');
  const key = prefix + slot;
  // The unique workspace/provider/call key decides the winner if two reads race.
  const receipt =
    (await calendar.find(key)) ??
    (await calendar.reserve(
      key,
      'Simulated appointment reserved for ' + date + ' at ' + slot + ' IST.',
    ));
  if (receipt.customer_phone === callers[caller])
    return {
      id: receipt.id,
      message:
        'Simulated booking confirmed for ' + date + ' at ' + slot + ' IST.',
    };
  const choices = await Promise.all(
    times.map(async (time) =>
      (await calendar.find(prefix + time)) ? null : time,
    ),
  );
  const available = choices.filter(Boolean);
  return {
    id: null,
    message: available.length
      ? 'That time is taken. Choose another time in IST — ' +
        available.join(', ') +
        '.'
      : 'All times are taken. Offer a staff callback.',
  };
}
