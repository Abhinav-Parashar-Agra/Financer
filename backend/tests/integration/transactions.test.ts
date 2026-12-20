import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { fixedClock } from '../../src/lib/clock.js';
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

async function setupUser(openingBalance = '6000.00') {
  const user = await createTestUser(ctx);
  const period = await openPeriod(ctx, user.id, '2026-12', openingBalance);
  await addBudget(ctx, user.id, period.id, 'zomato', '600.00');
  await addBudget(ctx, user.id, period.id, 'canteen', '1000.00');
  return { user, period };
}

function creditBody(overrides: Record<string, unknown> = {}) {
  return {
    type: 'credit',
    amount: '25000.00',
    category: 'allowance',
    description: 'Monthly allowance',
    counterparty: 'Papa',
    date: '2026-12-05',
    ...overrides,
  };
}

function debitBody(overrides: Record<string, unknown> = {}) {
  return {
    type: 'debit',
    amount: '200.00',
    category: 'zomato',
    description: 'Sunday biryani bowl',
    counterparty: 'Zomato',
    date: '2026-12-06',
    ...overrides,
  };
}

function postTx(userId: string, body: unknown, key: string | null = newIdempotencyKey(), target = app) {
  const req = request(target).post('/api/v1/transactions').set(testAuth(userId));
  if (key !== null) req.set('Idempotency-Key', key);
  return req.send(body as object);
}

describe('transactions — creation and balance math', () => {
  it('creates a credit and a debit with authoritative balance and budget responses', async () => {
    const { user, period } = await setupUser();

    const credit = await postTx(user.id, creditBody());
    expect(credit.status).toBe(201);
    expect(credit.body.success).toBe(true);
    expect(credit.body.meta.requestId).toBeTruthy();
    expect(credit.body.data.transaction).toMatchObject({
      type: 'credit',
      status: 'posted',
      amount: '25000.00',
      category: 'allowance',
      date: '2026-12-05',
      periodId: period.id,
      periodKey: '2026-12',
      transfer: null,
    });
    expect(credit.body.data.budget).toBeNull();
    expect(credit.body.data.bankBalance).toMatchObject({
      periodKey: '2026-12',
      openingBalance: '6000.00',
      credits: '25000.00',
      debits: '0.00',
      balance: '31000.00',
      isNegative: false,
    });
    expect(credit.body.data.warnings).toEqual([]);

    const debit = await postTx(user.id, debitBody());
    expect(debit.status).toBe(201);
    expect(debit.body.data.transaction.amount).toBe('200.00');
    expect(debit.body.data.budget).toMatchObject({
      category: 'zomato',
      categoryLabel: 'Zomato',
      limit: '600.00',
      spent: '200.00',
      remaining: '400.00',
      percentageUsed: 33.33,
      status: 'normal',
      warningLevel: 'none',
      overspentBy: '0.00',
      warning: null,
    });
    expect(debit.body.data.bankBalance).toMatchObject({
      credits: '25000.00',
      debits: '200.00',
      balance: '30800.00',
    });

    // ₹1250.50 stays ₹1250.50 through the whole round trip.
    const decimalCredit = await postTx(
      user.id,
      creditBody({ amount: '1250.50', category: 'gift', description: 'Birthday gift', counterparty: 'Riya' }),
    );
    expect(decimalCredit.status).toBe(201);
    expect(decimalCredit.body.data.transaction.amount).toBe('1250.50');
    expect(decimalCredit.body.data.bankBalance.balance).toBe('32050.50');

    const decimalDebit = await postTx(
      user.id,
      debitBody({ amount: '0.01', category: 'canteen', description: 'Rounding test', counterparty: 'Canteen' }),
    );
    expect(decimalDebit.status).toBe(201);
    expect(decimalDebit.body.data.transaction.amount).toBe('0.01');
    expect(decimalDebit.body.data.bankBalance).toMatchObject({
      credits: '26250.50',
      debits: '200.01',
      balance: '32050.49',
    });
    expect(decimalDebit.body.data.budget).toMatchObject({
      category: 'canteen',
      limit: '1000.00',
      spent: '0.01',
      remaining: '999.99',
    });
  });

  it('accepts multiple credits and debits and reconciles totals across the list endpoint', async () => {
    const { user } = await setupUser('6000.00');
    await postTx(user.id, creditBody({ amount: '25000.00' }));
    await postTx(user.id, creditBody({ amount: '100.50', category: 'gift', date: '2026-12-07' }));
    await postTx(user.id, debitBody({ amount: '200.00', date: '2026-12-06' }));
    await postTx(user.id, debitBody({ amount: '99.99', category: 'canteen', date: '2026-12-08' }));

    const list = await request(app)
      .get('/api/v1/transactions')
      .set(testAuth(user.id))
      .query({ periodKey: '2026-12' });
    expect(list.status).toBe(200);
    expect(list.body.data.items).toHaveLength(4);
    expect(list.body.data.totals).toEqual({
      credits: '25100.50',
      debits: '299.99',
      transfersToSavings: '0.00',
      transfersFromSavings: '0.00',
      netTransfers: '0.00',
    });
    expect(list.body.meta.pagination).toEqual({
      page: 1,
      pageSize: 20,
      total: 4,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    });
    // Deterministic newest-first ordering by transaction date.
    expect(list.body.data.items.map((item: { date: string }) => item.date)).toEqual([
      '2026-12-08',
      '2026-12-07',
      '2026-12-06',
      '2026-12-05',
    ]);

    const summary = await request(app)
      .get('/api/v1/dashboard/summary')
      .set(testAuth(user.id))
      .query({ periodKey: '2026-12' });
    expect(summary.status).toBe(200);
    expect(summary.body.data.summary).toMatchObject({
      openingBankBalance: '6000.00',
      credits: '25100.50',
      debits: '299.99',
      bankBalance: '30800.51',
      isBankBalanceNegative: false,
    });
  });

  it('records a legitimate overdraft and flags the negative projected balance', async () => {
    const { user } = await setupUser('100.00');
    const response = await postTx(user.id, debitBody({ amount: '150.00', category: 'canteen' }));
    expect(response.status).toBe(201);
    expect(response.body.data.transaction.amount).toBe('150.00');
    expect(response.body.data.bankBalance).toMatchObject({
      openingBalance: '100.00',
      debits: '150.00',
      balance: '-50.00',
      isNegative: true,
    });
    expect(response.body.data.warnings).toEqual([
      expect.objectContaining({ code: 'NEGATIVE_BANK_BALANCE' }),
    ]);
    expect(response.body.data.warnings[0].message).toContain('-50.00');
  });

  it('accepts over-budget debits and returns authoritative overspend details', async () => {
    const { user } = await setupUser('6000.00');
    const first = await postTx(user.id, debitBody({ amount: '700.00' }));
    expect(first.status).toBe(201);
    expect(first.body.data.budget).toMatchObject({
      limit: '600.00',
      spent: '700.00',
      remaining: '-100.00',
      overspentBy: '100.00',
      percentageUsed: 116.66,
      status: 'overspent',
      warningLevel: 'overspending',
    });
    expect(first.body.data.budget.warning.title).toContain('over budget');

    const second = await postTx(user.id, debitBody({ amount: '50.00', date: '2026-12-07' }));
    expect(second.status).toBe(201);
    expect(second.body.data.budget).toMatchObject({
      spent: '750.00',
      overspentBy: '150.00',
      warningLevel: 'overspending',
    });
  });
});

