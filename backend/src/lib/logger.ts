/**
 * Structured JSON logger with explicit redaction.
 *
 * - Never logs request bodies, query strings or headers.
 * - Redacts keys that look like credentials/tokens and scrubs connection
 *   strings and bearer tokens inside arbitrary strings.
 * - Handles BigInt/Error safely so logging can never crash a request.
 */
import type { LogLevel } from '../config/env.js';

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  silent: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
};

const SENSITIVE_KEY_PATTERN =
  /authorization|cookie|set-cookie|password|passwd|secret|token|api[-_]?key|database[-_]?url|connection[-_]?string|private[-_]?key/i;

const CONNECTION_STRING_PATTERN = /(postgres(?:ql)?:\/\/)([^:@/\s]+)(?::([^@/\s]*))?@/gi;
const BEARER_PATTERN = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi;
const REDACTED = '[REDACTED]';

export function sanitizeString(value: string): string {
  return value
    .replace(CONNECTION_STRING_PATTERN, (_match, scheme: string, user: string) => {
      return `${scheme}${user}:${REDACTED}@`;
    })
    .replace(BEARER_PATTERN, (_match, scheme: string) => `${scheme} ${REDACTED}`);
}

export function redactValue(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return sanitizeString(value);
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'function' || typeof value === 'symbol') return undefined;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) {
    const result: Record<string, unknown> = {
      name: value.name,
      message: sanitizeString(value.message),
    };
    const maybeCode = (value as { code?: unknown }).code;
    if (typeof maybeCode === 'string') result.code = maybeCode;
    return result;
  }
  if (depth >= 5) return '[TRUNCATED]';
  if (typeof value === 'object') {
    if (seen.has(value)) return '[CIRCULAR]';
    seen.add(value);
    if (Array.isArray(value)) {
      return value.slice(0, 50).map((item) => redactValue(item, depth + 1, seen));
    }
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      output[key] = SENSITIVE_KEY_PATTERN.test(key)
        ? REDACTED
        : redactValue(entry, depth + 1, seen);
    }
    return output;
  }
  return String(value);
}

export interface Logger {
  error(fields: Record<string, unknown>, message: string): void;
  warn(fields: Record<string, unknown>, message: string): void;
  info(fields: Record<string, unknown>, message: string): void;
  debug(fields: Record<string, unknown>, message: string): void;
}

export interface LogSink {
  write(line: string): void;
}

const defaultSink: LogSink = {
  write(line: string) {
    process.stdout.write(`${line}\n`);
  },
};

export function createLogger(level: LogLevel, sink: LogSink = defaultSink): Logger {
  const threshold = LEVEL_WEIGHT[level];

  const emit = (entryLevel: Exclude<LogLevel, 'silent'>, fields: Record<string, unknown>, message: string): void => {
    if (LEVEL_WEIGHT[entryLevel] > threshold) return;
    const safeFields = (redactValue(fields) ?? {}) as Record<string, unknown>;
    const record = {
      level: entryLevel,
      time: new Date().toISOString(),
      msg: sanitizeString(message),
      ...safeFields,
    };
    try {
      sink.write(JSON.stringify(record));
    } catch {
      // Logging must never crash a request.
      sink.write(
        JSON.stringify({ level: entryLevel, time: new Date().toISOString(), msg: sanitizeString(message) }),
      );
    }
  };

  return {
    error: (fields, message) => emit('error', fields, message),
    warn: (fields, message) => emit('warn', fields, message),
    info: (fields, message) => emit('info', fields, message),
    debug: (fields, message) => emit('debug', fields, message),
  };
}

export const silentLogger: Logger = createLogger('silent');
