import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { fixedClock } from '../../src/lib/clock.js';
import type { ServiceContext } from '../../src/services/context.js';
import {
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

async function setup(openingBalance = '6000.00') {
  const user = await createTestUser(ctx);
  const period = await openPeriod(ctx, user.id, '2026-12', openingBalance);
  return { user, period };
}

async function createDream(userId: string, overrides: Record<string, unknown> = {}) {
  const response = await request(app)
    .post('/api/v1/wishlist')
    .set(testAuth(userId))
    .send({ name: 'Sony Headphones', price: '1000.00', ...overrides });
  expect(response.status).toBe(201);
  return response.body.data as {
    id: string;
    goalId: string;
    price: string;
    saved: string;
    purchaseStatus: string;
    goalStatus: string;
  };
}

async function goalsOf(userId: string) {
  const response = await request(app).get('/api/v1/savings/goals').set(testAuth(userId));
  expect(response.status).toBe(200);
  return response.body.data as {
    items: Array<{ id: string; bucket: string; balance: string; target: string | null; status: string }>;
    buckets: Record<string, string>;
  };
}

function transfer(
  userId: string,
  body: Record<string, unknown>,
  key: string = newIdempotencyKey(),
  target = app,
) {
  return request(target)
    .post('/api/v1/savings/transfers')
    .set(testAuth(userId))
    .set('Idempotency-Key', key)
    .send(body);
}

async function overview(userId: string) {
  const response = await request(app).get('/api/v1/savings').set(testAuth(userId));
  expect(response.status).toBe(200);
  return response.body.data as {
    buckets: { dream: string; big: string; emergency: string; total: string };
    goals: { big: { id: string; balance: string; target: string | null; remainingToTarget: string | null; progressPercentage: number | null; status: string } | null; emergency: { id: string } | null; dreams: unknown[] };
    recentTransfers: unknown[];
  };
}

describe('savings — dream contributions', () => {
  it('moves money from bank to a dream atomically without touching income or expenses', async () => {
    const { user } = await setup('6000.00');
    const dream = await createDream(user.id, { artwork: 'headphones', productUrl: 'https://www.example.com/p/1' });
    expect(dream).toMatchObject({
      id: dream.goalId,
      price: '1000.00',
      saved: '0.00',
      purchaseStatus: 'saving',
      goalStatus: 'active',
    });

    const goals = await goalsOf(user.id);
    expect(goals.items.map((g) => g.bucket)).toEqual(['big', 'emergency', 'dream']);
    expect(goals.buckets).toEqual({ dream: '0.00', big: '0.00', emergency: '0.00', total: '0.00' });

    const response = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'dream',
      goalId: dream.goalId,
      amount: '500.00',
      date: '2026-12-10',
      note: 'First top-up',
    });
    expect(response.status).toBe(201);
    expect(response.body.data.transfer).toMatchObject({
      bucket: 'dream',
      direction: 'to-savings',
      goalId: dream.goalId,
      amount: '500.00',
      date: '2026-12-10',
      note: 'First top-up',
    });
    expect(response.body.data.transaction).toMatchObject({
      type: 'transfer',
      status: 'posted',
      category: 'internal-transfer',
      amount: '500.00',
      transfer: { bucket: 'dream', direction: 'to-savings', goalId: dream.goalId },
    });
    expect(response.body.data.contribution).toMatchObject({
      kind: 'contribution',
      amount: '500.00',
      accountId: expect.any(String),
      goalId: dream.goalId,
    });
    expect(response.body.data.bankBalance).toMatchObject({
      openingBalance: '6000.00',
      credits: '0.00',
      debits: '0.00',
      transfersToSavings: '500.00',
      transfersFromSavings: '0.00',
      balance: '5500.00',
    });
    expect(response.body.data.savings).toMatchObject({
      bucket: 'dream',
      balance: '500.00',
      goal: { balance: '500.00', target: '1000.00', remainingToTarget: '500.00', progressPercentage: 50, status: 'active' },
      wishlistItem: { saved: '500.00', remaining: '500.00', progressPercentage: 50, purchaseStatus: 'saving' },
    });

    const summary = await request(app).get('/api/v1/dashboard/summary').set(testAuth(user.id));
    expect(summary.body.data.summary).toMatchObject({
      credits: '0.00',
      debits: '0.00',
      netTransfers: '500.00',
      bankBalance: '5500.00',
      totalSavings: '500.00',
      totalBalance: '6000.00',
      savingsBuckets: { dream: '500.00', big: '0.00', emergency: '0.00', total: '500.00' },
    });

    const item = await request(app).get(`/api/v1/wishlist/${dream.id}`).set(testAuth(user.id));
    expect(item.body.data).toMatchObject({ saved: '500.00', remaining: '500.00', progressPercentage: 50 });

    const savings = await overview(user.id);
    expect(savings.buckets).toEqual({ dream: '500.00', big: '0.00', emergency: '0.00', total: '500.00' });
    expect(savings.recentTransfers).toHaveLength(1);
  });

  it('enforces dream goal caps and marks a fully funded dream ready', async () => {
    const { user } = await setup('6000.00');
    const dream = await createDream(user.id, { price: '1000.00' });

    const tooMuch = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'dream',
      goalId: dream.goalId,
      amount: '1000.01',
    });
    expect(tooMuch.status).toBe(409);
    expect(tooMuch.body.error.code).toBe('EXCEEDS_GOAL_REMAINING');

    const funded = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'dream',
      goalId: dream.goalId,
      amount: '1000.00',
    });
    expect(funded.status).toBe(201);
    expect(funded.body.data.savings.wishlistItem).toMatchObject({
      saved: '1000.00',
      remaining: '0.00',
      progressPercentage: 100,
      purchaseStatus: 'ready',
    });
    expect(funded.body.data.savings.goal).toMatchObject({
      balance: '1000.00',
      remainingToTarget: '0.00',
      progressPercentage: 100,
      isFullyFunded: true,
      status: 'achieved',
    });

    const extra = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'dream',
      goalId: dream.goalId,
      amount: '0.01',
    });
    expect(extra.status).toBe(409);
    expect(extra.body.error.code).toBe('SAVINGS_GOAL_FULLY_FUNDED');

    // A partial dream withdrawal reverses the READY state back to SAVING.
    const withdrawal = await transfer(user.id, {
      direction: 'from-savings',
      bucket: 'dream',
      goalId: dream.goalId,
      amount: '200.00',
      note: 'Changed my mind',
    });
    expect(withdrawal.status).toBe(201); // creating a transfer always returns 201
    expect(withdrawal.body.data.savings.balance).toBe('800.00');
    expect(withdrawal.body.data.savings.wishlistItem).toMatchObject({
      saved: '800.00',
      purchaseStatus: 'saving',
    });
    expect(withdrawal.body.data.savings.goal.status).toBe('active');
    expect(withdrawal.body.data.bankBalance.balance).toBe('5200.00');
    expect(withdrawal.body.data.transaction.transfer.direction).toBe('from-savings');
  });

  it('rejects contributions when the bank balance or savings balance is insufficient', async () => {
    const { user } = await setup('100.00');
    const dream = await createDream(user.id, { price: '1000.00' });
    const tooMuch = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'dream',
      goalId: dream.goalId,
      amount: '150.00',
    });
    expect(tooMuch.status).toBe(409);
    expect(tooMuch.body.error.code).toBe('INSUFFICIENT_BANK_BALANCE');
    expect(await prisma.transaction.count()).toBe(0);
    expect(await prisma.savingsContribution.count()).toBe(0);
    expect(await prisma.internalTransfer.count()).toBe(0);
    expect(await prisma.idempotencyRecord.count()).toBe(0);

    // The failed key was rolled back, so the same key succeeds after a credit.
    const key = newIdempotencyKey();
    const failed = await transfer(
      user.id,
      { direction: 'to-savings', bucket: 'dream', goalId: dream.goalId, amount: '120.00' },
      key,
    );
    expect(failed.status).toBe(409);
    expect(failed.body.error.code).toBe('INSUFFICIENT_BANK_BALANCE');
    await request(app)
      .post('/api/v1/transactions')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({
        type: 'credit',
        amount: '50.00',
        category: 'gift',
        description: 'Gift',
        counterparty: 'Riya',
        date: '2026-12-05',
      });
    const retried = await transfer(
      user.id,
      { direction: 'to-savings', bucket: 'dream', goalId: dream.goalId, amount: '120.00' },
      key,
    );
    expect(retried.status).toBe(201);
    expect(retried.headers['idempotent-replayed']).toBeUndefined();
    expect(retried.body.data.bankBalance.balance).toBe('30.00');
  });
});

