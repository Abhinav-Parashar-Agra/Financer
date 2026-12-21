import {
  BUDGET_APPROACHING_THRESHOLD,
  BUDGET_CATEGORIES,
} from '@/data/demo/categories';
import { DEMO_BASE_TREND } from '@/data/demo/finance';
import type {
  Budget,
  BudgetCategory,
  BudgetProgress,
  BudgetStatus,
  BucketBalances,
  CategorySpend,
  DreamPurchaseStatus,
  FinanceState,
  FinancialPeriod,
  FinancialSummary,
  MonthlyAnalytics,
  MonthlyTrendPoint,
  PeriodTotals,
  SavingsBucketId,
  SavingsContribution,
  SavingsGoal,
  Transaction,
  WishlistItem,
} from '@/types/finance';
import { periodMonthShort } from '@/utils/financialPeriods';

export const BUCKET_LABELS: Record<SavingsBucketId, string> = {
  dream: 'Dream Savings',
  big: 'Big Savings',
  emergency: 'Emergency Fund',
};

/** Compare ledger timestamps newest-first, falling back to id for same-minute entries. */
export function compareNewestFirst(a: Transaction, b: Transaction): number {
  const timeDiff = Date.parse(b.occurredAt) - Date.parse(a.occurredAt);
  if (timeDiff !== 0 && Number.isFinite(timeDiff)) return timeDiff;
  return b.id.localeCompare(a.id);
}

export function compareContributionsNewestFirst(
  a: SavingsContribution,
  b: SavingsContribution,
): number {
  const timeDiff = Date.parse(b.occurredAt) - Date.parse(a.occurredAt);
  if (timeDiff !== 0 && Number.isFinite(timeDiff)) return timeDiff;
  return b.id.localeCompare(a.id);
}

export function getCurrentPeriod(state: FinanceState): FinancialPeriod {
  if (state.currentPeriodId) {
    const matched = state.periods.find((period) => period.id === state.currentPeriodId);
    if (matched) return matched;
  }
  return state.periods[state.periods.length - 1];
}

export function getPeriodById(
  state: FinanceState,
  periodId: string,
): FinancialPeriod | undefined {
  return state.periods.find((period) => period.id === periodId);
}

export function getPeriodTransactions(
  state: FinanceState,
  periodId: string,
): Transaction[] {
  return state.transactions
    .filter((transaction) => transaction.periodId === periodId)
    .sort(compareNewestFirst);
}

/** Sum credits, debits and internal transfer legs. Transfers never enter income or spend. */
export function getTotals(transactions: Transaction[]): PeriodTotals {
  let creditsPaise = 0;
  let debitsPaise = 0;
  let transfersToSavingsPaise = 0;
  let transfersFromSavingsPaise = 0;

  for (const transaction of transactions) {
    if (transaction.type === 'credit') {
      creditsPaise += transaction.amountPaise;
    } else if (transaction.type === 'debit') {
      debitsPaise += transaction.amountPaise;
    } else if (transaction.transfer?.direction === 'from-savings') {
      transfersFromSavingsPaise += transaction.amountPaise;
    } else {
      transfersToSavingsPaise += transaction.amountPaise;
    }
  }

  return {
    creditsPaise,
    debitsPaise,
    transfersToSavingsPaise,
    transfersFromSavingsPaise,
    netTransfersPaise: transfersToSavingsPaise - transfersFromSavingsPaise,
  };
}

export function getTotalsForPeriod(state: FinanceState, periodId: string): PeriodTotals {
  return getTotals(getPeriodTransactions(state, periodId));
}

export function getOpeningBalance(state: FinanceState, periodId: string): number {
  return (
    state.openingBalances.find((snapshot) => snapshot.periodId === periodId)
      ?.amountPaise ?? 0
  );
}

/**
 * Closing bank balance for a period.
 *
 *   opening + credits − debits − transfers into savings + withdrawals back
 *
 * Without internal transfers this reduces to opening + credits − debits.
 */
