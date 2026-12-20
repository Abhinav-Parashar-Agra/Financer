/**
 * Money utilities — integer paise only.
 *
 * Financial amounts never pass through JavaScript floating point. API input is
 * a decimal string ("1250.50") that is parsed with BigInt; API output is always
 * a canonical decimal string with exactly two fractional digits ("1250.50").
 */

export type MoneyParseFailure = 'MALFORMED' | 'NEGATIVE' | 'TOO_MANY_DECIMALS' | 'ZERO' | 'TOO_LARGE';

export type MoneyParseResult =
  | { ok: true; paise: bigint }
  | { ok: false; reason: MoneyParseFailure; message: string };

export interface MoneyParseOptions {
  /** Whether "0.00" is accepted. Defaults to false. */
  allowZero?: boolean;
  /** Largest accepted amount, in paise (inclusive). */
  maxPaise: bigint;
}

const DECIMAL_PATTERN = /^\d+(\.\d+)?$/;
const MAX_WHOLE_DIGITS = 15;

function fail(reason: MoneyParseFailure, message: string): MoneyParseResult {
  return { ok: false, reason, message };
}

/**
 * Parse a decimal money string into integer paise without floating point.
 * Rejects malformed input, negative values, more than two decimal places,
 * zero (unless allowed) and values above `maxPaise`. Never rounds.
 */
export function parseMoneyString(raw: unknown, options: MoneyParseOptions): MoneyParseResult {
  if (typeof raw !== 'string') {
    return fail('MALFORMED', 'Amount must be a decimal string such as "1250.50".');
  }
  if (raw.length === 0 || raw.length > 40) {
    return fail('MALFORMED', 'Amount must be a decimal string such as "1250.50".');
  }
  if (raw.startsWith('-')) {
    return fail('NEGATIVE', 'Amount cannot be negative.');
  }
  if (!DECIMAL_PATTERN.test(raw)) {
    return fail(
      'MALFORMED',
      'Amount must be a positive decimal string with up to two decimal places (for example "1250.50").',
    );
  }

  const [wholePart, fractionPart = ''] = raw.split('.');
  if (fractionPart.length > 2) {
    return fail('TOO_MANY_DECIMALS', 'Amount cannot have more than two decimal places.');
  }

  const whole = wholePart.replace(/^0+(?=\d)/, '');
  if (whole.length > MAX_WHOLE_DIGITS) {
    return fail('TOO_LARGE', 'Amount exceeds the maximum allowed value.');
  }

  const paise = BigInt(whole) * 100n + BigInt(fractionPart.padEnd(2, '0'));
  if (paise === 0n && options.allowZero !== true) {
    return fail('ZERO', 'Amount must be greater than zero.');
  }
  if (paise > options.maxPaise) {
    return fail(
      'TOO_LARGE',
      `Amount exceeds the maximum allowed value of ${formatPaise(options.maxPaise)}.`,
    );
  }

  return { ok: true, paise };
}

/** Format integer paise as a canonical decimal string with two decimals. */
export function formatPaise(paise: bigint): string {
  const negative = paise < 0n;
  const absolute = negative ? -paise : paise;
  const whole = absolute / 100n;
  const fraction = absolute % 100n;
  return `${negative ? '-' : ''}${whole.toString()}.${fraction.toString().padStart(2, '0')}`;
}

/** Absolute value for bigint without relying on floating point. */
export function absBigInt(value: bigint): bigint {
  return value < 0n ? -value : value;
}

/** Sum a list of bigint values. */
export function sumBigInt(values: readonly bigint[]): bigint {
  return values.reduce((total, value) => total + value, 0n);
}
