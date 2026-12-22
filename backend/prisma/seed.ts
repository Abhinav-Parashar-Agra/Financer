/**
 * Seed the fictional FINANCER demo workspace.
 *
 * - Refuses unless NODE_ENV=development and DATABASE_URL targets the local
 *   loopback "financer" database (never production, test or remote databases).
 * - Refuses to run if the demo user already exists (non-destructive).
 * - Uses the same services for users, periods, budgets, wishlist and targets.
 * - Inserts the fictional ledger and savings history in one transaction so
 *   historical contribution dates (July/August 2026) belong to valid periods.
 * - Verifies the Day 1 reconciliation table before finishing.
 *
 * Usage (from backend/): npm run db:seed
 */
import dotenv from 'dotenv';
import { getBucketBalances } from '../src/repositories/savingsRepository.js';
import { findUserByEmail } from '../src/repositories/userRepository.js';
import { fixedClock } from '../src/lib/clock.js';
import { createLogger } from '../src/lib/logger.js';
import { createPrismaClientFromConfig } from '../src/lib/prisma.js';
import { isLoopbackHost, loadConfig } from '../src/config/env.js';
import { BUCKET_LABELS, DEFAULT_BUDGET_LIMITS_PAISE } from '../src/domain/categories.js';
import { getPeriodBankState } from '../src/services/ledger.js';
import { openFinancialPeriod, closeFinancialPeriod } from '../src/services/periodService.js';
import { createBudget, listBudgets } from '../src/services/budgetService.js';
import { listSavingsGoals, updateSavingsGoal } from '../src/services/savingsService.js';
import { createWishlistItem } from '../src/services/wishlistService.js';
import { bootstrapUser } from '../src/services/userService.js';
import { periodKeyForDate, toDateOnly } from '../src/utils/dates.js';
import { formatPaise } from '../src/utils/money.js';
import {
  DEMO_BIG_TARGET_RUPEES,
  DEMO_BUDGET_PERIOD_KEYS,
  DEMO_CONTRIBUTIONS,
  DEMO_LEDGER,
  DEMO_OPENING_BANK_RUPEES,
  DEMO_PERIOD_KEYS,
  DEMO_PREHISTORY_CLOSED_PERIOD_KEYS,
  DEMO_USER,
  DEMO_WISHLIST,
} from './seed-data.js';

dotenv.config({ quiet: true });

const EXPECTED_BANK_CLOSINGS: Record<string, bigint> = {
  '2026-07': 1_870_000n,
  '2026-08': 1_250_000n,
  '2026-09': 1_965_000n,
  '2026-10': 2_995_000n,
  '2026-11': 3_690_000n,
  '2026-12': 4_971_000n,
};

const EXPECTED_BUCKETS = {
  dreamPaise: 1_240_000n,
  bigPaise: 1_650_000n,
  emergencyPaise: 1_830_000n,
  totalPaise: 4_720_000n,
};

function assertEqual(label: string, actual: bigint, expected: bigint): void {
  if (actual !== expected) {
    throw new Error(`Seed reconciliation failed for ${label}: expected ${expected}, got ${actual}`);
  }
}

const LOCAL_SEED_DATABASE_NAME = 'financer';

/**
 * Hard safety gate: the fictional seed may only ever touch the local
 * development database. This runs before any database connection is created.
 */