export function getBankBalance(state: FinanceState, periodId: string): number {
  if (state.dataSource === 'live' && state.serverSummaries?.[periodId]) {
    return state.serverSummaries[periodId].bankBalancePaise;
  }
  const totals = getTotalsForPeriod(state, periodId);
  return (
    getOpeningBalance(state, periodId) +
    totals.creditsPaise -
    totals.debitsPaise -
    totals.transfersToSavingsPaise +
    totals.transfersFromSavingsPaise
  );
}

/** Bank balance at the end of the latest demo period — today's available money. */
export function getCurrentBankBalance(state: FinanceState): number {
  return getBankBalance(state, getCurrentPeriod(state).id);
}

function netContributions(
  contributions: SavingsContribution[],
  bucket: SavingsBucketId,
): number {
  return contributions
    .filter((item) => item.bucket === bucket)
    .reduce(
      (total, item) =>
        total +
        (item.kind === 'contribution' ? item.amountPaise : -item.amountPaise),
      0,
    );
}

/** Current balances of the three independent savings buckets. */
export function getBucketBalances(state: FinanceState): BucketBalances {
  if (state.dataSource === 'live' && state.serverBuckets) {
    return { ...state.serverBuckets };
  }
  const dream = state.wishlist
    .filter((item) => item.purchaseStatus !== 'purchased')
    .reduce((total, item) => total + item.savedPaise, 0);
  const big = netContributions(state.contributions, 'big');
  const emergency = netContributions(state.contributions, 'emergency');
  return { dream, big, emergency, total: dream + big + emergency };
}

export function getFinancialSummary(
  state: FinanceState,
  periodId: string,
): FinancialSummary {
  if (state.dataSource === 'live' && state.serverSummaries?.[periodId]) {
    return { ...state.serverSummaries[periodId] };
  }
  const transactions = getPeriodTransactions(state, periodId);
  const totals = getTotals(transactions);
  const openingBankPaise = getOpeningBalance(state, periodId);
  const bankBalancePaise =
    openingBankPaise +
    totals.creditsPaise -
    totals.debitsPaise -
    totals.transfersToSavingsPaise +
    totals.transfersFromSavingsPaise;
  const totalSavingsPaise = getBucketBalances(state).total;

  return {
    ...totals,
    openingBankPaise,
    bankBalancePaise,
    totalSavingsPaise,
    totalBalancePaise: bankBalancePaise + totalSavingsPaise,
  };
}

/* ── Budgets ─────────────────────────────────────────────────────────────── */

export function getBudgetStatus(spentPaise: number, limitPaise: number): BudgetStatus {
  if (limitPaise <= 0) {
    return spentPaise > 0 ? 'overspent' : 'exhausted';
  }
  if (spentPaise > limitPaise) return 'overspent';
  if (spentPaise === limitPaise) return 'exhausted';
  if (spentPaise / limitPaise >= BUDGET_APPROACHING_THRESHOLD) return 'approaching';
  return 'normal';
}

export function getBudgetSpent(
  transactions: Transaction[],
  category: BudgetCategory,
): number {
  return transactions
    .filter((transaction) => transaction.type === 'debit' && transaction.category === category)
    .reduce((total, transaction) => total + transaction.amountPaise, 0);
}

function budgetProgressFromBudget(
  budget: Budget,
  spentFallback: () => number,
): BudgetProgress {
  if (budget.serverProgress) {
    const progress = budget.serverProgress;
    return {
      budget,
      spentPaise: progress.spentPaise,
      remainingPaise: progress.remainingPaise,
      ratio: progress.ratio,
      status: progress.status,
      warningLevel: progress.warningLevel,
      warningMessage: progress.warning?.message,
      overspentByPaise: progress.overspentByPaise,
    };
  }
  const spentPaise = spentFallback();
  return {
    budget,
    spentPaise,
    remainingPaise: budget.limitPaise - spentPaise,
    ratio: budget.limitPaise > 0 ? spentPaise / budget.limitPaise : spentPaise > 0 ? 1 : 0,
    status: getBudgetStatus(spentPaise, budget.limitPaise),
  };
}

