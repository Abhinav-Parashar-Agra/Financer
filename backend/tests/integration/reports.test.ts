import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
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

interface Fixture {
  userId: string;
  decPeriodId: string;
  novPeriodId: string;
  dreamId: string;
  dreamGoalId: string;
  bankAccountId: string;
}

async function seedFixture(): Promise<Fixture> {
  const user = await createTestUser(ctx, {
    fullName: 'Aarav Mehta',
    college: 'Sunrise Institute of Technology (demo)',
    course: 'B.Tech, Computer Science',
  });
  const dec = await openPeriod(ctx, user.id, '2026-12', '5000.00');
  const nov = await openPeriod(ctx, user.id, '2026-11', '1000.00');
  await addBudget(ctx, user.id, dec.id, 'zomato', '600.00');
  await addBudget(ctx, user.id, dec.id, 'canteen', '1000.00');

  const post = async (body: Record<string, unknown>) => {
    const response = await request(app)
      .post('/api/v1/transactions')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send(body);
    expect(response.status).toBe(201);
    return response;
  };
  await post({ type: 'credit', amount: '3000.00', category: 'allowance', description: 'Allowance', counterparty: 'Papa', date: '2026-12-05' });
  await post({ type: 'debit', amount: '200.00', category: 'zomato', description: 'Biryani', counterparty: 'Zomato', date: '2026-12-06' });
  await post({ type: 'debit', amount: '300.00', category: 'canteen', description: 'Canteen', counterparty: 'Campus canteen', date: '2026-12-07' });
  await post({ type: 'debit', amount: '50.00', category: 'travel', description: 'Metro', counterparty: 'Delhi Metro', date: '2026-12-08' });
  await post({ type: 'credit', amount: '500.00', category: 'gift', description: 'Gift', counterparty: 'Riya', date: '2026-11-05' });
  await post({ type: 'debit', amount: '100.00', category: 'zomato', description: 'Old biryani', counterparty: 'Zomato', date: '2026-11-10' });

  const wishlist = await request(app)
    .post('/api/v1/wishlist')
    .set(testAuth(user.id))
    .send({ name: 'Dream Headphones', price: '1000.00', artwork: 'headphones' });
  expect(wishlist.status).toBe(201);

  const saving = async (body: Record<string, unknown>) => {
    const response = await request(app)
      .post('/api/v1/savings/transfers')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send(body);
    expect(response.status).toBe(201);
    return response;
  };
  await saving({ direction: 'to-savings', bucket: 'dream', goalId: wishlist.body.data.goalId, amount: '400.00', date: '2026-12-10', note: 'Headphones' });
  await saving({ direction: 'to-savings', bucket: 'emergency', amount: '100.00', date: '2026-12-11', note: 'Buffer' });

  const accounts = await request(app).get('/api/v1/accounts').set(testAuth(user.id));
  const bank = accounts.body.data.items.find((a: { type: string }) => a.type === 'bank');

  return {
    userId: user.id,
    decPeriodId: dec.id,
    novPeriodId: nov.id,
    dreamId: wishlist.body.data.id,
    dreamGoalId: wishlist.body.data.goalId,
    bankAccountId: bank.id,
  };
}

describe('me — profile and preferences', () => {
  it('reads and updates profile and notification preferences with audit', async () => {
    const user = await createTestUser(ctx);
    const me = await request(app).get('/api/v1/me').set(testAuth(user.id));
    expect(me.status).toBe(200);
    expect(me.body.data).toMatchObject({
      id: user.id,
      email: user.email,
      fullName: 'Test User',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      preferences: { budgetAlerts: true, goalMilestones: true, reduceMotion: false },
    });
    expect(me.body.data).not.toHaveProperty('googleSubject');

    const other = await createTestUser(ctx, { email: 'taken@example.com' });
    const patch = await request(app)
      .patch('/api/v1/me')
      .set(testAuth(user.id))
      .send({
        fullName: 'Updated Name',
        college: null,
        timezone: 'UTC',
        preferences: { budgetAlerts: false, reduceMotion: true },
      });
    expect(patch.status).toBe(200);
    expect(patch.body.data).toMatchObject({
      fullName: 'Updated Name',
      college: null,
      timezone: 'UTC',
      preferences: { budgetAlerts: false, goalMilestones: true, reduceMotion: true },
    });
    expect(await prisma.auditEvent.count({ where: { action: 'USER_PROFILE_UPDATED' } })).toBe(1);

    const emailConflict = await request(app)
      .patch('/api/v1/me')
      .set(testAuth(user.id))
      .send({ email: other.email });
    expect(emailConflict.status).toBe(409);
    expect(emailConflict.body.error.code).toBe('CONFLICT');

    const invalidCases: Array<Record<string, unknown>> = [
      {},
      { email: 'not-an-email' },
      { fullName: 'A' },
      { timezone: 'Mars/Olympus' },
      { preferences: {} },
      { preferences: { budgetAlerts: 'yes' } },
      { currency: 'USD' },
      { userId: other.id },
    ];
    for (const body of invalidCases) {
      const response = await request(app).patch('/api/v1/me').set(testAuth(user.id)).send(body);
      expect(response.status, JSON.stringify(body)).toBe(400);
    }
  });
});

