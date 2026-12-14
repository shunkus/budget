// Shared by the web app and the mobile app.
// A limited-time subscription has an `endDate` (YYYY-MM-DD in JST, inclusive): it is charged
// through that day and removed from the list once the day has passed.

export type EndMode = 'none' | 'months' | 'date';

export const MAX_SUBSCRIPTION_MONTHS = 120;

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const fromUtc = (ms: number) => new Date(ms).toISOString().split('T')[0];
const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / DAY_MS);

export function isValidDateString(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const ms = toUtc(value);
  // Rejects impossible dates such as 2026-13-01 (NaN) or 2026-02-30 (rolls over to March)
  return !Number.isNaN(ms) && fromUtc(ms) === value;
}

// Accepts 2027-01-26 or 2027/1/26
export function normalizeDateString(value: string): string | null {
  const match = value.trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (!match) return null;
  const date = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
  return isValidDateString(date) ? date : null;
}

// Last day of an N-month period starting on `startDate`: Oct 27 + 3 months ends Jan 26.
// When the target month is shorter (Jan 31 + 1 month), the period ends on its last day.
export function getEndDateAfterMonths(startDate: string, months: number): string {
  const [y, m, d] = startDate.split('-').map(Number);
  const daysInTarget = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  const target = Date.UTC(y, m - 1 + months, Math.min(d, daysInTarget));
  return fromUtc(d > daysInTarget ? target : target - DAY_MS);
}

// Days charged from a fixed origin (1970-01-01) through `date`, stopping after the end date.
// Charges are rounded on this running total, so a daily cost below ¥0.5 still adds up over time
export function getChargedDaysThrough(endDate: string | undefined, date: string): number {
  const days = daysBetween('1970-01-01', date);
  return endDate ? Math.min(days, daysBetween('1970-01-01', endDate)) : days;
}

export const isSubscriptionExpired = (subscription: { endDate?: string }, today: string) =>
  !!subscription.endDate && subscription.endDate < today;

// Days left including today, so the last day shows "1 day left"
export const getRemainingDays = (endDate: string, today: string) => daysBetween(today, endDate) + 1;

export const formatEndDate = (endDate: string) => endDate.replace(/-/g, '/');

export function describeEndDate(endDate: string, today: string): string {
  const days = getRemainingDays(endDate, today);
  return `Ends ${formatEndDate(endDate)} · ${days} day${days === 1 ? '' : 's'} left`;
}

// End date chosen in a form: undefined for no end, null while the input is invalid
export function resolveEndDate(mode: EndMode, months: string, date: string, today: string): string | undefined | null {
  if (mode === 'none') return undefined;
  if (mode === 'months') {
    const count = Number(months);
    if (!Number.isInteger(count) || count < 1 || count > MAX_SUBSCRIPTION_MONTHS) return null;
    return getEndDateAfterMonths(today, count);
  }
  return isValidDateString(date) && date >= today ? date : null;
}
