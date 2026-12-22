/**
 * Validated environment configuration.
 *
 * Security posture:
 * - Refuses incomplete or unsafe configuration instead of guessing.
 * - Binds to loopback by default; non-loopback requires an explicit flag.
 * - Refuses non-loopback databases unless explicitly allowed.
 * - Refuses to run NODE_ENV=test against a database not named *_test.
 * - Never prints secret values in error messages.
 */

export type NodeEnv = 'development' | 'test' | 'production';
export type LogLevel = 'silent' | 'error' | 'warn' | 'info' | 'debug';

export interface AppConfig {
  nodeEnv: NodeEnv;
  host: string;
  port: number;
  databaseUrl: string;
  databasePoolMax: number;
  databaseConnectTimeoutMs: number;
  databaseQueryTimeoutMs: number;
  dbHealthTimeoutMs: number;
  corsOrigins: string[];
  maxAmountRupees: bigint;
  maxAmountPaise: bigint;
  jsonBodyLimit: string;
  rateLimitEnabled: boolean;
  rateLimitWindowMs: number;
  rateLimitMax: number;
  rateLimitWriteMax: number;
  logLevel: LogLevel;
  allowNonLoopbackBind: boolean;
  allowRemoteDatabase: boolean;
  /** Owner profile used when bootstrapping an empty local database. */
  localOwnerEmail: string;
  localOwnerFullName: string;
}

export class ConfigError extends Error {
  readonly variables: string[];
  constructor(variables: string[], message: string) {
    super(message);
    this.name = 'ConfigError';
    this.variables = variables;
  }
}

const NODE_ENVS: readonly NodeEnv[] = ['development', 'test', 'production'];
const LOG_LEVELS: readonly LogLevel[] = ['silent', 'error', 'warn', 'info', 'debug'];
const DEFAULT_DEV_CORS = [
  'http://127.0.0.1:5173',
  'http://localhost:5173',
  'http://127.0.0.1:4173',
  'http://localhost:4173',
];
const PLACEHOLDER_PASSWORD = 'change-me-locally';
const MAX_ALLOWED_RUPEES = 1_000_000_000_000n; // 1 trillion rupees, far inside BIGINT paise
const MAX_BODY_BYTES = 1_048_576; // 1 MiB hard ceiling for JSON bodies
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_LOCAL_OWNER_EMAIL = 'aarav.mehta@example.com';
const DEFAULT_LOCAL_OWNER_NAME = 'Aarav Mehta';

export function isLoopbackHost(host: string): boolean {
  const normalized = host.trim().toLowerCase().replace(/^\[|\]$/g, '');
  return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '::1';
}

