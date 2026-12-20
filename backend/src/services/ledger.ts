/**
 * Read-side financial calculations shared by services.
 * All sums are computed from posted ledger rows with BigInt arithmetic.
 */
import type { FinancialPeriod } from '../generated/prisma/client.js';
import { expenseCategorySortIndex } from '../domain/categories.js';
import { AppError, ErrorCodes, conflict, notFound } from '../errors/AppError.js';
import { findBudgetForCategory, listBudgetsByPeriod, type BudgetWithCategory } from '../repositories/budgetRepository.js';
import { findLatestPeriod, findPeriodByKey, findPeriodById } from '../repositories/periodRepository.js';
import { aggregateTransactions } from '../repositories/transactionRepository.js';
import type { Db } from '../repositories/types.js';
import { findUserById } from '../repositories/userRepository.js';
import { evaluateBudget, type BudgetState } from '../utils/budget.js';
import { periodKeyForDate, todayInTimeZone } from '../utils/dates.js';
import { formatPaise } from '../utils/money.js';
import type { ServiceContext } from './context.js';
import type { BankStatePaise } from './dto.js';

export interface BudgetProgressEntry {
  budget: BudgetWithCategory;
  state: BudgetState;
}

export async function getPeriodBankState(
  db: Db,
  period: Pick<FinancialPeriod, 'id' | 'userId' | 'openingBankBalancePaise'>,
): Promise<BankStatePaise> {
  const totals = await aggregateTransactions(db, period.userId, {
    periodId: period.id,
    status: 'posted',
  });
  const netTransfersPaise = totals.transfersToSavingsPaise - totals.transfersFromSavingsPaise;
  const balancePaise =
    period.openingBankBalancePaise +
    totals.creditsPaise -
    totals.debitsPaise -
    totals.transfersToSavingsPaise +
    totals.transfersFromSavingsPaise;
  return {
    totals: { ...totals, netTransfersPaise },
    balancePaise,
    isNegative: balancePaise < 0n,
  };
}

export async function requirePeriodById(
  db: Db,
  userId: string,
  periodId: string,
): Promise<FinancialPeriod> {
  const period = await findPeriodById(db, userId, periodId);
  if (!period) {
    throw notFound(ErrorCodes.FINANCIAL_PERIOD_NOT_FOUND, 'Financial period not found.');
  }
  return period;
}

export async function getPeriodBankStateById(
  db: Db,
  userId: string,
  periodId: string,
): Promise<{ period: FinancialPeriod; state: BankStatePaise }> {
  const period = await requirePeriodById(db, userId, periodId);
  const state = await getPeriodBankState(db, period);
  return { period, state };
}

async function getSpentByCategoryMap(
  db: Db,
  userId: string,
  periodId: string,
): Promise<Map<string, bigint>> {
  const groups = await db.transaction.groupBy({
    by: ['categoryId'],
    where: { userId, periodId, type: 'DEBIT', status: 'POSTED' },
    _sum: { amountPaise: true },
  });
  return new Map(groups.map((group) => [group.categoryId, group._sum.amountPaise ?? 0n]));
}

export async function getSpentForCategory(
  db: Db,
  userId: string,
  periodId: string,
  categoryId: string,
): Promise<bigint> {
  const aggregate = await db.transaction.aggregate({
    where: { userId, periodId, categoryId, type: 'DEBIT', status: 'POSTED' },
    _sum: { amountPaise: true },
  });
  return aggregate._sum.amountPaise ?? 0n;
}

export async function getBudgetProgressList(
  db: Db,
  userId: string,
  periodId: string,
): Promise<BudgetProgressEntry[]> {
  const budgets = await listBudgetsByPeriod(db, userId, periodId);
  const spentByCategory = await getSpentByCategoryMap(db, userId, periodId);
  const entries = budgets.map((budget) => ({
    budget,
    state: evaluateBudget(
      budget.limitPaise,
      spentByCategory.get(budget.categoryId) ?? 0n,
      budget.category.name,
    ),
  }));
  entries.sort((a, b) => {
    const byCategory =
      expenseCategorySortIndex(a.budget.category.slug) -
      expenseCategorySortIndex(b.budget.category.slug);
    if (byCategory !== 0) return byCategory;
    const byCreated = a.budget.createdAt.getTime() - b.budget.createdAt.getTime();
    if (byCreated !== 0) return byCreated;
    return a.budget.id.localeCompare(b.budget.id);
  });
  return entries;
}

export async function getBudgetProgressForCategory(
  db: Db,
  userId: string,
  periodId: string,
  categoryId: string,
): Promise<BudgetProgressEntry | null> {
  const budget = await findBudgetForCategory(db, userId, periodId, categoryId);
  if (!budget) return null;
  const spent = await getSpentForCategory(db, userId, periodId, categoryId);
  return { budget, state: evaluateBudget(budget.limitPaise, spent, budget.category.name) };
}

