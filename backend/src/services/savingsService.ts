/**
 * Savings engine: atomic internal transfers between the primary bank account
 * and DREAM / BIG / EMERGENCY savings accounts.
 *
 * Every savings movement creates, in ONE database transaction:
 *   1. a TRANSFER transaction (never counted as income or expenditure),
 *   2. a SavingsContribution (contribution or withdrawal),
 *   3. an InternalTransfer (source and destination account),
 *   4. goal / wishlist status reconciliation, and
 *   5. an audit event,
 * guarded by idempotency and row locks on accounts.
 */
import { Prisma } from '../generated/prisma/client.js';
import { BUCKET_LABELS } from '../domain/categories.js';
import { ErrorCodes, conflict, notFound, validationError } from '../errors/AppError.js';
import { createAccount, findAccountById, findAccountByType, lockAccounts } from '../repositories/accountRepository.js';
import { createAuditEvent } from '../repositories/auditRepository.js';
import { findCategoryBySlug } from '../repositories/categoryRepository.js';
import { findPeriodById, lockPeriod } from '../repositories/periodRepository.js';
import {
  createContribution,
  createTransfer,
  findGoalById,
  findGoalByBucket,
  findTransferById,
  getAccountSavingsBalance,
  getBucketBalances,
  listGoalsByUser,
  listTransfers,
  lockGoal,
  updateGoal as updateGoalRow,
  type GoalWithWishlist,
} from '../repositories/savingsRepository.js';
import {
  createTransaction as createTransactionRow,
  findTransactionById,
} from '../repositories/transactionRepository.js';
import type { Db } from '../repositories/types.js';
import { updateWishlistItem } from '../repositories/wishlistRepository.js';
import { toDateOnly } from '../utils/dates.js';
import { formatPaise } from '../utils/money.js';
import type { ServiceContext } from './context.js';
import {
  toBankBalanceDto,
  toBucketBalancesDto,
  toContributionDto,
  toGoalDto,
  toTransactionDto,
  toTransferDto,
  toWishlistDto,
} from './dto.js';
import { runIdempotent } from './idempotency.js';
import {
  getPeriodBankState,
  getUserToday,
  negativeBankBalanceWarnings,
  resolveCurrentOpenPeriodForMovement,
} from './ledger.js';

type BucketInput = 'dream' | 'big' | 'emergency';
type DirectionInput = 'to-savings' | 'from-savings';

const BUCKET_ORDER: Record<'DREAM' | 'BIG' | 'EMERGENCY', number> = {
  BIG: 0,
  EMERGENCY: 1,
  DREAM: 2,
};

interface GoalWithBalance {
  goal: GoalWithWishlist;
  balancePaise: bigint;
}

async function loadGoalsWithBalances(db: Db, userId: string): Promise<GoalWithBalance[]> {
  const [goals, groups] = await Promise.all([
    listGoalsByUser(db, userId),
    db.savingsContribution.groupBy({
      by: ['goalId', 'kind'],
      where: { userId },
      _sum: { amountPaise: true },
    }),
  ]);
  const balances = new Map<string, bigint>();
  for (const group of groups) {
    const sum = group._sum.amountPaise ?? 0n;
    const current = balances.get(group.goalId) ?? 0n;
    balances.set(group.goalId, group.kind === 'CONTRIBUTION' ? current + sum : current - sum);
  }
  const list = goals.map((goal) => ({
    goal,
    balancePaise: balances.get(goal.id) ?? 0n,
  }));
  list.sort((a, b) => {
    const byBucket = BUCKET_ORDER[a.goal.bucket] - BUCKET_ORDER[b.goal.bucket];
    if (byBucket !== 0) return byBucket;
    const byCreated = a.goal.createdAt.getTime() - b.goal.createdAt.getTime();
    if (byCreated !== 0) return byCreated;
    return a.goal.id.localeCompare(b.goal.id);
  });
  return list;
}

function isActiveGoal(goal: GoalWithWishlist): boolean {
  return goal.status !== 'ARCHIVED' && goal.account.status === 'ACTIVE';
}

