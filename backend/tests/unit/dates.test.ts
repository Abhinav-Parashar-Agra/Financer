import { describe, expect, it } from 'vitest';
import {
  fromDateOnly,
  isDateWithinPeriod,
  isValidDateString,
  isValidPeriodKey,
  isValidTimeZone,
  parseDateString,
  periodBounds,
  periodKeyForDate,
  periodLabel,
  periodRangeLabel,
  shiftPeriodKey,
  toDateOnly,
  todayInTimeZone,
} from '../../src/utils/dates.js';

describe('calendar validation', () => {
  it('accepts real dates including leap day and rejects impossible dates', () => {
    expect(isValidDateString('2024-02-29')).toBe(true);
    expect(isValidDateString('2026-12-19')).toBe(true);
    expect(isValidDateString('2025-02-29')).toBe(false);
    expect(isValidDateString('2026-02-30')).toBe(false);
    expect(isValidDateString('2026-04-31')).toBe(false);
    expect(isValidDateString('2026-13-01')).toBe(false);
    expect(isValidDateString('2026-00-10')).toBe(false);
    expect(isValidDateString('2026-1-1')).toBe(false);
    expect(isValidDateString('19-12-2026')).toBe(false);
    expect(isValidDateString('2026-12-19T00:00:00Z')).toBe(false);
    expect(parseDateString('2026-12-19')).toEqual({ year: 2026, month: 12, day: 19 });
  });

  it('round-trips calendar dates through UTC-midnight Date without timezone drift', () => {
    expect(fromDateOnly(toDateOnly('2026-12-31'))).toBe('2026-12-31');
    expect(fromDateOnly(toDateOnly('2024-02-29'))).toBe('2024-02-29');
    expect(toDateOnly('2026-12-04').toISOString()).toBe('2026-12-04T00:00:00.000Z');
    expect(() => toDateOnly('2026-02-30')).toThrow(RangeError);
  });
});

describe('4th-to-3rd financial periods', () => {
  it('assigns the 3rd to the previous period and the 4th to the new one', () => {
    expect(periodKeyForDate('2027-01-03')).toBe('2026-12');
    expect(periodKeyForDate('2027-01-04')).toBe('2027-01');
    expect(periodKeyForDate('2026-12-03')).toBe('2026-11');
    expect(periodKeyForDate('2026-12-04')).toBe('2026-12');
    expect(periodKeyForDate('2026-12-19')).toBe('2026-12');
  });

  it('handles December/January rollover in both directions', () => {
    expect(periodKeyForDate('2027-01-01')).toBe('2026-12');
    expect(periodKeyForDate('2027-12-31')).toBe('2027-12');
    expect(shiftPeriodKey('2026-12', 1)).toBe('2027-01');
    expect(shiftPeriodKey('2027-01', -1)).toBe('2026-12');
    expect(shiftPeriodKey('2026-01', -1)).toBe('2025-12');
    expect(shiftPeriodKey('2026-12', 13)).toBe('2028-01');
    expect(shiftPeriodKey('2026-12', -24)).toBe('2024-12');
    expect(periodKeyForDate('2027-01-02')).toBe('2026-12');
  });

  it('handles February boundaries and leap years', () => {
    expect(periodBounds('2026-01')).toEqual({
      periodKey: '2026-01',
      startDate: '2026-01-04',
      endDate: '2026-02-03',
    });
    expect(periodBounds('2024-01')).toEqual({
      periodKey: '2024-01',
      startDate: '2024-01-04',
      endDate: '2024-02-03',
    });
    expect(periodBounds('2024-02')).toEqual({
      periodKey: '2024-02',
      startDate: '2024-02-04',
      endDate: '2024-03-03',
    });
    // 2024 is a leap year: 29 Feb belongs to the February period, 1 Mar too.
    expect(periodKeyForDate('2024-02-29')).toBe('2024-02');
    expect(periodKeyForDate('2024-03-03')).toBe('2024-02');
    expect(periodKeyForDate('2024-03-04')).toBe('2024-03');
    // 2026 is not a leap year.
    expect(periodKeyForDate('2026-02-28')).toBe('2026-02');
    expect(periodKeyForDate('2026-03-03')).toBe('2026-02');
    expect(periodKeyForDate('2026-03-04')).toBe('2026-03');
    // 2100 is not a leap year (century rule).
    expect(isValidDateString('2100-02-29')).toBe(false);
    expect(isValidDateString('2000-02-29')).toBe(true);
  });

  it('builds bounds, labels and inclusive range checks', () => {
    expect(periodBounds('2026-12')).toEqual({
      periodKey: '2026-12',
      startDate: '2026-12-04',
      endDate: '2027-01-03',
    });
    expect(periodLabel('2026-12')).toBe('December 2026');
    expect(periodRangeLabel('2026-12')).toBe('4 Dec 2026 – 3 Jan 2027');
    expect(periodKeyForDate('2026-12-04')).toBe('2026-12');
    const bounds = periodBounds('2026-12');
    expect(isDateWithinPeriod('2026-12-04', bounds.startDate, bounds.endDate)).toBe(true);
    expect(isDateWithinPeriod('2027-01-03', bounds.startDate, bounds.endDate)).toBe(true);
    expect(isDateWithinPeriod('2026-12-03', bounds.startDate, bounds.endDate)).toBe(false);
    expect(isDateWithinPeriod('2027-01-04', bounds.startDate, bounds.endDate)).toBe(false);
  });

  it('rejects invalid period keys and dates instead of guessing', () => {
    expect(isValidPeriodKey('2026-12')).toBe(true);
    expect(isValidPeriodKey('2026-13')).toBe(false);
    expect(isValidPeriodKey('2026-1')).toBe(false);
    expect(isValidPeriodKey('2026-00')).toBe(false);
    expect(() => periodBounds('2026-13')).toThrow(RangeError);
    expect(() => shiftPeriodKey('bad', 1)).toThrow(RangeError);
    expect(() => periodKeyForDate('2026-02-30')).toThrow(RangeError);
  });
});

describe('timezone-aware "today"', () => {
  it('uses the user timezone, not UTC or the server timezone', () => {
    // 2026-12-31 20:00 UTC is already 2027-01-01 01:30 in Asia/Kolkata.
    const instant = new Date('2026-12-31T20:00:00.000Z');
    expect(todayInTimeZone(instant, 'Asia/Kolkata')).toBe('2027-01-01');
    expect(todayInTimeZone(instant, 'UTC')).toBe('2026-12-31');
    expect(todayInTimeZone(instant, 'America/New_York')).toBe('2026-12-31');
    // 2026-12-31 19:00 UTC is 2027-01-01 00:30 IST.
    expect(todayInTimeZone(new Date('2026-12-31T19:00:00.000Z'), 'Asia/Kolkata')).toBe('2027-01-01');
    expect(todayInTimeZone(new Date('2026-12-31T18:29:00.000Z'), 'Asia/Kolkata')).toBe('2026-12-31');
  });

  it('validates IANA timezone names', () => {
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('America/New_York')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
  });
});