/** Resolve a user and today's calendar date in that user's configured timezone. */
export async function getUserToday(ctx: ServiceContext, db: Db, userId: string) {
  const user = await findUserById(db, userId);
  if (!user) {
    throw new AppError(401, ErrorCodes.USER_NOT_FOUND, 'Authenticated user no longer exists.');
  }
  return { user, today: todayInTimeZone(ctx.clock.now(), user.timezone) };
}

export interface ResolvedPeriod {
  period: FinancialPeriod;
  today: string;
  currentPeriodKey: string;
}

/**
 * Resolve a period from an explicit periodId / periodKey, or default to the
 * period containing today in the user's timezone, falling back to the latest
 * period. Throws 404 FINANCIAL_PERIOD_NOT_FOUND when nothing matches.
 */
export async function resolvePeriod(
  ctx: ServiceContext,
  db: Db,
  userId: string,
  query: { periodId?: string; periodKey?: string },
): Promise<ResolvedPeriod> {
  const user = await findUserById(db, userId);
  if (!user) {
    throw new AppError(401, ErrorCodes.USER_NOT_FOUND, 'Authenticated user no longer exists.');
  }
  const today = todayInTimeZone(ctx.clock.now(), user.timezone);
  const currentPeriodKey = periodKeyForDate(today);

  if (query.periodKey) {
    const period = await findPeriodByKey(db, userId, query.periodKey);
    if (!period) {
      throw notFound(ErrorCodes.FINANCIAL_PERIOD_NOT_FOUND, 'Financial period not found.');
    }
    return { period, today, currentPeriodKey };
  }
  if (query.periodId) {
    const period = await requirePeriodById(db, userId, query.periodId);
    return { period, today, currentPeriodKey };
  }

  const current = await findPeriodByKey(db, userId, currentPeriodKey);
  if (current) return { period: current, today, currentPeriodKey };
  const latest = await findLatestPeriod(db, userId);
  if (latest) return { period: latest, today, currentPeriodKey };
  throw notFound(
    ErrorCodes.FINANCIAL_PERIOD_NOT_FOUND,
    'No financial period exists yet. Create one with its opening bank balance.',
  );
}

export function assertNotFutureDate(date: string, today: string, label = 'Date'): void {
  if (date > today) {
    throw new AppError(400, ErrorCodes.DATE_IN_FUTURE, `${label} cannot be in the future.`);
  }
}

export interface CurrentPeriodForMovement {
  user: NonNullable<Awaited<ReturnType<typeof findUserById>>>;
  today: string;
  period: FinancialPeriod;
}

/**
 * Savings movements (contributions, withdrawals, transfers) are accepted only
 * for the user's current financial period, which must exist and be OPEN. This
 * mirrors Day 1's rule and prevents back-dated transfers from changing savings
 * balances while later opening snapshots stay fixed.
 */
export async function resolveCurrentOpenPeriodForMovement(
  ctx: ServiceContext,
  db: Db,
  userId: string,
  date: string,
): Promise<CurrentPeriodForMovement> {
  const user = await findUserById(db, userId);
  if (!user) {
    throw new AppError(401, ErrorCodes.USER_NOT_FOUND, 'Authenticated user no longer exists.');
  }
  const today = todayInTimeZone(ctx.clock.now(), user.timezone);
  assertNotFutureDate(date, today, 'Movement date');
  const currentPeriodKey = periodKeyForDate(today);
  if (periodKeyForDate(date) !== currentPeriodKey) {
    throw conflict(
      ErrorCodes.SAVINGS_MOVEMENT_OUTSIDE_CURRENT_PERIOD,
      `Savings movements can only be recorded in the current financial period (${currentPeriodKey}).`,
    );
  }
  const period = await findPeriodByKey(db, userId, currentPeriodKey);
  if (!period) {
    throw conflict(
      ErrorCodes.CURRENT_PERIOD_NOT_FOUND,
      `The current financial period (${currentPeriodKey}) does not exist. Open it with its opening bank balance first.`,
    );
  }
  if (period.status === 'CLOSED') {
    throw conflict(
      ErrorCodes.PERIOD_CLOSED,
      `The current financial period (${currentPeriodKey}) is closed and cannot accept savings movements.`,
    );
  }
  return { user, today, period };
}

export function negativeBankBalanceWarnings(balancePaise: bigint): Array<{ code: string; message: string }> {
  if (balancePaise >= 0n) return [];
  return [
    {
      code: 'NEGATIVE_BANK_BALANCE',
      message: `Projected bank balance for this period is ${formatPaise(balancePaise)}. The entry was recorded and flagged as an overdraft.`,
    },
  ];
}
