/**
 * Formatting and parsing helpers.
 * Money always enters and leaves these helpers as integer paise.
 */

const inrWhole = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const inrExact = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Format paise as Indian rupees, e.g. ₹46,210 or ₹46,210.00. */
export function formatINR(paise: number, options: { decimals?: boolean } = {}): string {
  const rupees = paise / 100;
  return options.decimals ? inrExact.format(rupees) : inrWhole.format(rupees);
}

/** Compact axis label, e.g. ₹34k or ₹1.2L. */
export function formatCompactINR(paise: number): string {
  const rupees = paise / 100;
  const abs = Math.abs(rupees);
  if (abs >= 1_00_00_000) {
    return `₹${trimZero(rupees / 1_00_00_000)}Cr`;
  }
  if (abs >= 1_00_000) {
    return `₹${trimZero(rupees / 1_00_000)}L`;
  }
  if (abs >= 1_000) {
    return `₹${trimZero(rupees / 1_000)}k`;
  }
  return `₹${Math.round(rupees)}`;
}

function trimZero(value: number): string {
  return value.toFixed(1).replace(/\.0$/, '');
}

/** Format a fraction (0.82 → "82%", 1.16 → "116%"). */
export function formatPercent(fraction: number, decimals = 0): string {
  if (!Number.isFinite(fraction)) return '0%';
  return `${(fraction * 100).toFixed(decimals)}%`;
}

/** Format an editable rupee amount without unnecessary trailing zeros. */
export function formatEditableAmount(paise: number): string {
  const rupees = paise / 100;
  return paise % 100 === 0 ? String(rupees) : rupees.toFixed(2);
}

/**
 * Parse a user-entered rupee amount into integer paise.
 * Accepts optional commas, a leading ₹ and up to two decimal places.
 * Returns null for anything malformed.
 */
export function parseAmountToPaise(raw: string): number | null {
  const cleaned = raw.replace(/[₹,\s]/g, '');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const [wholePart, fractionPart = ''] = cleaned.split('.');
  const whole = Number(wholePart);
  const fraction = Number(fractionPart.padEnd(2, '0'));
  const paise = whole * 100 + fraction;
  return Number.isSafeInteger(paise) ? paise : null;
}

/** Largest single entry allowed from the UI: ₹1,00,00,000 (one crore). */
export const MAX_AMOUNT_PAISE = 1_00_00_000 * 100;

export function paiseToRupees(paise: number): number {
  return paise / 100;
}

const dateMediumFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});

const dateShortFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Kolkata',
});

const dateLongFormatter = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
});

function parseLedgerDate(iso: string): Date {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

/** "6 Dec 2026" */
export function formatDate(iso: string): string {
  return dateMediumFormatter.format(parseLedgerDate(iso));
}

/** "6 Dec" */
export function formatDateShort(iso: string): string {
  return dateShortFormatter.format(parseLedgerDate(iso));
}

/** "Saturday, 19 December 2026" */
export function formatDateLong(iso: string): string {
  return dateLongFormatter.format(parseLedgerDate(iso));
}

/** "19 Dec, 9:30 am" — used in notification lists. */
export function formatDateTime(iso: string): string {
  return dateTimeFormatter.format(parseLedgerDate(iso));
}

/** The YYYY-MM-DD portion of a ledger timestamp (already stored in IST). */
export function dateInputFromIso(iso: string): string {
  return iso.slice(0, 10);
}

/** Build a ledger timestamp from a YYYY-MM-DD input and optional IST time. */
export function occurredAtFromDateInput(dateString: string, time = '12:00'): string {
  return `${dateString}T${time}:00+05:30`;
}

/** Initials for avatars: "Aarav Mehta" → "AM". */
export function initialsOf(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'F';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** Capitalise the first letter, leaving the rest untouched. */
export function capitalize(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Convert a percentage fraction into a clamped width string for progress bars. */
export function progressWidth(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return '0%';
  return `${Math.min(ratio, 1) * 100}%`;
}
