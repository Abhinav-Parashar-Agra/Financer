/**
 * Transaction engine: credit/debit creation, listing, metadata edits,
 * audited reversal and audited correction.
 *
 * Write path guarantees:
 * - Idempotency-Key claim + mutation + budget/bank recomputation + audit event
 *   commit or roll back together in one database transaction.
 * - Period row locks serialise postings against period close.
 * - Budget row locks serialise concurrent debits against the same budget so
 *   the returned budget state never reflects a stale snapshot.
 * - Transfers are reversed atomically across transaction, contribution,
 *   internal transfer, savings account lock and wishlist/goal state.
 */
import { Prisma } from '../generated/prisma/client.js';
import type { TransactionCategory } from '../generated/prisma/client.js';
import { BUCKET_LABELS } from '../domain/categories.js';
import { AppError, ErrorCodes, conflict, notFound, validationError } from '../errors/AppError.js';
import { findAccountByType, lockAccounts } from '../repositories/accountRepository.js';
import { createAuditEvent } from '../repositories/auditRepository.js';
import { lockBudgetByPeriodCategory } from '../repositories/budgetRepository.js';
import { findCategoryBySlug } from '../repositories/categoryRepository.js';
import {
  findPeriodById,
  findPeriodByKey,
  lockPeriod,
  lockPeriods,
} from '../repositories/periodRepository.js';
import {
  createContribution,
  createTransfer,
  findGoalById,
  getAccountSavingsBalance,
  updateGoal,
} from '../repositories/savingsRepository.js';
import {
  aggregateTransactions,
  createTransaction as createTransactionRow,
  findTransactionById,
  listTransactionsPage,
  lockTransaction,
  updateTransaction as updateTransactionRow,
  type TransactionFilters,
  type TransactionSort,
  type TransactionWithRelations,
} from '../repositories/transactionRepository.js';
import type { Db } from '../repositories/types.js';
import { findUserById } from '../repositories/userRepository.js';
import { updateWishlistItem } from '../repositories/wishlistRepository.js';
import {
  fromDateOnly,
  periodKeyForDate,
  toDateOnly,
  todayInTimeZone,
} from '../utils/dates.js';
import { formatPaise } from '../utils/money.js';
import type { ServiceContext } from './context.js';
import { toBankBalanceDto, toBudgetDto, toTransactionDto } from './dto.js';
import { runIdempotent } from './idempotency.js';
import {
  assertNotFutureDate,
  getBudgetProgressForCategory,
  getPeriodBankState,
  negativeBankBalanceWarnings,
  resolvePeriod,
} from './ledger.js';

const MAX_DESCRIPTION_LENGTH = 240;

function truncate(value: string, max: number): string {
  return value.length <= max ? value : value.slice(0, max);
}

async function getUserAndToday(ctx: ServiceContext, db: Db, userId: string) {
  const user = await findUserById(db, userId);
  if (!user) {
    throw new AppError(401, ErrorCodes.USER_NOT_FOUND, 'Authenticated user no longer exists.');
  }
  return { user, today: todayInTimeZone(ctx.clock.now(), user.timezone) };
}

async function resolveCategoryForType(
  db: Db,
  userId: string,
  slug: string,
  type: 'credit' | 'debit',
): Promise<TransactionCategory> {
  const category = await findCategoryBySlug(db, userId, slug);
  const expectedKind = type === 'credit' ? 'INCOME' : 'EXPENSE';
  if (!category || category.kind !== expectedKind) {
    throw new AppError(
      400,
      ErrorCodes.INVALID_CATEGORY,
      type === 'credit'
        ? 'Choose a valid income category for this credit.'
        : 'Choose a valid spending category for this debit.',
    );
  }
  return category;
}

