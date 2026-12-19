import type { FinancialPeriod } from '@/types/finance';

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

const pad = (value: number) => String(value).padStart(2, '0');

function parsePeriodId(periodId: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(periodId);
  if (!match) {
    throw new Error(`Invalid financial period id: "${periodId}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new Error(`Invalid financial period month: "${periodId}"`);
  }
  return { year, month };
}

/** Shift a period id by a number of months (negative values move backwards). */
export function shiftPeriodId(periodId: string, deltaMonths: number): string {
  const { year, month } = parsePeriodId(periodId);
  const zeroBased = year * 12 + (month - 1) + deltaMonths;
  const nextYear = Math.floor(zeroBased / 12);
  const nextMonth = (zeroBased % 12) + 1;
  return `${nextYear}-${pad(nextMonth)}`;
}

/**
 * Return the financial period id that contains a calendar date.
 * Days 1–3 belong to the period that began on the 4th of the previous month;
 * days 4 onward belong to the period beginning on the 4th of that month.
 */
export function periodIdForDateString(dateString: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (!match) {
    throw new Error(`Invalid date string: "${dateString}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (day >= FINANCIAL_CYCLE_START_DAY) {
    return `${year}-${pad(month)}`;
  }
  return shiftPeriodId(`${year}-${pad(month)}`, -1);
}

/** Return the financial period id for a JS Date, using its local calendar day. */
export function financialPeriodIdForDate(date: Date): string {
  const dateString = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return periodIdForDateString(dateString);
}

/** Build the full descriptor for a period id such as "2026-12". */
export function buildFinancialPeriod(periodId: string): FinancialPeriod {
  const { year, month } = parsePeriodId(periodId);
  const nextPeriodId = shiftPeriodId(periodId, 1);
  const next = parsePeriodId(nextPeriodId);

  const startDate = `${year}-${pad(month)}-04`;
  const endDate = `${next.year}-${pad(next.month)}-03`;
  const endMonthShort = MONTHS_SHORT[next.month - 1];

  return {
    id: periodId,
    startDate,
    endDate,
    label: `${MONTHS_LONG[month - 1]} ${year}`,
    rangeLabel: `4 ${MONTHS_SHORT[month - 1]} ${year} – 3 ${endMonthShort} ${next.year}`,
    shortLabel: `4 ${MONTHS_SHORT[month - 1]} – 3 ${endMonthShort}`,
  };
}

/** Build a chronological list of periods ending at `endPeriodId`. */
export function buildPeriodRange(endPeriodId: string, count: number): FinancialPeriod[] {
  return Array.from({ length: count }, (_, index) =>
    buildFinancialPeriod(shiftPeriodId(endPeriodId, index - (count - 1))),
  );
}

/** Get the financial period descriptor containing a JS Date (local calendar). */
export function getFinancialPeriodForDate(date: Date): FinancialPeriod {
  return buildFinancialPeriod(financialPeriodIdForDate(date));
}

/** Whether a YYYY-MM-DD date falls inside a period's inclusive date range. */
export function isDateInPeriod(dateString: string, period: FinancialPeriod): boolean {
  return dateString >= period.startDate && dateString <= period.endDate;
}

/** Human label for a period id, without constructing the full descriptor. */
export function periodLabel(periodId: string): string {
  const { year, month } = parsePeriodId(periodId);
  return `${MONTHS_LONG[month - 1]} ${year}`;
}

/** Short month + year label, e.g. "Dec 2026". */
export function periodMonthYear(periodId: string): string {
  const { year, month } = parsePeriodId(periodId);
  return `${MONTHS_SHORT[month - 1]} ${year}`;
}

/** Short month only, e.g. "Dec". */
export function periodMonthShort(periodId: string): string {
  const { month } = parsePeriodId(periodId);
  return MONTHS_SHORT[month - 1];
}
