/**
 * Exact money adapters between the backend's decimal rupee strings and the
 * frontend's integer paise. No floating-point arithmetic is used.
 */

const DECIMAL_STRING = /^(-)?(\d+)(?:\.(\d{1,2}))?$/;
const NON_NEGATIVE_DECIMAL_STRING = /^(\d+)(?:\.(\d{1,2}))?$/;

function parseParts(wholePart: string, fractionPart: string | undefined): number {
  if (wholePart.length > 15) return Number.NaN;
  const whole = Number(wholePart);
  const fraction = Number((fractionPart ?? '').padEnd(2, '0'));
  const paise = whole * 100 + fraction;
  return Number.isSafeInteger(paise) ? paise : Number.NaN;
}

/** Parse a response money string such as "1250.50" or "-50.00" into integer paise. */
export function parseMoneyToPaise(value: string): number {
  if (typeof value !== 'string') {
    throw new Error('Invalid money value received from the API: expected a decimal string.');
  }
  const match = DECIMAL_STRING.exec(value);
  if (!match) {
    throw new Error(`Invalid money value received from the API: "${value}"`);
  }
  const paise = parseParts(match[2], match[3]);
  if (!Number.isSafeInteger(paise)) {
    throw new Error('Money value is outside the safe integer range.');
  }
  return match[1] === '-' ? -paise : paise;
}

/** Parse a request money string; only non-negative values without signs are accepted. */
export function parseRequestMoneyToPaise(value: string): number | null {
  const match = NON_NEGATIVE_DECIMAL_STRING.exec(value);
  if (!match) return null;
  const paise = parseParts(match[1], match[2]);
  return Number.isSafeInteger(paise) ? paise : null;
}

/** Format finite integer paise as a canonical two-decimal API string ("-240.00"). */
export function paiseToDecimalString(paise: number): string {
  if (!Number.isSafeInteger(paise)) {
    throw new Error('Paise must be a safe integer.');
  }
  const sign = paise < 0 ? '-' : '';
  const absolute = Math.abs(paise);
  const whole = Math.floor(absolute / 100);
  const fraction = absolute % 100;
  return `${sign}${whole}.${String(fraction).padStart(2, '0')}`;
}

/** Safe boolean helper for response money values. */
export function isMoneyString(value: unknown): value is string {
  return typeof value === 'string' && DECIMAL_STRING.test(value);
}