async function lockAndRequireOpenPeriod(
  tx: Prisma.TransactionClient,
  userId: string,
  periodId: string,
  periodKey: string,
) {
  const locked = await lockPeriod(tx, userId, periodId);
  if (!locked) {
    throw notFound(ErrorCodes.FINANCIAL_PERIOD_NOT_FOUND, 'Financial period not found.');
  }
  const period = await findPeriodById(tx, userId, periodId);
  if (!period) {
    throw notFound(ErrorCodes.FINANCIAL_PERIOD_NOT_FOUND, 'Financial period not found.');
  }
  if (period.status === 'CLOSED') {
    throw conflict(
      ErrorCodes.PERIOD_CLOSED,
      `Financial period ${periodKey} is closed and cannot accept new transactions. Use the reversal or correction process instead.`,
    );
  }
  return period;
}

// ── Create credit / debit ──────────────────────────────────────────────────

export interface CreateTransactionInput {
  type: 'credit' | 'debit';
  amountPaise: bigint;
  category: string;
  description: string;
  counterparty: string;
  date: string;
}

export async function createTransaction(
  ctx: ServiceContext,
  userId: string,
  input: CreateTransactionInput,
  idempotencyKey: string,
  requestId: string,
) {
  return runIdempotent(ctx, {
    userId,
    scope: 'transactions.create',
    key: idempotencyKey,
    request: {
      type: input.type,
      amountPaise: input.amountPaise.toString(),
      category: input.category,
      description: input.description,
      counterparty: input.counterparty,
      date: input.date,
    },
    execute: async (tx) => {
      const { today } = await getUserAndToday(ctx, tx, userId);
      assertNotFutureDate(input.date, today, 'Transaction date');

      const periodKey = periodKeyForDate(input.date);
      const foundPeriod = await findPeriodByKey(tx, userId, periodKey);
      if (!foundPeriod) {
        throw conflict(
          ErrorCodes.FINANCIAL_PERIOD_NOT_FOUND,
          `No financial period exists for ${periodKey}. Open the period with its opening balance first.`,
        );
      }
      // Lock the period before re-checking OPEN so a concurrent close cannot race this posting.
      const period = await lockAndRequireOpenPeriod(tx, userId, foundPeriod.id, periodKey);

      const category = await resolveCategoryForType(tx, userId, input.category, input.type);

      const bankAccount = await findAccountByType(tx, userId, 'BANK');
      if (!bankAccount || bankAccount.status !== 'ACTIVE') {
        throw notFound(ErrorCodes.ACCOUNT_NOT_FOUND, 'Primary bank account not found.');
      }

      const dbType = input.type === 'credit' ? 'CREDIT' : 'DEBIT';

      if (input.type === 'debit') {
        // Serialise concurrent debits for the same budget so budget state is authoritative.
        await lockBudgetByPeriodCategory(tx, userId, period.id, category.id);
      }

      const created = await createTransactionRow(tx, {
        userId,
        accountId: bankAccount.id,
        periodId: period.id,
        categoryId: category.id,
        type: dbType,
        status: 'POSTED',
        amountPaise: input.amountPaise,
        description: input.description,
        counterparty: input.counterparty,
        transactionDate: toDateOnly(input.date),
        transferDirection: null,
        idempotencyKey,
      });

      let budget = null;
      if (input.type === 'debit') {
        const progress = await getBudgetProgressForCategory(tx, userId, period.id, category.id);
        if (progress) budget = toBudgetDto(progress.budget, progress.state);
      }

      const bankState = await getPeriodBankState(tx, period);

      await createAuditEvent(tx, {
        userId,
        action: 'TRANSACTION_CREATED',
        entityType: 'TRANSACTION',
        entityId: created.id,
        metadata: {
          transactionType: dbType,
          periodId: period.id,
          amountPaise: input.amountPaise.toString(),
        },
        requestId,
      });

      const data = {
        transaction: toTransactionDto(created),
        budget,
        bankBalance: toBankBalanceDto(period, bankState),
        warnings: negativeBankBalanceWarnings(bankState.balancePaise),
      };
      return { statusCode: 201, data, resourceId: created.id };
    },
  });
}

// ── Read / list ────────────────────────────────────────────────────────────

export async function getTransaction(ctx: ServiceContext, userId: string, id: string) {
  const transaction = await findTransactionById(ctx.prisma, userId, id);
  if (!transaction) throw notFound(ErrorCodes.TRANSACTION_NOT_FOUND, 'Transaction not found.');
  return toTransactionDto(transaction);
}

