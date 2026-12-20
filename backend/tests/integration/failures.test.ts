import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { createPrismaClient } from '../../src/lib/prisma.js';
import type { ServiceContext } from '../../src/services/context.js';
import { getTestDatabaseUrl } from '../helpers/test-env.js';
import {
  addBudget,
  createTestApp,
  createTestContext,
  createTestPrisma,
  createTestUser,
  newIdempotencyKey,
  openPeriod,
  resetTestDatabase,
  testAuth,
} from '../helpers/harness.js';

let prisma: PrismaClient;
let ctx: ServiceContext;
let app: Express;

beforeAll(() => {
  prisma = createTestPrisma();
  ctx = createTestContext(prisma);
  app = createTestApp(ctx).app;
});

beforeEach(async () => {
  await resetTestDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('failure defence — health vs readiness and database outages', () => {
  it('reports health alive and readiness ready against the real test database', async () => {
    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.data).toMatchObject({ status: 'ok', service: 'financer-backend' });

    const ready = await request(app).get('/api/v1/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.data).toMatchObject({
      status: 'ready',
      database: { status: 'up', latencyMs: expect.any(Number) },
    });
  });

  it('reports 503 on /ready and on API writes when PostgreSQL is unreachable', async () => {
    const unreachableUrl = 'postgresql://financer:unreachable-secret-pw@127.0.0.1:59999/financer_test?schema=public';
    const brokenPrisma = createPrismaClient({
      databaseUrl: unreachableUrl,
      poolMax: 2,
      connectTimeoutMs: 500,
      queryTimeoutMs: 1000,
    });
    try {
      // Build an app deliberately wired to the unreachable Prisma client.
      const brokenCtx: ServiceContext = {
        ...ctx,
        prisma: brokenPrisma,
        config: { ...ctx.config, dbHealthTimeoutMs: 500 },
      };
      const { app: downApp } = createTestApp(brokenCtx);

      const health = await request(downApp).get('/api/v1/health');
      expect(health.status).toBe(200);
      expect(health.body.data.status).toBe('ok');

      const ready = await request(downApp).get('/api/v1/ready');
      expect(ready.status).toBe(503);
      expect(ready.body.success).toBe(false);
      expect(ready.body.error.code).toBe('SERVICE_NOT_READY');
      expect(ready.body.error.details).toMatchObject({ database: 'down' });

      const user = await createTestUser(ctx);
      const period = await openPeriod(ctx, user.id, '2026-12', '1000.00');
      await addBudget(ctx, user.id, period.id, 'zomato', '600.00');

      const write = await request(downApp)
        .post('/api/v1/transactions')
        .set(testAuth(user.id))
        .set('Idempotency-Key', newIdempotencyKey())
        .send({
          type: 'debit',
          amount: '10.00',
          category: 'zomato',
          description: 'Must not be claimed as written',
          counterparty: 'Merchant',
          date: '2026-12-06',
        });
      expect(write.status).toBe(503);
      expect(write.body.success).toBe(false);
      expect(write.body.error.code).toBe('DATABASE_UNAVAILABLE');
      const serialized = JSON.stringify(write.body);
      for (const leak of ['unreachable-secret-pw', 'postgresql://', '59999', 'stack', 'ECONNREFUSED']) {
        expect(serialized).not.toContain(leak);
      }
      // Nothing was written to the real database, and no in-memory fallback exists.
      expect(await prisma.transaction.count({ where: { userId: user.id } })).toBe(0);
    } finally {
      await brokenPrisma.$disconnect().catch(() => undefined);
    }
  });

  it('detects missing migrations/schema through /ready', async () => {
    const raw = getTestDatabaseUrl();
    const separator = raw.includes('?') ? '&' : '?';
    const missingSchemaUrl = `${raw}${separator}options=${encodeURIComponent('-c search_path=missing_schema')}`;
    const emptyPrisma = createPrismaClient({
      databaseUrl: missingSchemaUrl,
      poolMax: 2,
      connectTimeoutMs: 1000,
      queryTimeoutMs: 2000,
    });
    try {
      const { app: unmigratedApp } = createTestApp({ ...ctx, prisma: emptyPrisma });
      const ready = await request(unmigratedApp).get('/api/v1/ready');
      expect(ready.status).toBe(503);
      expect(ready.body.error.code).toBe('SCHEMA_NOT_READY');
      expect(ready.body.error.details).toMatchObject({ database: 'schema_missing' });

      const health = await request(unmigratedApp).get('/api/v1/health');
      expect(health.status).toBe(200);
    } finally {
      await emptyPrisma.$disconnect().catch(() => undefined);
    }
  });
});

describe('failure defence — atomic rollback when a database write fails', () => {
  it('rolls back transaction, audit event and idempotency claim when the audit write fails', async () => {
    const user = await createTestUser(ctx);
    const period = await openPeriod(ctx, user.id, '2026-12', '1000.00');
    await addBudget(ctx, user.id, period.id, 'zomato', '600.00');

    await prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION test_fail_transaction_audit() RETURNS trigger AS $$
      BEGIN
        IF NEW.action = 'TRANSACTION_CREATED' THEN
          RAISE EXCEPTION 'simulated failure in audit_events';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TRIGGER test_fail_transaction_audit_trigger
      BEFORE INSERT ON audit_events
      FOR EACH ROW EXECUTE FUNCTION test_fail_transaction_audit();
    `);

    const key = newIdempotencyKey();
    const body = {
      type: 'debit',
      amount: '50.00',
      category: 'zomato',
      description: 'Rollback test',
      counterparty: 'Merchant',
      date: '2026-12-06',
    };
    try {
      const failed = await request(app)
        .post('/api/v1/transactions')
        .set(testAuth(user.id))
        .set('Idempotency-Key', key)
        .send(body);
      expect(failed.status).toBe(500);
      expect(failed.body).toMatchObject({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: expect.stringContaining('not completed') },
      });
      const serialized = JSON.stringify(failed.body);
      for (const leak of ['simulated', 'audit_events', 'plpgsql', 'stack', 'postgresql://']) {
        expect(serialized).not.toContain(leak);
      }
      expect(await prisma.transaction.count({ where: { userId: user.id } })).toBe(0);
      expect(await prisma.auditEvent.count({ where: { action: 'TRANSACTION_CREATED' } })).toBe(0);
      expect(await prisma.idempotencyRecord.count()).toBe(0);
    } finally {
      await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS test_fail_transaction_audit_trigger ON audit_events');
      await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS test_fail_transaction_audit()');
    }

    // No partial budget/ledger state exists, and the same key succeeds after recovery.
    const budgets = await request(app)
      .get('/api/v1/budgets')
      .set(testAuth(user.id))
      .query({ periodKey: '2026-12' });
    expect(budgets.body.data.items[0].spent).toBe('0.00');
    const retried = await request(app)
      .post('/api/v1/transactions')
      .set(testAuth(user.id))
      .set('Idempotency-Key', key)
      .send(body);
    expect(retried.status).toBe(201);
    expect(retried.headers['idempotent-replayed']).toBeUndefined();
    expect(retried.body.data.transaction.amount).toBe('50.00');
  });
});
