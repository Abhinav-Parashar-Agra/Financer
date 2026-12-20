/**
 * Calendar-date and financial-period math.
 *
 * All helpers are pure and timezone-explicit:
 * - Calendar dates are `YYYY-MM-DD` strings and are validated against the real
 *   Gregorian calendar (including leap years).
 * - Financial periods start on the 4th of a month and end on the 3rd of the
 *   next month. Days 1–3 belong to the previous month's period.
 * - "Today" is resolved in the user's configured IANA timezone, never the
 *   server's local timezone or UTC date.
 */

export const FINANCIAL_CYCLE_START_DAY = 4;

const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const pad2 = (value: number): string => String(value).padStart(2, '0');

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

/** Parse a strict `YYYY-MM-DD` calendar date. Returns null for impossible dates. */
export function parseDateString(value: unknown): DateParts | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (year < 1900 || year > 2999 || month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function isValidDateString(value: unknown): value is string {
  return parseDateString(value) !== null;
}

export function formatDateParts(parts: DateParts): string {
  return `${String(parts.year).padStart(4, '0')}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

/** Convert a validated calendar date to the UTC-midnight Date used for PostgreSQL DATE columns. */
export function toDateOnly(value: string): Date {
  const parts = parseDateString(value);
  if (!parts) throw new RangeError(`Invalid calendar date: "${String(value)}"`);
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

/** Convert a PostgreSQL DATE (read by Prisma as UTC midnight) back to `YYYY-MM-DD`. */
export function fromDateOnly(date: Date): string {
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/** Validate an IANA timezone name. */
export function isValidTimeZone(timeZone: string): boolean {
  if (typeof timeZone !== 'string' || timeZone.length === 0 || timeZone.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = dateFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    dateFormatters.set(timeZone, formatter);
  }
  return formatter;
}

/** Calendar date `YYYY-MM-DD` of an instant in the given IANA timezone. */
export function todayInTimeZone(now: Date, timeZone: string): string {
  const parts = formatterFor(timeZone).formatToParts(now);
  let year = '';
  let month = '';
  let day = '';
  for (const part of parts) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'day') day = part.value;
  }
  return `${year.padStart(4, '0')}-${month}-${day}`;
}

export function isValidPeriodKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** Shift a period key such as "2026-12" by whole months. */
export function shiftPeriodKey(periodKey: string, deltaMonths: number): string {
  if (!isValidPeriodKey(periodKey)) {
    throw new RangeError(`Invalid period key: "${String(periodKey)}"`);
  }
  const year = Number(periodKey.slice(0, 4));
  const month = Number(periodKey.slice(5, 7));
  const zeroBased = year * 12 + (month - 1) + deltaMonths;
  const nextYear = Math.floor(zeroBased / 12);
  const nextMonth = ((zeroBased % 12) + 12) % 12 + 1;
  return `${String(nextYear).padStart(4, '0')}-${pad2(nextMonth)}`;
}

/**
 * Financial period key containing a calendar date.
 * Days 1–3 belong to the previous month's period; days 4–31 to this month's.
 */
export function periodKeyForDate(dateString: string): string {
  const parts = parseDateString(dateString);
  if (!parts) throw new RangeError(`Invalid calendar date: "${String(dateString)}"`);
  const currentKey = `${String(parts.year).padStart(4, '0')}-${pad2(parts.month)}`;
  if (parts.day >= FINANCIAL_CYCLE_START_DAY) return currentKey;
  return shiftPeriodKey(currentKey, -1);
}

export interface PeriodBounds {
  periodKey: string;
  startDate: string;
  endDate: string;
}

/** Deterministic start/end dates for a period key: 4th of month → 3rd of next month. */
export function periodBounds(periodKey: string): PeriodBounds {
  if (!isValidPeriodKey(periodKey)) {
    throw new RangeError(`Invalid period key: "${String(periodKey)}"`);
  }
  const nextKey = shiftPeriodKey(periodKey, 1);
  return {
    periodKey,
    startDate: `${periodKey}-04`,
    endDate: `${nextKey}-03`,
  };
}

export function periodLabel(periodKey: string): string {
  if (!isValidPeriodKey(periodKey)) return periodKey;
  const year = Number(periodKey.slice(0, 4));
  const month = Number(periodKey.slice(5, 7));
  return `${MONTHS_LONG[month - 1]} ${year}`;
}

export function periodShortLabel(periodKey: string): string {
  if (!isValidPeriodKey(periodKey)) return periodKey;
  const month = Number(periodKey.slice(5, 7));
  return MONTHS_SHORT[month - 1] ?? periodKey;
}

/** Human range label, e.g. "4 Dec 2026 – 3 Jan 2027". */
export function periodRangeLabel(periodKey: string): string {
  if (!isValidPeriodKey(periodKey)) return periodKey;
  const bounds = periodBounds(periodKey);
  const startYear = Number(bounds.startDate.slice(0, 4));
  const startMonth = Number(bounds.startDate.slice(5, 7));
  const endYear = Number(bounds.endDate.slice(0, 4));
  const endMonth = Number(bounds.endDate.slice(5, 7));
  return `4 ${MONTHS_SHORT[startMonth - 1]} ${startYear} – 3 ${MONTHS_SHORT[endMonth - 1]} ${endYear}`;
}

/** Whether a calendar date falls inside the inclusive period bounds. */
export function isDateWithinPeriod(dateString: string, startDate: string, endDate: string): boolean {
  return dateString >= startDate && dateString <= endDate;
}

export function compareDateOnly(a: Date, b: Date): number {
  return a.getTime() - b.getTime();
}
