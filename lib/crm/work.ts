export const categories = [
  'general_enquiry',
  'product_enquiry',
  'service_enquiry',
  'pricing_enquiry',
  'installation_enquiry',
  'appointment_request',
  'support_request',
];
export const priorities = ['low', 'medium', 'high', 'urgent'];
export const openTasks = ['pending', 'overdue'];
export const openLeads = [
  'new',
  'interested',
  'contacted',
  'follow_up_required',
];
export function istInput(value: string) {
  return new Date(Date.parse(value) + 330 * 60000).toISOString().slice(0, 16);
}
export function parseDue(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value + '+05:30');
  if (
    !Number.isFinite(date.valueOf()) ||
    istInput(date.toISOString()) !== value
  )
    return null;
  return date.toISOString();
}
export function workWindow(now: number) {
  const start = Math.floor((now + 19800000) / 86400000) * 86400000 - 19800000;
  return {
    start: new Date(start).toISOString(),
    end: new Date(start + 86400000).toISOString(),
    now: new Date(now).toISOString(),
    soon: new Date(now + 900000).toISOString(),
  };
}
export type Member = { id: string; name: string; role: string };
export type Choice = { id: string; label: string };
export function displayName(value: unknown) {
  const profile = Array.isArray(value) ? value[0] : value;
  return profile?.full_name || profile?.email || 'Team member';
}