export async function getSavingsOverview(ctx: ServiceContext, userId: string) {
  const [bucketBalances, goalsWithBalances, recent] = await Promise.all([
    getBucketBalances(ctx.prisma, userId),
    loadGoalsWithBalances(ctx.prisma, userId),
    listTransfers(ctx.prisma, userId, { limit: 10, offset: 0 }),
  ]);

  const active = goalsWithBalances.filter((entry) => isActiveGoal(entry.goal));
  const big = active.find((entry) => entry.goal.bucket === 'BIG');
  const emergency = active.find((entry) => entry.goal.bucket === 'EMERGENCY');
  const dreams = active.filter((entry) => entry.goal.bucket === 'DREAM');

  return {
    buckets: toBucketBalancesDto(bucketBalances),
    goals: {
      big: big ? toGoalDto(big.goal, big.balancePaise) : null,
      emergency: emergency ? toGoalDto(emergency.goal, emergency.balancePaise) : null,
      dreams: dreams.map((entry) => toGoalDto(entry.goal, entry.balancePaise)),
    },
    recentTransfers: recent.items.map(toTransferDto),
  };
}

export async function listSavingsGoals(
  ctx: ServiceContext,
  userId: string,
  filter: { bucket?: BucketInput } = {},
) {
  const entries = (await loadGoalsWithBalances(ctx.prisma, userId)).filter((entry) =>
    isActiveGoal(entry.goal),
  );
  const filtered = filter.bucket
    ? entries.filter((entry) => entry.goal.bucket === filter.bucket!.toUpperCase())
    : entries;
  return {
    items: filtered.map((entry) => toGoalDto(entry.goal, entry.balancePaise)),
    buckets: toBucketBalancesDto(await getBucketBalances(ctx.prisma, userId)),
  };
}

export interface CreateSavingsGoalInput {
  bucket: 'big' | 'emergency';
  targetPaise: bigint | null;
}

/**
 * Create the single Big Savings or Emergency Fund goal for the local owner.
 * Goals are never created implicitly; the first-use setup flow or this
 * idempotent endpoint opts into them.
 */
export async function createSavingsGoal(
  ctx: ServiceContext,
  userId: string,
  input: CreateSavingsGoalInput,
  idempotencyKey: string,
  requestId: string,
) {
  return runIdempotent(ctx, {
    userId,
    scope: 'savings.goals.create',
    key: idempotencyKey,
    request: {
      bucket: input.bucket,
      targetPaise: input.targetPaise === null ? null : input.targetPaise.toString(),
    },
    execute: async (tx) => {
      const upper = input.bucket === 'big' ? 'BIG' : 'EMERGENCY';
      const existing = await findGoalByBucket(tx, userId, upper);
      if (existing) {
        throw conflict(
          ErrorCodes.SAVINGS_GOAL_ALREADY_EXISTS,
          `${BUCKET_LABELS[upper]} already exists.`,
        );
      }
      const account = await createAccount(tx, {
        userId,
        name: BUCKET_LABELS[upper],
        type: input.bucket === 'big' ? 'SAVINGS_BIG' : 'SAVINGS_EMERGENCY',
      });
      const goal = await tx.savingsGoal.create({
        data: {
          userId,
          accountId: account.id,
          bucket: upper,
          title: BUCKET_LABELS[upper],
          targetAmountPaise: input.bucket === 'big' ? input.targetPaise : null,
          status: 'ACTIVE',
        },
        include: { account: true, wishlistItem: true },
      });
      await createAuditEvent(tx, {
        userId,
        action: 'SAVINGS_GOAL_CREATED',
        entityType: 'SAVINGS_GOAL',
        entityId: goal.id,
        metadata: {
          bucket: upper,
          targetPaise: goal.targetAmountPaise === null ? null : goal.targetAmountPaise.toString(),
        },
        requestId,
      });
      return {
        statusCode: 201,
        data: toGoalDto(goal, 0n),
        resourceId: goal.id,
      };
    },
  });
}