describe('savings — Big Savings and Emergency Fund', () => {
  it('requires a target before Big Savings contributions and enforces the target cap', async () => {
    const { user } = await setup('6000.00');
    const goals = await goalsOf(user.id);
    const big = goals.items.find((g) => g.bucket === 'big')!;
    expect(big.target).toBeNull();

    const noTarget = await transfer(user.id, { direction: 'to-savings', bucket: 'big', amount: '100.00' });
    expect(noTarget.status).toBe(409);
    expect(noTarget.body.error.code).toBe('SAVINGS_TARGET_NOT_SET');

    const setTarget = await request(app)
      .patch(`/api/v1/savings/goals/${big.id}`)
      .set(testAuth(user.id))
      .send({ target: '1000.00' });
    expect(setTarget.status).toBe(200);
    expect(setTarget.body.data).toMatchObject({
      id: big.id,
      bucket: 'big',
      target: '1000.00',
      balance: '0.00',
      remainingToTarget: '1000.00',
      progressPercentage: 0,
      status: 'active',
    });

    const first = await transfer(user.id, { direction: 'to-savings', bucket: 'big', amount: '400.00', note: 'Monthly' });
    expect(first.status).toBe(201);
    expect(first.body.data.savings.goal).toMatchObject({
      balance: '400.00',
      target: '1000.00',
      remainingToTarget: '600.00',
      progressPercentage: 40,
      status: 'active',
    });

    const over = await transfer(user.id, { direction: 'to-savings', bucket: 'big', amount: '600.01' });
    expect(over.status).toBe(409);
    expect(over.body.error.code).toBe('EXCEEDS_GOAL_REMAINING');

    const complete = await transfer(user.id, { direction: 'to-savings', bucket: 'big', amount: '600.00' });
    expect(complete.status).toBe(201);
    expect(complete.body.data.savings.goal).toMatchObject({
      balance: '1000.00',
      remainingToTarget: '0.00',
      progressPercentage: 100,
      isFullyFunded: true,
      status: 'achieved',
    });
    const fundedAgain = await transfer(user.id, { direction: 'to-savings', bucket: 'big', amount: '1.00' });
    expect(fundedAgain.status).toBe(409);
    expect(fundedAgain.body.error.code).toBe('SAVINGS_GOAL_FULLY_FUNDED');

    const belowBalance = await request(app)
      .patch(`/api/v1/savings/goals/${big.id}`)
      .set(testAuth(user.id))
      .send({ target: '1000.00' });
    expect(belowBalance.status).toBe(409);
    expect(belowBalance.body.error.code).toBe('SAVINGS_TARGET_BELOW_BALANCE');

    const raised = await request(app)
      .patch(`/api/v1/savings/goals/${big.id}`)
      .set(testAuth(user.id))
      .send({ target: '2500.00' });
    expect(raised.status).toBe(200);
    expect(raised.body.data).toMatchObject({
      target: '2500.00',
      balance: '1000.00',
      remainingToTarget: '1500.00',
      progressPercentage: 40,
      status: 'active',
    });
  });

  it('supports Emergency Fund contributions and withdrawals with full balance checks', async () => {
    const { user } = await setup('6000.00');
    const contribute = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'emergency',
      amount: '500.00',
      note: 'Safety top-up',
    });
    expect(contribute.status).toBe(201);
    expect(contribute.body.data.savings).toMatchObject({ bucket: 'emergency', balance: '500.00' });
    expect(contribute.body.data.savings.goal.target).toBeNull();

    const withdraw = await transfer(user.id, {
      direction: 'from-savings',
      bucket: 'emergency',
      amount: '200.00',
      date: '2026-12-12',
      note: 'Clinic visit',
    });
    expect(withdraw.status).toBe(201);
    expect(withdraw.body.data.savings).toMatchObject({ bucket: 'emergency', balance: '300.00' });
    expect(withdraw.body.data.contribution).toMatchObject({ kind: 'withdrawal', note: 'Clinic visit' });
    expect(withdraw.body.data.transaction).toMatchObject({
      type: 'transfer',
      transfer: { bucket: 'emergency', direction: 'from-savings' },
    });
    expect(withdraw.body.data.bankBalance).toMatchObject({
      transfersToSavings: '500.00',
      transfersFromSavings: '200.00',
      netTransfers: '300.00',
      balance: '5700.00',
    });

    const excessive = await transfer(user.id, {
      direction: 'from-savings',
      bucket: 'emergency',
      amount: '300.01',
      note: 'Too much',
    });
    expect(excessive.status).toBe(409);
    expect(excessive.body.error.code).toBe('INSUFFICIENT_SAVINGS_BALANCE');

    const beforeFailure = await prisma.transaction.count();
    const missingNote = await transfer(user.id, {
      direction: 'from-savings',
      bucket: 'emergency',
      amount: '100.00',
    });
    expect(missingNote.status).toBe(400);
    expect(missingNote.body.error.code).toBe('VALIDATION_ERROR');
    const shortNote = await transfer(user.id, {
      direction: 'from-savings',
      bucket: 'emergency',
      amount: '100.00',
      note: 'ab',
    });
    expect(shortNote.status).toBe(400);
    expect(await prisma.transaction.count()).toBe(beforeFailure);

    const exact = await transfer(user.id, {
      direction: 'from-savings',
      bucket: 'emergency',
      amount: '300.00',
      note: 'Full withdrawal',
    });
    expect(exact.status).toBe(201);
    expect(exact.body.data.savings.balance).toBe('0.00');
    expect(exact.body.data.bankBalance.balance).toBe('6000.00');
  });

  it('refuses target edits for non-Big goals', async () => {
    const { user } = await setup();
    const dream = await createDream(user.id);
    const goals = await goalsOf(user.id);
    const emergency = goals.items.find((g) => g.bucket === 'emergency')!;
    for (const goalId of [emergency.id, dream.goalId]) {
      const response = await request(app)
        .patch(`/api/v1/savings/goals/${goalId}`)
        .set(testAuth(user.id))
        .send({ target: '1000.00' });
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('SAVINGS_TARGET_NOT_EDITABLE');
    }
  });
});

