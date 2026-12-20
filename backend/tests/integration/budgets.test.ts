import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import type { ServiceContext } from '../../src/services/context.js';
import { formatPaise } from '../../src/utils/money.js';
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

function postTx(userId: string, body: Record<string, unknown>, target = app) {
  return request(target)
    .post('/api/v1/transactions')
    .set(testAuth(userId))
    .set('Idempotency-Key', newIdempotencyKey())
    .send(body);
}

function debit(userId: string, amount: string, category = 'zomato', date = '2026-12-06') {
  return postTx(userId, {
    type: 'debit',
    amount,
    category,
    description: `Debit ${amount}`,
    counterparty: 'Test merchant',
    date,
  });
}

describe('budgets — CRUD and validation', () => {
  it('creates, reads, lists and updates budgets with computed progress', async () => {
    const user = await createTestUser(ctx);
    const period = await openPeriod(ctx, user.id, '2026-12', '6000.00');

    const created = await request(app)
      .post('/api/v1/budgets')
      .set(testAuth(user.id))
      .send({ periodId: period.id, category: 'zomato', limit: '600.00' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      periodId: period.id,
      category: 'zomato',
      categoryLabel: 'Zomato',
      limit: '600.00',
      spent: '0.00',
      remaining: '600.00',
      percentageUsed: 0,
      ratio: 0,
      status: 'normal',
      warningLevel: 'none',
      overspentBy: '0.00',
      warning: null,
    });
    const budgetId = created.body.data.id;

    const duplicate = await request(app)
      .post('/api/v1/budgets')
      .set(testAuth(user.id))
      .send({ periodId: period.id, category: 'zomato', limit: '700.00' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('BUDGET_ALREADY_EXISTS');

    // Separate category order is deterministic (Canteen before Zomato).
    await addBudget(ctx, user.id, period.id, 'canteen', '1000.00');
    await addBudget(ctx, user.id, period.id, 'travel', '400.00');
    const list = await request(app)
      .get('/api/v1/budgets')
      .set(testAuth(user.id))
      .query({ periodKey: '2026-12' });
    expect(list.status).toBe(200);
    expect(list.body.data.items.map((b: { category: string }) => b.category)).toEqual([
      'zomato',
      'canteen',
      'travel',
    ]);

    await debit(user.id, '200.00', 'zomato');
    const patched = await request(app)
      .patch(`/api/v1/budgets/${budgetId}`)
      .set(testAuth(user.id))
      .send({ limit: '150.00' });
    expect(patched.status).toBe(200);
    expect(patched.body.data).toMatchObject({
      limit: '150.00',
      spent: '200.00',
      remaining: '-50.00',
      overspentBy: '50.00',
      status: 'overspent',
      warningLevel: 'overspending',
    });

    const single = await request(app).get(`/api/v1/budgets/${budgetId}`).set(testAuth(user.id));
    expect(single.status).toBe(200);
    expect(single.body.data.spent).toBe('200.00');

    expect(await prisma.auditEvent.count({ where: { action: 'BUDGET_CREATED' } })).toBe(3);
    expect(await prisma.auditEvent.count({ where: { action: 'BUDGET_UPDATED' } })).toBe(1);
  });

  it('rejects invalid budgets, wrong categories, missing/closed periods and foreign fields', async () => {
    const user = await createTestUser(ctx);
    const period = await openPeriod(ctx, user.id, '2026-12', '1000.00');
    const other = await createTestUser(ctx);
    const otherPeriod = await openPeriod(ctx, other.id, '2026-12', '1000.00');

    const cases: Array<[Record<string, unknown>, number, string]> = [
      [{ periodId: period.id, category: 'zomato', limit: '0.00' }, 400, 'VALIDATION_ERROR'],
      [{ periodId: period.id, category: 'zomato', limit: '-5.00' }, 400, 'VALIDATION_ERROR'],
      [{ periodId: period.id, category: 'zomato', limit: '1.001' }, 400, 'VALIDATION_ERROR'],
      [{ periodId: period.id, category: 'zomato', limit: 600 }, 400, 'VALIDATION_ERROR'],
      [{ periodId: period.id, category: 'allowance', limit: '600.00' }, 400, 'BUDGET_INVALID_CATEGORY'],
      [{ periodId: period.id, category: 'internal-transfer', limit: '600.00' }, 400, 'BUDGET_INVALID_CATEGORY'],
      [{ periodId: period.id, category: 'unknown', limit: '600.00' }, 400, 'BUDGET_INVALID_CATEGORY'],
      [{ periodId: '00000000-0000-4000-8000-000000000000', category: 'zomato', limit: '600.00' }, 404, 'FINANCIAL_PERIOD_NOT_FOUND'],
      [{ periodId: otherPeriod.id, category: 'zomato', limit: '600.00' }, 404, 'FINANCIAL_PERIOD_NOT_FOUND'],
      [{ periodId: period.id, category: 'zomato', limit: '600.00', userId: other.id }, 400, 'VALIDATION_ERROR'],
      [{ periodId: period.id, category: 'zomato' }, 400, 'VALIDATION_ERROR'],
    ];
    for (const [body, status, code] of cases) {
      const response = await request(app).post('/api/v1/budgets').set(testAuth(user.id)).send(body);
      expect(response.status, JSON.stringify(body)).toBe(status);
      expect(response.body.error.code, JSON.stringify(body)).toBe(code);
    }
    expect(await prisma.budget.count()).toBe(0);

    const budget = await addBudget(ctx, user.id, period.id, 'zomato', '600.00');
    await request(app).post(`/api/v1/financial-periods/${period.id}/close`).set(testAuth(user.id));

    const createClosed = await request(app)
      .post('/api/v1/budgets')
      .set(testAuth(user.id))
      .send({ periodId: period.id, category: 'canteen', limit: '1000.00' });
    expect(createClosed.status).toBe(409);
    expect(createClosed.body.error.code).toBe('PERIOD_CLOSED');

    const patchClosed = await request(app)
      .patch(`/api/v1/budgets/${budget.id}`)
      .set(testAuth(user.id))
      .send({ limit: '700.00' });
    expect(patchClosed.status).toBe(409);
    expect(patchClosed.body.error.code).toBe('PERIOD_CLOSED');

    const foreignPatch = await request(app)
      .patch(`/api/v1/budgets/${budget.id}`)
      .set(testAuth(other.id))
      .send({ limit: '1.00' });
    expect(foreignPatch.status).toBe(404);
    expect(foreignPatch.body.error.code).toBe('BUDGET_NOT_FOUND');

    const stored = await prisma.budget.findUniqueOrThrow({ where: { id: budget.id } });
    expect(stored.limitPaise).toBe(60_000n);
  });
});

describe('budgets — threshold warnings and exclusion rules', () => {
  it('reports 69/70/89/90/99/100/101% warning levels while accepting every debit', async () => {
    const user = await createTestUser(ctx);
    const period = await openPeriod(ctx, user.id, '2026-12', '6000.00');
    const budget = await addBudget(ctx, user.id, period.id, 'zomato', '100.00');
    expect(budget.limit).toBe('100.00');

    const steps: Array<[string, string, string, string, string]> = [
      ['69.00', 'none', 'normal', '69', '0.00'],
      ['1.00', 'informational', 'approaching', '70', '0.00'],
      ['19.00', 'informational', 'approaching', '89', '0.00'],
      ['1.00', 'warning', 'approaching', '90', '0.00'],
      ['9.00', 'warning', 'approaching', '99', '0.00'],
      ['1.00', 'exhausted', 'exhausted', '100', '0.00'],
      ['1.00', 'overspending', 'overspent', '101', '1.00'],
    ];

    let cumulativePaise = 0n;
    for (const [amount, warningLevel, status, percentage, overspentBy] of steps) {
      cumulativePaise += BigInt(amount.replace('.', ''));
      const response = await debit(user.id, amount);
      expect(response.status, amount).toBe(201);
      expect(response.body.data.budget).toMatchObject({
        limit: '100.00',
        spent: formatPaise(cumulativePaise),
        warningLevel,
        status,
        percentageUsed: Number(percentage),
        overspentBy,
      });
      expect(response.body.data.budget.warning === null).toBe(warningLevel === 'none');
    }

    const final = await request(app).get(`/api/v1/budgets/${budget.id}`).set(testAuth(user.id));
    expect(final.body.data).toMatchObject({
      spent: '101.00',
      remaining: '-1.00',
      overspentBy: '1.00',
      percentageUsed: 101,
      status: 'overspent',
      warningLevel: 'overspending',
    });
    expect(await prisma.transaction.count({ where: { type: 'DEBIT', status: 'POSTED' } })).toBe(7);
  });

  it('excludes credits, savings transfers and reversed debits from budget spending', async () => {
    const user = await createTestUser(ctx);
    const period = await openPeriod(ctx, user.id, '2026-12', '6000.00');
    const budget = await addBudget(ctx, user.id, period.id, 'zomato', '600.00');

    await postTx(user.id, {
      type: 'credit',
      amount: '5000.00',
      category: 'allowance',
      description: 'Monthly allowance',
      counterparty: 'Papa',
      date: '2026-12-05',
    });
    const wishlist = await request(app)
      .post('/api/v1/wishlist')
      .set(testAuth(user.id))
      .send({ name: 'Test Earbuds', price: '2000.00' });
    await request(app)
      .post('/api/v1/savings/transfers')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({
        direction: 'to-savings',
        bucket: 'dream',
        goalId: wishlist.body.data.goalId,
        amount: '500.00',
        date: '2026-12-10',
        note: 'Gift money to savings',
      });

    const first = await debit(user.id, '300.00');
    const second = await debit(user.id, '200.00');
    let check = await request(app).get(`/api/v1/budgets/${budget.id}`).set(testAuth(user.id));
    expect(check.body.data.spent).toBe('500.00');

    // Reverse the ₹200 debit: spending drops back to ₹300, and the reversal
    // entry is never counted as a credit or budget spend.
    const reversed = await request(app)
      .post(`/api/v1/transactions/${second.body.data.transaction.id}/reverse`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Wrong entry' });
    expect(reversed.status).toBe(200);
    check = await request(app).get(`/api/v1/budgets/${budget.id}`).set(testAuth(user.id));
    expect(check.body.data).toMatchObject({ spent: '300.00', remaining: '300.00', warningLevel: 'none' });

    const list = await request(app)
      .get('/api/v1/transactions')
      .set(testAuth(user.id))
      .query({ periodKey: '2026-12' });
    expect(list.body.data.totals).toMatchObject({
      credits: '5000.00',
      debits: '300.00',
      transfersToSavings: '500.00',
      netTransfers: '500.00',
    });
    expect(list.body.data.items.find((t: { id: string }) => t.id === first.body.data.transaction.id)).toBeTruthy();
  });

  it('keeps budgets isolated per user and per period', async () => {
    const userA = await createTestUser(ctx);
    const userB = await createTestUser(ctx);
    const decA = await openPeriod(ctx, userA.id, '2026-12', '1000.00');
    const novA = await openPeriod(ctx, userA.id, '2026-11', '1000.00');
    const decB = await openPeriod(ctx, userB.id, '2026-12', '1000.00');

    await addBudget(ctx, userA.id, decA.id, 'zomato', '600.00');
    await addBudget(ctx, userA.id, novA.id, 'zomato', '400.00');
    await addBudget(ctx, userB.id, decB.id, 'zomato', '900.00');

    await debit(userA.id, '100.00', 'zomato', '2026-12-06');
    await debit(userA.id, '70.00', 'zomato', '2026-11-06');

    const listDec = await request(app)
      .get('/api/v1/budgets')
      .set(testAuth(userA.id))
      .query({ periodId: decA.id });
    expect(listDec.body.data.items).toHaveLength(1);
    expect(listDec.body.data.items[0]).toMatchObject({ limit: '600.00', spent: '100.00' });

    const listNov = await request(app)
      .get('/api/v1/budgets')
      .set(testAuth(userA.id))
      .query({ periodKey: '2026-11' });
    expect(listNov.body.data.items[0]).toMatchObject({ limit: '400.00', spent: '70.00' });

    const listB = await request(app)
      .get('/api/v1/budgets')
      .set(testAuth(userB.id))
      .query({ periodKey: '2026-12' });
    expect(listB.body.data.items).toHaveLength(1);
    expect(listB.body.data.items[0]).toMatchObject({ limit: '900.00', spent: '0.00' });

    const foreignPeriod = await request(app)
      .get('/api/v1/budgets')
      .set(testAuth(userB.id))
      .query({ periodId: decA.id });
    expect(foreignPeriod.status).toBe(404);
  });
});

describe('budgets — concurrent expense submissions', () => {
  it('serialises simultaneous debits and never returns a stale budget snapshot', async () => {
    const user = await createTestUser(ctx);
    const period = await openPeriod(ctx, user.id, '2026-12', '6000.00');
    const budget = await addBudget(ctx, user.id, period.id, 'canteen', '100.00');

    const body = {
      type: 'debit',
      amount: '60.00',
      category: 'canteen',
      description: 'Concurrent lunch',
      counterparty: 'Campus canteen',
      date: '2026-12-06',
    };
    const [r1, r2] = await Promise.all([
      postTx(user.id, body),
      postTx(user.id, { ...body }),
    ]);
    expect([r1.status, r2.status]).toEqual([201, 201]);
    const spentValues = [r1.body.data.budget.spent, r2.body.data.budget.spent].sort();
    expect(spentValues).toEqual(['120.00', '60.00']);
    const levels = [r1.body.data.budget.warningLevel, r2.body.data.budget.warningLevel].sort();
    expect(levels).toEqual(['none', 'overspending']); // 60% is below the 70% informational threshold

    const final = await request(app).get(`/api/v1/budgets/${budget.id}`).set(testAuth(user.id));
    expect(final.body.data).toMatchObject({
      spent: '120.00',
      remaining: '-20.00',
      overspentBy: '20.00',
      status: 'overspent',
      warningLevel: 'overspending',
    });
    expect(await prisma.transaction.count()).toBe(2);
  });
});
