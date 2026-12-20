/**
 * Wishlist / Dream Board service.
 *
 * Each dream owns one DREAM savings goal and one SAVINGS_DREAM account. The
 * wishlist item id equals its savings goal id, so dream contribution goalIds
 * match the frontend's wishlist item ids. Removing a funded dream atomically
 * returns its saved balance to the bank through the savings engine, then
 * archives the item, goal and account (history is never deleted).
 */
import { randomUUID } from 'node:crypto';
import { Prisma, type WishlistArtwork } from '../generated/prisma/client.js';
import { ErrorCodes, conflict, notFound } from '../errors/AppError.js';
import { lockAccounts, createAccount, findAccountByType } from '../repositories/accountRepository.js';
import { createAuditEvent } from '../repositories/auditRepository.js';
import { findCategoryBySlug } from '../repositories/categoryRepository.js';
import { findPeriodById, lockPeriod } from '../repositories/periodRepository.js';
import {
  createContribution,
  createTransfer,
  findGoalById,
  findTransferById,
  getGoalSavingsBalance,
  updateGoal,
} from '../repositories/savingsRepository.js';
import {
  createTransaction as createTransactionRow,
  findTransactionById,
} from '../repositories/transactionRepository.js';
import type { Db } from '../repositories/types.js';
import {
  archiveDream,
  createWishlistItem as createWishlistRow,
  findActiveWishlistById,
  findActiveWishlistByName,
  listActiveWishlist,
  lockActiveWishlistItem,
  updateWishlistItem as updateWishlistRow,
  type WishlistWithGoal,
} from '../repositories/wishlistRepository.js';
import { toDateOnly } from '../utils/dates.js';
import { formatPaise } from '../utils/money.js';
import type { ServiceContext } from './context.js';
import {
  toBankBalanceDto,
  toContributionDto,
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

function isUniqueViolation(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return true;
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

async function loadWishlistWithBalances(db: Db, userId: string) {
  const [items, groups] = await Promise.all([
    listActiveWishlist(db, userId),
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
  return items.map((item) => ({ item, savedPaise: balances.get(item.goalId) ?? 0n }));
}

export async function listWishlist(ctx: ServiceContext, userId: string) {
  const entries = await loadWishlistWithBalances(ctx.prisma, userId);
  return {
    items: entries.map((entry) => toWishlistDto(entry.item, entry.savedPaise)),
  };
}

export async function getWishlistItem(ctx: ServiceContext, userId: string, id: string) {
  const item = await findActiveWishlistById(ctx.prisma, userId, id);
  if (!item) throw notFound(ErrorCodes.WISHLIST_ITEM_NOT_FOUND, 'Wishlist item not found.');
  const saved = await getGoalSavingsBalance(ctx.prisma, userId, item.goalId);
  return toWishlistDto(item, saved);
}

export interface CreateWishlistInput {
  name: string;
  pricePaise: bigint;
  productUrl: string | null;
  artwork: WishlistArtwork;
}

export async function createWishlistItem(
  ctx: ServiceContext,
  userId: string,
  input: CreateWishlistInput,
  requestId: string,
) {
  try {
    return await ctx.prisma.$transaction(async (tx) => {
      const duplicate = await findActiveWishlistByName(tx, userId, input.name);
      if (duplicate) {
        throw conflict(
          ErrorCodes.WISHLIST_NAME_CONFLICT,
          'You already have a dream with that name.',
        );
      }

      const goalId = randomUUID();
      const account = await createAccount(tx, {
        userId,
        name: `Dream: ${input.name}`.slice(0, 120),
        type: 'SAVINGS_DREAM',
      });

      await tx.savingsGoal.create({
        data: {
          id: goalId,
          userId,
          accountId: account.id,
          bucket: 'DREAM',
          title: input.name.slice(0, 80),
          targetAmountPaise: input.pricePaise,
          status: 'ACTIVE',
        },
      });

      const created = await createWishlistRow(tx, {
        id: goalId,
        userId,
        goalId,
        name: input.name,
        pricePaise: input.pricePaise,
        productUrl: input.productUrl,
        artwork: input.artwork,
      });

      await createAuditEvent(tx, {
        userId,
        action: 'WISHLIST_ITEM_CREATED',
        entityType: 'WISHLIST_ITEM',
        entityId: created.id,
        metadata: { goalId, pricePaise: input.pricePaise.toString() },
        requestId,
      });

      return toWishlistDto(created, 0n);
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw conflict(ErrorCodes.WISHLIST_NAME_CONFLICT, 'You already have a dream with that name.');
    }
    throw error;
  }
}

export interface UpdateWishlistInput {
  name?: string;
  pricePaise?: bigint;
  productUrl?: string | null;
  artwork?: WishlistArtwork;
}

export async function updateWishlistItem(
  ctx: ServiceContext,
  userId: string,
  id: string,
  patch: UpdateWishlistInput,
  requestId: string,
) {
  try {
    return await ctx.prisma.$transaction(async (tx) => {
      // Serialise against concurrent dream removal (which locks the same row
      // before refunding and archiving).
      const locked = await lockActiveWishlistItem(tx, userId, id);
      if (!locked) throw notFound(ErrorCodes.WISHLIST_ITEM_NOT_FOUND, 'Wishlist item not found.');
      const item = await findActiveWishlistById(tx, userId, id);
      if (!item) throw notFound(ErrorCodes.WISHLIST_ITEM_NOT_FOUND, 'Wishlist item not found.');

      if (patch.name !== undefined && patch.name.toLowerCase() !== item.name.toLowerCase()) {
        const duplicate = await findActiveWishlistByName(tx, userId, patch.name, id);
        if (duplicate) {
          throw conflict(
            ErrorCodes.WISHLIST_NAME_CONFLICT,
            'You already have a dream with that name.',
          );
        }
      }

      const savedPaise = await getGoalSavingsBalance(tx, userId, item.goalId);
      const newPrice = patch.pricePaise ?? item.pricePaise;
      const newName = patch.name ?? item.name;
      const purchaseStatus =
        item.purchaseStatus === 'PURCHASED'
          ? 'PURCHASED'
          : savedPaise >= newPrice
            ? 'READY'
            : 'SAVING';

      const changedFields: string[] = [];
      if (newName !== item.name) changedFields.push('name');
      if (newPrice !== item.pricePaise) changedFields.push('price');
      if (patch.productUrl !== undefined && patch.productUrl !== item.productUrl) {
        changedFields.push('productUrl');
      }
      if (patch.artwork !== undefined && patch.artwork !== item.artwork) {
        changedFields.push('artwork');
      }

      await updateWishlistRow(tx, userId, id, {
        ...(patch.name !== undefined ? { name: newName } : {}),
        ...(patch.pricePaise !== undefined ? { pricePaise: newPrice } : {}),
        ...(patch.productUrl !== undefined ? { productUrl: patch.productUrl } : {}),
        ...(patch.artwork !== undefined ? { artwork: patch.artwork } : {}),
        purchaseStatus,
      });

      if (purchaseStatus === 'PURCHASED') {
        // Already purchased: do not touch the goal target/status here.
      } else {
        const goalStatus = purchaseStatus === 'READY' ? 'ACHIEVED' : 'ACTIVE';
        await updateGoal(tx, userId, item.goalId, {
          title: newName.slice(0, 80),
          targetAmountPaise: newPrice,
          status: goalStatus,
        });
      }

      await createAuditEvent(tx, {
        userId,
        action: 'WISHLIST_ITEM_UPDATED',
        entityType: 'WISHLIST_ITEM',
        entityId: id,
        metadata: { changedFields, pricePaise: newPrice.toString() },
        requestId,
      });

      // Re-read after the goal update so goalStatus reflects the new state.
      const refreshed = await findActiveWishlistById(tx, userId, id);
      if (!refreshed) throw new Error('Wishlist item missing after update');
      return toWishlistDto(refreshed, savedPaise);
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw conflict(ErrorCodes.WISHLIST_NAME_CONFLICT, 'You already have a dream with that name.');
    }
    throw error;
  }
}

export interface DeleteWishlistInput {
  date?: string;
}

export async function deleteWishlistItem(
  ctx: ServiceContext,
  userId: string,
  id: string,
  input: DeleteWishlistInput,
  idempotencyKey: string,
  requestId: string,
) {
  return runIdempotent(ctx, {
    userId,
    scope: `wishlist.delete:${id}`,
    key: idempotencyKey,
    request: { date: input.date ?? null },
    execute: async (tx) => {
      const locked = await lockActiveWishlistItem(tx, userId, id);
      if (!locked) throw notFound(ErrorCodes.WISHLIST_ITEM_NOT_FOUND, 'Wishlist item not found.');
      const item: WishlistWithGoal | null = await findActiveWishlistById(tx, userId, id);
      if (!item) throw notFound(ErrorCodes.WISHLIST_ITEM_NOT_FOUND, 'Wishlist item not found.');

      const savedPaise = await getGoalSavingsBalance(tx, userId, item.goalId);
      const now = ctx.clock.now();

      if (savedPaise === 0n) {
        await archiveDream(
          tx,
          userId,
          { wishlistId: item.id, goalId: item.goalId, accountId: item.goal.accountId },
          now,
        );
        await createAuditEvent(tx, {
          userId,
          action: 'WISHLIST_ITEM_REMOVED',
          entityType: 'WISHLIST_ITEM',
          entityId: item.id,
          metadata: { refundedPaise: '0', transferId: null },
          requestId,
        });
        const zeroRefundData: Record<string, unknown> = {
          removed: true,
          id: item.id,
          refunded: formatPaise(0n),
          refund: null,
          bankBalance: null,
          warnings: [],
          archivedAt: now.toISOString(),
        };
        return {
          statusCode: 200,
          data: zeroRefundData,
          resourceId: item.id,
        };
      }

      // Funded dream: return the saved balance to the bank in the current period first.
      const { today } = await getUserToday(ctx, tx, userId);
      const date = input.date ?? today;
      const { period } = await resolveCurrentOpenPeriodForMovement(ctx, tx, userId, date);
      const periodLocked = await lockPeriod(tx, userId, period.id);
      if (!periodLocked) {
        throw conflict(ErrorCodes.CURRENT_PERIOD_NOT_FOUND, 'Current financial period not found.');
      }
      const freshPeriod = await findPeriodById(tx, userId, period.id);
      if (!freshPeriod || freshPeriod.status === 'CLOSED') {
        throw conflict(
          ErrorCodes.PERIOD_CLOSED,
          `The current financial period (${period.periodKey}) is closed and cannot return dream savings.`,
        );
      }

      const bankAccount = await findAccountByType(tx, userId, 'BANK');
      if (!bankAccount || bankAccount.status !== 'ACTIVE') {
        throw notFound(ErrorCodes.ACCOUNT_NOT_FOUND, 'Primary bank account not found.');
      }
      if (bankAccount.id === item.goal.accountId) {
        throw new Error('Bank account and dream account must differ');
      }
      const lockedAccounts = await lockAccounts(tx, userId, [bankAccount.id, item.goal.accountId]);
      if (lockedAccounts.length !== 2) throw new Error('Accounts missing for dream removal');

      const goal = await findGoalById(tx, userId, item.goalId);
      if (!goal || goal.account.status !== 'ACTIVE' || goal.status === 'ARCHIVED') {
        throw conflict(ErrorCodes.SAVINGS_ACCOUNT_ARCHIVED, 'Dream savings account is already archived.');
      }

      const internalTransferCategory = await findCategoryBySlug(tx, userId, 'internal-transfer');
      if (!internalTransferCategory || internalTransferCategory.kind !== 'TRANSFER') {
        throw new Error('Internal transfer category missing');
      }

      const transactionDate = toDateOnly(date);
      const createdTransaction = await createTransactionRow(tx, {
        userId,
        accountId: bankAccount.id,
        periodId: freshPeriod.id,
        categoryId: internalTransferCategory.id,
        type: 'TRANSFER',
        status: 'POSTED',
        amountPaise: savedPaise,
        description: 'Withdrawal from Dream Savings',
        counterparty: bankAccount.name,
        transactionDate,
        transferDirection: 'FROM_SAVINGS',
        idempotencyKey,
      });

      const contribution = await createContribution(tx, {
        userId,
        accountId: item.goal.accountId,
        goalId: item.goalId,
        periodId: freshPeriod.id,
        transactionId: createdTransaction.id,
        kind: 'WITHDRAWAL',
        amountPaise: savedPaise,
        contributionDate: transactionDate,
        note: 'Dream removed — savings returned to bank',
      });

      const transfer = await createTransfer(tx, {
        userId,
        transactionId: createdTransaction.id,
        contributionId: contribution.id,
        periodId: freshPeriod.id,
        goalId: item.goalId,
        fromAccountId: item.goal.accountId,
        toAccountId: bankAccount.id,
        amountPaise: savedPaise,
        transferDate: transactionDate,
      });

      await archiveDream(
        tx,
        userId,
        { wishlistId: item.id, goalId: item.goalId, accountId: item.goal.accountId },
        now,
      );

      await createAuditEvent(tx, {
        userId,
        action: 'WISHLIST_ITEM_REMOVED',
        entityType: 'WISHLIST_ITEM',
        entityId: item.id,
        metadata: {
          refundedPaise: savedPaise.toString(),
          transactionId: createdTransaction.id,
          contributionId: contribution.id,
          transferId: transfer.id,
        },
        requestId,
      });

      const transferRow = await findTransferById(tx, userId, transfer.id);
      const transactionWithTransfer = await findTransactionById(
        tx,
        userId,
        createdTransaction.id,
      );
      const bankStateAfter = await getPeriodBankState(tx, freshPeriod);
      if (!transferRow || !transactionWithTransfer) {
        throw new Error('Refund transfer missing after creation');
      }

      const refundData: Record<string, unknown> = {
        removed: true,
        id: item.id,
        refunded: formatPaise(savedPaise),
        refund: {
          transfer: toTransferDto(transferRow),
          transaction: toTransactionDto(transactionWithTransfer),
          contribution: toContributionDto(contribution),
        },
        bankBalance: toBankBalanceDto(freshPeriod, bankStateAfter),
        warnings: negativeBankBalanceWarnings(bankStateAfter.balancePaise),
        archivedAt: now.toISOString(),
      };
      return {
        statusCode: 200,
        data: refundData,
        resourceId: item.id,
      };
    },
  });
}
