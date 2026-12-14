import { subDays, startOfDay, endOfDay, format, formatDistanceToNow } from 'date-fns';

export type DateRangePreset = 'today' | '7d' | '30d' | 'custom';

export function resolveDateRange(
  preset: string | null | undefined,
  fromParam?: string | null,
  toParam?: string | null
): { preset: DateRangePreset; from: Date; to: Date } {
  const now = new Date();
  const normalized = (preset ?? '30d') as DateRangePreset;

  if (normalized === 'today') {
    return { preset: 'today', from: startOfDay(now), to: endOfDay(now) };
  }
  if (normalized === '7d') {
    return { preset: '7d', from: startOfDay(subDays(now, 6)), to: endOfDay(now) };
  }
  if (normalized === 'custom' && fromParam && toParam) {
    const parsedFrom = new Date(fromParam);
    const parsedTo = new Date(toParam);
    if (!Number.isNaN(parsedFrom.getTime()) && !Number.isNaN(parsedTo.getTime())) {
      return {
        preset: 'custom',
        from: startOfDay(parsedFrom),
        to: endOfDay(parsedTo),
      };
    }
  }
  return { preset: '30d', from: startOfDay(subDays(now, 29)), to: endOfDay(now) };
}

export function normalizePhoneNumber(raw: string): string {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return trimmed;
  if (hasPlus) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return `+${digits}`;
}

export function formatPhoneDisplay(phone: string | null | undefined): string {
  if (!phone) return 'Unknown';
  const cleaned = phone.replace(/\s+/g, '');
  if (cleaned.startsWith('+91') && cleaned.length === 13) {
    return `+91 ${cleaned.slice(3, 8)} ${cleaned.slice(8)}`;
  }
  return phone;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return '0s';
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs.toString().padStart(2, '0')}s`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'dd MMM yyyy, hh:mm a');
}

export function formatRelativeTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return formatDistanceToNow(date, { addSuffix: true });
}

export function humanizeSlug(value: string | null | undefined): string {
  if (!value) return '—';
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function buildCsv(headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): string {
  const escapeCell = (cell: string | number | boolean | null | undefined) => {
    const str = cell === null || cell === undefined ? '' : String(cell);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  return [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');
}
