import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import type { ServiceContext } from '../../src/services/context.js';
import { toDateOnly } from '../../src/utils/dates.js';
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
let app: ReturnType<typeof createTestApp>['app'];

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

async function tenant() {
  const user = await createTestUser(ctx);
  const period = await openPeriod(ctx, user.id, '2026-12', '1000.00');
  const [bank, bigGoal, emergencyGoal, categories] = await Promise.all([
    prisma.financialAccount.findFirstOrThrow({ where: { userId: user.id, type: 'BANK' } }),
    prisma.savingsGoal.findFirstOrThrow({ where: { userId: user.id, bucket: 'BIG' }, include: { account: true } }),
    prisma.savingsGoal.findFirstOrThrow({ where: { userId: user.id, bucket: 'EMERGENCY' }, include: { account: true } }),
    prisma.transactionCategory.findMany({ where: { userId: user.id } }),
  ]);
  const expense = categories.find((c) => c.slug === 'zomato')!;
  const income = categories.find((c) => c.slug === 'allowance')!;
  const transfer = categories.find((c) => c.slug === 'internal-transfer')!;
  return { user, period, bank, bigGoal, emergencyGoal, expense, income, transfer };
}

function txData(
  userId: string,
  accountId: string,
  periodId: string,
  categoryId: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    userId,
    accountId,
    periodId,
    categoryId,
    type: 'DEBIT',
    amountPaise: 1_000n,
    description: 'Constraint test entry',
    counterparty: 'Test',
    transactionDate: toDateOnly('2026-12-06'),
    ...overrides,
  };
}

