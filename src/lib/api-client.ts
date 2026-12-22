/**
 * Centralized Financer API client.
 *
 * - Unwraps the `{ success, data, meta }` / `{ success: false, error }` envelopes.
 * - Normalizes every failure (HTTP, validation issues, network, offline, timeout)
 *   into a typed ApiError without logging or exposing financial data.
 * - Retries only safe requests: GETs and idempotent financial writes, always
 *   reusing the caller's Idempotency-Key. Non-idempotent writes are never retried.
 * - Honors Retry-After for 429 responses with bounded exponential backoff.
 */
import type {
  AccountDto,
  ApiErrorEnvelope,
  ApiSuccessEnvelope,
  BudgetDto,
  BudgetsResponseDto,
  DashboardSummaryDto,
  HealthDto,
  MonthlyAnalyticsDto,
  PeriodSummaryDto,
  ReadyDto,
  SavingsGoalDto,
  SetupInitializeResponseDto,
  SavingsGoalsResponseDto,
  SavingsOverviewDto,
  SavingsTransferCreateDataDto,
  SavingsTransferDto,
  TransactionCreateDataDto,
  TransactionDto,
  TransactionListDataDto,
  UserDto,
  ValidationIssue,
  WishlistDeleteDataDto,
  WishlistItemDto,
} from './api-types';

export type QueryValue = string | number | boolean | undefined | null;

export interface ApiResult<T> {
  data: T;
  meta: Record<string, unknown>;
  status: number;
  requestId?: string;
  replayed: boolean;
}

export type ApiErrorKind =
  | 'http'
  | 'network'
  | 'offline'
  | 'timeout'
  | 'aborted'
  | 'parse';

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly code: string;
  readonly requestId?: string;
  readonly details?: Record<string, unknown>;
  readonly issues: ValidationIssue[];
  readonly retryAfterSeconds?: number;
  readonly retryable: boolean;

  constructor(init: {
    message: string;
    kind: ApiErrorKind;
    status?: number;
    code: string;
    requestId?: string;
    details?: Record<string, unknown>;
    issues?: ValidationIssue[];
    retryAfterSeconds?: number;
    retryable?: boolean;
  }) {
    super(init.message);
    this.name = 'ApiError';
    this.kind = init.kind;
    this.status = init.status;
    this.code = init.code;
    this.requestId = init.requestId;
    this.details = init.details;
    this.issues = init.issues ?? [];
    this.retryAfterSeconds = init.retryAfterSeconds;
    this.retryable =
      init.retryable ??
      (init.kind === 'network' ||
        init.kind === 'offline' ||
        init.kind === 'timeout' ||
        init.status === 429 ||
        init.status === 503);
  }
}

export interface ApiClientOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  generateId?: () => string;
  timeoutMs?: number;
  maxRetryDelayMs?: number;
}

interface RequestOptions {
  query?: Record<string, QueryValue>;
  body?: unknown;
  idempotencyKey?: string;
  timeoutMs?: number;
  maxRetries?: number;
  signal?: AbortSignal;
}

const DEFAULT_BASE_URL = 'http://127.0.0.1:3001/api/v1';

function defaultGenerateId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** Generate an Idempotency-Key matching the backend format (8–128 chars). */
export function createIdempotencyKey(): string {
  return defaultGenerateId();
}

export function resolveApiBaseUrl(): string {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  const raw = env?.VITE_API_BASE_URL?.trim();
  return (raw && raw.length > 0 ? raw : DEFAULT_BASE_URL).replace(/\/+$/, '');
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}