describe('dashboard and accounts', () => {
  it('returns the authoritative dashboard summary for the current period', async () => {
    const f = await seedFixture();
    const response = await request(app)
      .get('/api/v1/dashboard/summary')
      .set(testAuth(f.userId));
    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.period).toMatchObject({ id: f.decPeriodId, periodKey: '2026-12', openingBankBalance: '5000.00' });
    expect(data.summary).toEqual({
      openingBankBalance: '5000.00',
      credits: '3000.00',
      debits: '550.00',
      transfersToSavings: '500.00',
      transfersFromSavings: '0.00',
      netTransfers: '500.00',
      bankBalance: '6950.00',
      isBankBalanceNegative: false,
      totalSavings: '500.00',
      totalBalance: '7450.00',
      savingsBuckets: { dream: '400.00', big: '0.00', emergency: '100.00', total: '500.00' },
    });
    expect(data.bank).toMatchObject({
      openingBalance: '5000.00',
      credits: '3000.00',
      debits: '550.00',
      netTransfers: '500.00',
      balance: '6950.00',
    });
    expect(data.budgets).toHaveLength(2);
    expect(data.budgets[0]).toMatchObject({ category: 'zomato', spent: '200.00', limit: '600.00', status: 'normal' });
    expect(data.budgets[1]).toMatchObject({ category: 'canteen', spent: '300.00', limit: '1000.00', status: 'normal' });
    expect(data.recentTransactions).toHaveLength(5);
    expect(data.recentTransactions.map((t: { date: string }) => t.date)).toEqual([
      '2026-12-11',
      '2026-12-10',
      '2026-12-08',
      '2026-12-07',
      '2026-12-06',
    ]);
    expect(data.currentPeriodId).toBe(f.decPeriodId);
    expect(data.currentPeriodKey).toBe('2026-12');
    expect(data.today).toBe('2026-12-19');
    expect(data.savings.goals.big).toMatchObject({ bucket: 'big', balance: '0.00', target: null });
    expect(data.savings.goals.dreams).toHaveLength(1);
    expect(data.user).toMatchObject({ email: expect.any(String), currency: 'INR' });
  });

  it('supports historical period summaries while keeping savings as current standing', async () => {
    const f = await seedFixture();
    const response = await request(app)
      .get('/api/v1/dashboard/summary')
      .set(testAuth(f.userId))
      .query({ periodKey: '2026-11' });
    expect(response.status).toBe(200);
    expect(response.body.data.period.periodKey).toBe('2026-11');
    expect(response.body.data.summary).toMatchObject({
      openingBankBalance: '1000.00',
      credits: '500.00',
      debits: '100.00',
      bankBalance: '1400.00',
      totalSavings: '500.00',
      totalBalance: '1900.00',
    });
    expect(response.body.data.budgets).toEqual([]);

    const missing = await request(app)
      .get('/api/v1/dashboard/summary')
      .set(testAuth(f.userId))
      .query({ periodKey: '2020-01' });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('FINANCIAL_PERIOD_NOT_FOUND');

    const invalid = await request(app)
      .get('/api/v1/dashboard/summary')
      .set(testAuth(f.userId))
      .query({ periodKey: '2026-13' });
    expect(invalid.status).toBe(400);
  });

  it('lists accounts with derived balances and as-of period metadata', async () => {
    const f = await seedFixture();
    const list = await request(app).get('/api/v1/accounts').set(testAuth(f.userId));
    expect(list.status).toBe(200);
    const items = list.body.data.items as Array<Record<string, any>>;
    expect(items.map((a) => a.type)).toEqual(['bank', 'savings_big', 'savings_emergency', 'savings_dream']);
    const [bank, big, emergency, dream] = items;
    expect(bank).toMatchObject({
      id: f.bankAccountId,
      balance: '6950.00',
      isNegative: false,
      asOfPeriodId: f.decPeriodId,
      asOfPeriodKey: '2026-12',
      savings: null,
    });
    expect(big).toMatchObject({ balance: '0.00', asOfPeriodId: null, savings: { bucket: 'big', goalStatus: 'active' } });
    expect(emergency).toMatchObject({ balance: '100.00', savings: { bucket: 'emergency' } });
    expect(dream).toMatchObject({
      balance: '400.00',
      savings: { bucket: 'dream', goalStatus: 'active', wishlistItemId: f.dreamId },
    });

    const single = await request(app).get(`/api/v1/accounts/${dream.id}`).set(testAuth(f.userId));
    expect(single.status).toBe(200);
    expect(single.body.data.balance).toBe('400.00');

    const missing = await request(app)
      .get('/api/v1/accounts/00000000-0000-4000-8000-000000000000')
      .set(testAuth(f.userId));
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('ACCOUNT_NOT_FOUND');
  });
});

