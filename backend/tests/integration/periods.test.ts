import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { fixedClock } from '../../src/lib/clock.js';
import { createTestApp, createTestContext, createTestPrisma, createTestUser, newIdempotencyKey, resetTestDatabase, testAuth } from '../helpers/harness.js';
import type { ServiceContext } from '../../src/services/context.js';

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

function createPeriod(userId: string, body: unknown, target = app) {
  return request(target).post('/api/v1/financial-periods').set(testAuth(userId)).send(body as object);
}

describe('financial periods — creation and validation', () => {
  it('opens a period with an immutable opening snapshot and fixed 4th-to-3rd bounds', async () => {
    const user = await createTestUser(ctx);
    const response = await createPeriod(user.id, { periodKey: '2026-12', openingBalance: '36900.00' });
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      periodKey: '2026-12',
      label: 'December 2026',
      rangeLabel: '4 Dec 2026 – 3 Jan 2027',
      startDate: '2026-12-04',
      endDate: '2027-01-03',
      openingBankBalance: '36900.00',
      status: 'open',
      closedAt: null,
      transactionCount: 0,
      bank: {
        openingBalance: '36900.00',
        credits: '0.00',
        debits: '0.00',
        balance: '36900.00',
        isNegative: false,
      },
    });
    expect(await prisma.auditEvent.count({ where: { action: 'FINANCIAL_PERIOD_OPENED' } })).toBe(1);

    const zero = await createPeriod(user.id, { periodKey: '2026-11', openingBalance: '0.00' });
    expect(zero.status).toBe(201);
    expect(zero.body.data.openingBankBalance).toBe('0.00');

    const leap = await createPeriod(user.id, { periodKey: '2024-02', openingBalance: '100.00' });
    expect(leap.status).toBe(201);
    expect(leap.body.data).toMatchObject({ startDate: '2024-02-04', endDate: '2024-03-03' });
  });

  it('rejects missing opening balance, invalid keys, bad amounts and unexpected fields', async () => {
    const user = await createTestUser(ctx);
    const cases: Array<[Record<string, unknown>, number, string?]> = [
      [{ periodKey: '2026-12' }, 400, 'VALIDATION_ERROR'],
      [{ periodKey: '2026-12', openingBalance: '' }, 400, 'VALIDATION_ERROR'],
      [{ periodKey: '2026-12', openingBalance: '-1.00' }, 400, 'VALIDATION_ERROR'],
      [{ periodKey: '2026-12', openingBalance: '1.234' }, 400, 'VALIDATION_ERROR'],
      [{ periodKey: '2026-12', openingBalance: 100 }, 400, 'VALIDATION_ERROR'],
      [{ periodKey: '2026-13', openingBalance: '100.00' }, 400, 'VALIDATION_ERROR'],
      [{ periodKey: '2026-1', openingBalance: '100.00' }, 400, 'VALIDATION_ERROR'],
      [{ periodKey: '2026-12', openingBalance: '100.00', userId: user.id }, 400, 'VALIDATION_ERROR'],
      [{ periodKey: '2026-12', openingBalance: '100.00', status: 'CLOSED' }, 400, 'VALIDATION_ERROR'],
    ];
    for (const [body, status, code] of cases) {
      const response = await createPeriod(user.id, body);
      expect(response.status, JSON.stringify(body)).toBe(status);
      if (code) expect(response.body.error.code).toBe(code);
    }
    expect(await prisma.financialPeriod.count()).toBe(0);
  });

  it('refuses duplicate periods and guarantees non-overlap at the database level', async () => {
    const user = await createTestUser(ctx);
    const first = await createPeriod(user.id, { periodKey: '2026-12', openingBalance: '100.00' });
    expect(first.status).toBe(201);

    const duplicate = await createPeriod(user.id, { periodKey: '2026-12', openingBalance: '200.00' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('FINANCIAL_PERIOD_ALREADY_EXISTS');
    expect(await prisma.financialPeriod.count()).toBe(1);

    // Another user may have the same period key independently.
    const other = await createTestUser(ctx);
    expect((await createPeriod(other.id, { periodKey: '2026-12', openingBalance: '100.00' })).status).toBe(201);

    // The exclusion constraint exists in PostgreSQL (defence in depth beyond
    // deterministic 4th-to-3rd bounds and unique (user, period_key)).
    const constraints = await prisma.$queryRaw<Array<{ conname: string }>>`
      SELECT conname FROM pg_constraint WHERE conname = 'financial_periods_no_overlap'
    `;
    expect(constraints).toHaveLength(1);

    // Malformed period rows are rejected by CHECK constraints even via raw writes.
    await expect(
      prisma.$executeRaw`
        INSERT INTO financial_periods (id, user_id, period_key, start_date, end_date, opening_bank_balance_paise, status, updated_at)
        VALUES (gen_random_uuid(), ${other.id}::uuid, '2027-03', '2027-03-05', '2027-04-03', 0, 'OPEN', now())
      `,
    ).rejects.toThrow();
    await expect(
      prisma.$executeRaw`
        INSERT INTO financial_periods (id, user_id, period_key, start_date, end_date, opening_bank_balance_paise, status, closed_at, updated_at)
        VALUES (gen_random_uuid(), ${other.id}::uuid, '2027-04', '2027-04-04', '2027-05-03', 0, 'CLOSED', NULL, now())
      `,
    ).rejects.toThrow();
  });

  it('never exposes mutation routes for periods or opening balances', async () => {
    const user = await createTestUser(ctx);
    const created = await createPeriod(user.id, { periodKey: '2026-12', openingBalance: '36900.00' });
    const id = created.body.data.id;

    for (const method of ['patch', 'put', 'delete'] as const) {
      const response = await (request(app) as unknown as Record<string, (url: string) => request.Test>)
        [method](`/api/v1/financial-periods/${id}`)
        .set(testAuth(user.id))
        .send({ openingBalance: '1.00' });
      expect(response.status).toBe(405);
      expect(response.body.error.code).toBe('METHOD_NOT_ALLOWED');
      expect(response.headers.allow).toContain('GET');
    }
    const period = await prisma.financialPeriod.findUniqueOrThrow({ where: { id } });
    expect(period.openingBankBalancePaise).toBe(3_690_000n);
  });
});

