import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { createLogger } from '../../src/lib/logger.js';
import type { ServiceContext } from '../../src/services/context.js';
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

interface TenantFixture {
  userId: string;
  periodId: string;
  budgetId: string;
  transactionId: string;
  wishlistId: string;
  goalId: string;
  transferId: string;
  accountId: string;
  label: string;
}

async function createTenant(label: string, amount: string, isLocalOwner = false): Promise<TenantFixture> {
  const user = await createTestUser(ctx, { fullName: `${label} User`, isLocalOwner });
  const period = await openPeriod(ctx, user.id, '2026-12', '5000.00');
  const budget = await addBudget(ctx, user.id, period.id, 'zomato', '600.00');

  const tx = await request(app)
    .post('/api/v1/transactions')
    .set(testAuth(user.id))
    .set('Idempotency-Key', newIdempotencyKey())
    .send({
      type: 'debit',
      amount,
      category: 'zomato',
      description: `${label} private lunch`,
      counterparty: `${label} merchant`,
      date: '2026-12-06',
    });
  expect(tx.status).toBe(201);

  const wishlist = await request(app)
    .post('/api/v1/wishlist')
    .set(testAuth(user.id))
    .send({ name: `${label} Dream Item`, price: '1000.00' });
  expect(wishlist.status).toBe(201);

  const transfer = await request(app)
    .post('/api/v1/savings/transfers')
    .set(testAuth(user.id))
    .set('Idempotency-Key', newIdempotencyKey())
    .send({
      direction: 'to-savings',
      bucket: 'dream',
      goalId: wishlist.body.data.goalId,
      amount: '200.00',
      date: '2026-12-10',
      note: `${label} savings`,
    });
  expect(transfer.status).toBe(201);

  const accounts = await request(app).get('/api/v1/accounts').set(testAuth(user.id));
  const bank = accounts.body.data.items.find((a: { type: string }) => a.type === 'bank');

  return {
    userId: user.id,
    periodId: period.id,
    budgetId: budget.id,
    transactionId: tx.body.data.transaction.id,
    wishlistId: wishlist.body.data.id,
    goalId: wishlist.body.data.goalId,
    transferId: transfer.body.data.transfer.id,
    accountId: bank.id,
    label,
  };
}