describe('transactions — idempotency', () => {
  it('replays a duplicate request without creating a second transaction', async () => {
    const { user } = await setupUser();
    const key = newIdempotencyKey();
    const body = debitBody({ amount: '10.00' });

    const first = await postTx(user.id, body, key);
    const second = await postTx(user.id, body, key);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.data.transaction.id).toBe(first.body.data.transaction.id);
    expect(first.headers['idempotent-replayed']).toBeUndefined();
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(second.body.meta.idempotentReplay).toBe(true);
    expect(second.body.data.budget.spent).toBe('10.00');

    expect(await prisma.transaction.count()).toBe(1);
    expect(await prisma.auditEvent.count({ where: { action: 'TRANSACTION_CREATED' } })).toBe(1);

    const budgets = await request(app)
      .get('/api/v1/budgets')
      .set(testAuth(user.id))
      .query({ periodKey: '2026-12' });
    const zomato = budgets.body.data.items.find((b: { category: string }) => b.category === 'zomato');
    expect(zomato.spent).toBe('10.00');
  });

  it('rejects reuse of the same key with a different payload', async () => {
    const { user } = await setupUser();
    const key = newIdempotencyKey();
    expect((await postTx(user.id, debitBody({ amount: '10.00' }), key)).status).toBe(201);
    const conflict = await postTx(user.id, debitBody({ amount: '11.00' }), key);
    expect(conflict.status).toBe(409);
    expect(conflict.body).toMatchObject({
      success: false,
      error: { code: 'IDEMPOTENCY_KEY_REUSED' },
    });
    expect(await prisma.transaction.count()).toBe(1);
  });

  it('creates exactly one transaction when two identical requests arrive simultaneously', async () => {
    const { user } = await setupUser();
    const key = newIdempotencyKey();
    const body = debitBody({ amount: '10.00' });

    const [r1, r2] = await Promise.all([postTx(user.id, body, key), postTx(user.id, body, key)]);
    expect([r1.status, r2.status]).toEqual([201, 201]);
    expect(r1.body.data.transaction.id).toBe(r2.body.data.transaction.id);
    const replays = [r1, r2].filter((r) => r.headers['idempotent-replayed'] === 'true');
    expect(replays).toHaveLength(1);
    expect(await prisma.transaction.count()).toBe(1);

    const budgets = await request(app)
      .get('/api/v1/budgets')
      .set(testAuth(user.id))
      .query({ periodKey: '2026-12' });
    const zomato = budgets.body.data.items.find((b: { category: string }) => b.category === 'zomato');
    expect(zomato.spent).toBe('10.00');
  });

  it('requires a well-formed Idempotency-Key header for financial writes', async () => {
    const { user } = await setupUser();
    const missing = await postTx(user.id, debitBody(), null);
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');

    const bad = await postTx(user.id, debitBody(), 'short');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
    expect(await prisma.transaction.count()).toBe(0);

    // Non-financial PATCH does not require an Idempotency-Key.
    const created = await postTx(user.id, debitBody());
    const patch = await request(app)
      .patch(`/api/v1/transactions/${created.body.data.transaction.id}`)
      .set(testAuth(user.id))
      .send({ description: 'Updated description' });
    expect(patch.status).toBe(200);
  });
});