describe('database integrity — foreign keys and composite ownership', () => {
  it('rejects orphaned rows and cross-owner references even when both ids exist', async () => {
    const a = await tenant();
    const b = await tenant();

    // Orphan foreign keys
    await expect(
      prisma.transaction.create({
        data: txData(a.user.id, randomUUID(), a.period.id, a.expense.id) as never,
      }),
    ).rejects.toThrow();
    await expect(
      prisma.budget.create({
        data: { userId: a.user.id, periodId: randomUUID(), categoryId: a.expense.id, limitPaise: 100n },
      }),
    ).rejects.toThrow();

    // Composite owner FKs: A cannot attach a row to B's account, period or category.
    await expect(
      prisma.transaction.create({
        data: txData(a.user.id, b.bank.id, a.period.id, a.expense.id) as never,
      }),
    ).rejects.toThrow();
    await expect(
      prisma.transaction.create({
        data: txData(a.user.id, a.bank.id, b.period.id, a.expense.id) as never,
      }),
    ).rejects.toThrow();
    await expect(
      prisma.transaction.create({
        data: txData(a.user.id, a.bank.id, a.period.id, b.expense.id) as never,
      }),
    ).rejects.toThrow();
    await expect(
      prisma.budget.create({
        data: { userId: a.user.id, periodId: a.period.id, categoryId: b.expense.id, limitPaise: 100n },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.savingsGoal.create({
        data: {
          userId: a.user.id,
          accountId: b.bigGoal.accountId,
          bucket: 'DREAM',
          title: 'Hijack',
          targetAmountPaise: 100n,
        },
      }),
    ).rejects.toThrow();
    expect(await prisma.transaction.count()).toBe(0);
    expect(await prisma.budget.count()).toBe(0);
  });

  it('rejects a savings contribution whose account and goal do not belong together', async () => {
    const t = await tenant();
    const dreamWishlist = await request(app)
      .post('/api/v1/wishlist')
      .set(testAuth(t.user.id))
      .send({ name: 'Dream Account Check', price: '500.00' });
    const dreamGoal = await prisma.savingsGoal.findUniqueOrThrow({
      where: { id: dreamWishlist.body.data.goalId },
    });
    const transaction = await prisma.transaction.create({
      data: txData(t.user.id, t.bank.id, t.period.id, t.transfer.id, {
        type: 'TRANSFER',
        transferDirection: 'TO_SAVINGS',
      }) as never,
    });

    // goalId belongs to the dream account, but accountId is the Big Savings account → composite FK fails.
    await expect(
      prisma.savingsContribution.create({
        data: {
          userId: t.user.id,
          accountId: t.bigGoal.accountId,
          goalId: dreamGoal.id,
          periodId: t.period.id,
          transactionId: transaction.id,
          kind: 'CONTRIBUTION',
          amountPaise: 100n,
          contributionDate: toDateOnly('2026-12-10'),
          note: 'Mismatched account',
        },
      }),
    ).rejects.toThrow();
  });
});

describe('database integrity — CHECK and UNIQUE constraints', () => {
  it('enforces positive amounts, transfer flags, idempotency state and target rules', async () => {
    const t = await tenant();

    for (const amountPaise of [0n, -100n]) {
      await expect(
        prisma.transaction.create({
          data: txData(t.user.id, t.bank.id, t.period.id, t.expense.id, { amountPaise }) as never,
        }),
      ).rejects.toThrow();
    }

    // TRANSFER must carry a direction; CREDIT/DEBIT must not.
    await expect(
      prisma.transaction.create({
        data: txData(t.user.id, t.bank.id, t.period.id, t.transfer.id, {
          type: 'TRANSFER',
          transferDirection: null,
        }) as never,
      }),
    ).rejects.toThrow();
    await expect(
      prisma.transaction.create({
        data: txData(t.user.id, t.bank.id, t.period.id, t.income.id, {
          type: 'CREDIT',
          transferDirection: 'TO_SAVINGS',
        }) as never,
      }),
    ).rejects.toThrow();

    // Budget limit must be positive; duplicate (user, period, category) is rejected.
    await expect(
      prisma.budget.create({
        data: { userId: t.user.id, periodId: t.period.id, categoryId: t.expense.id, limitPaise: 0n },
      }),
    ).rejects.toThrow();
    await prisma.budget.create({
      data: { userId: t.user.id, periodId: t.period.id, categoryId: t.expense.id, limitPaise: 100n },
    });
    await expect(
      prisma.budget.create({
        data: { userId: t.user.id, periodId: t.period.id, categoryId: t.expense.id, limitPaise: 200n },
      }),
    ).rejects.toThrow();

    // Idempotency record cannot be COMPLETED without a stored response.
    await expect(
      prisma.idempotencyRecord.create({
        data: {
          userId: t.user.id,
          scope: 'test',
          key: 'constraint-key-1',
          requestHash: 'a'.repeat(64),
          status: 'COMPLETED',
        },
      }),
    ).rejects.toThrow();

    // A second BANK account for the same user violates the partial unique index.
    await expect(
      prisma.financialAccount.create({
        data: { userId: t.user.id, name: 'Second Bank', type: 'BANK' },
      }),
    ).rejects.toThrow();

    // A second Emergency/Big goal for the same user violates the partial unique index.
    const extraAccount = await prisma.financialAccount.create({
      data: { userId: t.user.id, name: 'Extra Bucket', type: 'SAVINGS_DREAM' },
    });
    await expect(
      prisma.savingsGoal.create({
        data: {
          userId: t.user.id,
          accountId: extraAccount.id,
          bucket: 'EMERGENCY',
          title: 'Second emergency',
          targetAmountPaise: null,
        },
      }),
    ).rejects.toThrow();

    // Emergency goal cannot have a target; Dream goal must have one.
    const extraAccount2 = await prisma.financialAccount.create({
      data: { userId: t.user.id, name: 'Extra Dream', type: 'SAVINGS_DREAM' },
    });
    await expect(
      prisma.savingsGoal.create({
        data: {
          userId: t.user.id,
          accountId: extraAccount2.id,
          bucket: 'EMERGENCY',
          title: 'Targeted emergency',
          targetAmountPaise: 500n,
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.savingsGoal.create({
        data: {
          userId: t.user.id,
          accountId: extraAccount2.id,
          bucket: 'DREAM',
          title: 'Untargeted dream',
          targetAmountPaise: null,
        },
      }),
    ).rejects.toThrow();
  });

  it('enforces active wishlist name uniqueness (case-insensitive) and distinct transfer accounts', async () => {
    const t = await tenant();
    const first = await request(app)
      .post('/api/v1/wishlist')
      .set(testAuth(t.user.id))
      .send({ name: 'Alpha Dream', price: '100.00' });
    const second = await request(app)
      .post('/api/v1/wishlist')
      .set(testAuth(t.user.id))
      .send({ name: 'Beta Dream', price: '100.00' });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    // Service layer blocks duplicates; the partial unique index also protects raw writes.
    await expect(
      prisma.$executeRaw`
        UPDATE wishlist_items SET name = 'alpha dream' WHERE id = ${second.body.data.id}::uuid
      `,
    ).rejects.toThrow();

    const saved = await request(app)
      .post('/api/v1/savings/transfers')
      .set(testAuth(t.user.id))
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ direction: 'to-savings', bucket: 'dream', goalId: first.body.data.goalId, amount: '50.00' });
    expect(saved.status).toBe(201);
    await expect(
      prisma.$executeRaw`
        UPDATE internal_transfers
        SET to_account_id = from_account_id
        WHERE id = ${saved.body.data.transfer.id}::uuid
      `,
    ).rejects.toThrow();
  });

  it('has all documented check constraints and partial/exclusion indexes installed', async () => {
    const constraints = await prisma.$queryRaw<Array<{ conname: string }>>`
      SELECT conname FROM pg_constraint WHERE conname LIKE ANY (ARRAY[
        'financial_periods_%', 'transactions_%', 'budgets_%', 'savings_goals_%',
        'wishlist_items_%', 'savings_contributions_%', 'internal_transfers_%',
        'idempotency_records_%', 'financial_accounts_%', 'users_%'
      ])
    `;
    const names = new Set(constraints.map((row) => row.conname));
    for (const expected of [
      'financial_periods_no_overlap',
      'financial_periods_cycle_bounds',
      'financial_periods_opening_balance_non_negative',
      'financial_periods_closed_at_consistent',
      'transactions_amount_positive',
      'transactions_transfer_direction_matches_type',
      'budgets_limit_positive',
      'savings_goals_target_checks',
      'wishlist_items_price_positive',
      'savings_contributions_amount_positive',
      'internal_transfers_amount_positive',
      'internal_transfers_distinct_accounts',
      'idempotency_records_completed_fields',
    ]) {
      expect(names.has(expected), expected).toBe(true);
    }

    const indexes = await prisma.$queryRaw<Array<{ indexname: string }>>`
      SELECT indexname FROM pg_indexes WHERE schemaname = 'public'
    `;
    const indexNames = new Set(indexes.map((row) => row.indexname));
    for (const expected of [
      'financial_accounts_one_system_account_per_user',
      'savings_goals_one_big_emergency_per_user',
      'wishlist_items_active_name_unique',
    ]) {
      expect(indexNames.has(expected), expected).toBe(true);
    }
  });

  it('rolls back a multi-statement transaction completely on failure', async () => {
    const t = await tenant();
    const before = await prisma.transaction.count();
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.transaction.create({
          data: txData(t.user.id, t.bank.id, t.period.id, t.expense.id) as never,
        });
        await tx.auditEvent.create({
          data: {
            userId: t.user.id,
            action: 'TEST_ROLLBACK',
            entityType: 'TRANSACTION',
            entityId: randomUUID(),
          },
        });
        throw new Error('force rollback');
      }),
    ).rejects.toThrow('force rollback');
    expect(await prisma.transaction.count()).toBe(before);
    expect(await prisma.auditEvent.count({ where: { action: 'TEST_ROLLBACK' } })).toBe(0);
  });
});
