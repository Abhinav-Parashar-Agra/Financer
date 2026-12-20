import { expenseCategorySortIndex } from '../domain/categories.js';
import { listCategoriesByUser } from '../repositories/categoryRepository.js';
import { listPeriodsByUser } from '../repositories/periodRepository.js';
import { basisPointsToRatio, shareBasisPoints } from '../utils/budget.js';
import { periodLabel, periodShortLabel } from '../utils/dates.js';
import { formatPaise } from '../utils/money.js';
import type { ServiceContext } from './context.js';
import { toBudgetDto, toPeriodDto } from './dto.js';
import {
  getBudgetProgressList,
  getPeriodBankState,
  resolvePeriod,
} from './ledger.js';

export async function getMonthlyAnalytics(
  ctx: ServiceContext,
  userId: string,
  query: { periodId?: string; periodKey?: string; months?: number },
) {
  const months = query.months ?? 6;
  const { period, currentPeriodKey } = await resolvePeriod(ctx, ctx.prisma, userId, query);

  const [selectedState, budgetEntries, categories, allPeriods] = await Promise.all([
    getPeriodBankState(ctx.prisma, period),
    getBudgetProgressList(ctx.prisma, userId, period.id),
    listCategoriesByUser(ctx.prisma, userId),
    listPeriodsByUser(ctx.prisma, userId),
  ]);

  const expenseCategories = categories
    .filter((category) => category.kind === 'EXPENSE')
    .sort(
      (a, b) =>
        expenseCategorySortIndex(a.slug) - expenseCategorySortIndex(b.slug) ||
        a.id.localeCompare(b.id),
    );

  const debitGroups = await ctx.prisma.transaction.groupBy({
    by: ['categoryId'],
    where: { userId, periodId: period.id, type: 'DEBIT', status: 'POSTED' },
    _sum: { amountPaise: true },
  });
  const spendByCategory = new Map(
    debitGroups.map((group) => [group.categoryId, group._sum.amountPaise ?? 0n]),
  );
  const totalDebits = selectedState.totals.debitsPaise;

  const spendingByCategory = expenseCategories
    .map((category) => {
      const amountPaise = spendByCategory.get(category.id) ?? 0n;
      return {
        category: category.slug,
        categoryId: category.id,
        categoryLabel: category.name,
        amountPaise,
        share: basisPointsToRatio(shareBasisPoints(amountPaise, totalDebits)),
        sortIndex: expenseCategorySortIndex(category.slug),
      };
    })
    .sort((a, b) => {
      if (a.amountPaise !== b.amountPaise) return a.amountPaise > b.amountPaise ? -1 : 1;
      return a.sortIndex - b.sortIndex;
    })
    .map(({ amountPaise, ...entry }) => ({
      ...entry,
      amount: formatPaise(amountPaise),
    }));

  // Trend: up to `months` periods ending at the selected period.
  const trendPeriods = allPeriods
    .filter((entry) => entry.periodKey <= period.periodKey)
    .sort((a, b) => a.periodKey.localeCompare(b.periodKey))
    .slice(-months);

  const trend = [];
  for (const entry of trendPeriods) {
    const state = await getPeriodBankState(ctx.prisma, entry);
    const contributionGroups = await ctx.prisma.savingsContribution.groupBy({
      by: ['kind'],
      where: { userId, contributionDate: { lte: entry.endDate } },
      _sum: { amountPaise: true },
    });
    let savingsBalancePaise = 0n;
    for (const group of contributionGroups) {
      const sum = group._sum.amountPaise ?? 0n;
      savingsBalancePaise += group.kind === 'CONTRIBUTION' ? sum : -sum;
    }
    trend.push({
      periodId: entry.id,
      periodKey: entry.periodKey,
      label: periodShortLabel(entry.periodKey),
      fullLabel: periodLabel(entry.periodKey),
      credits: formatPaise(state.totals.creditsPaise),
      debits: formatPaise(state.totals.debitsPaise),
      savingsAdded: formatPaise(state.totals.netTransfersPaise),
      netCashFlow: formatPaise(state.totals.creditsPaise - state.totals.debitsPaise),
      savingsBalance: formatPaise(savingsBalancePaise),
      isCurrent: entry.periodKey === currentPeriodKey,
    });
  }

  const creditsPaise = selectedState.totals.creditsPaise;
  const netTransfersPaise = selectedState.totals.netTransfersPaise;
  const savingsRateBasisPoints =
    creditsPaise > 0n ? (netTransfersPaise * 10000n) / creditsPaise : 0n;

  return {
    period: toPeriodDto(period),
    periodId: period.id,
    periodKey: period.periodKey,
    label: periodLabel(period.periodKey),
    credits: formatPaise(creditsPaise),
    debits: formatPaise(totalDebits),
    netCashFlow: formatPaise(creditsPaise - totalDebits),
    savingsAdded: formatPaise(netTransfersPaise),
    savingsRate: basisPointsToRatio(savingsRateBasisPoints),
    spendingByCategory,
    budgetUtilisation: budgetEntries.map((entry) => toBudgetDto(entry.budget, entry.state)),
    trend,
  };
}