describe('analytics and savings overview', () => {
  it('computes monthly analytics, category shares, budget utilisation and trend', async () => {
    const f = await seedFixture();
    const response = await request(app)
      .get('/api/v1/analytics/monthly')
      .set(testAuth(f.userId))
      .query({ periodKey: '2026-12' });
    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data).toMatchObject({
      periodKey: '2026-12',
      label: 'December 2026',
      credits: '3000.00',
      debits: '550.00',
      netCashFlow: '2450.00',
      savingsAdded: '500.00',
      savingsRate: 0.1666,
    });
    expect(data.budgetUtilisation).toHaveLength(2);
    expect(data.spendingByCategory.map((c: { category: string; amount: string; share: number }) => [c.category, c.amount, c.share])).toEqual([
      ['canteen', '300.00', 0.5454],
      ['zomato', '200.00', 0.3636],
      ['travel', '50.00', 0.0909],
      ['shopping', '0.00', 0],
      ['entertainment', '0.00', 0],
      ['miscellaneous', '0.00', 0],
    ]);
    expect(data.trend).toHaveLength(2);
    expect(data.trend[0]).toMatchObject({
      periodKey: '2026-11',
      credits: '500.00',
      debits: '100.00',
      savingsAdded: '0.00',
      netCashFlow: '400.00',
      savingsBalance: '0.00',
      isCurrent: false,
    });
    expect(data.trend[1]).toMatchObject({
      periodKey: '2026-12',
      credits: '3000.00',
      debits: '550.00',
      savingsAdded: '500.00',
      savingsBalance: '500.00',
      isCurrent: true,
    });

    const oneMonth = await request(app)
      .get('/api/v1/analytics/monthly')
      .set(testAuth(f.userId))
      .query({ periodKey: '2026-12', months: 1 });
    expect(oneMonth.body.data.trend).toHaveLength(1);
    expect(oneMonth.body.data.trend[0].periodKey).toBe('2026-12');

    for (const query of [{ months: 0 }, { months: 25 }, { months: 'abc' }, { periodKey: 'bad' }]) {
      const invalid = await request(app).get('/api/v1/analytics/monthly').set(testAuth(f.userId)).query(query);
      expect(invalid.status).toBe(400);
    }
  });

  it('returns savings overview, goal filters and transfer history with pagination', async () => {
    const f = await seedFixture();
    const overview = await request(app).get('/api/v1/savings').set(testAuth(f.userId));
    expect(overview.status).toBe(200);
    expect(overview.body.data.buckets).toEqual({ dream: '400.00', big: '0.00', emergency: '100.00', total: '500.00' });
    expect(overview.body.data.goals.big).toMatchObject({ bucket: 'big', balance: '0.00', target: null, progressPercentage: null });
    expect(overview.body.data.goals.emergency).toMatchObject({ bucket: 'emergency', balance: '100.00' });
    expect(overview.body.data.goals.dreams).toHaveLength(1);
    expect(overview.body.data.goals.dreams[0]).toMatchObject({
      id: f.dreamGoalId,
      bucket: 'dream',
      balance: '400.00',
      target: '1000.00',
      remainingToTarget: '600.00',
      progressPercentage: 40,
    });
    expect(overview.body.data.recentTransfers.map((t: { bucket: string; amount: string }) => [t.bucket, t.amount])).toEqual([
      ['emergency', '100.00'],
      ['dream', '400.00'],
    ]);

    const emergencyGoals = await request(app)
      .get('/api/v1/savings/goals')
      .set(testAuth(f.userId))
      .query({ bucket: 'emergency' });
    expect(emergencyGoals.status).toBe(200);
    expect(emergencyGoals.body.data.items).toHaveLength(1);
    expect(emergencyGoals.body.data.buckets.total).toBe('500.00');

    const dreamTransfers = await request(app)
      .get('/api/v1/savings/transfers')
      .set(testAuth(f.userId))
      .query({ bucket: 'dream' });
    expect(dreamTransfers.body.data.items).toHaveLength(1);
    expect(dreamTransfers.body.data.items[0]).toMatchObject({ bucket: 'dream', amount: '400.00', note: 'Headphones' });

    const page = await request(app)
      .get('/api/v1/savings/transfers')
      .set(testAuth(f.userId))
      .query({ page: 1, pageSize: 1 });
    expect(page.body.data.items).toHaveLength(1);
    expect(page.body.meta.pagination).toMatchObject({ page: 1, pageSize: 1, total: 2, totalPages: 2, hasNextPage: true });

    const incoming = await request(app)
      .get('/api/v1/savings/transfers')
      .set(testAuth(f.userId))
      .query({ direction: 'from-savings' });
    expect(incoming.body.data.items).toHaveLength(0);

    expect(
      (await request(app).get('/api/v1/savings/transfers').set(testAuth(f.userId)).query({ bucket: 'nope' })).status,
    ).toBe(400);
  });
});