function describeRaw(error: unknown): string {
  // Deliberately never include raw environment values in config errors.
  return error instanceof Error ? error.message : String(error);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const problems: string[] = [];
  const badVariables = new Set<string>();

  const fail = (variable: string, message: string): void => {
    badVariables.add(variable);
    problems.push(`${variable}: ${message}`);
  };

  const readString = (name: string, fallback?: string): string | undefined => {
    const raw = env[name];
    if (raw === undefined) return fallback;
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : fallback;
  };

  const readEnum = <T extends string>(
    name: string,
    allowed: readonly T[],
    fallback: T,
  ): T => {
    const raw = readString(name, fallback) as string;
    if (!(allowed as readonly string[]).includes(raw)) {
      fail(name, `must be one of ${allowed.join(', ')}`);
      return fallback;
    }
    return raw as T;
  };

  const readBool = (name: string, fallback: boolean): boolean => {
    const raw = readString(name);
    if (raw === undefined) return fallback;
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    fail(name, 'must be "true" or "false"');
    return fallback;
  };

  const readInt = (name: string, fallback: number, min: number, max: number): number => {
    const raw = readString(name);
    if (raw === undefined) return fallback;
    if (!/^\d+$/.test(raw)) {
      fail(name, `must be an integer between ${min} and ${max}`);
      return fallback;
    }
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      fail(name, `must be an integer between ${min} and ${max}`);
      return fallback;
    }
    return value;
  };

  const nodeEnv = readEnum<NodeEnv>('NODE_ENV', NODE_ENVS, 'development');
  const host = readString('HOST', '127.0.0.1') as string;
  const port = readInt('PORT', 3001, 1, 65535);
  const allowNonLoopbackBind = readBool('ALLOW_NON_LOOPBACK_BIND', false);
  const allowRemoteDatabase = readBool('ALLOW_REMOTE_DATABASE', false);

  if (!isLoopbackHost(host) && !allowNonLoopbackBind) {
    fail(
      'HOST',
      'must be a loopback address (127.0.0.1, localhost or ::1) unless ALLOW_NON_LOOPBACK_BIND=true',
    );
  }

  // ── DATABASE_URL ──────────────────────────────────────────────────────────
  const databaseUrlRaw = readString('DATABASE_URL');
  let databaseUrl = '';
  if (!databaseUrlRaw) {
    fail('DATABASE_URL', 'is required (postgresql://user:password@127.0.0.1:5432/financer)');
  } else {
    try {
      const url = new URL(databaseUrlRaw);
      if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
        fail('DATABASE_URL', 'must use the postgresql:// scheme');
      } else if (!url.hostname) {
        fail('DATABASE_URL', 'must include a database host');
      } else if (!url.pathname || url.pathname === '/') {
        fail('DATABASE_URL', 'must include a database name');
      } else if (decodeURIComponent(url.password) === PLACEHOLDER_PASSWORD) {
        fail('DATABASE_URL', 'still uses the placeholder password from .env.example');
      } else if (!isLoopbackHost(url.hostname) && !allowRemoteDatabase) {
        fail(
          'DATABASE_URL',
          'must point to a loopback database host unless ALLOW_REMOTE_DATABASE=true',
        );
      } else {
        const databaseName = decodeURIComponent(url.pathname.replace(/^\//, ''));
        if (nodeEnv === 'test' && !/_test$/.test(databaseName)) {
          fail(
            'DATABASE_URL',
            'must point to an isolated test database whose name ends with "_test" when NODE_ENV=test',
          );
        }
        databaseUrl = databaseUrlRaw;
      }
    } catch (error) {
      fail('DATABASE_URL', `is not a valid URL (${describeRaw(error)})`);
    }
  }

  // ── CORS ──────────────────────────────────────────────────────────────────
  const corsRaw = env.CORS_ORIGINS;
  let corsOrigins: string[] = [];
  if (corsRaw === undefined) {
    if (nodeEnv === 'production') {
      fail('CORS_ORIGINS', 'is required in production (comma-separated exact origins)');
    } else {
      corsOrigins = [...DEFAULT_DEV_CORS];
    }
  } else {
    const entries = corsRaw
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
    if (entries.length === 0) {
      fail('CORS_ORIGINS', 'must contain at least one exact origin');
    }
    const unique = new Set<string>();
    for (const entry of entries) {
      if (entry.includes('*')) {
        fail('CORS_ORIGINS', 'wildcards are not allowed; list exact origins');
        continue;
      }
      try {
        const url = new URL(entry);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') {
          fail('CORS_ORIGINS', 'origins must use http:// or https://');
          continue;
        }
        if (url.username || url.password) {
          fail('CORS_ORIGINS', 'origins must not include credentials');
          continue;
        }
        if (url.pathname !== '/' || url.search || url.hash) {
          fail('CORS_ORIGINS', 'origins must not include a path, query or fragment');
          continue;
        }
        unique.add(url.origin);
      } catch {
        fail('CORS_ORIGINS', 'contains an invalid origin');
      }
    }
    corsOrigins = [...unique];
    if (corsOrigins.length === 0 && entries.length > 0) {
      fail('CORS_ORIGINS', 'must contain at least one valid origin');
    }
  }

  // ── Monetary limit ────────────────────────────────────────────────────────
  const maxRaw = readString('MAX_AMOUNT_RUPEES');
  let maxAmountRupees = 10_000_000n;
  if (maxRaw !== undefined) {
    if (!/^\d{1,18}$/.test(maxRaw)) {
      fail('MAX_AMOUNT_RUPEES', 'must be a positive whole number of rupees');
    } else {
      const parsed = BigInt(maxRaw);
      if (parsed < 1n || parsed > MAX_ALLOWED_RUPEES) {
        fail('MAX_AMOUNT_RUPEES', `must be between 1 and ${MAX_ALLOWED_RUPEES.toString()}`);
      } else {
        maxAmountRupees = parsed;
      }
    }
  }

  // ── JSON body limit ───────────────────────────────────────────────────────
  const jsonBodyLimit = readString('JSON_BODY_LIMIT', '16kb') as string;
  const bodyMatch = /^(\d+)(b|kb|mb)$/.exec(jsonBodyLimit);
  if (!bodyMatch) {
    fail('JSON_BODY_LIMIT', 'must look like 16kb or 256kb (units: b, kb, mb)');
  } else {
    const amount = Number(bodyMatch[1]);
    const unit = bodyMatch[2];
    const bytes = amount * (unit === 'mb' ? 1_048_576 : unit === 'kb' ? 1024 : 1);
    if (!Number.isSafeInteger(bytes) || bytes < 1 || bytes > MAX_BODY_BYTES) {
      fail('JSON_BODY_LIMIT', 'must be between 1 byte and 1mb');
    }
  }

  // ── Timeouts & pool ───────────────────────────────────────────────────────
  const databasePoolMax = readInt('DATABASE_POOL_MAX', 10, 1, 100);
  const databaseConnectTimeoutMs = readInt('DATABASE_CONNECT_TIMEOUT_MS', 5000, 250, 60_000);
  const databaseQueryTimeoutMs = readInt('DATABASE_QUERY_TIMEOUT_MS', 10_000, 250, 120_000);
  const dbHealthTimeoutMs = readInt('DB_HEALTH_TIMEOUT_MS', 2000, 100, 30_000);

  // ── Rate limiting ─────────────────────────────────────────────────────────
  const rateLimitEnabled = readBool('RATE_LIMIT_ENABLED', true);
  const rateLimitWindowMs = readInt('RATE_LIMIT_WINDOW_MS', 60_000, 1000, 3_600_000);
  // A single live snapshot refresh fans out to several GETs, so the local
  // single-user defaults leave room for normal interactive use while still
  // bounding bursts and duplicate financial writes.
  const rateLimitMax = readInt('RATE_LIMIT_MAX', 1200, 1, 1_000_000);
  const rateLimitWriteMax = readInt('RATE_LIMIT_WRITE_MAX', 120, 1, 1_000_000);

  const logLevel = readEnum<LogLevel>('LOG_LEVEL', LOG_LEVELS, 'info');

  // ── Single local owner profile ────────────────────────────────────────────
  const localOwnerEmail = (readString('LOCAL_OWNER_EMAIL', DEFAULT_LOCAL_OWNER_EMAIL) as string)
    .trim()
    .toLowerCase();
  if (!EMAIL_PATTERN.test(localOwnerEmail) || localOwnerEmail.length > 320) {
    fail('LOCAL_OWNER_EMAIL', 'must be a valid email address');
  }
  const localOwnerFullName = (
    readString('LOCAL_OWNER_FULL_NAME', DEFAULT_LOCAL_OWNER_NAME) as string
  ).trim();
  if (localOwnerFullName.length < 2 || localOwnerFullName.length > 120) {
    fail('LOCAL_OWNER_FULL_NAME', 'must be between 2 and 120 characters');
  }

  if (problems.length > 0) {
    throw new ConfigError(
      [...badVariables],
      `Invalid backend configuration:\n- ${problems.join('\n- ')}`,
    );
  }

  return {
    nodeEnv,
    host,
    port,
    databaseUrl,
    databasePoolMax,
    databaseConnectTimeoutMs,
    databaseQueryTimeoutMs,
    dbHealthTimeoutMs,
    corsOrigins,
    maxAmountRupees,
    maxAmountPaise: maxAmountRupees * 100n,
    jsonBodyLimit,
    rateLimitEnabled,
    rateLimitWindowMs,
    rateLimitMax,
    rateLimitWriteMax,
    logLevel,
    allowNonLoopbackBind,
    allowRemoteDatabase,
    localOwnerEmail,
    localOwnerFullName,
  };
}

/** Config for unit tests that do not touch the database. */
export function createTestConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const databaseUrl =
    overrides.databaseUrl ??
    'postgresql://financer:test-password@127.0.0.1:5432/financer_test?schema=public';
  return {
    nodeEnv: 'test',
    host: '127.0.0.1',
    port: 3001,
    databaseUrl,
    databasePoolMax: 5,
    databaseConnectTimeoutMs: 2000,
    databaseQueryTimeoutMs: 5000,
    dbHealthTimeoutMs: 1000,
    corsOrigins: ['http://127.0.0.1:5173'],
    maxAmountRupees: 10_000_000n,
    maxAmountPaise: 1_000_000_000n,
    jsonBodyLimit: '16kb',
    rateLimitEnabled: false,
    rateLimitWindowMs: 60_000,
    rateLimitMax: 1000,
    rateLimitWriteMax: 1000,
    logLevel: 'silent',
    allowNonLoopbackBind: false,
    allowRemoteDatabase: false,
    localOwnerEmail: DEFAULT_LOCAL_OWNER_EMAIL,
    localOwnerFullName: DEFAULT_LOCAL_OWNER_NAME,
    ...overrides,
  };
}
