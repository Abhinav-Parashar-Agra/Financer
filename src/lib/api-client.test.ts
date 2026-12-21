import { describe, expect, it, vi } from 'vitest';

import { ApiError, createApiClient, createIdempotencyKey } from './api-client';

function jsonResponse(body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) {
  const status = init.status ?? 200;
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
}

function success<T>(data: T, meta: Record<string, unknown> = {}) {
  return { success: true, data, meta: { requestId: 'req-test', ...meta } };
}

function failure(status: number, code: string, message: string, details?: unknown) {
  return jsonResponse(
    { success: false, error: { code, message, requestId: 'req-err', ...(details ? { details } : {}) } },
    { status },
  );
}

function makeClient(fetchImpl: typeof fetch, sleep = vi.fn(async () => undefined)) {
  return {
    client: createApiClient({
      baseUrl: 'http://127.0.0.1:3001/api/v1',
      fetchImpl,
      sleep,
      generateId: () => 'req-generated',
    }),
    sleep,
  };
}

describe('centralized API client', () => {
  it('unwraps the success envelope and sends X-Request-Id', async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers['X-Request-Id']).toBe('req-generated');
      expect(headers.Accept).toBe('application/json');
      return jsonResponse(success({ status: 'ok' }), { headers: { 'X-Request-Id': 'req-generated' } });
    });
    const { client } = makeClient(fetchMock as unknown as typeof fetch);
    const result = await client.health();
    expect(result.data).toEqual({ status: 'ok' });
    expect(result.requestId).toBe('req-test');
    expect(result.status).toBe(200);
  });

  it('builds query strings while skipping undefined, null and blank values', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      expect(String(url)).toBe(
        'http://127.0.0.1:3001/api/v1/transactions?periodKey=2026-12&page=1&pageSize=100',
      );
      return jsonResponse(
        success({ items: [], totals: {} }, { pagination: { page: 1, hasNextPage: false } }),
      );
    });
    const { client } = makeClient(fetchMock as unknown as typeof fetch);
    await client.transactions.list({
      periodKey: '2026-12',
      periodId: undefined,
      search: '   ',
      page: 1,
      pageSize: 100,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('normalizes 400 validation errors with issues and does not retry', async () => {
    const fetchMock = vi.fn(async () =>
      failure(400, 'VALIDATION_ERROR', 'Request validation failed.', {
        issues: [{ path: 'amount', message: 'Amount must be greater than zero.', code: 'custom' }],
      }),
    );
    const { client, sleep } = makeClient(fetchMock as unknown as typeof fetch);
    await expect(
      client.transactions.create(
        { type: 'debit', amount: '0.00', category: 'zomato', description: 'x', counterparty: 'y', date: '2026-12-01' },
        createIdempotencyKey(),
      ),
    ).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      issues: [{ path: 'amount', message: 'Amount must be greater than zero.' }],
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('maps 401, 404 and 409 without retrying', async () => {
    for (const [status, code] of [
      [401, 'UNAUTHENTICATED'],
      [404, 'TRANSACTION_NOT_FOUND'],
      [409, 'PERIOD_CLOSED'],
    ] as const) {
      const fetchMock = vi.fn(async () => failure(status, code, 'Domain message.'));
      const { client, sleep } = makeClient(fetchMock as unknown as typeof fetch);
      const error = await client.dashboard.summary().catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status, code, message: 'Domain message.' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(sleep).not.toHaveBeenCalled();
    }
  });

  it('retries GET requests on 429 honoring Retry-After, then succeeds', async () => {
    let calls = 0;
    const fetchMock = vi.fn(async () => {
      calls += 1;
      if (calls === 1) {
        return jsonResponse(
          { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests' } },
          { status: 429, headers: { 'Retry-After': '2' } },
        );
      }
      return jsonResponse(success({ items: [] }));
    });
    const { client, sleep } = makeClient(fetchMock as unknown as typeof fetch);
    const result = await client.periods.list();
    expect(result.data.items).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it('surfaces 429 with retryAfterSeconds after exhausting retries', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(
        { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests' } },
        { status: 429, headers: { 'Retry-After': '30' } },
      ),
    );
    const { client, sleep } = makeClient(fetchMock as unknown as typeof fetch);
    const error = await client.me.get().catch((caught: unknown) => caught);
    expect(error).toMatchObject({ status: 429, code: 'RATE_LIMITED', retryAfterSeconds: 30 });
    // 30s wait exceeds the 5s auto-retry cap, so the client fails fast and lets the UI back off.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('retries 503 GETs with bounded backoff and surfaces readiness errors', async () => {
    const fetchMock = vi.fn(async () =>
      failure(503, 'SERVICE_NOT_READY', 'Database unavailable.'),
    );
    const { client, sleep } = makeClient(fetchMock as unknown as typeof fetch);
    const error = await client.ready().catch((caught: unknown) => caught);
    expect(error).toMatchObject({ status: 503, code: 'SERVICE_NOT_READY' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenNthCalledWith(1, 250);
    expect(sleep).toHaveBeenNthCalledWith(2, 500);
  });

  it('reuses the same Idempotency-Key and payload when retrying an idempotent write', async () => {
    const seen: Array<{ key: string | undefined; body: string | undefined }> = [];
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      seen.push({ key: headers['Idempotency-Key'], body: init?.body as string });
      if (seen.length === 1) {
        return failure(503, 'DATABASE_UNAVAILABLE', 'Database temporarily unavailable.');
      }
      return jsonResponse(success({ transaction: { id: 'tx-1' } }), {
        status: 201,
        headers: { 'Idempotent-Replayed': 'true' },
      });
    });
    const { client, sleep } = makeClient(fetchMock as unknown as typeof fetch);
    const body = {
      type: 'debit',
      amount: '200.00',
      category: 'zomato',
      description: 'Biryani',
      counterparty: 'Zomato',
      date: '2026-12-06',
    };
    const result = await client.transactions.create(body, 'submit-key-123');
    expect(result.replayed).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(seen[0].key).toBe('submit-key-123');
    expect(seen[1].key).toBe('submit-key-123');
    expect(seen[0].body).toBe(seen[1].body);
    expect(sleep).toHaveBeenCalledWith(250);
  });

  it('never retries non-idempotent writes on 503/network errors', async () => {
    const fetchMock = vi.fn(async () =>
      failure(503, 'DATABASE_UNAVAILABLE', 'Database temporarily unavailable.'),
    );
    const { client, sleep } = makeClient(fetchMock as unknown as typeof fetch);
    await expect(
      client.wishlist.create({ name: 'Lamp', price: '1000.00', artwork: 'lamp' }),
    ).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('normalizes network failures and retries GETs only', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const { client, sleep } = makeClient(fetchMock as unknown as typeof fetch);
    const getError = await client.me.get().catch((caught: unknown) => caught);
    expect(getError).toMatchObject({ kind: 'network', code: 'NETWORK_ERROR' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);

    fetchMock.mockClear();
    const putError = await client.me
      .update({ fullName: 'Test User' })
      .catch((caught: unknown) => caught);
    expect(putError).toMatchObject({ kind: 'network' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('generates idempotency keys compatible with the backend header format', () => {
    const key = createIdempotencyKey();
    expect(key).toMatch(/^[A-Za-z0-9._:-]{8,128}$/);
    expect(createIdempotencyKey()).not.toBe(key);
  });
});