describe('security — authentication interface', () => {
  it('returns 401 for missing, forged or unknown identities on protected routes', async () => {
    const protectedRequests = [
      request(app).get('/api/v1/transactions'),
      request(app).get('/api/v1/dashboard/summary'),
      request(app).get('/api/v1/savings'),
      request(app).get('/api/v1/wishlist'),
      request(app).get('/api/v1/budgets'),
      request(app).get('/api/v1/me'),
      request(app).get('/api/v1/accounts'),
    ];
    for (const req of protectedRequests) {
      const response = await req;
      expect(response.status).toBe(401);
      expect(response.body).toMatchObject({ success: false, error: { code: 'UNAUTHENTICATED' } });
      expect(response.body.error.requestId).toBeTruthy();
    }

    const unknownUser = '00000000-0000-4000-8000-000000000000';
    const unknown = await request(app).get('/api/v1/transactions').set(testAuth(unknownUser));
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.code).toBe('USER_NOT_FOUND');

    const forged = await request(app)
      .post('/api/v1/transactions')
      .set(testAuth(unknownUser))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({
        type: 'debit',
        amount: '10.00',
        category: 'zomato',
        description: 'Forged',
        counterparty: 'Nobody',
        date: '2026-12-06',
      });
    expect(forged.status).toBe(401);
    expect(await prisma.transaction.count()).toBe(0);
  });

  it('production wiring resolves the single local owner and ignores caller-supplied ids', async () => {
    const owner = await createTenant('Owner', '100.00', true);
    const other = await createTenant('Other', '250.00');
    const logger = createLogger('silent');
    const { app: productionApp } = createApp({
      config: ctx.config,
      prisma,
      clock: ctx.clock,
      logger,
      // no identityResolver: defaults to the server-side local owner resolver
    });

    // Headers, bearer tokens and query params cannot switch identity.
    const withTestHeader = await request(productionApp)
      .get('/api/v1/transactions')
      .set('x-test-user-id', other.userId)
      .set('Authorization', `Bearer ${other.userId}`);
    expect(withTestHeader.status).toBe(200);
    const withQuery = await request(productionApp)
      .get('/api/v1/transactions')
      .query({ userId: other.userId });
    expect(withQuery.status).toBe(400);
    expect(withQuery.body.error.code).toBe('VALIDATION_ERROR');
    expect(
      withTestHeader.body.data.items.every(
        (t: { description: string }) => !t.description.startsWith('Other'),
      ),
    ).toBe(true);
    expect(withTestHeader.body.data.items).toHaveLength(2);
    expect(withTestHeader.body.data.items[0].id).toBeTruthy();

    // Writes also land under the local owner, never the supplied other id.
    const created = await request(productionApp)
      .post('/api/v1/transactions')
      .set('x-test-user-id', other.userId)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({
        type: 'debit',
        amount: '10.00',
        category: 'zomato',
        description: 'Owner write only',
        counterparty: 'Local shop',
        date: '2026-12-06',
        userId: other.userId,
      });
    expect(created.status).toBe(400); // unknown userId in body rejected by schema

    const validWrite = await request(productionApp)
      .post('/api/v1/transactions')
      .set('x-test-user-id', other.userId)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({
        type: 'debit',
        amount: '10.00',
        category: 'zomato',
        description: 'Owner write only',
        counterparty: 'Local shop',
        date: '2026-12-06',
      });
    expect(validWrite.status).toBe(201);
    expect(await prisma.transaction.count({ where: { userId: other.userId } })).toBe(2);
    expect(await prisma.transaction.count({ where: { userId: owner.userId } })).toBe(3);
  });

  it('production wiring fails closed with 401 when no local owner exists', async () => {
    const logger = createLogger('silent');
    const { app: productionApp } = createApp({
      config: ctx.config,
      prisma,
      clock: ctx.clock,
      logger,
    });
    const response = await request(productionApp).get('/api/v1/me');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('ensureLocalOwner bootstraps once, promotes existing single user and preserves data', async () => {
    const { ensureLocalOwner } = await import('../../src/services/userService.js');
    const first = await ensureLocalOwner(ctx);
    expect(first.isLocalOwner).toBe(true);
    expect(first.email).toBe(ctx.config.localOwnerEmail);
    const second = await ensureLocalOwner(ctx);
    expect(second.id).toBe(first.id);
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.financialAccount.count({ where: { userId: first.id } })).toBe(1);
    expect(await prisma.savingsGoal.count({ where: { userId: first.id } })).toBe(0);
    expect(await prisma.financialPeriod.count({ where: { userId: first.id } })).toBe(0);
    expect(await prisma.transaction.count({ where: { userId: first.id } })).toBe(0);

    await resetTestDatabase(prisma);
    const legacy = await createTestUser(ctx, { email: 'legacy.owner@example.com' });
    expect(legacy.isLocalOwner).toBe(false);
    const promoted = await ensureLocalOwner(ctx);
    expect(promoted.id).toBe(legacy.id);
    expect(promoted.isLocalOwner).toBe(true);
  });
});

