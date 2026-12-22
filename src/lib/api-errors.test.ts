import { describe, expect, it } from 'vitest';

import { ApiError } from './api-client';
import { describeApiError } from './api-errors';

describe('describeApiError', () => {
  it('maps 400 validation issues to field errors', () => {
    const described = describeApiError(
      new ApiError({
        kind: 'http',
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed.',
        issues: [
          { path: 'amount', message: 'Amount must be greater than zero.' },
          { path: 'description', message: 'Description must be at least 2 characters.' },
        ],
      }),
    );
    expect(described.message).toBe('Request validation failed.');
    expect(described.fieldErrors).toEqual({
      amount: 'Amount must be greater than zero.',
      description: 'Description must be at least 2 characters.',
    });
    expect(described.retryable).toBe(false);
  });

  it('maps 401 to the local owner availability message', () => {
    const described = describeApiError(
      new ApiError({ kind: 'http', status: 401, code: 'UNAUTHENTICATED', message: 'Sign in.' }),
    );
    expect(described.message).toContain('local Financer owner profile');
    expect(described.retryable).toBe(true);
  });

  it('keeps domain 404/409 messages and marks retryable idempotency conflict', () => {
    const notFound = describeApiError(
      new ApiError({ kind: 'http', status: 404, code: 'WISHLIST_ITEM_NOT_FOUND', message: 'Not found.' }),
    );
    expect(notFound.message).toBe('Not found.');
    expect(notFound.code).toBe('WISHLIST_ITEM_NOT_FOUND');

    const closed = describeApiError(
      new ApiError({ kind: 'http', status: 409, code: 'PERIOD_CLOSED', message: 'Period is closed.' }),
    );
    expect(closed.message).toBe('Period is closed.');
    expect(closed.retryable).toBe(false);

    const reused = describeApiError(
      new ApiError({
        kind: 'http',
        status: 409,
        code: 'IDEMPOTENCY_KEY_REUSED',
        message: 'Key reused.',
      }),
    );
    expect(reused.message).toContain('Refresh the page');

    const retry = describeApiError(
      new ApiError({ kind: 'http', status: 409, code: 'CONFLICT', message: 'Please retry.' }),
    );
    expect(retry.retryable).toBe(true);
  });

  it('formats 429 with retry-after seconds', () => {
    const described = describeApiError(
      new ApiError({
        kind: 'http',
        status: 429,
        code: 'RATE_LIMITED',
        message: 'Too many requests.',
        retryAfterSeconds: 12,
      }),
    );
    expect(described.message).toBe('Too many requests. Please wait 12s and try again.');
    expect(described.retryable).toBe(true);
    expect(described.retryAfterSeconds).toBe(12);
  });

  it('adds a readiness hint for 503 errors', () => {
    const down = describeApiError(
      new ApiError({
        kind: 'http',
        status: 503,
        code: 'DATABASE_UNAVAILABLE',
        message: 'The database is temporarily unavailable.',
      }),
    );
    expect(down.message).toContain('PostgreSQL');
    expect(down.retryable).toBe(true);

    const schema = describeApiError(
      new ApiError({
        kind: 'http',
        status: 503,
        code: 'SCHEMA_NOT_READY',
        message: 'Database schema is not ready.',
      }),
    );
    expect(schema.message).toContain('migrations');
  });

  it('keeps offline/network guidance intact', () => {
    const offline = describeApiError(
      new ApiError({
        kind: 'offline',
        code: 'OFFLINE',
        message: 'You appear to be offline. Your input is still here — retry when the connection returns.',
      }),
    );
    expect(offline.message).toContain('Your input is still here');
    expect(offline.kind).toBe('offline');
    expect(offline.retryable).toBe(true);
  });
});