export interface ListTransactionsQuery {
  periodId?: string;
  periodKey?: string;
  type?: 'credit' | 'debit' | 'transfer';
  category?: string;
  status?: 'posted' | 'reversed' | 'reversal' | 'all';
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  sort?: 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';
  page?: number;
  pageSize?: number;
}

function parseSort(sort: ListTransactionsQuery['sort']): TransactionSort {
  switch (sort ?? 'date_desc') {
    case 'date_asc':
      return { field: 'date', direction: 'asc' };
    case 'amount_desc':
      return { field: 'amount', direction: 'desc' };
    case 'amount_asc':
      return { field: 'amount', direction: 'asc' };
    case 'date_desc':
    default:
      return { field: 'date', direction: 'desc' };
  }
}

export async function listTransactions(
  ctx: ServiceContext,
  userId: string,
  query: ListTransactionsQuery,
) {
  let periodId = query.periodId;
  if (query.periodId || query.periodKey) {
    const { period } = await resolvePeriod(ctx, ctx.prisma, userId, {
      periodId: query.periodId,
      periodKey: query.periodKey,
    });
    periodId = period.id;
  }

  let categoryId: string | undefined;
  if (query.category) {
    const category = await findCategoryBySlug(ctx.prisma, userId, query.category);
    if (!category) {
      throw new AppError(400, ErrorCodes.INVALID_CATEGORY, 'Unknown category filter.');
    }
    categoryId = category.id;
  }

  const status = query.status ?? 'posted';
  const filters: TransactionFilters = {
    periodId,
    categoryId,
    status,
    search: query.search,
    dateFrom: query.dateFrom,
    dateTo: query.dateTo,
    type: query.type ? (query.type.toUpperCase() as 'CREDIT' | 'DEBIT' | 'TRANSFER') : undefined,
  };

  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;
  const sort = parseSort(query.sort);

  const [{ items, total }, rawTotals] = await Promise.all([
    listTransactionsPage(ctx.prisma, userId, filters, { page, pageSize, sort }),
    aggregateTransactions(ctx.prisma, userId, filters),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const netTransfersPaise =
    rawTotals.transfersToSavingsPaise - rawTotals.transfersFromSavingsPaise;

  return {
    items: items.map(toTransactionDto),
    totals: {
      credits: formatPaise(rawTotals.creditsPaise),
      debits: formatPaise(rawTotals.debitsPaise),
      transfersToSavings: formatPaise(rawTotals.transfersToSavingsPaise),
      transfersFromSavings: formatPaise(rawTotals.transfersFromSavingsPaise),
      netTransfers: formatPaise(netTransfersPaise),
    },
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

// ── Update allowed details ─────────────────────────────────────────────────

export interface UpdateTransactionInput {
  description?: string;
  counterparty?: string;
  category?: string;
}

export async function updateTransaction(
  ctx: ServiceContext,
  userId: string,
  id: string,
  patch: UpdateTransactionInput,
  requestId: string,
) {
  return ctx.prisma.$transaction(async (tx) => {
    const locked = await lockTransaction(tx, userId, id);
    if (!locked) throw notFound(ErrorCodes.TRANSACTION_NOT_FOUND, 'Transaction not found.');
    const original = await findTransactionById(tx, userId, id);
    if (!original) throw notFound(ErrorCodes.TRANSACTION_NOT_FOUND, 'Transaction not found.');

    if (original.status !== 'POSTED') {
      throw conflict(
        ErrorCodes.TRANSACTION_NOT_EDITABLE,
        'Only posted transactions can be edited. Use reversal or correction instead.',
      );
    }
    if (original.type === 'TRANSFER') {
      throw conflict(
        ErrorCodes.TRANSACTION_NOT_EDITABLE,
        'Transfer transactions cannot be edited. Reverse the transfer and record a new one.',
      );
    }

    await lockPeriod(tx, userId, original.periodId);
    const period = await findPeriodById(tx, userId, original.periodId);
    if (!period) throw new Error('Financial period missing for transaction');
    if (period.status === 'CLOSED') {
      throw conflict(
        ErrorCodes.PERIOD_CLOSED,
        `Financial period ${period.periodKey} is closed. Use the audited reversal or correction process to change posted history.`,
      );
    }

    const originalType = original.type === 'CREDIT' ? 'credit' : 'debit';
    const data: Prisma.TransactionUncheckedUpdateInput = {};
    const changedFields: string[] = [];
    let resultingCategoryId = original.categoryId;

    if (patch.description !== undefined) {
      data.description = patch.description;
      changedFields.push('description');
    }
    if (patch.counterparty !== undefined) {
      data.counterparty = patch.counterparty;
      changedFields.push('counterparty');
    }
    if (patch.category !== undefined) {
      const category = await resolveCategoryForType(tx, userId, patch.category, originalType);
      if (category.id !== original.categoryId) {
        if (originalType === 'debit') {
          await lockBudgetByPeriodCategory(tx, userId, original.periodId, category.id);
        }
        data.categoryId = category.id;
        resultingCategoryId = category.id;
        changedFields.push('category');
      }
    }

    if (changedFields.length === 0) {
      throw validationError('Provide at least one changed field to update.');
    }

    const updated = await updateTransactionRow(tx, userId, id, data);

    let budget = null;
    if (originalType === 'debit') {
      const progress = await getBudgetProgressForCategory(
        tx,
        userId,
        original.periodId,
        resultingCategoryId,
      );
      if (progress) budget = toBudgetDto(progress.budget, progress.state);
    }

    await createAuditEvent(tx, {
      userId,
      action: 'TRANSACTION_UPDATED',
      entityType: 'TRANSACTION',
      entityId: id,
      metadata: { changedFields },
      requestId,
    });

    return { transaction: toTransactionDto(updated), budget };
  });
}

// ── Shared reversal helpers ────────────────────────────────────────────────

async function lockAndReadOriginal(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
): Promise<TransactionWithRelations> {
  const locked = await lockTransaction(tx, userId, id);
  if (!locked) throw notFound(ErrorCodes.TRANSACTION_NOT_FOUND, 'Transaction not found.');
  const original = await findTransactionById(tx, userId, id);
  if (!original) throw notFound(ErrorCodes.TRANSACTION_NOT_FOUND, 'Transaction not found.');
  return original;
}

function reversalDescriptionOf(original: TransactionWithRelations): string {
  return truncate(`Reversal: ${original.description}`, MAX_DESCRIPTION_LENGTH);
}

interface ReverseTransferOutcome {
  reversalTransactionId: string;
  transferId: string;
}

/**
 * Atomically reverse a TRANSFER transaction: flip direction, add an opposite
 * savings contribution, add the paired internal transfer and reconcile
 * wishlist / goal state. Caller has already locked the original row and marked
 * it REVERSED inside the same transaction.
 */
async function createTransferReversal(
  tx: Prisma.TransactionClient,
  userId: string,
  original: TransactionWithRelations,
  reversalDescription: string,
  idempotencyKey: string,
  reason: string,
): Promise<ReverseTransferOutcome> {
  const transfer = original.internalTransfer;
  if (!transfer) {
    throw new Error('Transfer transaction is missing its internal transfer record');
  }
  const bankAccountId = original.accountId;
  const savingsAccountId =
    original.transferDirection === 'TO_SAVINGS' ? transfer.toAccountId : transfer.fromAccountId;

  const lockedIds = await lockAccounts(tx, userId, [bankAccountId, savingsAccountId]);
  if (lockedIds.length !== 2) {
    throw new Error('Accounts missing for transfer reversal');
  }

  const goal = await findGoalById(tx, userId, transfer.goalId);
  if (!goal) throw new Error('Savings goal missing for transfer reversal');
  if (goal.account.status !== 'ACTIVE' || goal.status === 'ARCHIVED') {
    throw conflict(
      ErrorCodes.SAVINGS_ACCOUNT_ARCHIVED,
      'The savings account for this transfer is archived and can no longer be reversed.',
    );
  }

  const period = await findPeriodById(tx, userId, original.periodId);
  if (!period) throw new Error('Financial period missing for transfer reversal');

  const amountPaise = original.amountPaise;
  const bucketLabel = BUCKET_LABELS[goal.bucket];
  const savingsBalance = await getAccountSavingsBalance(tx, userId, savingsAccountId);

  let newKind: 'CONTRIBUTION' | 'WITHDRAWAL';
  let newDirection: 'TO_SAVINGS' | 'FROM_SAVINGS';

  if (original.transferDirection === 'TO_SAVINGS') {
    // Reversing bank → savings returns money from the savings bucket to the bank.
    if (savingsBalance < amountPaise) {
      throw conflict(
        ErrorCodes.INSUFFICIENT_SAVINGS_BALANCE,
        `Reversing this transfer would withdraw ${formatPaise(amountPaise)} from ${bucketLabel}, but only ${formatPaise(savingsBalance)} is available.`,
      );
    }
    newKind = 'WITHDRAWAL';
    newDirection = 'FROM_SAVINGS';
  } else {
    // Reversing savings → bank takes the money from the bank and returns it to savings.
    const bankState = await getPeriodBankState(tx, period);
    if (bankState.balancePaise < amountPaise) {
      throw conflict(
        ErrorCodes.INSUFFICIENT_BANK_BALANCE,
        `Reversing this withdrawal would move ${formatPaise(amountPaise)} back to ${bucketLabel}, but the bank balance for ${period.periodKey} is only ${formatPaise(bankState.balancePaise)}.`,
      );
    }
    newKind = 'CONTRIBUTION';
    newDirection = 'TO_SAVINGS';
  }

  const fromAccountId = newDirection === 'TO_SAVINGS' ? bankAccountId : savingsAccountId;
  const toAccountId = newDirection === 'TO_SAVINGS' ? savingsAccountId : bankAccountId;
  const internalTransferCategory = await findCategoryBySlug(tx, userId, 'internal-transfer');
  if (!internalTransferCategory) throw new Error('Internal transfer category missing');

  const reversal = await createTransactionRow(tx, {
    userId,
    accountId: bankAccountId,
    periodId: original.periodId,
    categoryId: internalTransferCategory.id,
    type: 'TRANSFER',
    status: 'REVERSAL',
    amountPaise,
    description: reversalDescription,
    counterparty: original.counterparty,
    transactionDate: original.transactionDate,
    transferDirection: newDirection,
    reversalOfId: original.id,
    idempotencyKey,
  });

  const contribution = await createContribution(tx, {
    userId,
    accountId: savingsAccountId,
    goalId: transfer.goalId,
    periodId: original.periodId,
    transactionId: reversal.id,
    kind: newKind,
    amountPaise,
    contributionDate: original.transactionDate,
    note: truncate(`${reversalDescription} (${reason})`, MAX_DESCRIPTION_LENGTH),
  });

  const reversalTransfer = await createTransfer(tx, {
    userId,
    transactionId: reversal.id,
    contributionId: contribution.id,
    periodId: original.periodId,
    goalId: transfer.goalId,
    fromAccountId,
    toAccountId,
    amountPaise,
    transferDate: original.transactionDate,
    reversalOfTransferId: transfer.id,
  });

  const newBalance =
    newKind === 'CONTRIBUTION'
      ? savingsBalance + amountPaise
      : savingsBalance - amountPaise;

  if (goal.bucket === 'DREAM' && goal.wishlistItem) {
    const purchaseStatus = newBalance >= goal.wishlistItem.pricePaise ? 'READY' : 'SAVING';
    const goalStatus = newBalance >= goal.wishlistItem.pricePaise ? 'ACHIEVED' : 'ACTIVE';
    await updateWishlistItem(tx, userId, goal.wishlistItem.id, { purchaseStatus });
    if (goal.status !== goalStatus) {
      await updateGoal(tx, userId, goal.id, { status: goalStatus });
    }
  } else if (goal.bucket === 'BIG' && goal.targetAmountPaise !== null) {
    const goalStatus = newBalance >= goal.targetAmountPaise ? 'ACHIEVED' : 'ACTIVE';
    if (goal.status !== goalStatus) {
      await updateGoal(tx, userId, goal.id, { status: goalStatus });
    }
  }

  return { reversalTransactionId: reversal.id, transferId: reversalTransfer.id };
}

async function buildBudgetAfter(
  db: Db,
  userId: string,
  periodId: string,
  categoryId: string,
) {
  const progress = await getBudgetProgressForCategory(db, userId, periodId, categoryId);
  return progress ? toBudgetDto(progress.budget, progress.state) : null;
}

// ── Reverse ────────────────────────────────────────────────────────────────

export interface ReverseTransactionInput {
  reason: string;
}

export async function reverseTransaction(
  ctx: ServiceContext,
  userId: string,
  id: string,
  input: ReverseTransactionInput,
  idempotencyKey: string,
  requestId: string,
) {
  return runIdempotent(ctx, {
    userId,
    scope: `transactions.reverse:${id}`,
    key: idempotencyKey,
    request: { reason: input.reason },
    execute: async (tx) => {
      const original = await lockAndReadOriginal(tx, userId, id);
      if (original.status !== 'POSTED') {
        throw conflict(
          ErrorCodes.TRANSACTION_NOT_REVERSIBLE,
          'Only posted transactions can be reversed.',
        );
      }

      // Audited reversals are permitted for closed periods as well; lock the
      // period row so the operation is serialised with period close.
      await lockPeriod(tx, userId, original.periodId);
      const period = await findPeriodById(tx, userId, original.periodId);
      if (!period) throw new Error('Financial period missing for reversal');

      const bankAccount = await findAccountByType(tx, userId, 'BANK');
      if (!bankAccount) throw new Error('Primary bank account missing for reversal');

      const category =
        original.type === 'TRANSFER'
          ? await findCategoryBySlug(tx, userId, 'internal-transfer')
          : original.category;
      if (!category) throw new Error('Category missing for reversal');

      const reversalDescription = reversalDescriptionOf(original);
      const reversalDate = original.transactionDate;

      // Mark the original row REVERSED first; the unique reversal_of_id index
      // guarantees at most one reversal even if two requests race (the row lock
      // serialises them and the loser sees status != POSTED).
      await updateTransactionRow(tx, userId, id, { status: 'REVERSED' });

      let reversal: TransactionWithRelations;

      if (original.type === 'TRANSFER') {
        const outcome = await createTransferReversal(
          tx,
          userId,
          original,
          reversalDescription,
          idempotencyKey,
          input.reason,
        );
        const fetched = await findTransactionById(tx, userId, outcome.reversalTransactionId);
        if (!fetched) throw new Error('Reversal transaction missing after creation');
        reversal = fetched;
      } else {
        if (original.type === 'DEBIT') {
          await lockBudgetByPeriodCategory(tx, userId, original.periodId, original.categoryId);
        }
        const oppositeType = original.type === 'CREDIT' ? 'DEBIT' : 'CREDIT';
        reversal = await createTransactionRow(tx, {
          userId,
          accountId: original.accountId,
          periodId: original.periodId,
          categoryId: original.categoryId,
          type: oppositeType,
          status: 'REVERSAL',
          amountPaise: original.amountPaise,
          description: reversalDescription,
          counterparty: original.counterparty,
          transactionDate: reversalDate,
          transferDirection: null,
          reversalOfId: original.id,
          idempotencyKey,
        });
      }

      const budget =
        original.type === 'DEBIT'
          ? await buildBudgetAfter(tx, userId, original.periodId, original.categoryId)
          : null;

      const bankState = await getPeriodBankState(tx, period);

      await createAuditEvent(tx, {
        userId,
        action: 'TRANSACTION_REVERSED',
        entityType: 'TRANSACTION',
        entityId: original.id,
        metadata: {
          originalTransactionId: original.id,
          reversalTransactionId: reversal.id,
          reversalType: reversal.type,
          reason: input.reason,
        },
        requestId,
      });

      const refreshedOriginal = await findTransactionById(tx, userId, id);
      if (!refreshedOriginal) throw new Error('Original transaction missing after reversal');

      const data = {
        originalTransaction: toTransactionDto(refreshedOriginal),
        reversalTransaction: toTransactionDto(reversal),
        budget,
        bankBalance: toBankBalanceDto(period, bankState),
        warnings: negativeBankBalanceWarnings(bankState.balancePaise),
      };
      return { statusCode: 200, data, resourceId: reversal.id };
    },
  });
}

// ── Correct (atomic reverse + replacement) ─────────────────────────────────

export interface CorrectTransactionInput {
  reason: string;
  amountPaise?: bigint;
  category?: string;
  description?: string;
  counterparty?: string;
  date?: string;
}

export async function correctTransaction(
  ctx: ServiceContext,
  userId: string,
  id: string,
  input: CorrectTransactionInput,
  idempotencyKey: string,
  requestId: string,
) {
  return runIdempotent(ctx, {
    userId,
    scope: `transactions.correct:${id}`,
    key: idempotencyKey,
    request: {
      reason: input.reason,
      amountPaise: input.amountPaise === undefined ? undefined : input.amountPaise.toString(),
      category: input.category,
      description: input.description,
      counterparty: input.counterparty,
      date: input.date,
    },
    execute: async (tx) => {
      const original = await lockAndReadOriginal(tx, userId, id);
      if (original.status !== 'POSTED') {
        throw conflict(
          ErrorCodes.TRANSACTION_NOT_EDITABLE,
          'Only posted transactions can be corrected.',
        );
      }
      if (original.type === 'TRANSFER') {
        throw conflict(
          ErrorCodes.TRANSFER_CORRECTION_UNSUPPORTED,
          'Transfers cannot be corrected in place. Reverse the transfer and create a new one.',
        );
      }

      const { today } = await getUserAndToday(ctx, tx, userId);
      const newDate = input.date ?? fromDateOnly(original.transactionDate);
      assertNotFutureDate(newDate, today, 'Transaction date');

      const originalPeriod = await findPeriodById(tx, userId, original.periodId);
      if (!originalPeriod) throw new Error('Financial period missing for correction');

      const targetPeriodKey = periodKeyForDate(newDate);
      const targetPeriod =
        targetPeriodKey === originalPeriod.periodKey
          ? originalPeriod
          : await findPeriodByKey(tx, userId, targetPeriodKey);
      if (!targetPeriod) {
        throw conflict(
          ErrorCodes.FINANCIAL_PERIOD_NOT_FOUND,
          `No financial period exists for ${targetPeriodKey}. Open the period with its opening balance first.`,
        );
      }

      // Lock periods in deterministic order, then re-read them after locking.
      await lockPeriods(tx, userId, [originalPeriod.id, targetPeriod.id]);
      const lockedOriginalPeriod = await findPeriodById(tx, userId, originalPeriod.id);
      const lockedTargetPeriod = await findPeriodById(tx, userId, targetPeriod.id);
      if (!lockedOriginalPeriod || !lockedTargetPeriod) {
        throw new Error('Financial period missing after lock');
      }
      if (
        lockedTargetPeriod.id !== lockedOriginalPeriod.id &&
        lockedTargetPeriod.status === 'CLOSED'
      ) {
        throw conflict(
          ErrorCodes.PERIOD_CLOSED,
          `Financial period ${lockedTargetPeriod.periodKey} is closed and cannot receive a corrected transaction.`,
        );
      }

      const originalType = original.type === 'CREDIT' ? 'credit' : 'debit';
      const newCategory =
        input.category !== undefined
          ? await resolveCategoryForType(tx, userId, input.category, originalType)
          : original.category;
      const newAmount = input.amountPaise ?? original.amountPaise;
      const newDescription = input.description ?? original.description;
      const newCounterparty = input.counterparty ?? original.counterparty;

      const changedFields: string[] = [];
      if (newAmount !== original.amountPaise) changedFields.push('amount');
      if (newDate !== fromDateOnly(original.transactionDate)) changedFields.push('date');
      if (newCategory.id !== original.categoryId) changedFields.push('category');
      if (newDescription !== original.description) changedFields.push('description');
      if (newCounterparty !== original.counterparty) changedFields.push('counterparty');
      if (changedFields.length === 0) {
        throw validationError('Provide at least one field to correct.');
      }

      // Lock affected budget rows in a deterministic order (period + category).
      const budgetPairs = new Map<string, { periodId: string; categoryId: string }>();
      if (original.type === 'DEBIT') {
        budgetPairs.set(`${lockedOriginalPeriod.id}:${original.categoryId}`, {
          periodId: lockedOriginalPeriod.id,
          categoryId: original.categoryId,
        });
      }
      if (originalType === 'debit') {
        budgetPairs.set(`${lockedTargetPeriod.id}:${newCategory.id}`, {
          periodId: lockedTargetPeriod.id,
          categoryId: newCategory.id,
        });
      }
      for (const key of [...budgetPairs.keys()].sort()) {
        const pair = budgetPairs.get(key);
        if (pair) {
          await lockBudgetByPeriodCategory(tx, userId, pair.periodId, pair.categoryId);
        }
      }

      await updateTransactionRow(tx, userId, id, { status: 'REVERSED' });

      const reversalDescription = reversalDescriptionOf(original);
      const reversal = await createTransactionRow(tx, {
        userId,
        accountId: original.accountId,
        periodId: original.periodId,
        categoryId: original.categoryId,
        type: original.type === 'CREDIT' ? 'DEBIT' : 'CREDIT',
        status: 'REVERSAL',
        amountPaise: original.amountPaise,
        description: reversalDescription,
        counterparty: original.counterparty,
        transactionDate: original.transactionDate,
        transferDirection: null,
        reversalOfId: original.id,
        idempotencyKey,
      });

      const replacement = await createTransactionRow(tx, {
        userId,
        accountId: original.accountId,
        periodId: lockedTargetPeriod.id,
        categoryId: newCategory.id,
        type: original.type,
        status: 'POSTED',
        amountPaise: newAmount,
        description: newDescription,
        counterparty: newCounterparty,
        transactionDate: toDateOnly(newDate),
        transferDirection: null,
        correctsTransactionId: original.id,
        idempotencyKey,
      });

      // Recompute affected budgets after both entries exist.
      const budgets = [];
      if (budgetPairs.size > 0) {
        for (const key of [...budgetPairs.keys()].sort()) {
          const pair = budgetPairs.get(key);
          if (!pair) continue;
          const dto = await buildBudgetAfter(tx, userId, pair.periodId, pair.categoryId);
          if (dto) budgets.push(dto);
        }
      }

      const affectedPeriods =
        lockedOriginalPeriod.id === lockedTargetPeriod.id
          ? [lockedTargetPeriod]
          : [lockedOriginalPeriod, lockedTargetPeriod];
      const bankBalances = [];
      for (const affected of affectedPeriods) {
        const state = await getPeriodBankState(tx, affected);
        bankBalances.push(toBankBalanceDto(affected, state));
      }
      const targetState = await getPeriodBankState(tx, lockedTargetPeriod);

      await createAuditEvent(tx, {
        userId,
        action: 'TRANSACTION_CORRECTED',
        entityType: 'TRANSACTION',
        entityId: original.id,
        metadata: {
          originalTransactionId: original.id,
          reversalTransactionId: reversal.id,
          replacementTransactionId: replacement.id,
          reason: input.reason,
          changedFields,
        },
        requestId,
      });

      const refreshedOriginal = await findTransactionById(tx, userId, original.id);
      const refreshedReversal = await findTransactionById(tx, userId, reversal.id);
      const refreshedReplacement = await findTransactionById(tx, userId, replacement.id);
      if (!refreshedOriginal || !refreshedReversal || !refreshedReplacement) {
        throw new Error('Corrected transactions missing after correction');
      }

      const data = {
        originalTransaction: toTransactionDto(refreshedOriginal),
        reversalTransaction: toTransactionDto(refreshedReversal),
        replacementTransaction: toTransactionDto(refreshedReplacement),
        budgets,
        bankBalances,
        bankBalance: toBankBalanceDto(lockedTargetPeriod, targetState),
        warnings: negativeBankBalanceWarnings(targetState.balancePaise),
      };
      return { statusCode: 200, data, resourceId: replacement.id };
    },
  });
}