export async function updateSavingsGoal(
  ctx: ServiceContext,
  userId: string,
  goalId: string,
  input: { targetPaise: bigint },
  requestId: string,
) {
  return ctx.prisma.$transaction(async (tx) => {
    const locked = await lockGoal(tx, userId, goalId);
    if (!locked) throw notFound(ErrorCodes.SAVINGS_GOAL_NOT_FOUND, 'Savings goal not found.');
    const goal = await findGoalById(tx, userId, goalId);
    if (!goal) throw notFound(ErrorCodes.SAVINGS_GOAL_NOT_FOUND, 'Savings goal not found.');
    if (goal.bucket !== 'BIG') {
      throw conflict(
        ErrorCodes.SAVINGS_TARGET_NOT_EDITABLE,
        goal.bucket === 'DREAM'
          ? 'Dream targets are edited through the wishlist price.'
          : 'Emergency Fund has no target and no deadline.',
      );
    }
    if (goal.status === 'ARCHIVED' || goal.account.status !== 'ACTIVE') {
      throw conflict(ErrorCodes.SAVINGS_GOAL_NOT_ACTIVE, 'Savings goal is not active.');
    }

    const balancePaise = await getAccountSavingsBalance(tx, userId, goal.accountId);
    if (input.targetPaise <= balancePaise) {
      throw conflict(
        ErrorCodes.SAVINGS_TARGET_BELOW_BALANCE,
        `Set a target above the ${formatPaise(balancePaise)} already saved.`,
      );
    }

    const updated = await updateGoalRow(tx, userId, goalId, {
      targetAmountPaise: input.targetPaise,
      status: 'ACTIVE',
    });

    await createAuditEvent(tx, {
      userId,
      action: 'SAVINGS_TARGET_UPDATED',
      entityType: 'SAVINGS_GOAL',
      entityId: goalId,
      metadata: {
        previousTargetPaise: goal.targetAmountPaise === null ? null : goal.targetAmountPaise.toString(),
        newTargetPaise: input.targetPaise.toString(),
      },
      requestId,
    });

    return toGoalDto(updated, balancePaise);
  });
}

export async function getSavingsTransfer(ctx: ServiceContext, userId: string, transferId: string) {
  const transfer = await findTransferById(ctx.prisma, userId, transferId);
  if (!transfer) {
    throw notFound(ErrorCodes.SAVINGS_TRANSFER_NOT_FOUND, 'Savings transfer not found.');
  }
  return toTransferDto(transfer);
}

export interface ListTransfersQuery {
  bucket?: BucketInput;
  direction?: DirectionInput;
  goalId?: string;
  periodId?: string;
  page?: number;
  pageSize?: number;
}

