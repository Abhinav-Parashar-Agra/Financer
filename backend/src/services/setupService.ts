/**
 * First-use workspace setup for the single local owner.
 *
 * Atomically creates:
 * - the opening financial period with the manual opening bank balance,
 * - optional category budgets for that period,
 * - optional Big Savings / Emergency Fund goals (never created implicitly),
 * - optional wishlist dreams (each with its DREAM goal and account).
 *
 * Guarded by an Idempotency-Key and allowed only while no financial period
 * exists, so setup can never silently overwrite an active workspace.
 */
import { randomUUID } from 'node:crypto';
import type { WishlistArtwork } from '../generated/prisma/client.js';
import { conflict, validationError } from '../errors/AppError.js';
import { createAccount, findAccountByType } from '../repositories/accountRepository.js';
import { createAuditEvent } from '../repositories/auditRepository.js';
import { createBudget } from '../repositories/budgetRepository.js';
import { listCategoriesByUser } from '../repositories/categoryRepository.js';
import {
  createPeriod,
  findLatestPeriod,
  findOverlappingPeriod,
  findPeriodByKey,
} from '../repositories/periodRepository.js';
import { findGoalByBucket } from '../repositories/savingsRepository.js';
import { createWishlistItem } from '../repositories/wishlistRepository.js';
import { findUserById } from '../repositories/userRepository.js';
import { isValidPeriodKey, periodBounds, toDateOnly } from '../utils/dates.js';
import { formatPaise } from '../utils/money.js';
import { ErrorCodes } from '../errors/AppError.js';
import type { ServiceContext } from './context.js';
import { toPeriodDto } from './dto.js';
import { runIdempotent } from './idempotency.js';

export interface SetupBudgetInput {
  category: string;
  limitPaise: bigint;
}

export interface SetupWishlistInput {
  name: string;
  pricePaise: bigint;
  productUrl: string | null;
  artwork: WishlistArtwork;
}

export interface SetupInitializeInput {
  periodKey: string;
  openingBalancePaise: bigint;
  budgets: SetupBudgetInput[];
  bigSavingsTargetPaise: bigint | null;
  emergencyFund: boolean;
  wishlist: SetupWishlistInput[];
}