describe('transactions — validation and malformed input', () => {
  it('rejects invalid amounts, dates, categories, text and unexpected fields', async () => {
    const { user } = await setupUser();
    const cases: Array<[string, Record<string, unknown>, number, string?]> = [
      ['missing amount', debitBody({ amount: undefined }), 400, 'VALIDATION_ERROR'],
      ['zero amount', debitBody({ amount: '0.00' }), 400, 'VALIDATION_ERROR'],
      ['negative amount', debitBody({ amount: '-5.00' }), 400, 'VALIDATION_ERROR'],
      ['more than two decimals', debitBody({ amount: '1.234' }), 400, 'VALIDATION_ERROR'],
      ['extremely large amount', debitBody({ amount: '99999999999.00' }), 400, 'VALIDATION_ERROR'],
      ['numeric JSON amount', debitBody({ amount: 100 }), 400, 'VALIDATION_ERROR'],
      ['invalid calendar date', debitBody({ date: '2026-02-30' }), 400, 'VALIDATION_ERROR'],
      ['malformed date', debitBody({ date: '19-12-2026' }), 400, 'VALIDATION_ERROR'],
      ['expense category for credit', creditBody({ category: 'zomato' }), 400, 'INVALID_CATEGORY'],
      ['income category for debit', debitBody({ category: 'allowance' }), 400, 'INVALID_CATEGORY'],
      ['unknown category', debitBody({ category: 'crypto' }), 400, 'INVALID_CATEGORY'],
      ['transfer type on transactions endpoint', debitBody({ type: 'transfer' }), 400, 'VALIDATION_ERROR'],
      ['empty description', debitBody({ description: '   ' }), 400, 'VALIDATION_ERROR'],
      ['description too long', debitBody({ description: 'x'.repeat(201) }), 400, 'VALIDATION_ERROR'],
      ['counterparty too short', debitBody({ counterparty: 'Z' }), 400, 'VALIDATION_ERROR'],
      ['client-supplied userId', debitBody({ userId: user.id }), 400, 'VALIDATION_ERROR'],
      ['unexpected field', debitBody({ accountId: '00000000-0000-4000-8000-000000000000' }), 400, 'VALIDATION_ERROR'],
    ];

    for (const [label, body, status, code] of cases) {
      const response = await postTx(user.id, body);
      expect(response.status, label).toBe(status);
      expect(response.body.success, label).toBe(false);
      if (code) expect(response.body.error.code, label).toBe(code);
      expect(response.body.error.requestId, label).toBeTruthy();
    }
    expect(await prisma.transaction.count()).toBe(0);
  });

  it('handles malformed JSON, non-object bodies, oversized bodies and invalid UUID params', async () => {
    const { user } = await setupUser();

    const malformed = await request(app)
      .post('/api/v1/transactions')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .set('Content-Type', 'application/json')
      .send('{"type": "debit", ');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('INVALID_JSON');
    expect(malformed.body.error.message).not.toContain('at JSON.parse');

    const arrayBody = await postTx(user.id, [debitBody()]);
    expect(arrayBody.status).toBe(400);
    expect(arrayBody.body.error.code).toBe('VALIDATION_ERROR');

    const nullBody = await request(app)
      .post('/api/v1/transactions')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .set('Content-Type', 'application/json')
      .send('null');
    expect(nullBody.status).toBe(400);

    const textBody = await request(app)
      .post('/api/v1/transactions')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .set('Content-Type', 'text/plain')
      .send('type=debit');
    expect(textBody.status).toBe(400);

    const tooLarge = await request(app)
      .post('/api/v1/transactions')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send(debitBody({ description: 'x'.repeat(20_000) }));
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.body.error.code).toBe('PAYLOAD_TOO_LARGE');

    const badId = await request(app)
      .get('/api/v1/transactions/not-a-uuid')
      .set(testAuth(user.id));
    expect(badId.status).toBe(400);
    expect(badId.body.error.code).toBe('VALIDATION_ERROR');

    const badPatchId = await request(app)
      .patch('/api/v1/transactions/123')
      .set(testAuth(user.id))
      .send({ description: 'Nope' });
    expect(badPatchId.status).toBe(400);

    const unknownQuery = await request(app)
      .get('/api/v1/transactions')
      .set(testAuth(user.id))
      .query({ surprise: 'yes' });
    expect(unknownQuery.status).toBe(400);
    expect(await prisma.transaction.count()).toBe(0);
  });

  it('enforces financial-period existence, future-date and closed-period rules', async () => {
    const { user } = await setupUser();

    const noPeriod = await postTx(user.id, debitBody({ date: '2027-02-10' }));
    // 2027-02-10 is in the future for the test clock; future check fires first.
    expect(noPeriod.status).toBe(400);
    expect(noPeriod.body.error.code).toBe('DATE_IN_FUTURE');

    const future = await postTx(user.id, debitBody({ date: '2026-12-25' }));
    expect(future.status).toBe(400);
    expect(future.body.error.code).toBe('DATE_IN_FUTURE');

    // With a later clock, 2027-02-10 is not in the future but its period is missing.
    const laterApp = createTestApp(ctx, { clock: fixedClock('2027-02-15T12:00:00+05:30') }).app;
    const missingPeriod = await postTx(user.id, debitBody({ date: '2027-02-10' }), newIdempotencyKey(), laterApp);
    expect(missingPeriod.status).toBe(409);
    expect(missingPeriod.body.error.code).toBe('FINANCIAL_PERIOD_NOT_FOUND');

    // Historical period left OPEN accepts credits/debits without touching later openings.
    const november = await openPeriod(ctx, user.id, '2026-11', '1000.00');
    const historical = await postTx(user.id, creditBody({ amount: '500.00', date: '2026-11-15' }));
    expect(historical.status).toBe(201);
    expect(historical.body.data.bankBalance).toMatchObject({
      periodId: november.id,
      periodKey: '2026-11',
      balance: '1500.00',
    });

    const december = await request(app)
      .get('/api/v1/financial-periods/current')
      .set(testAuth(user.id));
    expect(december.body.data.periodKey).toBe('2026-12');
    expect(december.body.data.openingBankBalance).toBe('6000.00');
    expect(december.body.data.bank.balance).toBe('6000.00');

    // Closed periods reject ordinary mutations.
    const closed = await request(app)
      .post(`/api/v1/financial-periods/${november.id}/close`)
      .set(testAuth(user.id));
    expect(closed.status).toBe(200);
    expect(closed.body.data.status).toBe('closed');

    const blocked = await postTx(user.id, debitBody({ amount: '10.00', date: '2026-11-20' }));
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('PERIOD_CLOSED');
    expect(blocked.body.error.message).toContain('2026-11');
  });

  it('assigns transactions dated on the 3rd and 4th to the correct period', async () => {
    const { user } = await setupUser();
    const januaryApp = createTestApp(ctx, { clock: fixedClock('2027-01-05T12:00:00+05:30') }).app;

    const onThird = await postTx(
      user.id,
      debitBody({ date: '2027-01-03', amount: '10.00' }),
      newIdempotencyKey(),
      januaryApp,
    );
    expect(onThird.status).toBe(201);
    expect(onThird.body.data.transaction.periodKey).toBe('2026-12');

    const onFourth = await postTx(
      user.id,
      debitBody({ date: '2027-01-04', amount: '10.00' }),
      newIdempotencyKey(),
      januaryApp,
    );
    expect(onFourth.status).toBe(409);
    expect(onFourth.body.error.code).toBe('FINANCIAL_PERIOD_NOT_FOUND');

    await openPeriod(ctx, user.id, '2027-01', '500.00');
    const intoJanuary = await postTx(
      user.id,
      debitBody({ date: '2027-01-04', amount: '10.00' }),
      newIdempotencyKey(),
      januaryApp,
    );
    expect(intoJanuary.status).toBe(201);
    expect(intoJanuary.body.data.transaction.periodKey).toBe('2027-01');
  });
});