function buildUrl(baseUrl: string, path: string, query?: Record<string, QueryValue>): string {
  const url = `${baseUrl}${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && value.trim() === '') continue;
    params.set(key, String(value));
  }
  const queryString = params.toString();
  return queryString ? `${url}?${queryString}` : url;
}

function parseRetryAfter(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const date = Date.parse(headerValue);
  if (!Number.isNaN(date)) {
    return Math.max(0, Math.ceil((date - Date.now()) / 1000));
  }
  return undefined;
}

function extractIssues(details: Record<string, unknown> | undefined): ValidationIssue[] {
  const raw = details?.issues;
  if (!Array.isArray(raw)) return [];
  const issues: ValidationIssue[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const record = item as Record<string, unknown>;
    if (typeof record.path === 'string' && typeof record.message === 'string') {
      issues.push({
        path: record.path,
        message: record.message,
        code: typeof record.code === 'string' ? record.code : undefined,
      });
    }
  }
  return issues;
}

function isRetryableError(error: ApiError): boolean {
  if (!error.retryable) return false;
  return (
    error.kind === 'network' ||
    error.kind === 'offline' ||
    error.kind === 'timeout' ||
    error.status === 429 ||
    error.status === 503
  );
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}

export function createApiClient(options: ApiClientOptions = {}) {
  const baseUrl = (options.baseUrl ?? resolveApiBaseUrl()).replace(/\/+$/, '');
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const sleep = options.sleep ?? defaultSleep;
  const generateId = options.generateId ?? defaultGenerateId;
  const defaultTimeoutMs = options.timeoutMs ?? 15_000;
  const maxRetryDelayMs = options.maxRetryDelayMs ?? 5_000;

  async function performRequest<T>(
    method: string,
    path: string,
    requestOptions: RequestOptions,
    requestId: string,
  ): Promise<ApiResult<T>> {
    const url = buildUrl(baseUrl, path, requestOptions.query);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Request-Id': requestId,
    };
    if (requestOptions.idempotencyKey) {
      headers['Idempotency-Key'] = requestOptions.idempotencyKey;
    }
    let body: string | undefined;
    if (requestOptions.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(requestOptions.body);
    }

    const controller = new AbortController();
    let timedOut = false;
    const timeoutMs = requestOptions.timeoutMs ?? defaultTimeoutMs;
    const timer = globalThis.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const externalSignal = requestOptions.signal;
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) controller.abort();
      else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    let response: Response;
    try {
      response = await fetchImpl(url, {
        method,
        headers,
        body,
        credentials: 'include',
        signal: controller.signal,
      });
    } catch {
      if (timedOut) {
        throw new ApiError({
          kind: 'timeout',
          code: 'CLIENT_TIMEOUT',
          message: 'The request timed out before the server responded. Your input is still here — try again.',
          requestId,
          retryable: true,
        });
      }
      if (externalSignal?.aborted) {
        throw new ApiError({
          kind: 'aborted',
          code: 'REQUEST_ABORTED',
          message: 'The request was cancelled.',
          requestId,
          retryable: false,
        });
      }
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      throw new ApiError({
        kind: offline ? 'offline' : 'network',
        code: offline ? 'OFFLINE' : 'NETWORK_ERROR',
        message: offline
          ? 'You appear to be offline. Your input is still here — retry when the connection returns.'
          : 'The API server could not be reached. Check that the local backend is running and try again.',
        requestId,
        retryable: true,
      });
    } finally {
      globalThis.clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }

    const responseRequestId = response.headers.get('X-Request-Id') ?? requestId;
    const replayed = response.headers.get('Idempotent-Replayed') === 'true';
    const retryAfterSeconds = parseRetryAfter(response.headers.get('Retry-After'));

    let rawText = '';
    try {
      rawText = await response.text();
    } catch {
      throw new ApiError({
        kind: 'network',
        code: 'RESPONSE_READ_FAILED',
        message: 'The response could not be read. The request may or may not have completed — retry with the same details.',
        requestId: responseRequestId,
        status: response.status,
        retryable: true,
      });
    }

    let payload: unknown = undefined;
    if (rawText.length > 0) {
      try {
        payload = JSON.parse(rawText) as unknown;
      } catch {
        if (!response.ok) {
          throw new ApiError({
            kind: 'http',
            status: response.status,
            code: 'HTTP_ERROR',
            message: `The server returned an unexpected error (HTTP ${response.status}).`,
            requestId: responseRequestId,
            retryAfterSeconds,
            retryable: response.status === 429 || response.status === 503,
          });
        }
        throw new ApiError({
          kind: 'parse',
          status: response.status,
          code: 'INVALID_RESPONSE',
          message: 'The server returned a response that could not be understood.',
          requestId: responseRequestId,
        });
      }
    }

    if (!response.ok) {
      const errorEnvelope =
        typeof payload === 'object' && payload !== null && 'error' in payload
          ? (payload as ApiErrorEnvelope).error
          : undefined;
      const details =
        errorEnvelope?.details && typeof errorEnvelope.details === 'object'
          ? errorEnvelope.details
          : undefined;
      throw new ApiError({
        kind: 'http',
        status: response.status,
        code: errorEnvelope?.code ?? `HTTP_${response.status}`,
        message:
          errorEnvelope?.message ??
          `The request failed with HTTP ${response.status}. Please try again.`,
        requestId: errorEnvelope?.requestId ?? responseRequestId,
        details,
        issues: extractIssues(details),
        retryAfterSeconds,
        retryable: response.status === 429 || response.status === 503,
      });
    }

    if (response.status === 204 || rawText.length === 0) {
      return {
        data: undefined as T,
        meta: {},
        status: response.status,
        requestId: responseRequestId,
        replayed,
      };
    }

    if (
      typeof payload !== 'object' ||
      payload === null ||
      (payload as { success?: unknown }).success !== true
    ) {
      throw new ApiError({
        kind: 'parse',
        status: response.status,
        code: 'INVALID_RESPONSE',
        message: 'The server returned an unexpected response shape.',
        requestId: responseRequestId,
      });
    }

    const envelope = payload as ApiSuccessEnvelope<T>;
    return {
      data: envelope.data,
      meta: (envelope.meta ?? {}) as Record<string, unknown>,
      status: response.status,
      requestId: envelope.meta?.requestId ?? responseRequestId,
      replayed,
    };
  }

  async function request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    requestOptions: RequestOptions = {},
  ): Promise<ApiResult<T>> {
    const defaultRetries = method === 'GET' ? 2 : requestOptions.idempotencyKey ? 1 : 0;
    const maxRetries = Math.max(0, requestOptions.maxRetries ?? defaultRetries);
    const requestId = generateId();
    let attempt = 0;

    for (;;) {
      try {
        return await performRequest<T>(method, path, requestOptions, requestId);
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        if (attempt >= maxRetries || !isRetryableError(error)) throw error;

        const retryAfterMs =
          error.retryAfterSeconds !== undefined ? error.retryAfterSeconds * 1000 : undefined;
        const delayMs = retryAfterMs ?? 250 * 2 ** attempt;
        if (delayMs > maxRetryDelayMs || error.kind === 'aborted') throw error;
        attempt += 1;
        await sleep(delayMs);
      }
    }
  }

  const encodeId = (id: string) => encodeURIComponent(id);

  return {
    baseUrl,

    health: () => request<HealthDto>('GET', '/health'),
    ready: () => request<ReadyDto>('GET', '/ready'),

    me: {
      get: () => request<UserDto>('GET', '/me'),
      update: (body: Record<string, unknown>) => request<UserDto>('PATCH', '/me', { body }),
    },

    setup: {
      initialize: (body: Record<string, unknown>, idempotencyKey: string) =>
        request<SetupInitializeResponseDto>('POST', '/setup', { body, idempotencyKey }),
    },

    dashboard: {
      summary: (query: { periodId?: string; periodKey?: string } = {}) =>
        request<DashboardSummaryDto>('GET', '/dashboard/summary', { query }),
    },

    accounts: {
      list: () => request<{ items: AccountDto[] }>('GET', '/accounts'),
      get: (id: string) => request<AccountDto>('GET', `/accounts/${encodeId(id)}`),
    },

    transactions: {
      list: (query: Record<string, QueryValue> = {}) =>
        request<TransactionListDataDto>('GET', '/transactions', { query }),
      create: (body: Record<string, unknown>, idempotencyKey: string) =>
        request<TransactionCreateDataDto>('POST', '/transactions', { body, idempotencyKey }),
      get: (id: string) => request<TransactionDto>('GET', `/transactions/${encodeId(id)}`),
      patch: (id: string, body: Record<string, unknown>) =>
        request<{ transaction: TransactionDto; budget: BudgetDto | null }>(
          'PATCH',
          `/transactions/${encodeId(id)}`,
          { body },
        ),
      reverse: (id: string, body: { reason: string }, idempotencyKey: string) =>
        request<Record<string, unknown>>('POST', `/transactions/${encodeId(id)}/reverse`, {
          body,
          idempotencyKey,
        }),
      correct: (id: string, body: Record<string, unknown>, idempotencyKey: string) =>
        request<Record<string, unknown>>('POST', `/transactions/${encodeId(id)}/correct`, {
          body,
          idempotencyKey,
        }),
    },

    periods: {
      list: () => request<{ items: PeriodSummaryDto[] }>('GET', '/financial-periods'),
      create: (body: { periodKey: string; openingBalance: string }) =>
        request<PeriodSummaryDto>('POST', '/financial-periods', { body }),
      current: () => request<PeriodSummaryDto>('GET', '/financial-periods/current'),
      get: (id: string) => request<PeriodSummaryDto>('GET', `/financial-periods/${encodeId(id)}`),
      close: (id: string) =>
        request<PeriodSummaryDto>('POST', `/financial-periods/${encodeId(id)}/close`),
    },

    budgets: {
      list: (query: { periodId?: string; periodKey?: string } = {}) =>
        request<BudgetsResponseDto>('GET', '/budgets', { query }),
      create: (body: { periodId: string; category: string; limit: string }) =>
        request<BudgetDto>('POST', '/budgets', { body }),
      get: (id: string) => request<BudgetDto>('GET', `/budgets/${encodeId(id)}`),
      patch: (id: string, body: { limit: string }) =>
        request<BudgetDto>('PATCH', `/budgets/${encodeId(id)}`, { body }),
    },

    savings: {
      overview: () => request<SavingsOverviewDto>('GET', '/savings'),
      goals: (query: { bucket?: 'dream' | 'big' | 'emergency' } = {}) =>
        request<SavingsGoalsResponseDto>('GET', '/savings/goals', { query }),
      createGoal: (body: { bucket: 'big' | 'emergency'; target?: string }, idempotencyKey: string) =>
        request<SavingsGoalDto>('POST', '/savings/goals', { body, idempotencyKey }),
      updateGoal: (id: string, body: { target: string }) =>
        request<SavingsGoalDto>('PATCH', `/savings/goals/${encodeId(id)}`, { body }),
      transfers: {
        list: (query: Record<string, QueryValue> = {}) =>
          request<{ items: SavingsTransferDto[] }>('GET', '/savings/transfers', { query }),
        create: (body: Record<string, unknown>, idempotencyKey: string) =>
          request<SavingsTransferCreateDataDto>('POST', '/savings/transfers', {
            body,
            idempotencyKey,
          }),
        get: (id: string) =>
          request<SavingsTransferDto>('GET', `/savings/transfers/${encodeId(id)}`),
      },
    },

    wishlist: {
      list: () => request<{ items: WishlistItemDto[] }>('GET', '/wishlist'),
      create: (body: Record<string, unknown>) =>
        request<WishlistItemDto>('POST', '/wishlist', { body }),
      get: (id: string) => request<WishlistItemDto>('GET', `/wishlist/${encodeId(id)}`),
      patch: (id: string, body: Record<string, unknown>) =>
        request<WishlistItemDto>('PATCH', `/wishlist/${encodeId(id)}`, { body }),
      remove: (id: string, idempotencyKey: string, body?: { date?: string }) =>
        request<WishlistDeleteDataDto>('DELETE', `/wishlist/${encodeId(id)}`, {
          idempotencyKey,
          body: body ?? {},
        }),
    },

    analytics: {
      monthly: (query: {
        periodId?: string;
        periodKey?: string;
        months?: number;
      } = {}) => request<MonthlyAnalyticsDto>('GET', '/analytics/monthly', { query }),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
