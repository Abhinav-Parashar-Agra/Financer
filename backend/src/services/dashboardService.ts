import { ErrorCodes, AppError } from '../errors/AppError.js';
import { findPeriodByKey } from '../repositories/periodRepository.js';
import { listTransactionsPage } from '../repositories/transactionRepository.js';
import { getBucketBalances } from '../repositories/savingsRepository.js';
import { findUserById } from '../repositories/userRepository.js';
import { formatPaise } from '../utils/money.js';
import type { ServiceContext } from './context.js';
import {
  toBankBalanceDto,
  toBucketBalancesDto,
  toBudgetDto,
  toPeriodDto,
  toTransactionDto,
  toUserDto,
} from './dto.js';
import {
  getBudgetProgressList,
  getPeriodBankState,
  resolvePeriod,
} from './ledger.js';
import { getSavingsOverview } from './savingsService.js';

export async function getDashboardSummary(
  ctx: ServiceContext,
  userId: string,
  query: { periodId?: string; periodKey?: string },
) {
  const { period, today, currentPeriodKey } = await resolvePeriod(ctx, ctx.prisma, userId, query);
  const user = await findUserById(ctx.prisma, userId);
  if (!user) {
    throw new AppError(401, ErrorCodes.USER_NOT_FOUND, 'Authenticated user no longer exists.');
  }

  const [bankState, bucketBalances, budgetEntries, recent, savings, currentPeriod] =
    await Promise.all([
      getPeriodBankState(ctx.prisma, period),
      getBucketBalances(ctx.prisma, userId),
      getBudgetProgressList(ctx.prisma, userId, period.id),
      listTransactionsPage(
        ctx.prisma,
        userId,
        { periodId: period.id, status: 'posted' },
        { page: 1, pageSize: 5, sort: { field: 'date', direction: 'desc' } },
      ),
      getSavingsOverview(ctx, userId),
      findPeriodByKey(ctx.prisma, userId, currentPeriodKey),
    ]);

  const totals = bankState.totals;
  return {
    user: toUserDto(user),
    period: toPeriodDto(period),
    bank: toBankBalanceDto(period, bankState),
    summary: {
      openingBankBalance: formatPaise(period.openingBankBalancePaise),
      credits: formatPaise(totals.creditsPaise),
      debits: formatPaise(totals.debitsPaise),
      transfersToSavings: formatPaise(totals.transfersToSavingsPaise),
      transfersFromSavings: formatPaise(totals.transfersFromSavingsPaise),
      netTransfers: formatPaise(totals.netTransfersPaise),
      bankBalance: formatPaise(bankState.balancePaise),
      isBankBalanceNegative: bankState.isNegative,
      totalSavings: formatPaise(bucketBalances.totalPaise),
      totalBalance: formatPaise(bankState.balancePaise + bucketBalances.totalPaise),
      savingsBuckets: toBucketBalancesDto(bucketBalances),
    },
    budgets: budgetEntries.map((entry) => toBudgetDto(entry.budget, entry.state)),
    savings: {
      buckets: savings.buckets,
      goals: savings.goals,
    },
    recentTransactions: recent.items.map(toTransactionDto),
    currentPeriodId: currentPeriod?.id ?? null,
    currentPeriodKey,
    today,
  };
}