describe('transactions — update, reversal and correction', () => {
  it('updates allowed details and recalculates budget spend without changing balances', async () => {
    const { user } = await setupUser();
    const created = await postTx(user.id, debitBody({ amount: '200.00', category: 'zomato' }));
    const id = created.body.data.transaction.id;

    const patch = await request(app)
      .patch(`/api/v1/transactions/${id}`)
      .set(testAuth(user.id))
      .send({ description: 'Corrected lunch', counterparty: 'Campus canteen', category: 'canteen' });
    expect(patch.status).toBe(200);
    expect(patch.body.data.transaction).toMatchObject({
      description: 'Corrected lunch',
      counterparty: 'Campus canteen',
      category: 'canteen',
      amount: '200.00',
    });
    expect(patch.body.data.budget).toMatchObject({ category: 'canteen', spent: '200.00' });
    expect(patch.body.data.transaction.amount).toBe('200.00');

    const budgets = await request(app)
      .get('/api/v1/budgets')
      .set(testAuth(user.id))
      .query({ periodKey: '2026-12' });
    const zomato = budgets.body.data.items.find((b: { category: string }) => b.category === 'zomato');
    const canteen = budgets.body.data.items.find((b: { category: string }) => b.category === 'canteen');
    expect(zomato.spent).toBe('0.00');
    expect(canteen.spent).toBe('200.00');

    const audit = await prisma.auditEvent.findFirst({ where: { action: 'TRANSACTION_UPDATED' } });
    expect(audit).not.toBeNull();
    if (!audit) throw new Error('TRANSACTION_UPDATED audit event missing');
    expect((audit.metadata as { changedFields: string[] }).changedFields).toEqual([
      'description',
      'counterparty',
      'category',
    ]);

    expect(
      (await request(app).patch(`/api/v1/transactions/${id}`).set(testAuth(user.id)).send({})).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .patch(`/api/v1/transactions/${id}`)
          .set(testAuth(user.id))
          .send({ amount: '999.00' })
      ).status,
    ).toBe(400); // amount is not editable through PATCH
    expect(
      (
        await request(app)
          .patch(`/api/v1/transactions/${id}`)
          .set(testAuth(user.id))
          .send({ category: 'allowance' })
      ).status,
    ).toBe(400);
  });

  it('rejects edits on closed periods, reversed transactions and transfers', async () => {
    const { user } = await setupUser();
    const november = await openPeriod(ctx, user.id, '2026-11', '1000.00');
    const novTx = await postTx(user.id, debitBody({ date: '2026-11-10', amount: '100.00', category: 'canteen' }));
    await request(app).post(`/api/v1/financial-periods/${november.id}/close`).set(testAuth(user.id));
    const closedPatch = await request(app)
      .patch(`/api/v1/transactions/${novTx.body.data.transaction.id}`)
      .set(testAuth(user.id))
      .send({ description: 'Edit in closed period' });
    expect(closedPatch.status).toBe(409);
    expect(closedPatch.body.error.code).toBe('PERIOD_CLOSED');

    const decTx = await postTx(user.id, debitBody());
    const decId = decTx.body.data.transaction.id;
    const reversed = await request(app)
      .post(`/api/v1/transactions/${decId}/reverse`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Entered twice' });
    expect(reversed.status).toBe(200);
    const afterReverse = await request(app)
      .patch(`/api/v1/transactions/${decId}`)
      .set(testAuth(user.id))
      .send({ description: 'Too late' });
    expect(afterReverse.status).toBe(409);
    expect(afterReverse.body.error.code).toBe('TRANSACTION_NOT_EDITABLE');
  });

  it('reverses a debit atomically, excludes it from budgets/totals and preserves history', async () => {
    const { user } = await setupUser();
    const created = await postTx(user.id, debitBody({ amount: '200.00' }));
    const id = created.body.data.transaction.id;
    const key = newIdempotencyKey();

    const reverse = await request(app)
      .post(`/api/v1/transactions/${id}/reverse`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', key)
      .send({ reason: 'Duplicate entry' });
    expect(reverse.status).toBe(200);
    const { originalTransaction, reversalTransaction, budget, bankBalance } = reverse.body.data;
    expect(originalTransaction).toMatchObject({
      id,
      status: 'reversed',
      reversedByTransactionId: reversalTransaction.id,
    });
    expect(reversalTransaction).toMatchObject({
      status: 'reversal',
      type: 'credit',
      amount: '200.00',
      reversalOfId: id,
      description: 'Reversal: Sunday biryani bowl',
    });
    expect(budget).toMatchObject({
      category: 'zomato',
      spent: '0.00',
      status: 'normal',
      warningLevel: 'none',
    });
    expect(bankBalance).toMatchObject({ credits: '0.00', debits: '0.00', balance: '6000.00' });

    // Default list hides reversed / reversal rows; audit view shows both.
    const postedList = await request(app).get('/api/v1/transactions').set(testAuth(user.id));
    expect(postedList.body.data.items).toHaveLength(0);
    const allList = await request(app)
      .get('/api/v1/transactions')
      .set(testAuth(user.id))
      .query({ status: 'all' });
    expect(allList.body.data.items).toHaveLength(2);
    expect(allList.body.data.items.map((t: { status: string }) => t.status).sort()).toEqual([
      'reversal',
      'reversed',
    ]);

    const single = await request(app).get(`/api/v1/transactions/${id}`).set(testAuth(user.id));
    expect(single.body.data.status).toBe('reversed');
    const reversalSingle = await request(app)
      .get(`/api/v1/transactions/${reversalTransaction.id}`)
      .set(testAuth(user.id));
    expect(reversalSingle.status).toBe(200);

    // Replay is idempotent; a second reversal with a new key is rejected.
    const replay = await request(app)
      .post(`/api/v1/transactions/${id}/reverse`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', key)
      .send({ reason: 'Duplicate entry' });
    expect(replay.status).toBe(200);
    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(replay.body.data.reversalTransaction.id).toBe(reversalTransaction.id);

    const second = await request(app)
      .post(`/api/v1/transactions/${id}/reverse`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Again' });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('TRANSACTION_NOT_REVERSIBLE');

    const audit = await prisma.auditEvent.findFirst({ where: { action: 'TRANSACTION_REVERSED' } });
    expect(audit).not.toBeNull();
    if (!audit) throw new Error('TRANSACTION_REVERSED audit event missing');
    expect(audit.entityId).toBe(id);
    expect((audit.metadata as { reason: string }).reason).toBe('Duplicate entry');
    expect(await prisma.transaction.count()).toBe(2); // history preserved, nothing deleted

    const missingReason = await request(app)
      .post(`/api/v1/transactions/${id}/reverse`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({});
    expect(missingReason.status).toBe(400);
  });

  it('reverses a credit without turning it into income or expenditure', async () => {
    const { user } = await setupUser();
    const created = await postTx(user.id, creditBody({ amount: '1000.00' }));
    const reverse = await request(app)
      .post(`/api/v1/transactions/${created.body.data.transaction.id}/reverse`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Incorrect credit' });
    expect(reverse.status).toBe(200);
    expect(reverse.body.data.reversalTransaction.type).toBe('debit');
    expect(reverse.body.data.bankBalance).toMatchObject({
      credits: '0.00',
      debits: '0.00',
      balance: '6000.00',
    });
    expect(reverse.body.data.budget).toBeNull();
  });

  it('allows an audited reversal inside a closed period while blocking ordinary postings', async () => {
    const { user } = await setupUser();
    const november = await openPeriod(ctx, user.id, '2026-11', '1000.00');
    const created = await postTx(
      user.id,
      debitBody({ amount: '100.00', category: 'canteen', date: '2026-11-10' }),
    );
    const id = created.body.data.transaction.id;
    await request(app).post(`/api/v1/financial-periods/${november.id}/close`).set(testAuth(user.id));

    const reverse = await request(app)
      .post(`/api/v1/transactions/${id}/reverse`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Late correction after close' });
    expect(reverse.status).toBe(200);
    expect(reverse.body.data.bankBalance).toMatchObject({
      periodKey: '2026-11',
      debits: '0.00',
      balance: '1000.00',
    });
    expect(
      (await prisma.auditEvent.count({ where: { action: 'TRANSACTION_REVERSED', entityId: id } })).valueOf(),
    ).toBe(1);

    const ordinary = await postTx(
      user.id,
      debitBody({ amount: '10.00', category: 'canteen', date: '2026-11-12' }),
    );
    expect(ordinary.status).toBe(409);
    expect(ordinary.body.error.code).toBe('PERIOD_CLOSED');
  });

  it('corrects a transaction atomically (reverse + replacement) and returns affected budgets', async () => {
    const { user } = await setupUser();
    const created = await postTx(user.id, debitBody({ amount: '200.00', category: 'zomato' }));
    const id = created.body.data.transaction.id;

    const correct = await request(app)
      .post(`/api/v1/transactions/${id}/correct`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({
        reason: 'Wrong amount and category',
        amount: '250.00',
        category: 'canteen',
        description: 'Corrected lunch',
      });
    expect(correct.status).toBe(200);
    const { originalTransaction, reversalTransaction, replacementTransaction, budgets, bankBalance } =
      correct.body.data;
    expect(originalTransaction).toMatchObject({
      id,
      status: 'reversed',
      reversedByTransactionId: reversalTransaction.id,
      correctedByTransactionId: replacementTransaction.id,
    });
    expect(reversalTransaction).toMatchObject({
      status: 'reversal',
      type: 'credit',
      amount: '200.00',
      reversalOfId: id,
    });
    expect(replacementTransaction).toMatchObject({
      status: 'posted',
      type: 'debit',
      amount: '250.00',
      category: 'canteen',
      description: 'Corrected lunch',
      correctsTransactionId: id,
      date: '2026-12-06',
    });
    const byCategory = Object.fromEntries(
      (budgets as Array<{ category: string; spent: string }>).map((b) => [b.category, b.spent]),
    );
    expect(byCategory).toEqual({ canteen: '250.00', zomato: '0.00' });
    expect(bankBalance).toMatchObject({ credits: '0.00', debits: '250.00', balance: '5750.00' });

    const listed = await request(app).get('/api/v1/transactions').set(testAuth(user.id));
    expect(listed.body.data.items).toHaveLength(1);
    expect(listed.body.data.items[0].id).toBe(replacementTransaction.id);
    expect(listed.body.data.totals).toMatchObject({ credits: '0.00', debits: '250.00' });

    const audit = await prisma.auditEvent.findFirst({ where: { action: 'TRANSACTION_CORRECTED' } });
    expect(audit).not.toBeNull();
    if (!audit) throw new Error('TRANSACTION_CORRECTED audit event missing');
    expect((audit.metadata as { changedFields: string[] }).changedFields).toEqual([
      'amount',
      'category',
      'description',
    ]);

    const noChange = await request(app)
      .post(`/api/v1/transactions/${replacementTransaction.id}/correct`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Nothing actually changes', amount: '250.00' });
    expect(noChange.status).toBe(400);
  });

  it('moves a corrected transaction across periods only when the target period is open', async () => {
    const { user } = await setupUser();
    const november = await openPeriod(ctx, user.id, '2026-11', '1000.00');
    const created = await postTx(
      user.id,
      debitBody({ amount: '100.00', category: 'canteen', date: '2026-11-10' }),
    );
    const id = created.body.data.transaction.id;
    const second = await postTx(
      user.id,
      debitBody({ amount: '50.00', category: 'canteen', date: '2026-11-15' }),
    );
    expect(second.status).toBe(201);
    await request(app).post(`/api/v1/financial-periods/${november.id}/close`).set(testAuth(user.id));

    // Correcting inside the closed period is allowed via the audited correction endpoint.
    const inPlace = await request(app)
      .post(`/api/v1/transactions/${id}/correct`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Correct amount', amount: '120.00' });
    expect(inPlace.status).toBe(200);
    expect(inPlace.body.data.bankBalance).toMatchObject({ periodKey: '2026-11', debits: '170.00', balance: '830.00' });

    // Moving the replacement into a closed period is rejected.
    const october = await openPeriod(ctx, user.id, '2026-10', '500.00');
    await request(app).post(`/api/v1/financial-periods/${october.id}/close`).set(testAuth(user.id));
    const intoClosed = await request(app)
      .post(`/api/v1/transactions/${second.body.data.transaction.id}/correct`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Move to closed month', date: '2026-10-15' });
    expect(intoClosed.status).toBe(409);
    expect(intoClosed.body.error.code).toBe('PERIOD_CLOSED');

    // Moving into an open period updates both periods' bank states.
    const moved = await request(app)
      .post(`/api/v1/transactions/${second.body.data.transaction.id}/correct`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Move to open month', date: '2026-12-10' });
    expect(moved.status).toBe(200);
    expect(moved.body.data.replacementTransaction.periodKey).toBe('2026-12');
    expect(moved.body.data.bankBalances).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ periodKey: '2026-11', debits: '120.00', balance: '880.00' }),
        expect.objectContaining({ periodKey: '2026-12', debits: '50.00', balance: '5950.00' }),
      ]),
    );
  });

  it('refuses in-place correction of transfers', async () => {
    const { user } = await setupUser();
    const wishlist = await request(app)
      .post('/api/v1/wishlist')
      .set(testAuth(user.id))
      .send({ name: 'Test Headphones', price: '1000.00' });
    expect(wishlist.status).toBe(201);
    const transfer = await request(app)
      .post('/api/v1/savings/transfers')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({
        direction: 'to-savings',
        bucket: 'dream',
        goalId: wishlist.body.data.goalId,
        amount: '100.00',
        date: '2026-12-10',
        note: 'Monthly top-up',
      });
    expect(transfer.status).toBe(201);
    const txId = transfer.body.data.transaction.id;

    const patch = await request(app)
      .patch(`/api/v1/transactions/${txId}`)
      .set(testAuth(user.id))
      .send({ description: 'Change transfer note' });
    expect(patch.status).toBe(409);
    expect(patch.body.error.code).toBe('TRANSACTION_NOT_EDITABLE');

    const correct = await request(app)
      .post(`/api/v1/transactions/${txId}/correct`)
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Change transfer amount', amount: '150.00' });
    expect(correct.status).toBe(409);
    expect(correct.body.error.code).toBe('TRANSFER_CORRECTION_UNSUPPORTED');
  });
});

describe('transactions — search, filters, sorting and pagination', () => {
  it('filters, searches literally, sorts deterministically and paginates', async () => {
    const { user } = await setupUser();
    await postTx(user.id, creditBody({ amount: '25000.00', description: 'Monthly allowance', counterparty: 'Papa', date: '2026-12-05' }));
    await postTx(user.id, debitBody({ amount: '200.00', category: 'zomato', description: 'Biryani bowl', counterparty: 'Zomato', date: '2026-12-06' }));
    await postTx(user.id, debitBody({ amount: '150.00', category: 'canteen', description: 'Canteen lunch 100%', counterparty: 'Campus canteen', date: '2026-12-07' }));
    await postTx(user.id, debitBody({ amount: '50.00', category: 'miscellaneous', description: 'Laundry_pickup', counterparty: 'UClean', date: '2026-12-08' }));
    await postTx(user.id, debitBody({ amount: '25.00', category: 'miscellaneous', description: 'LaundryXpickup', counterparty: 'UClean', date: '2026-12-08' }));

    const search = await request(app).get('/api/v1/transactions').set(testAuth(user.id)).query({ search: 'canteen' });
    expect(search.status).toBe(200);
    expect(search.body.data.items).toHaveLength(1);
    expect(search.body.data.items[0].description).toBe('Canteen lunch 100%');

    // LIKE wildcards in user input are treated literally.
    const percent = await request(app).get('/api/v1/transactions').set(testAuth(user.id)).query({ search: '%' });
    expect(percent.body.data.items).toHaveLength(1);
    expect(percent.body.data.items[0].description).toContain('100%');
    const underscore = await request(app).get('/api/v1/transactions').set(testAuth(user.id)).query({ search: 'laundry_pickup' });
    expect(underscore.body.data.items).toHaveLength(1);
    // '_' in user input is literal: "Laundry_" matches only the name with an underscore, not "LaundryXpickup".
    const underscoreLiteral = await request(app).get('/api/v1/transactions').set(testAuth(user.id)).query({ search: 'Laundry_' });
    expect(underscoreLiteral.body.data.items).toHaveLength(1);
    expect(underscoreLiteral.body.data.items[0].description).toBe('Laundry_pickup');

    const filter = await request(app)
      .get('/api/v1/transactions')
      .set(testAuth(user.id))
      .query({ type: 'debit', category: 'canteen', dateFrom: '2026-12-07', dateTo: '2026-12-07' });
    expect(filter.body.data.items).toHaveLength(1);
    expect(filter.body.data.totals.debits).toBe('150.00');

    const sorted = await request(app)
      .get('/api/v1/transactions')
      .set(testAuth(user.id))
      .query({ sort: 'amount_asc' });
    expect(sorted.body.data.items.map((t: { amount: string }) => t.amount)).toEqual([
      '25.00',
      '50.00',
      '150.00',
      '200.00',
      '25000.00',
    ]);

    const page1 = await request(app)
      .get('/api/v1/transactions')
      .set(testAuth(user.id))
      .query({ page: 1, pageSize: 2, sort: 'amount_asc' });
    expect(page1.body.data.items.map((t: { amount: string }) => t.amount)).toEqual(['25.00', '50.00']);
    expect(page1.body.meta.pagination).toMatchObject({
      page: 1,
      pageSize: 2,
      total: 5,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: false,
    });
    const page2 = await request(app)
      .get('/api/v1/transactions')
      .set(testAuth(user.id))
      .query({ page: 3, pageSize: 2, sort: 'amount_asc' });
    expect(page2.body.data.items.map((t: { amount: string }) => t.amount)).toEqual(['25000.00']);
    expect(page2.body.meta.pagination).toMatchObject({ hasNextPage: false, hasPreviousPage: true });

    expect(
      (await request(app).get('/api/v1/transactions').set(testAuth(user.id)).query({ pageSize: 101 })).status,
    ).toBe(400);
    expect(
      (await request(app).get('/api/v1/transactions').set(testAuth(user.id)).query({ periodKey: '2030-01' })).status,
    ).toBe(404);
    expect(
      (await request(app).get('/api/v1/transactions').set(testAuth(user.id)).query({ category: 'nope' })).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .get('/api/v1/transactions')
          .set(testAuth(user.id))
          .query({ periodId: '00000000-0000-4000-8000-000000000000', periodKey: '2026-12' })
      ).status,
    ).toBe(400);
  });
});