describe('savings — current-period rules and validation', () => {
  it('only allows savings movements in the current open period and never in the future', async () => {
    const { user } = await setup('6000.00');
    const dream = await createDream(user.id);

    const past = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'dream',
      goalId: dream.goalId,
      amount: '100.00',
      date: '2026-11-15',
    });
    expect(past.status).toBe(409);
    expect(past.body.error.code).toBe('SAVINGS_MOVEMENT_OUTSIDE_CURRENT_PERIOD');

    const future = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'emergency',
      amount: '100.00',
      date: '2026-12-25',
    });
    expect(future.status).toBe(400);
    expect(future.body.error.code).toBe('DATE_IN_FUTURE');

    const start = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'emergency',
      amount: '100.00',
      date: '2026-12-04',
    });
    expect(start.status).toBe(201);
    const today = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'emergency',
      amount: '100.00',
      date: '2026-12-19',
    });
    expect(today.status).toBe(201);

    // A different timezone can make "today" a different date for period checks.
    const nyUser = await createTestUser(ctx, { timezone: 'America/New_York' });
    const nyApp = createTestApp(ctx, { clock: fixedClock('2026-12-20T02:00:00Z') }).app; // Dec 19 21:00 in New York
    await openPeriod(ctx, nyUser.id, '2026-12', '1000.00');
    const nyTransfer = await transfer(
      nyUser.id,
      { direction: 'to-savings', bucket: 'emergency', amount: '100.00', date: '2026-12-19' },
      newIdempotencyKey(),
      nyApp,
    );
    expect(nyTransfer.status).toBe(201);
  });

  it('requires an existing open current period', async () => {
    const userNoPeriod = await createTestUser(ctx);
    const missing = await transfer(userNoPeriod.id, {
      direction: 'to-savings',
      bucket: 'emergency',
      amount: '100.00',
      date: '2026-12-10',
    });
    expect(missing.status).toBe(409);
    expect(missing.body.error.code).toBe('CURRENT_PERIOD_NOT_FOUND');

    const userClosed = await createTestUser(ctx);
    const period = await openPeriod(ctx, userClosed.id, '2026-12', '1000.00');
    await request(app).post(`/api/v1/financial-periods/${period.id}/close`).set(testAuth(userClosed.id));
    const closed = await transfer(userClosed.id, {
      direction: 'to-savings',
      bucket: 'emergency',
      amount: '100.00',
      date: '2026-12-10',
    });
    expect(closed.status).toBe(409);
    expect(closed.body.error.code).toBe('PERIOD_CLOSED');
    expect(await prisma.transaction.count()).toBe(0);
  });

  it('validates transfer payloads and rejects cross-field inconsistencies', async () => {
    const { user } = await setup('6000.00');
    const dream = await createDream(user.id);
    const cases: Array<[Record<string, unknown>, number, string]> = [
      [{ direction: 'sideways', bucket: 'emergency', amount: '10.00' }, 400, 'VALIDATION_ERROR'],
      [{ direction: 'to-savings', bucket: 'vacation', amount: '10.00' }, 400, 'VALIDATION_ERROR'],
      [{ direction: 'to-savings', bucket: 'dream', amount: '10.00' }, 400, 'VALIDATION_ERROR'],
      [{ direction: 'to-savings', bucket: 'big', goalId: dream.goalId, amount: '10.00' }, 400, 'VALIDATION_ERROR'],
      [{ direction: 'to-savings', bucket: 'emergency', amount: '0.00' }, 400, 'VALIDATION_ERROR'],
      [{ direction: 'to-savings', bucket: 'emergency', amount: '-1.00' }, 400, 'VALIDATION_ERROR'],
      [{ direction: 'to-savings', bucket: 'emergency', amount: '1.001' }, 400, 'VALIDATION_ERROR'],
      [{ direction: 'to-savings', bucket: 'emergency', amount: 100 }, 400, 'VALIDATION_ERROR'],
      [{ direction: 'to-savings', bucket: 'emergency', amount: '10.00', date: '2026-02-30' }, 400, 'VALIDATION_ERROR'],
      [{ direction: 'to-savings', bucket: 'emergency', amount: '10.00', userId: user.id }, 400, 'VALIDATION_ERROR'],
      [{ direction: 'to-savings', bucket: 'dream', goalId: '00000000-0000-4000-8000-000000000000', amount: '10.00' }, 404, 'SAVINGS_GOAL_NOT_FOUND'],
      [{ direction: 'from-savings', bucket: 'emergency', amount: '10.00' }, 400, 'VALIDATION_ERROR'],
    ];
    for (const [body, status, code] of cases) {
      const response = await transfer(user.id, body);
      expect(response.status, JSON.stringify(body)).toBe(status);
      expect(response.body.error.code, JSON.stringify(body)).toBe(code);
    }
    expect(await prisma.transaction.count()).toBe(0);

    const missingKey = await request(app)
      .post('/api/v1/savings/transfers')
      .set(testAuth(user.id))
      .send({ direction: 'to-savings', bucket: 'emergency', amount: '10.00' });
    expect(missingKey.status).toBe(400);
    expect(missingKey.body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
  });
});

