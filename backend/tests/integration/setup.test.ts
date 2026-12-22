import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { ensureLocalOwner } from '../../src/services/userService.js';
import type { ServiceContext } from '../../src/services/context.js';
import {
  createTestApp,
  createTestContext,
  createTestPrisma,
  createTestUser,
  newIdempotencyKey,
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

async function freshUser() {
  return createTestUser(ctx, { includeSavingsGoals: false });
}

describe('first-use clean workspace setup', () => {
  it('bootstraps the local owner with zero financial records', async () => {
    const owner = await ensureLocalOwner(ctx);
    expect(owner.isLocalOwner).toBe(true);
    expect(await prisma.user.count({ where: { isLocalOwner: true } })).toBe(1);
    expect(await prisma.financialAccount.count({ where: { userId: owner.id } })).toBe(1);
    expect(await prisma.savingsGoal.count({ where: { userId: owner.id } })).toBe(0);
    expect(await prisma.financialPeriod.count({ where: { userId: owner.id } })).toBe(0);
    expect(await prisma.transaction.count({ where: { userId: owner.id } })).toBe(0);
    expect(await prisma.budget.count({ where: { userId: owner.id } })).toBe(0);
    expect(await prisma.wishlistItem.count({ where: { userId: owner.id } })).toBe(0);
    expect(await prisma.savingsContribution.count({ where: { userId: owner.id } })).toBe(0);
    expect(await prisma.internalTransfer.count({ where: { userId: owner.id } })).toBe(0);
  });

  it('initializes a minimal zero-balance period and is idempotent', async () => {
    const user = await freshUser();
    const key = newIdempotencyKey();
    const body = { periodKey: '2026-12', openingBalance: '0' };

    const first = await request(app)
      .post('/api/v1/setup')
      .set(testAuth(user.id))
      .set('Idempotency-Key', key)
      .send(body);
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({
      openingBalance: '0.00',
      period: { periodKey: '2026-12', openingBankBalance: '0.00', status: 'open' },
      summary: { budgets: 0, savingsGoals: 0, wishlistItems: 0 },
    });

    const replay = await request(app)
      .post('/api/v1/setup')
      .set(testAuth(user.id))
      .set('Idempotency-Key', key)
      .send(body);
    expect(replay.status).toBe(201);
    expect(replay.headers['idempotent-replayed']).toBe('true');

    const second = await request(app)
      .post('/api/v1/setup')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send(body);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('SETUP_ALREADY_COMPLETED');

    expect(await prisma.financialPeriod.count({ where: { userId: user.id } })).toBe(1);
    expect(await prisma.transaction.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.savingsGoal.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.wishlistItem.count({ where: { userId: user.id } })).toBe(0);

    const dashboard = await request(app)
      .get('/api/v1/dashboard/summary')
      .set(testAuth(user.id))
      .query({ periodKey: '2026-12' });
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.summary).toMatchObject({
      openingBankBalance: '0.00',
      credits: '0.00',
      debits: '0.00',
      bankBalance: '0.00',
      totalSavings: '0.00',
      totalBalance: '0.00',
    });
  });

  it('saves a manual starting balance as the period opening balance, not income', async () => {
    const user = await freshUser();
    const response = await request(app)
      .post('/api/v1/setup')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ periodKey: '2026-12', openingBalance: '12345.67' });
    expect(response.status).toBe(201);
    expect(response.body.data.period.openingBankBalance).toBe('12345.67');

    const dashboard = await request(app)
      .get('/api/v1/dashboard/summary')
      .set(testAuth(user.id))
      .query({ periodKey: '2026-12' });
    expect(dashboard.body.data.summary).toMatchObject({
      openingBankBalance: '12345.67',
      credits: '0.00',
      debits: '0.00',
      bankBalance: '12345.67',
      totalSavings: '0.00',
      totalBalance: '12345.67',
    });
    expect(await prisma.transaction.count({ where: { userId: user.id } })).toBe(0);
  });

  it('creates optional budgets, savings goals and wishlist atomically', async () => {
    const user = await freshUser();
    const response = await request(app)
      .post('/api/v1/setup')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({
        periodKey: '2026-12',
        openingBalance: '5000.00',
        budgets: [
          { category: 'canteen', limit: '2000.00' },
          { category: 'travel', limit: '1000.00' },
        ],
        savingsGoals: { bigTarget: '60000.00', emergencyFund: true },
        wishlist: [
          { name: 'New Headphones', price: '29990.00', artwork: 'headphones' },
          { name: 'Camera', price: '7499.00' },
        ],
      });
    expect(response.status).toBe(201);
    expect(response.body.data.summary).toEqual({ budgets: 2, savingsGoals: 4, wishlistItems: 2 });

    expect(await prisma.budget.count({ where: { userId: user.id } })).toBe(2);
    expect(await prisma.savingsGoal.count({ where: { userId: user.id } })).toBe(4);
    expect(await prisma.wishlistItem.count({ where: { userId: user.id } })).toBe(2);
    expect(await prisma.transaction.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.savingsContribution.count({ where: { userId: user.id } })).toBe(0);

    const savings = await request(app).get('/api/v1/savings').set(testAuth(user.id));
    expect(savings.status).toBe(200);
    expect(savings.body.data.buckets).toMatchObject({
      dream: '0.00',
      big: '0.00',
      emergency: '0.00',
      total: '0.00',
    });
    expect(savings.body.data.goals.big).toMatchObject({ target: '60000.00', balance: '0.00' });
    expect(savings.body.data.goals.emergency).toMatchObject({ target: null, balance: '0.00' });
    expect(savings.body.data.goals.dreams).toHaveLength(2);
  });

  it('rejects missing idempotency, bad input, duplicate categories and userId injection', async () => {
    const user = await freshUser();

    const noKey = await request(app)
      .post('/api/v1/setup')
      .set(testAuth(user.id))
      .send({ periodKey: '2026-12', openingBalance: '0' });
    expect(noKey.status).toBe(400);
    expect(noKey.body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');

    const badCases: Array<Record<string, unknown>> = [
      { periodKey: '2026-12', openingBalance: '-1.00' },
      { periodKey: '2026-13', openingBalance: '0' },
      { periodKey: '2026-12', openingBalance: '0', userId: user.id },
      {
        periodKey: '2026-12',
        openingBalance: '0',
        budgets: [{ category: 'not-a-category', limit: '10.00' }],
      },
      {
        periodKey: '2026-12',
        openingBalance: '0',
        wishlist: [{ name: 'Same', price: '10.00' }, { name: 'same', price: '20.00' }],
      },
    ];
    for (const body of badCases) {
      const response = await request(app)
        .post('/api/v1/setup')
        .set(testAuth(user.id))
        .set('Idempotency-Key', newIdempotencyKey())
        .send(body);
      expect(response.status, JSON.stringify(body)).toBeGreaterThanOrEqual(400);
      expect(response.status).toBeLessThan(500);
    }
    expect(await prisma.financialPeriod.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.budget.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.savingsGoal.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.wishlistItem.count({ where: { userId: user.id } })).toBe(0);
  });

  it('allows adding Big Savings and Emergency Fund goals later', async () => {
    const user = await freshUser();
    await request(app)
      .post('/api/v1/setup')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ periodKey: '2026-12', openingBalance: '0' });

    const bigKey = newIdempotencyKey();
    const big = await request(app)
      .post('/api/v1/savings/goals')
      .set(testAuth(user.id))
      .set('Idempotency-Key', bigKey)
      .send({ bucket: 'big', target: '25000.00' });
    expect(big.status).toBe(201);
    expect(big.body.data).toMatchObject({ bucket: 'big', target: '25000.00', balance: '0.00' });

    const bigReplay = await request(app)
      .post('/api/v1/savings/goals')
      .set(testAuth(user.id))
      .set('Idempotency-Key', bigKey)
      .send({ bucket: 'big', target: '25000.00' });
    expect(bigReplay.status).toBe(201);
    expect(bigReplay.headers['idempotent-replayed']).toBe('true');

    const bigDuplicate = await request(app)
      .post('/api/v1/savings/goals')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ bucket: 'big', target: '30000.00' });
    expect(bigDuplicate.status).toBe(409);
    expect(bigDuplicate.body.error.code).toBe('SAVINGS_GOAL_ALREADY_EXISTS');

    const emergency = await request(app)
      .post('/api/v1/savings/goals')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ bucket: 'emergency' });
    expect(emergency.status).toBe(201);
    expect(emergency.body.data).toMatchObject({ bucket: 'emergency', target: null });

    const invalidEmergency = await request(app)
      .post('/api/v1/savings/goals')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ bucket: 'emergency', target: '100.00' });
    expect(invalidEmergency.status).toBe(400);
  });
});
