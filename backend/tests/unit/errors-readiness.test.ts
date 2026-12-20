import { describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { classifyKnownError } from '../../src/middleware/errorHandler.js';
import { checkReadiness } from '../../src/services/readiness.js';

describe('safe database error classification', () => {
  it.each([
    ['P2002', 409, 'CONFLICT'],
    ['P2003', 409, 'CONSTRAINT_VIOLATION'],
    ['P2004', 409, 'CONSTRAINT_VIOLATION'],
    ['P2025', 404, 'NOT_FOUND'],
    ['P2000', 400, 'VALIDATION_ERROR'],
    ['P2023', 400, 'VALIDATION_ERROR'],
    ['P2021', 503, 'SCHEMA_NOT_READY'],
    ['P2022', 503, 'SCHEMA_NOT_READY'],
    ['P1001', 503, 'DATABASE_UNAVAILABLE'],
    ['P1002', 503, 'DATABASE_UNAVAILABLE'],
    ['P1017', 503, 'DATABASE_UNAVAILABLE'],
    ['P2024', 503, 'DATABASE_UNAVAILABLE'],
    ['P2034', 409, 'CONFLICT'],
    ['23505', 409, 'CONFLICT'],
    ['23503', 409, 'CONSTRAINT_VIOLATION'],
    ['23514', 409, 'CONSTRAINT_VIOLATION'],
    ['23P01', 409, 'CONSTRAINT_VIOLATION'],
    ['23502', 400, 'VALIDATION_ERROR'],
    ['22001', 400, 'VALIDATION_ERROR'],
    ['22P02', 400, 'VALIDATION_ERROR'],
    ['42P01', 503, 'SCHEMA_NOT_READY'],
    ['42703', 503, 'SCHEMA_NOT_READY'],
    ['40001', 409, 'CONFLICT'],
    ['40P01', 409, 'CONFLICT'],
    ['57014', 503, 'DATABASE_UNAVAILABLE'],
    ['53300', 503, 'DATABASE_UNAVAILABLE'],
    ['57P01', 503, 'DATABASE_UNAVAILABLE'],
    ['08006', 503, 'DATABASE_UNAVAILABLE'],
    ['ECONNREFUSED', 503, 'DATABASE_UNAVAILABLE'],
    ['ETIMEDOUT', 503, 'DATABASE_UNAVAILABLE'],
  ])('maps %s to HTTP %i %s', (code, statusCode, errorCode) => {
    const classified = classifyKnownError(Object.assign(new Error('raw'), { code }));
    expect(classified).toMatchObject({ statusCode, code: errorCode });
    // Messages are fixed, generic and contain no SQL or connection details.
    expect(classified?.message).not.toMatch(/SELECT|INSERT|postgresql:\/\//);
  });

  it('returns null for unknown errors so the handler can emit a generic 500', () => {
    expect(classifyKnownError(new Error('something odd happened'))).toBeNull();
    expect(classifyKnownError({ code: 'XYZ' })).toBeNull();
    expect(classifyKnownError(null)).toBeNull();
  });
});

describe('bounded readiness check', () => {
  it('reports ready only when PostgreSQL answers the schema probe', async () => {
    const ok = await checkReadiness(
      { $queryRaw: async () => [{ '?column?': 1 }] } as unknown as PrismaClient,
      100,
    );
    expect(ok).toMatchObject({ ready: true, database: 'up' });
  });

  it('distinguishes a missing schema from an unreachable database', async () => {
    const schemaMissing = await checkReadiness(
      {
        $queryRaw: async () => {
          throw Object.assign(new Error('relation "users" does not exist'), { code: '42P01' });
        },
      } as unknown as PrismaClient,
      100,
    );
    expect(schemaMissing).toMatchObject({ ready: false, database: 'schema_missing' });

    const down = await checkReadiness(
      {
        $queryRaw: async () => {
          throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
        },
      } as unknown as PrismaClient,
      100,
    );
    expect(down).toMatchObject({ ready: false, database: 'down' });
  });

  it('times out bounded so a hung database cannot hang the readiness endpoint', async () => {
    const started = Date.now();
    const timedOut = await checkReadiness(
      { $queryRaw: () => new Promise(() => undefined) } as unknown as PrismaClient,
      60,
    );
    expect(timedOut.ready).toBe(false);
    expect(timedOut.database).toBe('down');
    expect(Date.now() - started).toBeGreaterThanOrEqual(50);
    expect(Date.now() - started).toBeLessThan(2000);
  });
});