describe('security — cross-user isolation (IDOR)', () => {
  it('prevents User A from reading or mutating any of User B’s records', async () => {
    const a = await createTenant('Alpha', '100.00');
    const b = await createTenant('Bravo', '250.00');
    const idem = () => newIdempotencyKey();

    // Transactions
    const getTx = await request(app).get(`/api/v1/transactions/${b.transactionId}`).set(testAuth(a.userId));
    expect(getTx.status).toBe(404);
    expect(getTx.body.error.code).toBe('TRANSACTION_NOT_FOUND');

    const patchTx = await request(app)
      .patch(`/api/v1/transactions/${b.transactionId}`)
      .set(testAuth(a.userId))
      .send({ description: 'Hacked by A' });
    expect(patchTx.status).toBe(404);

    const reverseTx = await request(app)
      .post(`/api/v1/transactions/${b.transactionId}/reverse`)
      .set(testAuth(a.userId))
      .set('Idempotency-Key', idem())
      .send({ reason: 'Malicious reversal' });
    expect(reverseTx.status).toBe(404);
    expect(reverseTx.body.error.code).toBe('TRANSACTION_NOT_FOUND');

    const correctTx = await request(app)
      .post(`/api/v1/transactions/${b.transactionId}/correct`)
      .set(testAuth(a.userId))
      .set('Idempotency-Key', idem())
      .send({ reason: 'Malicious correction', amount: '1.00' });
    expect(correctTx.status).toBe(404);

    const listA = await request(app).get('/api/v1/transactions').set(testAuth(a.userId));
    expect(listA.body.data.items.every((t: { description: string }) => !t.description.startsWith('Bravo'))).toBe(true);
    const searchB = await request(app)
      .get('/api/v1/transactions')
      .set(testAuth(a.userId))
      .query({ search: 'Bravo' });
    expect(searchB.body.data.items).toHaveLength(0);
    const periodB = await request(app)
      .get('/api/v1/transactions')
      .set(testAuth(a.userId))
      .query({ periodId: b.periodId });
    expect(periodB.status).toBe(404);

    // Budgets
    const getBudget = await request(app).get(`/api/v1/budgets/${b.budgetId}`).set(testAuth(a.userId));
    expect(getBudget.status).toBe(404);
    const patchBudget = await request(app)
      .patch(`/api/v1/budgets/${b.budgetId}`)
      .set(testAuth(a.userId))
      .send({ limit: '1.00' });
    expect(patchBudget.status).toBe(404);
    expect(patchBudget.body.error.code).toBe('BUDGET_NOT_FOUND');
    const listBudgetsA = await request(app)
      .get('/api/v1/budgets')
      .set(testAuth(a.userId))
      .query({ periodKey: '2026-12' });
    expect(listBudgetsA.body.data.items).toHaveLength(1);
    expect(listBudgetsA.body.data.items[0].id).toBe(a.budgetId);

    // Savings goals & transfers
    const patchGoal = await request(app)
      .patch(`/api/v1/savings/goals/${b.goalId}`)
      .set(testAuth(a.userId))
      .send({ target: '1.00' });
    expect(patchGoal.status).toBe(404);
    const getTransferB = await request(app)
      .get(`/api/v1/savings/transfers/${b.transferId}`)
      .set(testAuth(a.userId));
    expect(getTransferB.status).toBe(404);
    expect(getTransferB.body.error.code).toBe('SAVINGS_TRANSFER_NOT_FOUND');
    const listTransfersA = await request(app)
      .get('/api/v1/savings/transfers')
      .set(testAuth(a.userId))
      .query({ goalId: b.goalId });
    expect(listTransfersA.body.data.items).toHaveLength(0);

    const contributeToB = await request(app)
      .post('/api/v1/savings/transfers')
      .set(testAuth(a.userId))
      .set('Idempotency-Key', idem())
      .send({ direction: 'to-savings', bucket: 'dream', goalId: b.goalId, amount: '50.00' });
    expect(contributeToB.status).toBe(404);
    expect(contributeToB.body.error.code).toBe('SAVINGS_GOAL_NOT_FOUND');

    const withdrawFromB = await request(app)
      .post('/api/v1/savings/transfers')
      .set(testAuth(a.userId))
      .set('Idempotency-Key', idem())
      .send({
        direction: 'from-savings',
        bucket: 'dream',
        goalId: b.goalId,
        amount: '50.00',
        note: 'Malicious withdrawal',
      });
    expect(withdrawFromB.status).toBe(404);

    // Wishlist
    const getWishlist = await request(app).get(`/api/v1/wishlist/${b.wishlistId}`).set(testAuth(a.userId));
    expect(getWishlist.status).toBe(404);
    const patchWishlist = await request(app)
      .patch(`/api/v1/wishlist/${b.wishlistId}`)
      .set(testAuth(a.userId))
      .send({ name: 'Stolen dream' });
    expect(patchWishlist.status).toBe(404);
    const deleteWishlist = await request(app)
      .delete(`/api/v1/wishlist/${b.wishlistId}`)
      .set(testAuth(a.userId))
      .set('Idempotency-Key', idem());
    expect(deleteWishlist.status).toBe(404);
    const listWishlistA = await request(app).get('/api/v1/wishlist').set(testAuth(a.userId));
    expect(listWishlistA.body.data.items).toHaveLength(1);
    expect(listWishlistA.body.data.items[0].id).toBe(a.wishlistId);

    // Accounts & periods
    const getAccountB = await request(app).get(`/api/v1/accounts/${b.accountId}`).set(testAuth(a.userId));
    expect(getAccountB.status).toBe(404);
    const accountsA = await request(app).get('/api/v1/accounts').set(testAuth(a.userId));
    expect(accountsA.body.data.items.map((acc: { id: string }) => acc.id)).not.toContain(b.accountId);
    const periodBAsA = await request(app)
      .get(`/api/v1/financial-periods/${b.periodId}`)
      .set(testAuth(a.userId));
    expect(periodBAsA.status).toBe(404);

    // Dashboards & analytics are scoped to A only.
    const dashboardA = await request(app)
      .get('/api/v1/dashboard/summary')
      .set(testAuth(a.userId))
      .query({ periodKey: '2026-12' });
    expect(dashboardA.body.data.summary).toMatchObject({
      debits: '100.00',
      bankBalance: '4700.00', // 5000 - 100 - 200 transfer
      totalSavings: '200.00',
    });
    expect(dashboardA.body.data.budgets[0].spent).toBe('100.00');
    const analyticsA = await request(app)
      .get('/api/v1/analytics/monthly')
      .set(testAuth(a.userId))
      .query({ periodKey: '2026-12' });
    expect(analyticsA.body.data.debits).toBe('100.00');
    expect(JSON.stringify(analyticsA.body)).not.toContain('250.00');

    // Verify B's data is completely untouched.
    const bTx = await prisma.transaction.findUniqueOrThrow({ where: { id: b.transactionId } });
    expect(bTx.status).toBe('POSTED');
    expect(bTx.description).toBe('Bravo private lunch');
    const bBudget = await prisma.budget.findUniqueOrThrow({ where: { id: b.budgetId } });
    expect(bBudget.limitPaise).toBe(60_000n);
    const bWishlist = await prisma.wishlistItem.findUniqueOrThrow({ where: { id: b.wishlistId } });
    expect(bWishlist.name).toBe('Bravo Dream Item');
    expect(bWishlist.archivedAt).toBeNull();
    expect(await prisma.transaction.count({ where: { userId: b.userId } })).toBe(2); // debit + transfer
  });

  it('never trusts userId supplied in bodies or query strings', async () => {
    const a = await createTenant('Alpha', '100.00');
    const b = await createTenant('Bravo', '250.00');
    const before = await prisma.transaction.count({ where: { userId: b.userId } });

    const attempts = [
      request(app)
        .post('/api/v1/transactions')
        .set(testAuth(a.userId))
        .set('Idempotency-Key', newIdempotencyKey())
        .send({
          type: 'debit',
          amount: '10.00',
          category: 'zomato',
          description: 'Override attempt',
          counterparty: 'Attacker',
          date: '2026-12-06',
          userId: b.userId,
        }),
      request(app)
        .post('/api/v1/savings/transfers')
        .set(testAuth(a.userId))
        .set('Idempotency-Key', newIdempotencyKey())
        .send({ direction: 'to-savings', bucket: 'emergency', amount: '10.00', userId: b.userId }),
      request(app)
        .post('/api/v1/budgets')
        .set(testAuth(a.userId))
        .send({ periodId: b.periodId, category: 'zomato', limit: '10.00', userId: b.userId }),
      request(app)
        .post('/api/v1/wishlist')
        .set(testAuth(a.userId))
        .send({ name: 'Injected Dream', price: '10.00', userId: b.userId }),
      request(app)
        .post('/api/v1/financial-periods')
        .set(testAuth(a.userId))
        .send({ periodKey: '2026-11', openingBalance: '10.00', userId: b.userId }),
      request(app).get('/api/v1/transactions').set(testAuth(a.userId)).query({ userId: b.userId }),
      request(app)
        .get('/api/v1/dashboard/summary')
        .set(testAuth(a.userId))
        .query({ userId: b.userId }),
      request(app).patch('/api/v1/me').set(testAuth(a.userId)).send({ id: b.userId, fullName: 'Hacked' }),
    ];
    const responses = await Promise.all(attempts);
    for (const response of responses) {
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(await prisma.transaction.count({ where: { userId: b.userId } })).toBe(before);
    expect(await prisma.budget.count({ where: { userId: b.userId } })).toBe(1);
    expect(await prisma.wishlistItem.count({ where: { userId: b.userId } })).toBe(1);
    expect(await prisma.financialPeriod.count({ where: { userId: b.userId } })).toBe(1);
    expect(await prisma.financialAccount.count({ where: { userId: b.userId } })).toBe(4); // bank + big + emergency + dream
    const bUser = await prisma.user.findUniqueOrThrow({ where: { id: b.userId } });
    expect(bUser.fullName).toBe('Bravo User');
  });
});

describe('security — HTTP hardening, CORS, request IDs and error hygiene', () => {
  it('applies Helmet headers, no-store caching, request IDs and hides x-powered-by', async () => {
    const health = await request(app).get('/api/v1/health').set('X-Request-Id', 'client-request-123');
    expect(health.status).toBe(200);
    expect(health.headers['x-request-id']).toBe('client-request-123');
    expect(health.headers['x-powered-by']).toBeUndefined();
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect(health.headers['x-frame-options']).toBeDefined();
    expect(health.headers['content-security-policy']).toBeDefined();
    expect(health.headers['referrer-policy']).toBeDefined();
    expect(health.headers['cache-control']).toBe('no-store');
    expect(health.headers['strict-transport-security']).toBeDefined();

    const invalidId = await request(app).get('/api/v1/health').set('X-Request-Id', 'bad id!');
    expect(invalidId.headers['x-request-id']).not.toBe('bad id!');
    expect(invalidId.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('enforces an exact CORS allowlist for simple and preflight requests', async () => {
    const allowed = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://127.0.0.1:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://127.0.0.1:5173');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const disallowed = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://evil.example');
    expect(disallowed.status).toBe(403);
    expect(disallowed.headers['access-control-allow-origin']).toBeUndefined();
    expect(disallowed.body.error.code).toBe('CORS_ORIGIN_NOT_ALLOWED');

    const preflight = await request(app)
      .options('/api/v1/transactions')
      .set('Origin', 'http://127.0.0.1:5173')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'Content-Type, Idempotency-Key');
    expect(preflight.status).toBe(204);
    expect(preflight.headers['access-control-allow-origin']).toBe('http://127.0.0.1:5173');
    expect(String(preflight.headers['access-control-allow-headers']).toLowerCase()).toContain('idempotency-key');

    const badPreflight = await request(app)
      .options('/api/v1/transactions')
      .set('Origin', 'http://evil.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(badPreflight.status).toBe(403);
    expect(badPreflight.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns consistent JSON errors without stack traces, SQL or internal paths', async () => {
    const a = await createTenant('Alpha', '100.00');

    const unknown = await request(app).get('/api/v1/does-not-exist');
    expect(unknown.status).toBe(404);
    expect(unknown.headers['content-type']).toContain('application/json');
    expect(unknown.body).toMatchObject({
      success: false,
      error: { code: 'ROUTE_NOT_FOUND', requestId: expect.any(String) },
    });

    const xssPath = await request(app).get('/api/v1/%3Cscript%3Ealert(1)%3C/script%3E');
    expect(xssPath.status).toBe(404);
    expect(xssPath.headers['content-type']).toContain('application/json');
    expect(xssPath.text).not.toContain('<script>alert(1)</script>');

    const wrongMethod = await request(app).delete('/api/v1/transactions').set(testAuth(a.userId));
    expect(wrongMethod.status).toBe(405);
    expect(wrongMethod.body.error.code).toBe('METHOD_NOT_ALLOWED');
    expect(wrongMethod.headers.allow).toContain('GET');
    expect(wrongMethod.headers.allow).toContain('POST');

    const invalidBody = await request(app)
      .post('/api/v1/transactions')
      .set(testAuth(a.userId))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ type: 'debit', amount: '10.00' });
    expect(invalidBody.status).toBe(400);
    const invalidText = JSON.stringify(invalidBody.body);
    for (const leak of ['node_modules', 'stack', 'prisma', 'postgresql://', 'SELECT ', 'INSERT ']) {
      expect(invalidText).not.toContain(leak);
    }

    // SQL-injection-shaped inputs are parameterised / rejected before reaching SQL.
    const injectionSearch = await request(app)
      .get('/api/v1/transactions')
      .set(testAuth(a.userId))
      .query({ search: "' OR 1=1 --" });
    expect(injectionSearch.status).toBe(200);
    expect(injectionSearch.body.data.items).toHaveLength(0);
    const injectionId = await request(app)
      .get("/api/v1/transactions/' OR '1'='1")
      .set(testAuth(a.userId));
    expect(injectionId.status).toBe(400);
    expect(injectionId.body.error.code).toBe('VALIDATION_ERROR');
    const injectionCategory = await request(app)
      .get('/api/v1/transactions')
      .set(testAuth(a.userId))
      .query({ category: "zomato'; DROP TABLE users; --" });
    expect(injectionCategory.status).toBe(400);
    expect(await prisma.user.count()).toBe(1);

    // Script-like text is stored as plain JSON data and served with a JSON content type.
    const stored = await request(app)
      .post('/api/v1/transactions')
      .set(testAuth(a.userId))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({
        type: 'debit',
        amount: '10.00',
        category: 'miscellaneous',
        description: '<script>alert("xss")</script>',
        counterparty: '<b>merchant</b>',
        date: '2026-12-06',
      });
    expect(stored.status).toBe(201);
    expect(stored.headers['content-type']).toContain('application/json');
    expect(stored.body.data.transaction.description).toBe('<script>alert("xss")</script>');
  });

  it('logs structured request metadata without bodies, query strings or credentials', async () => {
    const lines: string[] = [];
    const logger = createLogger('info', { write: (line) => lines.push(line) });
    const { app: loggedApp } = createTestApp(ctx, { logger });
    const a = await createTenant('Alpha', '100.00');
    lines.length = 0;

    const response = await request(loggedApp)
      .post('/api/v1/transactions')
      .set(testAuth(a.userId))
      .set('Authorization', 'Bearer super-secret-token-123')
      .set('Idempotency-Key', newIdempotencyKey())
      .send({
        type: 'debit',
        amount: '12.34',
        category: 'zomato',
        description: 'Sensitive financial payload 98765',
        counterparty: 'Private merchant',
        date: '2026-12-06',
      });
    expect(response.status).toBe(201);
    await request(loggedApp)
      .get('/api/v1/transactions')
      .set(testAuth(a.userId))
      .query({ search: 'Sensitive financial payload' });

    expect(lines.length).toBeGreaterThanOrEqual(2);
    const combined = lines.join('\n');
    for (const secret of [
      'super-secret-token-123',
      'Sensitive financial payload',
      '98765',
      'Private merchant',
      'search=',
      'Authorization',
    ]) {
      expect(combined).not.toContain(secret);
    }
    const parsed = lines.map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(parsed[0]).toMatchObject({
      level: 'info',
      msg: 'request completed',
      method: 'POST',
      path: '/api/v1/transactions',
      statusCode: 201,
      userId: a.userId,
    });
    expect(typeof parsed[0].requestId).toBe('string');
  });
});

describe('security — rate limiting architecture', () => {
  it('rate limits protected calls per identity, exempts health checks and returns JSON 429', async () => {
    const limited = createTestApp(ctx, {
      config: { rateLimitEnabled: true, rateLimitMax: 2, rateLimitWriteMax: 100, rateLimitWindowMs: 60_000 },
    }).app;
    const a = await createTestUser(ctx);
    const b = await createTestUser(ctx);

    for (let i = 0; i < 4; i += 1) {
      expect((await request(limited).get('/api/v1/health')).status).toBe(200);
      expect((await request(limited).get('/api/v1/ready')).status).toBe(200);
    }

    expect((await request(limited).get('/api/v1/me').set(testAuth(a.id))).status).toBe(200);
    expect((await request(limited).get('/api/v1/me').set(testAuth(a.id))).status).toBe(200);
    const blocked = await request(limited).get('/api/v1/me').set(testAuth(a.id));
    expect(blocked.status).toBe(429);
    expect(blocked.body).toMatchObject({ success: false, error: { code: 'RATE_LIMITED' } });
    expect(blocked.body.error.requestId).toBeTruthy();
    expect(blocked.headers['ratelimit-policy']).toBeDefined();

    // A different authenticated user has an independent bucket.
    expect((await request(limited).get('/api/v1/me').set(testAuth(b.id))).status).toBe(200);
  });

  it('applies a stricter limiter to financial writes', async () => {
    const limited = createTestApp(ctx, {
      config: { rateLimitEnabled: true, rateLimitMax: 100, rateLimitWriteMax: 1, rateLimitWindowMs: 60_000 },
    }).app;
    const user = await createTestUser(ctx);
    await openPeriod(ctx, user.id, '2026-12', '1000.00');

    const body = {
      type: 'debit',
      amount: '10.00',
      category: 'zomato',
      description: 'Rate limited write',
      counterparty: 'Merchant',
      date: '2026-12-06',
    };
    const first = await request(limited)
      .post('/api/v1/transactions')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send(body);
    expect(first.status).toBe(201);
    const second = await request(limited)
      .post('/api/v1/transactions')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send(body);
    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe('RATE_LIMITED');
    expect(await prisma.transaction.count()).toBe(1);
    // Non-financial GETs remain available within the general limit.
    const me = await request(limited).get('/api/v1/me').set(testAuth(user.id));
    expect(me.status).toBe(200);
  });
});