describe('wishlist — CRUD, validation and removal refunds', () => {
  it('creates, lists, updates and validates wishlist items', async () => {
    const { user } = await setup();
    const created = await createDream(user.id, {
      name: 'Sony WH-1000XM5 Headphones',
      price: '29990.00',
      artwork: 'headphones',
      productUrl: 'https://www.example.com/products/sony',
    });
    expect(created).toMatchObject({ name: 'Sony WH-1000XM5 Headphones', price: '29990.00' });

    const detail = await request(app).get(`/api/v1/wishlist/${created.id}`).set(testAuth(user.id));
    expect(detail.body.data).toMatchObject({
      artwork: 'headphones',
      productUrl: 'https://www.example.com/products/sony',
      saved: '0.00',
    });

    const duplicate = await request(app)
      .post('/api/v1/wishlist')
      .set(testAuth(user.id))
      .send({ name: 'sony wh-1000xm5 headphones', price: '1000.00' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('WISHLIST_NAME_CONFLICT');

    // Another user may use the same dream name (per-user namespace).
    const other = await createTestUser(ctx);
    await createDream(other.id, { name: 'Sony WH-1000XM5 Headphones', price: '500.00' });
    // A second dream for the same user is used to test rename conflicts.
    const secondDream = await createDream(user.id, { name: 'Kindle Paperwhite', price: '1000.00' });

    const invalidCases: Array<[Record<string, unknown>, number]> = [
      [{ name: 'A', price: '10.00' }, 400],
      [{ name: 'x'.repeat(53), price: '10.00' }, 400],
      [{ name: 'Valid Name', price: '0.00' }, 400],
      [{ name: 'Valid Name', price: '-1.00' }, 400],
      [{ name: 'Valid Name', price: '10.001' }, 400],
      [{ name: 'Valid Name', price: 10 }, 400],
      [{ name: 'Valid Name', price: '10.00', productUrl: 'javascript:alert(1)' }, 400],
      [{ name: 'Valid Name', price: '10.00', productUrl: 'ftp://example.com/file' }, 400],
      [{ name: 'Valid Name', price: '10.00', productUrl: 'https://user:pass@example.com/x' }, 400],
      [{ name: 'Valid Name', price: '10.00', artwork: 'spaceship' }, 400],
      [{ name: 'Valid Name', price: '10.00', userId: user.id }, 400],
    ];
    for (const [body, status] of invalidCases) {
      const response = await request(app).post('/api/v1/wishlist').set(testAuth(user.id)).send(body);
      expect(response.status, JSON.stringify(body)).toBe(status);
    }

    // Contribute, then edit the price below saved → READY, and clear optional fields.
    await transfer(user.id, { direction: 'to-savings', bucket: 'dream', goalId: created.goalId, amount: '800.00' });
    const lowered = await request(app)
      .patch(`/api/v1/wishlist/${created.id}`)
      .set(testAuth(user.id))
      .send({ price: '700.00', productUrl: null, artwork: 'camera' });
    expect(lowered.status).toBe(200);
    expect(lowered.body.data).toMatchObject({
      price: '700.00',
      saved: '800.00',
      remaining: '0.00',
      progressPercentage: 100,
      purchaseStatus: 'ready',
      goalStatus: 'achieved',
      productUrl: null,
      artwork: 'camera',
    });

    const conflict = await request(app)
      .patch(`/api/v1/wishlist/${created.id}`)
      .set(testAuth(user.id))
      .send({ name: 'kindle paperwhite' });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('WISHLIST_NAME_CONFLICT');

    // Re-casing your own dream name is allowed (not a duplicate of another item).
    const recased = await request(app)
      .patch(`/api/v1/wishlist/${created.id}`)
      .set(testAuth(user.id))
      .send({ name: 'Sony WH-1000XM5 HEADPHONES' });
    expect(recased.status).toBe(200);
    expect(recased.body.data.name).toBe('Sony WH-1000XM5 HEADPHONES');

    const renamed = await request(app)
      .patch(`/api/v1/wishlist/${created.id}`)
      .set(testAuth(user.id))
      .send({ name: 'Renamed Dream', price: '2000.00' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.data).toMatchObject({
      name: 'Renamed Dream',
      price: '2000.00',
      saved: '800.00',
      purchaseStatus: 'saving',
      goalStatus: 'active',
    });

    const list = await request(app).get('/api/v1/wishlist').set(testAuth(user.id));
    expect(list.body.data.items).toHaveLength(2);
    expect(list.body.data.items.map((item: { id: string }) => item.id)).toContain(created.id);
    expect(list.body.data.items.map((item: { id: string }) => item.id)).toContain(secondDream.id);

    expect(
      (await request(app).patch(`/api/v1/wishlist/${created.id}`).set(testAuth(user.id)).send({})).status,
    ).toBe(400);
    // Three successful updates: lowered price, re-cased name, renamed dream.
    expect(await prisma.auditEvent.count({ where: { action: 'WISHLIST_ITEM_UPDATED' } })).toBe(3);
  });

  it('archives an unfunded dream without creating money movements', async () => {
    const { user } = await setup();
    const wishlist = await createDream(user.id);
    const key = newIdempotencyKey();

    const removed = await request(app)
      .delete(`/api/v1/wishlist/${wishlist.id}`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', key);
    expect(removed.status).toBe(200);
    expect(removed.body.data).toMatchObject({
      removed: true,
      id: wishlist.id,
      refunded: '0.00',
      refund: null,
      bankBalance: null,
    });
    expect(await prisma.transaction.count()).toBe(0);
    expect(await prisma.internalTransfer.count()).toBe(0);
    expect(await prisma.savingsContribution.count()).toBe(0);

    const stored = await prisma.wishlistItem.findUniqueOrThrow({ where: { id: wishlist.id } });
    expect(stored.archivedAt).not.toBeNull();
    const goal = await prisma.savingsGoal.findUniqueOrThrow({ where: { id: wishlist.goalId } });
    expect(goal.status).toBe('ARCHIVED');
    const account = await prisma.financialAccount.findUniqueOrThrow({ where: { id: goal.accountId } });
    expect(account.status).toBe('ARCHIVED');

    const list = await request(app).get('/api/v1/wishlist').set(testAuth(user.id));
    expect(list.body.data.items).toHaveLength(0);
    expect((await request(app).get(`/api/v1/wishlist/${wishlist.id}`).set(testAuth(user.id))).status).toBe(404);

    const replay = await request(app)
      .delete(`/api/v1/wishlist/${wishlist.id}`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', key);
    expect(replay.status).toBe(200);
    expect(replay.headers['idempotent-replayed']).toBe('true');

    const second = await request(app)
      .delete(`/api/v1/wishlist/${wishlist.id}`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey());
    expect(second.status).toBe(404);
    expect(second.body.error.code).toBe('WISHLIST_ITEM_NOT_FOUND');

    const noKey = await request(app).delete(`/api/v1/wishlist/${wishlist.id}`).set(testAuth(user.id));
    expect(noKey.status).toBe(400);
    expect(noKey.body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
  });

  it('returns a funded dream balance to the bank atomically and archives history', async () => {
    const { user } = await setup('6000.00');
    const wishlist = await createDream(user.id, { price: '1000.00' });
    await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'dream',
      goalId: wishlist.goalId,
      amount: '500.00',
      date: '2026-12-10',
    });
    const key = newIdempotencyKey();
    const removed = await request(app)
      .delete(`/api/v1/wishlist/${wishlist.id}`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', key)
      .send({ date: '2026-12-15' });
    expect(removed.status).toBe(200);
    expect(removed.body.data).toMatchObject({
      removed: true,
      id: wishlist.id,
      refunded: '500.00',
      bankBalance: { openingBalance: '6000.00', transfersToSavings: '500.00', transfersFromSavings: '500.00', balance: '6000.00' },
    });
    expect(removed.body.data.refund.transfer).toMatchObject({
      bucket: 'dream',
      direction: 'from-savings',
      goalId: wishlist.goalId,
      amount: '500.00',
      date: '2026-12-15',
    });
    expect(removed.body.data.refund.transaction).toMatchObject({
      type: 'transfer',
      transfer: { bucket: 'dream', direction: 'from-savings', goalId: wishlist.goalId },
    });
    expect(removed.body.data.refund.contribution.kind).toBe('withdrawal');

    const summary = await request(app).get('/api/v1/dashboard/summary').set(testAuth(user.id));
    expect(summary.body.data.summary).toMatchObject({
      bankBalance: '6000.00',
      totalSavings: '0.00',
      totalBalance: '6000.00',
      credits: '0.00',
      debits: '0.00',
    });
    // History is preserved: both the contribution and the refund remain in the ledger.
    expect(await prisma.transaction.count()).toBe(2);
    expect(await prisma.savingsContribution.count()).toBe(2);
    expect(await prisma.internalTransfer.count()).toBe(2);

    // Replay returns the same refund and never moves money twice.
    const replay = await request(app)
      .delete(`/api/v1/wishlist/${wishlist.id}`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', key)
      .send({ date: '2026-12-15' });
    expect(replay.status).toBe(200);
    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(replay.body.data.refunded).toBe('500.00');
    expect(await prisma.transaction.count()).toBe(2);

    // The archived dream can no longer receive contributions or be reversed.
    const archivedGoal = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'dream',
      goalId: wishlist.goalId,
      amount: '10.00',
    });
    expect(archivedGoal.status).toBe(409);
    expect(['SAVINGS_GOAL_NOT_ACTIVE', 'SAVINGS_ACCOUNT_ARCHIVED']).toContain(archivedGoal.body.error.code);

    const originalContributionTx = await prisma.transaction.findFirstOrThrow({
      where: { type: 'TRANSFER', transferDirection: 'TO_SAVINGS' },
    });
    const reverseArchived = await request(app)
      .post(`/api/v1/transactions/${originalContributionTx.id}/reverse`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Try to reverse archived dream' });
    expect(reverseArchived.status).toBe(409);
    expect(reverseArchived.body.error.code).toBe('SAVINGS_ACCOUNT_ARCHIVED');
  });
});

describe('savings — transfer reversals', () => {
  it('reverses a contribution into a savings withdrawal and restores the bank balance', async () => {
    const { user } = await setup('6000.00');
    const contribute = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'emergency',
      amount: '300.00',
      date: '2026-12-10',
    });
    expect(contribute.status).toBe(201);
    const txId = contribute.body.data.transaction.id;

    const reverse = await request(app)
      .post(`/api/v1/transactions/${txId}/reverse`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Transferred twice' });
    expect(reverse.status).toBe(200);
    expect(reverse.body.data.reversalTransaction).toMatchObject({
      type: 'transfer',
      status: 'reversal',
      transfer: { bucket: 'emergency', direction: 'from-savings', goalId: contribute.body.data.savings.goalId },
      reversalOfId: txId,
    });
    expect(reverse.body.data.bankBalance).toMatchObject({
      transfersToSavings: '0.00',
      transfersFromSavings: '0.00',
      balance: '6000.00',
    });
    const savings = await overview(user.id);
    expect(savings.buckets).toEqual({ dream: '0.00', big: '0.00', emergency: '0.00', total: '0.00' });

    const transfers = await request(app).get('/api/v1/savings/transfers').set(testAuth(user.id));
    expect(transfers.body.data.items).toHaveLength(2);
    const single = await request(app)
      .get(`/api/v1/savings/transfers/${contribute.body.data.transfer.id}`)
      .set(testAuth(user.id));
    expect(single.status).toBe(200);
    expect(single.body.data.amount).toBe('300.00');

    const again = await request(app)
      .post(`/api/v1/transactions/${txId}/reverse`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Again' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('TRANSACTION_NOT_REVERSIBLE');
  });

  it('blocks reversing a contribution whose savings have already been withdrawn', async () => {
    const { user } = await setup('6000.00');
    const contribute = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'emergency',
      amount: '500.00',
    });
    await transfer(user.id, {
      direction: 'from-savings',
      bucket: 'emergency',
      amount: '300.00',
      note: 'Medicine',
    });
    const reverse = await request(app)
      .post(`/api/v1/transactions/${contribute.body.data.transaction.id}/reverse`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Try to reverse' });
    expect(reverse.status).toBe(409);
    expect(reverse.body.error.code).toBe('INSUFFICIENT_SAVINGS_BALANCE');
    const original = await prisma.transaction.findUniqueOrThrow({
      where: { id: contribute.body.data.transaction.id },
    });
    expect(original.status).toBe('POSTED');
    expect(await prisma.transaction.count({ where: { status: 'REVERSAL' } })).toBe(0);
  });

  it('reverses a withdrawal back into savings and reconciles Big Savings status', async () => {
    const { user } = await setup('6000.00');
    const contribute = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'emergency',
      amount: '500.00',
    });
    const withdraw = await transfer(user.id, {
      direction: 'from-savings',
      bucket: 'emergency',
      amount: '200.00',
      note: 'Clinic',
    });
    const reverseWithdrawal = await request(app)
      .post(`/api/v1/transactions/${withdraw.body.data.transaction.id}/reverse`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Refund received' });
    expect(reverseWithdrawal.status).toBe(200);
    expect(reverseWithdrawal.body.data.reversalTransaction.transfer.direction).toBe('to-savings');
    expect(reverseWithdrawal.body.data.bankBalance.balance).toBe('5500.00');
    let savings = await overview(user.id);
    expect(savings.buckets.emergency).toBe('500.00');

    // Big Savings: reversing the contribution that completed the goal reopens it.
    const goals = await goalsOf(user.id);
    const big = goals.items.find((g) => g.bucket === 'big')!;
    await request(app).patch(`/api/v1/savings/goals/${big.id}`).set(testAuth(user.id)).send({ target: '300.00' });
    const bigContribution = await transfer(user.id, { direction: 'to-savings', bucket: 'big', amount: '300.00' });
    expect(bigContribution.body.data.savings.goal.status).toBe('achieved');
    const reverseBig = await request(app)
      .post(`/api/v1/transactions/${bigContribution.body.data.transaction.id}/reverse`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Reversed big top-up' });
    expect(reverseBig.status).toBe(200);
    savings = await overview(user.id);
    expect(savings.buckets.big).toBe('0.00');
    expect(savings.goals.big?.status).toBe('active');
    expect(contribute.status).toBe(201);
  });
});

describe('savings — concurrency and atomicity', () => {
  it('serialises simultaneous contributions so the bank balance can never be overspent', async () => {
    const { user } = await setup('500.00');
    const body = { direction: 'to-savings', bucket: 'emergency', amount: '400.00', date: '2026-12-10' };
    const [r1, r2] = await Promise.all([transfer(user.id, body), transfer(user.id, { ...body })]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
    const failed = r1.status === 409 ? r1 : r2;
    expect(failed.body.error.code).toBe('INSUFFICIENT_BANK_BALANCE');

    const savings = await overview(user.id);
    expect(savings.buckets.emergency).toBe('400.00');
    const summary = await request(app).get('/api/v1/dashboard/summary').set(testAuth(user.id));
    expect(summary.body.data.summary.bankBalance).toBe('100.00');
    expect(await prisma.transaction.count()).toBe(1);
    expect(await prisma.idempotencyRecord.count({ where: { status: 'COMPLETED' } })).toBe(1);
    expect(await prisma.idempotencyRecord.count()).toBe(1);
  });

  it('serialises simultaneous withdrawals so the same savings cannot be withdrawn twice', async () => {
    const { user } = await setup('6000.00');
    await transfer(user.id, { direction: 'to-savings', bucket: 'emergency', amount: '500.00' });
    const body = { direction: 'from-savings', bucket: 'emergency', amount: '400.00', note: 'Emergency' };
    const [r1, r2] = await Promise.all([transfer(user.id, body), transfer(user.id, { ...body })]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
    const failed = r1.status === 409 ? r1 : r2;
    expect(failed.body.error.code).toBe('INSUFFICIENT_SAVINGS_BALANCE');
    const savings = await overview(user.id);
    expect(savings.buckets.emergency).toBe('100.00');
    const summary = await request(app).get('/api/v1/dashboard/summary').set(testAuth(user.id));
    expect(summary.body.data.summary.bankBalance).toBe('5900.00');
    expect(await prisma.transaction.count()).toBe(2);
  });

  it('creates exactly one transfer for simultaneous requests sharing an Idempotency-Key', async () => {
    const { user } = await setup('6000.00');
    const key = newIdempotencyKey();
    const body = { direction: 'to-savings', bucket: 'emergency', amount: '100.00', note: 'Same click twice' };
    const [r1, r2] = await Promise.all([transfer(user.id, body, key), transfer(user.id, body, key)]);
    expect([r1.status, r2.status]).toEqual([201, 201]);
    expect(r1.body.data.transfer.id).toBe(r2.body.data.transfer.id);
    expect([r1, r2].filter((r) => r.headers['idempotent-replayed'] === 'true')).toHaveLength(1);
    expect(await prisma.transaction.count()).toBe(1);
    expect((await overview(user.id)).buckets.emergency).toBe('100.00');
  });

  it('serialises simultaneous dream contributions so the goal cap is never exceeded', async () => {
    const { user } = await setup('1000.00');
    const dream = await createDream(user.id, { price: '100.00' });
    const body = { direction: 'to-savings', bucket: 'dream', goalId: dream.goalId, amount: '60.00' };
    const [r1, r2] = await Promise.all([transfer(user.id, body), transfer(user.id, { ...body })]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
    const failed = r1.status === 409 ? r1 : r2;
    expect(failed.body.error.code).toBe('EXCEEDS_GOAL_REMAINING');
    const savings = await overview(user.id);
    expect(savings.buckets.dream).toBe('60.00');
    const summary = await request(app).get('/api/v1/dashboard/summary').set(testAuth(user.id));
    expect(summary.body.data.summary.bankBalance).toBe('940.00');
  });

  it('rolls back every savings record and the idempotency claim when a database write fails mid-transaction', async () => {
    const { user } = await setup('6000.00');
    await prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION test_fail_savings_audit() RETURNS trigger AS $$
      BEGIN
        IF NEW.action = 'SAVINGS_TRANSFER_CREATED' THEN
          RAISE EXCEPTION 'simulated database failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TRIGGER test_fail_savings_audit_trigger
      BEFORE INSERT ON audit_events
      FOR EACH ROW EXECUTE FUNCTION test_fail_savings_audit();
    `);
    const key = newIdempotencyKey();
    try {
      const failed = await transfer(
        user.id,
        { direction: 'to-savings', bucket: 'emergency', amount: '250.00', note: 'Will fail at audit' },
        key,
      );
      expect(failed.status).toBe(500);
      expect(failed.body).toMatchObject({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: expect.stringContaining('not completed') },
      });
      expect(JSON.stringify(failed.body)).not.toContain('simulated');
      expect(JSON.stringify(failed.body)).not.toContain('audit_events');

      // Nothing from the failed transaction survives — including the key claim.
      expect(await prisma.transaction.count()).toBe(0);
      expect(await prisma.savingsContribution.count()).toBe(0);
      expect(await prisma.internalTransfer.count()).toBe(0);
      expect(await prisma.auditEvent.count({ where: { action: 'SAVINGS_TRANSFER_CREATED' } })).toBe(0);
      expect(await prisma.idempotencyRecord.count()).toBe(0);
    } finally {
      await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS test_fail_savings_audit_trigger ON audit_events');
      await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS test_fail_savings_audit()');
    }

    // The same key works after the fault is removed because the failed attempt rolled back.
    const retried = await transfer(
      user.id,
      { direction: 'to-savings', bucket: 'emergency', amount: '250.00', note: 'Will fail at audit' },
      key,
    );
    expect(retried.status).toBe(201);
    expect(retried.headers['idempotent-replayed']).toBeUndefined();
    expect((await overview(user.id)).buckets.emergency).toBe('250.00');
    expect(await prisma.transaction.count()).toBe(1);
  });

  it('rolls back the dream refund and archive when the removal audit write fails', async () => {
    const { user } = await setup('6000.00');
    const wishlist = await createDream(user.id, { price: '1000.00' });
    await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'dream',
      goalId: wishlist.goalId,
      amount: '400.00',
    });
    await prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION test_fail_removal_audit() RETURNS trigger AS $$
      BEGIN
        IF NEW.action = 'WISHLIST_ITEM_REMOVED' THEN
          RAISE EXCEPTION 'simulated removal failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TRIGGER test_fail_removal_audit_trigger
      BEFORE INSERT ON audit_events
      FOR EACH ROW EXECUTE FUNCTION test_fail_removal_audit();
    `);
    const key = newIdempotencyKey();
    try {
      const failed = await request(app)
        .delete(`/api/v1/wishlist/${wishlist.id}`)
        .set(testAuth(user.id))
        .set('Idempotency-Key', key)
        .send({ date: '2026-12-15' });
      expect(failed.status).toBe(500);
      expect(JSON.stringify(failed.body)).not.toContain('simulated');
      const item = await prisma.wishlistItem.findUniqueOrThrow({ where: { id: wishlist.id } });
      expect(item.archivedAt).toBeNull();
      const goal = await prisma.savingsGoal.findUniqueOrThrow({ where: { id: wishlist.goalId } });
      expect(goal.status).toBe('ACTIVE');
      expect(await prisma.transaction.count()).toBe(1); // only the original contribution
      expect(await prisma.internalTransfer.count()).toBe(1);
      expect(await prisma.savingsContribution.count()).toBe(1);
      // The earlier contribution's idempotency record remains; the failed delete left none.
      expect(await prisma.idempotencyRecord.count()).toBe(1);
      expect(await prisma.idempotencyRecord.count({ where: { scope: { startsWith: 'wishlist.delete:' } } })).toBe(0);
    } finally {
      await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS test_fail_removal_audit_trigger ON audit_events');
      await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS test_fail_removal_audit()');
    }
    const retried = await request(app)
      .delete(`/api/v1/wishlist/${wishlist.id}`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', key)
      .send({ date: '2026-12-15' });
    expect(retried.status).toBe(200);
    expect(retried.body.data.refunded).toBe('400.00');
  });

  it('enforces distinct transfer accounts at the database level', async () => {
    const { user } = await setup('6000.00');
    const contribute = await transfer(user.id, {
      direction: 'to-savings',
      bucket: 'emergency',
      amount: '100.00',
    });
    const transferId = contribute.body.data.transfer.id;
    const stored = await prisma.internalTransfer.findUniqueOrThrow({ where: { id: transferId } });
    await expect(
      prisma.internalTransfer.update({
        where: { id: transferId },
        data: { toAccountId: stored.fromAccountId },
      }),
    ).rejects.toThrow();
  });
});
