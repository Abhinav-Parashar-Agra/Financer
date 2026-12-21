import { describe, expect, it } from 'vitest';

import {
  isMoneyString,
  paiseToDecimalString,
  parseMoneyToPaise,
  parseRequestMoneyToPaise,
} from './money';

describe('exact money adapters', () => {
  it('parses canonical API decimal strings into integer paise without floats', () => {
    expect(parseMoneyToPaise('1250.50')).toBe(125050);
    expect(parseMoneyToPaise('0.01')).toBe(1);
    expect(parseMoneyToPaise('600')).toBe(60000);
    expect(parseMoneyToPaise('0.10')).toBe(10);
    expect(parseMoneyToPaise('10000000.00')).toBe(1_000_000_000);
    expect(parseMoneyToPaise('-50.00')).toBe(-5000);
    expect(parseMoneyToPaise('-0.01')).toBe(-1);
  });

  it('rejects over-precise, malformed or non-string money values', () => {
    expect(() => parseMoneyToPaise('1.234')).toThrow();
    expect(() => parseMoneyToPaise('1,250.50')).toThrow();
    expect(() => parseMoneyToPaise('₹10')).toThrow();
    expect(() => parseMoneyToPaise('')).toThrow();
    expect(() => parseMoneyToPaise(100 as unknown as string)).toThrow();
    expect(parseRequestMoneyToPaise('1.234')).toBeNull();
    expect(parseRequestMoneyToPaise('-5.00')).toBeNull();
    expect(parseRequestMoneyToPaise(' 5.00 ')).toBeNull();
    expect(isMoneyString('12.30')).toBe(true);
    expect(isMoneyString(12.3)).toBe(false);
  });

  it('formats integer paise as canonical two-decimal strings', () => {
    expect(paiseToDecimalString(125050)).toBe('1250.50');
    expect(paiseToDecimalString(1)).toBe('0.01');
    expect(paiseToDecimalString(0)).toBe('0.00');
    expect(paiseToDecimalString(-5000)).toBe('-50.00');
    expect(paiseToDecimalString(1_000_000_000)).toBe('10000000.00');
  });

  it('round-trips every value from 0 to 10000 paise plus boundary values', () => {
    for (let paise = 0; paise <= 10_000; paise += 1) {
      expect(parseMoneyToPaise(paiseToDecimalString(paise))).toBe(paise);
    }
    for (const paise of [99, 100, 101, 999_999, 1_000_000_000, -123_45]) {
      expect(parseMoneyToPaise(paiseToDecimalString(paise))).toBe(paise);
    }
  });
});