export async function initializeWorkspace(
  ctx: ServiceContext,
  userId: string,
  input: SetupInitializeInput,
  idempotencyKey: string,
  requestId: string,
) {
  return runIdempotent(ctx, {
    userId,
    scope: 'setup.initialize',
    key: idempotencyKey,
    request: {
      periodKey: input.periodKey,
      openingBalancePaise: input.openingBalancePaise.toString(),
      budgets: input.budgets
        .map((entry) => ({ category: entry.category, limitPaise: entry.limitPaise.toString() }))
        .sort((a, b) => a.category.localeCompare(b.category)),
      bigSavingsTargetPaise:
        input.bigSavingsTargetPaise === null ? null : input.bigSavingsTargetPaise.toString(),
      emergencyFund: input.emergencyFund,
      wishlist: input.wishlist.map((entry) => ({
        name: entry.name,
        pricePaise: entry.pricePaise.toString(),
        productUrl: entry.productUrl,
        artwork: entry.artwork,
      })),
    },
    execute: async (tx) => {
      const user = await findUserById(tx, userId);
      if (!user) throw new Error('Owner missing for setup');

      const existingPeriod = await findLatestPeriod(tx, userId);
      if (existingPeriod) {
        throw conflict(
          ErrorCodes.SETUP_ALREADY_COMPLETED,
          'Financer is already set up for this owner. Open additional periods from Settings → Financial periods.',
        );
      }

      if (!isValidPeriodKey(input.periodKey)) {
        throw validationError('Period key must look like "2026-12".');
      }
      const bounds = periodBounds(input.periodKey);
      const startDate = toDateOnly(bounds.startDate);
      const endDate = toDateOnly(bounds.endDate);

      const duplicatePeriod = await findPeriodByKey(tx, userId, bounds.periodKey);
      if (duplicatePeriod) {
        throw conflict(
          ErrorCodes.SETUP_ALREADY_COMPLETED,
          `Financial period ${bounds.periodKey} already exists.`,
        );
      }
      const overlapping = await findOverlappingPeriod(tx, userId, startDate, endDate);
      if (overlapping) {
        throw conflict(
          ErrorCodes.FINANCIAL_PERIOD_OVERLAP,
          `Financial period ${bounds.periodKey} overlaps an existing period (${overlapping.periodKey}).`,
        );
      }

      // ── Budgets validation before writing anything ──────────────────────────
      const categories = await listCategoriesByUser(tx, userId);
      const categoryBySlug = new Map(categories.map((category) => [category.slug, category]));
      const seenBudgetCategories = new Set<string>();
      for (const budget of input.budgets) {
        if (seenBudgetCategories.has(budget.category)) {
          throw validationError(`Budget category "${budget.category}" was provided more than once.`);
        }
        seenBudgetCategories.add(budget.category);
        const category = categoryBySlug.get(budget.category);
        if (!category || category.kind !== 'EXPENSE') {
          throw validationError('Choose a valid expense category for each budget.');
        }
      }

      // ── Wishlist duplicate names (case-insensitive) ─────────────────────────
      const seenWishlistNames = new Set<string>();
      for (const item of input.wishlist) {
        const key = item.name.trim().toLowerCase();
        if (seenWishlistNames.has(key)) {
          throw conflict(
            ErrorCodes.WISHLIST_NAME_CONFLICT,
            'Each wishlist dream must have a unique name.',
          );
        }
        seenWishlistNames.add(key);
      }

      // ── Savings goals ───────────────────────────────────────────────────────
      if (input.bigSavingsTargetPaise !== null) {
        const existingBig = await findGoalByBucket(tx, userId, 'BIG');
        if (existingBig) {
          throw conflict(ErrorCodes.SAVINGS_GOAL_ALREADY_EXISTS, 'Big Savings already exists.');
        }
      }
      if (input.emergencyFund) {
        const existingEmergency = await findGoalByBucket(tx, userId, 'EMERGENCY');
        if (existingEmergency) {
          throw conflict(
            ErrorCodes.SAVINGS_GOAL_ALREADY_EXISTS,
            'Emergency Fund already exists.',
          );
        }
      }

      const bankAccount = await findAccountByType(tx, userId, 'BANK');
      if (!bankAccount) throw new Error('Primary bank account missing for setup');

      // ── Opening financial period ────────────────────────────────────────────
      const createdPeriod = await createPeriod(tx, {
        userId,
        periodKey: bounds.periodKey,
        startDate,
        endDate,
        openingBankBalancePaise: input.openingBalancePaise,
      });

      // ── Optional budgets for the opening period ─────────────────────────────
      for (const budget of input.budgets) {
        const category = categoryBySlug.get(budget.category);
        if (!category) continue;
        await createBudget(tx, {
          userId,
          periodId: createdPeriod.id,
          categoryId: category.id,
          limitPaise: budget.limitPaise,
        });
      }

      // ── Optional savings goals ──────────────────────────────────────────────
      let savingsGoalsCreated = 0;
      if (input.bigSavingsTargetPaise !== null) {
        const account = await createAccount(tx, {
          userId,
          name: 'Big Savings',
          type: 'SAVINGS_BIG',
          currency: user.currency,
        });
        await tx.savingsGoal.create({
          data: {
            userId,
            accountId: account.id,
            bucket: 'BIG',
            title: 'Big Savings',
            targetAmountPaise: input.bigSavingsTargetPaise,
            status: 'ACTIVE',
          },
        });
        savingsGoalsCreated += 1;
      }
      if (input.emergencyFund) {
        const account = await createAccount(tx, {
          userId,
          name: 'Emergency Fund',
          type: 'SAVINGS_EMERGENCY',
          currency: user.currency,
        });
        await tx.savingsGoal.create({
          data: {
            userId,
            accountId: account.id,
            bucket: 'EMERGENCY',
            title: 'Emergency Fund',
            targetAmountPaise: null,
            status: 'ACTIVE',
          },
        });
        savingsGoalsCreated += 1;
      }

      // ── Optional wishlist dreams ────────────────────────────────────────────
      for (const item of input.wishlist) {
        const wishlistId = randomUUID();
        const account = await createAccount(tx, {
          userId,
          name: `Dream: ${item.name}`.slice(0, 120),
          type: 'SAVINGS_DREAM',
          currency: user.currency,
        });
        await tx.savingsGoal.create({
          data: {
            id: wishlistId,
            userId,
            accountId: account.id,
            bucket: 'DREAM',
            title: item.name.slice(0, 80),
            targetAmountPaise: item.pricePaise,
            status: 'ACTIVE',
          },
        });
        await createWishlistItem(tx, {
          id: wishlistId,
          userId,
          goalId: wishlistId,
          name: item.name,
          pricePaise: item.pricePaise,
          productUrl: item.productUrl,
          artwork: item.artwork,
        });
        savingsGoalsCreated += 1;
      }

      await createAuditEvent(tx, {
        userId,
        action: 'SETUP_COMPLETED',
        entityType: 'USER',
        entityId: userId,
        metadata: {
          periodKey: createdPeriod.periodKey,
          openingBalancePaise: input.openingBalancePaise.toString(),
          budgets: input.budgets.length,
          savingsGoals: savingsGoalsCreated,
          wishlistItems: input.wishlist.length,
        },
        requestId,
      });

      return {
        statusCode: 201,
        data: {
          period: toPeriodDto(createdPeriod),
          openingBalance: formatPaise(input.openingBalancePaise),
          summary: {
            budgets: input.budgets.length,
            savingsGoals: savingsGoalsCreated,
            wishlistItems: input.wishlist.length,
          },
        },
        resourceId: createdPeriod.id,
      };
    },
  });
}