function assertLocalDevelopmentDatabase(config: ReturnType<typeof loadConfig>): void {
  if (config.nodeEnv === 'test') {
    throw new Error('Refusing to seed while NODE_ENV=test. Use the test fixtures instead.');
  }
  if (config.nodeEnv !== 'development') {
    throw new Error(
      `Refusing to seed while NODE_ENV=${config.nodeEnv}. Seeds are restricted to local development (NODE_ENV=development).`,
    );
  }
  let url: URL;
  try {
    url = new URL(config.databaseUrl);
  } catch {
    throw new Error('Refusing to seed: DATABASE_URL is not a valid URL.');
  }
  if (!isLoopbackHost(url.hostname)) {
    throw new Error('Refusing to seed a non-loopback database host. Only a local database is allowed.');
  }
  const databaseName = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (databaseName !== LOCAL_SEED_DATABASE_NAME) {
    throw new Error(
      `Refusing to seed database "${databaseName}". The seed is restricted to the local development database "${LOCAL_SEED_DATABASE_NAME}".`,
    );
  }
}

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  assertLocalDevelopmentDatabase(config);
  const logger = createLogger(config.logLevel === 'silent' ? 'info' : config.logLevel);
  const prisma = createPrismaClientFromConfig(config);
  const ctx = {
    prisma,
    config,
    clock: fixedClock('2026-12-19T12:00:00+05:30'),
    logger,
  };

  try {
    const existing = await findUserByEmail(prisma, DEMO_USER.email);
    if (existing) {
      console.log(
        `Demo user ${DEMO_USER.email} already exists. Seed skipped (no data was changed).`,
      );
      return;
    }

    // 1. User + default categories, bank account, Big & Emergency goals/accounts.
    const user = await bootstrapUser(ctx, {
      email: DEMO_USER.email,
      fullName: DEMO_USER.fullName,
      isLocalOwner: true,
      college: DEMO_USER.college,
      course: DEMO_USER.course,
      timezone: DEMO_USER.timezone,
      currency: DEMO_USER.currency,
      bankAccountName: DEMO_USER.bankAccountName,
      institutionLabel: DEMO_USER.institutionLabel,
    });
    const userId = user.id;

    // 2. Periods (July/August are fictional pre-history periods carrying the
    //    contribution history; they are closed after seeding).
    const periodIdByKey = new Map<string, string>();
    for (const periodKey of DEMO_PERIOD_KEYS) {
      const openingRupees = DEMO_OPENING_BANK_RUPEES[periodKey];
      const period = await openFinancialPeriod(
        ctx,
        userId,
        {
          periodKey,
          openingBalancePaise: BigInt(openingRupees) * 100n,
        },
        'seed',
      );
      periodIdByKey.set(periodKey, period.id);
    }

    // 3. Wishlist dreams (each creates a DREAM goal + savings account).
    const wishlistIdByKey = new Map<string, string>();
    for (const dream of DEMO_WISHLIST) {
      const created = await createWishlistItem(
        ctx,
        userId,
        {
          name: dream.name,
          pricePaise: BigInt(dream.priceRupees) * 100n,
          productUrl: dream.productUrl,
          artwork: dream.artwork,
        },
        'seed',
      );
      wishlistIdByKey.set(dream.key, created.id);
    }

    // 4. Big Savings target.
    const goals = await listSavingsGoals(ctx, userId);
    const bigGoal = goals.items.find((goal) => goal.bucket === 'big');
    if (!bigGoal) throw new Error('Big Savings goal missing after bootstrap');
    await updateSavingsGoal(
      ctx,
      userId,
      bigGoal.id,
      { targetPaise: BigInt(DEMO_BIG_TARGET_RUPEES) * 100n },
      'seed',
    );

    // 5. Budgets for September–December 2026.
    for (const periodKey of DEMO_BUDGET_PERIOD_KEYS) {
      const periodId = periodIdByKey.get(periodKey)!;
      for (const [category, limitPaise] of Object.entries(DEFAULT_BUDGET_LIMITS_PAISE)) {
        await createBudget(ctx, userId, { periodId, category, limitPaise }, 'seed');
      }
    }

    // 6. Fictional ledger + savings history in one transaction.
    const [bankAccount, internalTransferCategory, categories, openGoals] = await Promise.all([
      prisma.financialAccount.findFirstOrThrow({ where: { userId, type: 'BANK' } }),
      prisma.transactionCategory.findUniqueOrThrow({
        where: { userId_slug: { userId, slug: 'internal-transfer' } },
      }),
      prisma.transactionCategory.findMany({ where: { userId } }),
      prisma.savingsGoal.findMany({ where: { userId }, include: { account: true } }),
    ]);
    const categoryIdBySlug = new Map(categories.map((category) => [category.slug, category.id]));
    const goalByBucket = new Map(openGoals.map((goal) => [goal.bucket, goal]));
    const big = goalByBucket.get('BIG');
    const emergency = goalByBucket.get('EMERGENCY');
    if (!big || !emergency) throw new Error('Savings goals missing for seed');

    await prisma.$transaction(async (tx) => {
      for (const entry of DEMO_LEDGER) {
        const periodKey = periodKeyForDate(entry.date);
        const periodId = periodIdByKey.get(periodKey);
        const categoryId = categoryIdBySlug.get(entry.category);
        if (!periodId || !categoryId) {
          throw new Error(`Seed ledger entry ${entry.key} references missing period/category`);
        }
        await tx.transaction.create({
          data: {
            userId,
            accountId: bankAccount.id,
            periodId,
            categoryId,
            type: entry.type === 'credit' ? 'CREDIT' : 'DEBIT',
            status: 'POSTED',
            amountPaise: BigInt(entry.amountRupees) * 100n,
            description: entry.description,
            counterparty: entry.counterparty,
            transactionDate: toDateOnly(entry.date),
            transferDirection: null,
          },
        });
      }

      for (const seed of DEMO_CONTRIBUTIONS) {
        const periodKey = periodKeyForDate(seed.date);
        const periodId = periodIdByKey.get(periodKey);
        if (!periodId) throw new Error(`Seed contribution ${seed.key} has no period`);
        const isWithdrawal = seed.kind === 'withdrawal';
        const bucketLabel = BUCKET_LABELS[seed.bucket.toUpperCase() as 'DREAM' | 'BIG' | 'EMERGENCY'];

        let goalId: string;
        let savingsAccountId: string;
        let description: string;
        if (seed.bucket === 'dream') {
          const dream = DEMO_WISHLIST.find((item) => item.key === seed.dreamKey);
          const wishlistId = seed.dreamKey ? wishlistIdByKey.get(seed.dreamKey) : undefined;
          if (!dream || !wishlistId) throw new Error(`Seed dream ${seed.dreamKey} missing`);
          goalId = wishlistId;
          const goal = openGoals.find((entry) => entry.id === wishlistId);
          if (!goal) throw new Error(`Seed dream goal ${wishlistId} missing`);
          savingsAccountId = goal.account.id;
          description = dream.name;
        } else if (seed.bucket === 'big') {
          goalId = big.id;
          savingsAccountId = big.account.id;
          description = 'Big Savings top-up';
        } else {
          goalId = emergency.id;
          savingsAccountId = emergency.account.id;
          description = isWithdrawal ? 'Withdrawal from Emergency Fund' : 'Emergency Fund top-up';
        }

        const amountPaise = BigInt(seed.amountRupees) * 100n;
        const direction = isWithdrawal ? 'FROM_SAVINGS' : 'TO_SAVINGS';
        const transactionDate = toDateOnly(seed.date);

        const transaction = await tx.transaction.create({
          data: {
            userId,
            accountId: bankAccount.id,
            periodId,
            categoryId: internalTransferCategory.id,
            type: 'TRANSFER',
            status: 'POSTED',
            amountPaise,
            description: isWithdrawal ? `Withdrawal from ${bucketLabel}` : description,
            counterparty: isWithdrawal ? bankAccount.name : bucketLabel,
            transactionDate,
            transferDirection: direction,
          },
        });

        const contribution = await tx.savingsContribution.create({
          data: {
            userId,
            accountId: savingsAccountId,
            goalId,
            periodId,
            transactionId: transaction.id,
            kind: isWithdrawal ? 'WITHDRAWAL' : 'CONTRIBUTION',
            amountPaise,
            contributionDate: transactionDate,
            note: seed.note,
          },
        });

        await tx.internalTransfer.create({
          data: {
            userId,
            transactionId: transaction.id,
            contributionId: contribution.id,
            periodId,
            goalId,
            fromAccountId: isWithdrawal ? savingsAccountId : bankAccount.id,
            toAccountId: isWithdrawal ? bankAccount.id : savingsAccountId,
            amountPaise,
            transferDate: transactionDate,
          },
        });
      }
    });

    // 7. Close the fictional pre-history periods (July/August 2026).
    for (const periodKey of DEMO_PREHISTORY_CLOSED_PERIOD_KEYS) {
      await closeFinancialPeriod(ctx, userId, periodIdByKey.get(periodKey)!, 'seed');
    }

    // 8. Reconcile against the Day 1 demo table before reporting success.
    console.log('Period        Opening      Credits      Debits       NetSavings   Closing');
    for (const periodKey of DEMO_PERIOD_KEYS) {
      const period = await prisma.financialPeriod.findUniqueOrThrow({
        where: { userId_periodKey: { userId, periodKey } },
      });
      const state = await getPeriodBankState(prisma, period);
      assertEqual(`bank closing ${periodKey}`, state.balancePaise, EXPECTED_BANK_CLOSINGS[periodKey]);
      console.log(
        `${periodKey}    ${formatPaise(period.openingBankBalancePaise).padStart(11)}  ${formatPaise(state.totals.creditsPaise).padStart(11)}  ${formatPaise(state.totals.debitsPaise).padStart(11)}  ${formatPaise(state.totals.netTransfersPaise).padStart(11)}  ${formatPaise(state.balancePaise).padStart(11)}`,
      );
    }

    const buckets = await getBucketBalances(prisma, userId);
    assertEqual('dream bucket', buckets.dreamPaise, EXPECTED_BUCKETS.dreamPaise);
    assertEqual('big bucket', buckets.bigPaise, EXPECTED_BUCKETS.bigPaise);
    assertEqual('emergency bucket', buckets.emergencyPaise, EXPECTED_BUCKETS.emergencyPaise);
    assertEqual('total savings', buckets.totalPaise, EXPECTED_BUCKETS.totalPaise);

    const decBudgets = await listBudgets(ctx, userId, { periodKey: '2026-12' });
    const totalSpent = decBudgets.items.reduce(
      (sum, item) => sum + BigInt(item.spent.replace('.', '')),
      0n,
    );
    assertEqual('December budget spending', totalSpent, 1_211_000n);

    console.log(
      `Savings: dream ${formatPaise(buckets.dreamPaise)}, big ${formatPaise(buckets.bigPaise)}, emergency ${formatPaise(buckets.emergencyPaise)}, total ${formatPaise(buckets.totalPaise)}`,
    );
    console.log(`Demo user: ${DEMO_USER.email} (${userId})`);
    console.log('Seed complete and reconciled.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