export function getBudgetProgressList(
  state: FinanceState,
  periodId: string,
): BudgetProgress[] {
  const transactions = getPeriodTransactions(state, periodId);
  return state.budgets
    .filter((budget) => budget.periodId === periodId)
    .map((budget) =>
      budgetProgressFromBudget(budget, () =>
        getBudgetSpent(transactions, budget.category),
      ),
    )
    .sort(
      (a, b) =>
        BUDGET_CATEGORIES.indexOf(a.budget.category) -
        BUDGET_CATEGORIES.indexOf(b.budget.category),
    );
}

export function getBudgetProgressForCategory(
  state: FinanceState,
  periodId: string,
  category: BudgetCategory,
): BudgetProgress | undefined {
  const budget = state.budgets.find(
    (item) => item.periodId === periodId && item.category === category,
  );
  if (!budget) return undefined;
  return budgetProgressFromBudget(budget, () =>
    getBudgetSpent(getPeriodTransactions(state, periodId), category),
  );
}

/* ── Savings ─────────────────────────────────────────────────────────────── */

export function getBucketGoal(
  state: FinanceState,
  bucket: 'big' | 'emergency',
): SavingsGoal {
  const existing = state.goals.find((goal) => goal.bucket === bucket);
  if (existing) return existing;
  return {
    id: bucket === 'big' ? 'big-savings' : 'emergency-fund',
    bucket,
    name: bucket === 'big' ? 'Big Savings' : 'Emergency Fund',
    targetPaise: null,
    openedAt: '2026-07-04T00:00:00+05:30',
  };
}

export function getContributionsForBucket(
  state: FinanceState,
  bucket: SavingsBucketId,
  options: { goalId?: string; kind?: SavingsContribution['kind'] } = {},
): SavingsContribution[] {
  return state.contributions
    .filter((item) => item.bucket === bucket)
    .filter((item) => (options.goalId ? item.goalId === options.goalId : true))
    .filter((item) => (options.kind ? item.kind === options.kind : true))
    .sort(compareContributionsNewestFirst);
}

export function getDreamContributionHistory(
  state: FinanceState,
  goalId: string,
): SavingsContribution[] {
  return getContributionsForBucket(state, 'dream', { goalId });
}

export function getContributionTotals(contributions: SavingsContribution[]): {
  contributedPaise: number;
  withdrawnPaise: number;
  netPaise: number;
} {
  let contributedPaise = 0;
  let withdrawnPaise = 0;
  for (const item of contributions) {
    if (item.kind === 'contribution') contributedPaise += item.amountPaise;
    else withdrawnPaise += item.amountPaise;
  }
  return { contributedPaise, withdrawnPaise, netPaise: contributedPaise - withdrawnPaise };
}

/** Net amount moved into savings during one financial period. */
export function getSavingsAddedForPeriod(state: FinanceState, periodId: string): number {
  return state.contributions
    .filter((item) => item.periodId === periodId)
    .reduce(
      (total, item) =>
        total + (item.kind === 'contribution' ? item.amountPaise : -item.amountPaise),
      0,
    );
}

export type DreamDisplayStatus = DreamPurchaseStatus | 'almost';

/** Purchase status plus a friendlier "almost there" marker for 75%+ funding. */
export function getDreamDisplayStatus(item: WishlistItem): DreamDisplayStatus {
  if (item.purchaseStatus === 'purchased') return 'purchased';
  if (item.savedPaise >= item.pricePaise) return 'ready';
  if (item.pricePaise > 0 && item.savedPaise / item.pricePaise >= 0.75) return 'almost';
  return 'saving';
}

export function getDreamProgress(item: WishlistItem): number {
  if (item.pricePaise <= 0) return 0;
  return Math.min(item.savedPaise / item.pricePaise, 1);
}