export async function listSavingsTransfers(
  ctx: ServiceContext,
  userId: string,
  query: ListTransfersQuery,
) {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;
  const { items, total } = await listTransfers(ctx.prisma, userId, {
    bucket: query.bucket ? (query.bucket.toUpperCase() as 'DREAM' | 'BIG' | 'EMERGENCY') : undefined,
    direction: query.direction ? (query.direction === 'to-savings' ? 'TO_SAVINGS' : 'FROM_SAVINGS') : undefined,
    goalId: query.goalId,
    periodId: query.periodId,
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  return {
    items: items.map(toTransferDto),
    pagination: {
      page,
      pageSize,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
}

// ── Create transfer ────────────────────────────────────────────────────────

export interface CreateTransferInput {
  direction: DirectionInput;
  bucket: BucketInput;
  goalId?: string;
  amountPaise: bigint;
  date?: string;
  note?: string;
}

async function resolveGoalForTransfer(
  tx: Prisma.TransactionClient,
  userId: string,
  bucket: BucketInput,
  goalId?: string,
): Promise<GoalWithWishlist> {
  if (bucket === 'dream') {
    if (!goalId) {
      throw validationError('goalId is required when bucket is "dream".');
    }
    const goal = await findGoalById(tx, userId, goalId);
    if (!goal || goal.bucket !== 'DREAM' || !goal.wishlistItem) {
      throw notFound(ErrorCodes.SAVINGS_GOAL_NOT_FOUND, 'Dream savings goal not found.');
    }
    return goal;
  }
  if (goalId !== undefined) {
    throw validationError('goalId is only accepted for bucket "dream".');
  }
  const upper = bucket.toUpperCase() as 'BIG' | 'EMERGENCY';
  const goal = await findGoalByBucket(tx, userId, upper);
  if (!goal) {
    throw notFound(
      ErrorCodes.SAVINGS_GOAL_NOT_FOUND,
      `${BUCKET_LABELS[upper]} goal not found.`,
    );
  }
  return goal;
}

async function syncGoalAndWishlistState(
  tx: Prisma.TransactionClient,
  userId: string,
  goal: GoalWithWishlist,
  newBalancePaise: bigint,
): Promise<GoalWithWishlist> {
  if (goal.bucket === 'DREAM' && goal.wishlistItem) {
    const funded = newBalancePaise >= goal.wishlistItem.pricePaise;
    const purchaseStatus = funded ? 'READY' : 'SAVING';
    const goalStatus = funded ? 'ACHIEVED' : 'ACTIVE';
    await updateWishlistItem(tx, userId, goal.wishlistItem.id, { purchaseStatus });
    if (goal.status !== goalStatus) {
      await updateGoalRow(tx, userId, goal.id, { status: goalStatus });
    }
    const refreshed = await findGoalById(tx, userId, goal.id);
    return refreshed ?? goal;
  }
  if (goal.bucket === 'BIG' && goal.targetAmountPaise !== null) {
    const goalStatus = newBalancePaise >= goal.targetAmountPaise ? 'ACHIEVED' : 'ACTIVE';
    if (goal.status !== goalStatus) {
      return updateGoalRow(tx, userId, goal.id, { status: goalStatus });
    }
  }
  return goal;
}

export async function createSavingsTransfer(
  ctx: ServiceContext,
  userId: string,
  input: CreateTransferInput,
  idempotencyKey: string,
  requestId: string,
) {
  return runIdempotent(ctx, {
    userId,
    scope: 'savings.transfers.create',
    key: idempotencyKey,
    request: {
      direction: input.direction,
      bucket: input.bucket,
      goalId: input.goalId,
      amountPaise: input.amountPaise.toString(),
      date: input.date,
      note: input.note,
    },
    execute: async (tx) => {
      const { today } = await getUserToday(ctx, tx, userId);
      const date = input.date ?? today;
      const { period } = await resolveCurrentOpenPeriodForMovement(ctx, tx, userId, date);
      // Serialise against period close and other balance-sensitive movements.
      // Lock order: period → accounts (same as transaction posting).
      const locked = await lockPeriod(tx, userId, period.id);
      if (!locked) {
        throw conflict(ErrorCodes.CURRENT_PERIOD_NOT_FOUND, 'Current financial period not found.');
      }
      const freshPeriod = await findPeriodById(tx, userId, period.id);
      if (!freshPeriod || freshPeriod.status === 'CLOSED') {
        throw conflict(
          ErrorCodes.PERIOD_CLOSED,
          `The current financial period (${period.periodKey}) is closed and cannot accept savings movements.`,
        );
      }

      const goalBeforeLock = await resolveGoalForTransfer(tx, userId, input.bucket, input.goalId);
      if (goalBeforeLock.status === 'ARCHIVED') {
        throw conflict(ErrorCodes.SAVINGS_GOAL_NOT_ACTIVE, 'Savings goal is not active.');
      }
      if (goalBeforeLock.account.status !== 'ACTIVE') {
        throw conflict(ErrorCodes.SAVINGS_ACCOUNT_ARCHIVED, 'Savings account is archived.');
      }

      const bankAccount = await findAccountByType(tx, userId, 'BANK');
      if (!bankAccount || bankAccount.status !== 'ACTIVE') {
        throw notFound(ErrorCodes.ACCOUNT_NOT_FOUND, 'Primary bank account not found.');
      }
      if (bankAccount.id === goalBeforeLock.accountId) {
        throw validationError('Transfer source and destination cannot be the same account.');
      }

      const lockedAccounts = await lockAccounts(tx, userId, [
        bankAccount.id,
        goalBeforeLock.accountId,
      ]);
      if (lockedAccounts.length !== 2) {
        throw new Error('Accounts missing for savings transfer');
      }

      // Re-read state after acquiring locks so concurrent archive/contributions
      // cannot leave us acting on a stale snapshot.
      const goal = await findGoalById(tx, userId, goalBeforeLock.id);
      const freshBank = await findAccountById(tx, userId, bankAccount.id);
      if (!goal || !freshBank) throw new Error('Accounts missing after lock');
      if (goal.status === 'ARCHIVED' || goal.account.status !== 'ACTIVE') {
        throw conflict(ErrorCodes.SAVINGS_ACCOUNT_ARCHIVED, 'Savings account is archived.');
      }
      if (freshBank.status !== 'ACTIVE') {
        throw notFound(ErrorCodes.ACCOUNT_NOT_FOUND, 'Primary bank account not found.');
      }

      const bucketLabel = BUCKET_LABELS[goal.bucket];
      const savingsBalance = await getAccountSavingsBalance(tx, userId, goal.accountId);
      const bankStateBefore = await getPeriodBankState(tx, freshPeriod);
      const amountPaise = input.amountPaise;

      let contributionKind: 'CONTRIBUTION' | 'WITHDRAWAL';
      let dbDirection: 'TO_SAVINGS' | 'FROM_SAVINGS';
      let note: string;
      let description: string;
      let counterparty: string;

      if (input.direction === 'to-savings') {
        if (bankStateBefore.balancePaise < amountPaise) {
          throw conflict(
            ErrorCodes.INSUFFICIENT_BANK_BALANCE,
            `Not enough bank balance in ${freshPeriod.periodKey}. Available: ${formatPaise(bankStateBefore.balancePaise)}.`,
          );
        }
        if (goal.bucket === 'DREAM' && goal.wishlistItem) {
          const remaining = goal.wishlistItem.pricePaise - savingsBalance;
          if (goal.wishlistItem.purchaseStatus === 'PURCHASED' || remaining <= 0n) {
            throw conflict(
              ErrorCodes.SAVINGS_GOAL_FULLY_FUNDED,
              `${goal.wishlistItem.name} is already fully funded.`,
            );
          }
          if (amountPaise > remaining) {
            throw conflict(
              ErrorCodes.EXCEEDS_GOAL_REMAINING,
              `That is more than the ${formatPaise(remaining)} remaining for ${goal.wishlistItem.name}.`,
            );
          }
          description = goal.wishlistItem.name;
        } else if (goal.bucket === 'BIG') {
          if (goal.targetAmountPaise === null) {
            throw conflict(
              ErrorCodes.SAVINGS_TARGET_NOT_SET,
              'Set a Big Savings target before contributing.',
            );
          }
          const remaining = goal.targetAmountPaise - savingsBalance;
          if (remaining <= 0n) {
            throw conflict(ErrorCodes.SAVINGS_GOAL_FULLY_FUNDED, 'Big Savings is already fully funded.');
          }
          if (amountPaise > remaining) {
            throw conflict(
              ErrorCodes.EXCEEDS_GOAL_REMAINING,
              `That is more than the ${formatPaise(remaining)} left to fully fund Big Savings.`,
            );
          }
          description = 'Big Savings top-up';
        } else {
          description = 'Emergency Fund top-up';
        }
        contributionKind = 'CONTRIBUTION';
        dbDirection = 'TO_SAVINGS';
        counterparty = bucketLabel;
        note = input.note?.trim() || `${bucketLabel} contribution`;
      } else {
        const withdrawalNote = input.note?.trim() ?? '';
        if (withdrawalNote.length < 3) {
          throw validationError('Add a short reason for this withdrawal.');
        }
        if (amountPaise > savingsBalance) {
          throw conflict(
            ErrorCodes.INSUFFICIENT_SAVINGS_BALANCE,
            `You can withdraw up to ${formatPaise(savingsBalance)} from ${bucketLabel}.`,
          );
        }
        contributionKind = 'WITHDRAWAL';
        dbDirection = 'FROM_SAVINGS';
        note = withdrawalNote;
        description = `Withdrawal from ${bucketLabel}`;
        counterparty = freshBank.name;
      }

      const internalTransferCategory = await findCategoryBySlug(tx, userId, 'internal-transfer');
      if (!internalTransferCategory || internalTransferCategory.kind !== 'TRANSFER') {
        throw new Error('Internal transfer category missing');
      }

      const transactionDate = toDateOnly(date);
      const createdTransaction = await createTransactionRow(tx, {
        userId,
        accountId: freshBank.id,
        periodId: freshPeriod.id,
        categoryId: internalTransferCategory.id,
        type: 'TRANSFER',
        status: 'POSTED',
        amountPaise,
        description,
        counterparty,
        transactionDate,
        transferDirection: dbDirection,
        idempotencyKey,
      });

      const contribution = await createContribution(tx, {
        userId,
        accountId: goal.accountId,
        goalId: goal.id,
        periodId: freshPeriod.id,
        transactionId: createdTransaction.id,
        kind: contributionKind,
        amountPaise,
        contributionDate: transactionDate,
        note,
      });

      const fromAccountId = dbDirection === 'TO_SAVINGS' ? freshBank.id : goal.accountId;
      const toAccountId = dbDirection === 'TO_SAVINGS' ? goal.accountId : freshBank.id;

      const transfer = await createTransfer(tx, {
        userId,
        transactionId: createdTransaction.id,
        contributionId: contribution.id,
        periodId: freshPeriod.id,
        goalId: goal.id,
        fromAccountId,
        toAccountId,
        amountPaise,
        transferDate: transactionDate,
      });

      const newBalance =
        dbDirection === 'TO_SAVINGS' ? savingsBalance + amountPaise : savingsBalance - amountPaise;
      // Account balance is guaranteed non-negative here by the checks above.
      if (newBalance < 0n) throw new Error('Savings balance would become negative');

      const updatedGoal = await syncGoalAndWishlistState(tx, userId, goal, newBalance);

      await createAuditEvent(tx, {
        userId,
        action: 'SAVINGS_TRANSFER_CREATED',
        entityType: 'INTERNAL_TRANSFER',
        entityId: transfer.id,
        metadata: {
          transactionId: createdTransaction.id,
          contributionId: contribution.id,
          goalId: goal.id,
          bucket: goal.bucket,
          direction: dbDirection,
          amountPaise: amountPaise.toString(),
        },
        requestId,
      });

      const transferWithRelations = await findTransferById(tx, userId, transfer.id);
      // Re-fetch the transaction now that its InternalTransfer row exists so the
      // DTO's `transfer` reference is populated in the create response too.
      const transactionWithTransfer = await findTransactionById(tx, userId, createdTransaction.id);
      const bankStateAfter = await getPeriodBankState(tx, freshPeriod);
      if (!transferWithRelations || !transactionWithTransfer) {
        throw new Error('Transfer missing after creation');
      }

      const data = {
        transfer: toTransferDto(transferWithRelations),
        transaction: toTransactionDto(transactionWithTransfer),
        contribution: toContributionDto(contribution),
        bankBalance: toBankBalanceDto(freshPeriod, bankStateAfter),
        savings: {
          accountId: goal.accountId,
          goalId: goal.id,
          bucket: goal.bucket.toLowerCase() as BucketInput,
          balance: formatPaise(newBalance),
          goal: toGoalDto(updatedGoal, newBalance),
          wishlistItem:
            goal.bucket === 'DREAM' && updatedGoal.wishlistItem
              ? toWishlistDto({ ...updatedGoal.wishlistItem, goal: updatedGoal }, newBalance)
              : null,
        },
        warnings: negativeBankBalanceWarnings(bankStateAfter.balancePaise),
      };

      return { statusCode: 201, data, resourceId: transfer.id };
    },
  });
}