describe('financial periods — listing, current, closing and access', () => {
  it('lists periods with reconciled summaries ordered chronologically', async () => {
    const user = await createTestUser(ctx);
    const december = await createPeriod(user.id, { periodKey: '2026-12', openingBalance: '36900.00' });
    await createPeriod(user.id, { periodKey: '2026-10', openingBalance: '19650.00' });
    await createPeriod(user.id, { periodKey: '2026-11', openingBalance: '29950.00' });

    await request(app)
      .post('/api/v1/transactions')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({
        type: 'credit',
        amount: '1000.00',
        category: 'allowance',
        description: 'Test credit',
        counterparty: 'Payer',
        date: '2026-12-05',
      });
    await request(app)
      .post('/api/v1/transactions')
      .set(testAuth(user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({
        type: 'debit',
        amount: '250.00',
        category: 'canteen',
        description: 'Test debit',
        counterparty: 'Canteen',
        date: '2026-12-06',
      });

    const list = await request(app).get('/api/v1/financial-periods').set(testAuth(user.id));
    expect(list.status).toBe(200);
    expect(list.body.data.items.map((p: { periodKey: string }) => p.periodKey)).toEqual([
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    const latest = list.body.data.items[2];
    expect(latest).toMatchObject({
      periodKey: '2026-12',
      openingBankBalance: '36900.00',
      transactionCount: 2,
      bank: { credits: '1000.00', debits: '250.00', balance: '37650.00' },
    });

    const single = await request(app).get(`/api/v1/financial-periods/${december.body.data.id}`).set(testAuth(user.id));
    expect(single.status).toBe(200);
    expect(single.body.data.bank.balance).toBe('37650.00');

    const other = await createTestUser(ctx);
    const forbidden = await request(app)
      .get(`/api/v1/financial-periods/${december.body.data.id}`)
      .set(testAuth(other.id));
    expect(forbidden.status).toBe(404);
    expect(forbidden.body.error.code).toBe('FINANCIAL_PERIOD_NOT_FOUND');
  });

  it('resolves the current period from the user timezone and falls back to the latest', async () => {
    const user = await createTestUser(ctx);
    await createPeriod(user.id, { periodKey: '2026-12', openingBalance: '100.00' });

    const current = await request(app).get('/api/v1/financial-periods/current').set(testAuth(user.id));
    expect(current.status).toBe(200);
    expect(current.body.data.periodKey).toBe('2026-12');

    // On 2027-01-03 the current period is still 2026-12.
    const jan3 = createTestApp(ctx, { clock: fixedClock('2027-01-03T12:00:00+05:30') }).app;
    const stillDecember = await request(jan3).get('/api/v1/financial-periods/current').set(testAuth(user.id));
    expect(stillDecember.status).toBe(200);
    expect(stillDecember.body.data.periodKey).toBe('2026-12');

    // On 2027-01-04 the current period key is 2027-01; if that period is not
    // open yet the endpoint falls back to the latest period.
    const jan4 = createTestApp(ctx, { clock: fixedClock('2027-01-04T12:00:00+05:30') }).app;
    const fallback = await request(jan4).get('/api/v1/financial-periods/current').set(testAuth(user.id));
    expect(fallback.status).toBe(200);
    expect(fallback.body.data.periodKey).toBe('2026-12');

    await createPeriod(user.id, { periodKey: '2027-01', openingBalance: '500.00' }, jan4);
    const janCurrent = await request(jan4).get('/api/v1/financial-periods/current').set(testAuth(user.id));
    expect(janCurrent.body.data.periodKey).toBe('2027-01');
    expect(janCurrent.body.data.startDate).toBe('2027-01-04');
    expect(janCurrent.body.data.endDate).toBe('2027-02-03');
  });

  it('closes a period once, records an audit event and keeps the summary readable', async () => {
    const user = await createTestUser(ctx);
    const period = await createPeriod(user.id, { periodKey: '2026-12', openingBalance: '1000.00' });
    const id = period.body.data.id;

    const closed = await request(app).post(`/api/v1/financial-periods/${id}/close`).set(testAuth(user.id));
    expect(closed.status).toBe(200);
    expect(closed.body.data.status).toBe('closed');
    expect(closed.body.data.closedAt).toBeTruthy();

    const again = await request(app).post(`/api/v1/financial-periods/${id}/close`).set(testAuth(user.id));
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('PERIOD_ALREADY_CLOSED');

    expect(await prisma.auditEvent.count({ where: { action: 'FINANCIAL_PERIOD_CLOSED' } })).toBe(1);

    const readable = await request(app).get(`/api/v1/financial-periods/${id}`).set(testAuth(user.id));
    expect(readable.status).toBe(200);
    expect(readable.body.data.status).toBe('closed');

    const missing = await request(app)
      .post('/api/v1/financial-periods/00000000-0000-4000-8000-000000000000/close')
      .set(testAuth(user.id));
    expect(missing.status).toBe(404);

    const other = await createTestUser(ctx);
    const otherClose = await request(app).post(`/api/v1/financial-periods/${id}/close`).set(testAuth(other.id));
    expect(otherClose.status).toBe(404);
  });
});