/* ── Analytics ───────────────────────────────────────────────────────────── */

export function getCategorySpending(transactions: Transaction[]): CategorySpend[] {
  const debits = transactions.filter((transaction) => transaction.type === 'debit');
  const total = debits.reduce((sum, item) => sum + item.amountPaise, 0);
  const totals = new Map<BudgetCategory, number>(
    BUDGET_CATEGORIES.map((category) => [category, 0]),
  );

  for (const transaction of debits) {
    if (totals.has(transaction.category as BudgetCategory)) {
      const category = transaction.category as BudgetCategory;
      totals.set(category, (totals.get(category) ?? 0) + transaction.amountPaise);
    }
  }

  return BUDGET_CATEGORIES.map((category) => {
    const amountPaise = totals.get(category) ?? 0;
    return {
      category,
      amountPaise,
      share: total > 0 ? amountPaise / total : 0,
    };
  }).sort((a, b) => b.amountPaise - a.amountPaise);
}

/**
 * Monthly trend. Demo mode keeps the two seeded months (Jul/Aug) followed by
 * live calculations for every selectable demo period (Sep–Dec). Live mode uses
 * only backend periods and ends at `endPeriodId` (default: current period) so
 * it mirrors GET /analytics/monthly's trend.
 */
export function getMonthlyTrend(
  state: FinanceState,
  endPeriodId?: string,
): MonthlyTrendPoint[] {
  const currentPeriodId = getCurrentPeriod(state).id;
  const isLive = state.dataSource === 'live';
  if (isLive && state.serverTrend && state.serverTrend.length > 0) {
    return state.serverTrend
      .filter((point) => (endPeriodId ? point.periodId <= endPeriodId : true))
      .map((point) => ({ ...point }));
  }
  const points: MonthlyTrendPoint[] = isLive
    ? []
    : DEMO_BASE_TREND.map((point) => ({ ...point }));
  let runningSavings =
    points.length > 0 ? points[points.length - 1].savingsBalancePaise : 0;

  const upperBound = endPeriodId ?? (isLive ? currentPeriodId : undefined);
  const orderedPeriods = [...state.periods]
    .sort((a, b) => a.id.localeCompare(b.id))
    .filter((period) => (upperBound ? period.id <= upperBound : true));

  for (const period of orderedPeriods) {
    const totals = getTotalsForPeriod(state, period.id);
    runningSavings += totals.netTransfersPaise;
    points.push({
      periodId: period.id,
      label: periodMonthShort(period.id),
      fullLabel: period.label,
      creditsPaise: totals.creditsPaise,
      debitsPaise: totals.debitsPaise,
      savingsAddedPaise: totals.netTransfersPaise,
      savingsBalancePaise: runningSavings,
      isCurrent: period.id === currentPeriodId,
    });
  }

  return points;
}

export function getMonthlyAnalytics(
  state: FinanceState,
  periodId: string,
): MonthlyAnalytics {
  if (
    state.dataSource === 'live' &&
    state.serverAnalytics &&
    state.serverAnalytics.periodId === periodId
  ) {
    return {
      ...state.serverAnalytics,
      spendingByCategory: state.serverAnalytics.spendingByCategory.map((item) => ({ ...item })),
    };
  }
  const period = getPeriodById(state, periodId);
  const transactions = getPeriodTransactions(state, periodId);
  const totals = getTotals(transactions);
  const netCashFlowPaise = totals.creditsPaise - totals.debitsPaise;

  return {
    periodId,
    label: period?.label ?? periodId,
    creditsPaise: totals.creditsPaise,
    debitsPaise: totals.debitsPaise,
    savingsAddedPaise: totals.netTransfersPaise,
    netCashFlowPaise,
    savingsRate: totals.creditsPaise > 0 ? totals.netTransfersPaise / totals.creditsPaise : 0,
    spendingByCategory: getCategorySpending(transactions),
  };
}
