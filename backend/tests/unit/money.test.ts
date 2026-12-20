import { describe, expect, it } from 'vitest';
import { formatPaise, parseMoneyString } from '../../src/utils/money.js';

const MAX = 1_000_000_000n; // ₹1,00,00,000 in paise

function parseOk(raw: string, allowZero = false): bigint {
  const result = parseMoneyString(raw, { maxPaise: MAX, allowZero });
  if (!result.ok) throw new Error(`expected "${raw}" to parse: ${result.message}`);
  return result.paise;
}

function parseFail(raw: unknown, allowZero = false) {
  return parseMoneyString(raw, { maxPaise: MAX, allowZero });
}

describe('money parsing (integer paise, no floating point)', () => {
  it('parses ₹100.00, ₹0.01 and ₹999999.99 exactly', () => {
    expect(parseOk('100.00')).toBe(10_000n);
    expect(parseOk('0.01')).toBe(1n);
    expect(parseOk('999999.99')).toBe(99_999_999n);
  });

  it('handles one decimal, no decimal, and leading zeros without rounding', () => {
    expect(parseOk('1.1')).toBe(110n);
    expect(parseOk('1.10')).toBe(110n);
    expect(parseOk('1250')).toBe(125_000n);
    expect(parseOk('1250.5')).toBe(125_050n);
    expect(parseOk('00012.50')).toBe(1_250n);
    expect(parseOk('0.10')).toBe(10n);
  });

  it('rejects more than two decimal places instead of rounding', () => {
    const result = parseFail('1.234');
    expect(result).toMatchObject({ ok: false, reason: 'TOO_MANY_DECIMALS' });
    expect(parseFail('0.001')).toMatchObject({ ok: false, reason: 'TOO_MANY_DECIMALS' });
    expect(parseFail('10.000')).toMatchObject({ ok: false, reason: 'TOO_MANY_DECIMALS' });
  });

  it('rejects negative values', () => {
    expect(parseFail('-1.00')).toMatchObject({ ok: false, reason: 'NEGATIVE' });
    expect(parseFail('-0.01')).toMatchObject({ ok: false, reason: 'NEGATIVE' });
    expect(parseFail('-0.00')).toMatchObject({ ok: false, reason: 'NEGATIVE' });
  });

  it('rejects zero unless explicitly allowed', () => {
    expect(parseFail('0')).toMatchObject({ ok: false, reason: 'ZERO' });
    expect(parseFail('0.00')).toMatchObject({ ok: false, reason: 'ZERO' });
    expect(parseOk('0', true)).toBe(0n);
    expect(parseOk('0.00', true)).toBe(0n);
  });

  it('rejects malformed strings and non-string JSON types', () => {
    for (const raw of ['', ' ', '1.', '.5', '1,000.00', '₹100', '1e3', 'abc', '1.2.3', '+1.00', ' 1.00', '1.00 ']) {
      expect(parseFail(raw)).toMatchObject({ ok: false, reason: 'MALFORMED' });
    }
    for (const raw of [100, 100.5, null, undefined, {}, [], true]) {
      expect(parseFail(raw)).toMatchObject({ ok: false, reason: 'MALFORMED' });
    }
  });

  it('enforces the configurable maximum without overflow', () => {
    expect(parseOk('10000000.00')).toBe(MAX); // exactly ₹1,00,00,000
    expect(parseFail('10000000.01')).toMatchObject({ ok: false, reason: 'TOO_LARGE' });
    expect(parseFail('999999999999999999999999')).toMatchObject({ ok: false, reason: 'TOO_LARGE' });

    const smallMax = parseMoneyString('100.01', { maxPaise: 10_000n });
    expect(smallMax).toMatchObject({ ok: false, reason: 'TOO_LARGE' });
    expect(parseMoneyString('100.00', { maxPaise: 10_000n })).toEqual({ ok: true, paise: 10_000n });
  });
});

describe('money formatting and JSON serialization', () => {
  it('formats paise as canonical decimal strings', () => {
    expect(formatPaise(0n)).toBe('0.00');
    expect(formatPaise(1n)).toBe('0.01');
    expect(formatPaise(10n)).toBe('0.10');
    expect(formatPaise(10_000n)).toBe('100.00');
    expect(formatPaise(125_050n)).toBe('1250.50');
    expect(formatPaise(99_999_999n)).toBe('999999.99');
    expect(formatPaise(1_000_000_000n)).toBe('10000000.00');
  });

  it('formats negative balances with a leading minus', () => {
    expect(formatPaise(-1n)).toBe('-0.01');
    expect(formatPaise(-50_000n)).toBe('-500.00');
    expect(formatPaise(-125_050n)).toBe('-1250.50');
  });

  it('round-trips through parse without losing precision', () => {
    for (const raw of ['0.01', '0.10', '100.00', '1250.50', '999999.99']) {
      expect(formatPaise(parseOk(raw))).toBe(raw);
    }
  });

  it('serializes to JSON as strings, never BigInt or float', () => {
    const payload = { amount: formatPaise(125_050n), balance: formatPaise(-500n) };
    const json = JSON.stringify(payload);
    expect(json).toBe('{"amount":"1250.50","balance":"-5.00"}');
    expect(JSON.parse(json)).toEqual({ amount: '1250.50', balance: '-5.00' });
    // Raw BigInt would throw — this is why serializers format every amount.
    expect(() => JSON.stringify({ amount: 125_050n })).toThrow(TypeError);
  });
});
