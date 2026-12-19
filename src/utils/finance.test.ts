import { describe, expect, it } from 'vitest';

import { createInitialFinanceState, DEMO_CONTRIBUTIONS, DEMO_PERIOD_IDS } from '@/data/demo/finance';
import {
  getBankBalance,
  getBucketBalances,
  getBudgetProgressList,
  getBudgetStatus,
  getCategorySpending,
  getContributionsForBucket,
  getContributionTotals,
  getCurrentBankBalance,
  getFinancialSummary,
  getMonthlyAnalytics,
  getMonthlyTrend,
  getPeriodTransactions,
  getSavingsAddedForPeriod,
  getTotals,
} from '@/utils/finance';
import {
  buildFinancialPeriod,
  buildPeriodRange,
  financialPeriodIdForDate,
  periodIdForDateString,
  shiftPeriodId,
} from '@/utils/financialPeriods';
import { formatINR, parseAmountToPaise } from '@/utils/format';

describe('financial periods (4th → 3rd cycle)', () => {
  it('starts a new period on the 4th', () => {
    expect(periodIdForDateString('2026-12-04')).toBe('2026-12');
    expect(periodIdForDateString('2027-01-04')).toBe('2027-01');
  });

  it('keeps the first three days of a month in the prior period', () => {
    expect(periodIdForDateString('2026-12-03')).toBe('2026-11');
    expect(periodIdForDateString('2027-01-03')).toBe('2026-12');
    expect(periodIdForDateString('2026-01-02')).toBe('2025-12');
  });

  it('works from JS dates', () => {
    expect(financialPeriodIdForDate(new Date(2026, 11, 3))).toBe('2026-11');
    expect(financialPeriodIdForDate(new Date(2026, 11, 4))).toBe('2026-12');
  });

  it('builds a full period descriptor across a year boundary', () => {
    const period = buildFinancialPeriod('2026-12');
    expect(period.startDate).toBe('2026-12-04');
    expect(period.endDate).toBe('2027-01-03');
    expect(period.label).toBe('December 2026');
    expect(period.rangeLabel).toBe('4 Dec 2026 – 3 Jan 2027');
    expect(period.shortLabel).toBe('4 Dec – 3 Jan');
  });

  it('shifts period ids across years', () => {
    expect(shiftPeriodId('2026-01', -1)).toBe('2025-12');
    expect(shiftPeriodId('2026-12', 1)).toBe('2027-01');
    expect(shiftPeriodId('2026-12', -12)).toBe('2025-12');
  });

  it('builds chronological period ranges', () => {
    const range = buildPeriodRange('2026-12', 4);
    expect(range.map((period) => period.id)).toEqual([...DEMO_PERIOD_IDS]);
  });
});

describe('money helpers (integer paise)', () => {
  it('parses valid rupee inputs without floating point drift', () => {
    expect(parseAmountToPaise('1,234.56')).toBe(123456);
    expect(parseAmountToPaise('₹1,000')).toBe(100000);
    expect(parseAmountToPaise('0.1')).toBe(10);
    expect(parseAmountToPaise('19.99')).toBe(1999);
  });

  it('rejects malformed or over-precise inputs', () => {
    expect(parseAmountToPaise('')).toBeNull();
    expect(parseAmountToPaise('12.345')).toBeNull();
    expect(parseAmountToPaise('-50')).toBeNull();
    expect(parseAmountToPaise('abc')).toBeNull();
  });

  it('formats Indian rupee grouping', () => {
    expect(formatINR(4_971_000, { decimals: true })).toBe('₹49,710.00');
    expect(formatINR(124_000_000)).toContain('12,40,000');
  });
});

describe('demo ledger reconciliation', () => {
  const state = createInitialFinanceState();

  it('has a balanced opening snapshot chain across periods', () => {
    for (let index = 0; index < DEMO_PERIOD_IDS.length - 1; index += 1) {
      const closing = getBankBalance(state, DEMO_PERIOD_IDS[index]);
      const nextOpening = state.openingBalances.find(
        (snapshot) => snapshot.periodId === DEMO_PERIOD_IDS[index + 1],
      )?.amountPaise;
      expect(closing).toBe(nextOpening);
    }
  });

  it('reconciles the current period summary (opening + credits − debits − net transfers)', () => {
    const summary = getFinancialSummary(state, '2026-12');
    expect(summary.openingBankPaise).toBe(3_690_000);
    expect(summary.creditsPaise).toBe(3_392_000);
    expect(summary.debitsPaise).toBe(1_211_000);
    expect(summary.transfersToSavingsPaise).toBe(900_000);
    expect(summary.transfersFromSavingsPaise).toBe(0);
    expect(summary.bankBalancePaise).toBe(4_971_000);
    expect(summary.bankBalancePaise).toBe(
      summary.openingBankPaise +
        summary.creditsPaise -
        summary.debitsPaise -
        summary.netTransfersPaise,
    );
    expect(getCurrentBankBalance(state)).toBe(4_971_000);
  });

  it('never counts internal transfers as income or expenditure', () => {
    const transactions = getPeriodTransactions(state, '2026-12');
    const totals = getTotals(transactions);
    const credits = transactions.filter((item) => item.type === 'credit');
    const debits = transactions.filter((item) => item.type === 'debit');
    const transfers = transactions.filter((item) => item.type === 'transfer');

    expect(transfers.length).toBeGreaterThan(0);
    expect(totals.creditsPaise).toBe(
      credits.reduce((sum, item) => sum + item.amountPaise, 0),
    );
    expect(totals.debitsPaise).toBe(debits.reduce((sum, item) => sum + item.amountPaise, 0));
    expect(totals.debitsPaise).toBe(1_211_000);
  });

  it('keeps the three savings buckets separate and reconciled', () => {
    const buckets = getBucketBalances(state);
    expect(buckets.dream).toBe(1_240_000);
    expect(buckets.big).toBe(1_650_000);
    expect(buckets.emergency).toBe(1_830_000);
    expect(buckets.total).toBe(4_720_000);

    const dreamSaved = state.wishlist.reduce((sum, item) => sum + item.savedPaise, 0);
    expect(dreamSaved).toBe(buckets.dream);
  });

  it('matches each dream goal balance to its ledger history', () => {
    for (const item of state.wishlist) {
      const history = state.contributions.filter((entry) => entry.goalId === item.id);
      const total = getContributionTotals(history).netPaise;
      expect(total).toBe(item.savedPaise);
    }
  });

  it('tracks Emergency Fund contributions and withdrawals separately', () => {
    const history = getContributionsForBucket(state, 'emergency');
    const totals = getContributionTotals(history);
    expect(totals.contributedPaise).toBe(2_030_000);
    expect(totals.withdrawnPaise).toBe(200_000);
    expect(totals.netPaise).toBe(1_830_000);
    expect(history.some((item) => item.kind === 'withdrawal')).toBe(true);
  });

  it('computes savings added per period from the transfer ledger', () => {
    expect(getSavingsAddedForPeriod(state, '2026-12')).toBe(900_000);
    expect(getSavingsAddedForPeriod(state, '2026-10')).toBe(690_000);
    expect(getMonthlyTrend(state).at(-1)?.savingsBalancePaise).toBe(4_720_000);
  });

  it('contains only period-aligned demo transactions', () => {
    for (const transaction of state.transactions) {
      expect(periodIdForDateString(transaction.occurredAt.slice(0, 10))).toBe(
        transaction.periodId,
      );
    }
    expect(DEMO_CONTRIBUTIONS.length).toBe(state.contributions.length);
  });
});

describe('budgets', () => {
  it('classifies normal, approaching, exhausted and overspent states', () => {
    expect(getBudgetStatus(500, 1_000)).toBe('normal');
    expect(getBudgetStatus(750, 1_000)).toBe('approaching');
    expect(getBudgetStatus(1_000, 1_000)).toBe('exhausted');
    expect(getBudgetStatus(1_001, 1_000)).toBe('overspent');
  });

  it('shows all four states in the current demo period', () => {
    const state = createInitialFinanceState();
    const progress = getBudgetProgressList(state, '2026-12');
    const byCategory = Object.fromEntries(
      progress.map((item) => [item.budget.category, item]),
    );

    expect(byCategory.zomato.status).toBe('approaching');
    expect(byCategory.canteen.status).toBe('normal');
    expect(byCategory.travel.status).toBe('exhausted');
    expect(byCategory.entertainment.status).toBe('overspent');
    expect(byCategory.entertainment.spentPaise).toBe(174_000);
    expect(byCategory.entertainment.remainingPaise).toBe(-24_000);
    expect(byCategory.travel.remainingPaise).toBe(0);
  });

  it('category spending shares sum to one', () => {
    const state = createInitialFinanceState();
    const spend = getCategorySpending(getPeriodTransactions(state, '2026-12'));
    expect(spend[0].category).toBe('shopping');
    expect(spend[0].amountPaise).toBe(360_000);
    const shareSum = spend.reduce((sum, item) => sum + item.share, 0);
    expect(shareSum).toBeCloseTo(1, 8);
  });
});

describe('monthly analytics', () => {
  it('derives analytics from the ledger and includes transfers as savings only', () => {
    const state = createInitialFinanceState();
    const analytics = getMonthlyAnalytics(state, '2026-12');
    expect(analytics.creditsPaise).toBe(3_392_000);
    expect(analytics.debitsPaise).toBe(1_211_000);
    expect(analytics.netCashFlowPaise).toBe(2_181_000);
    expect(analytics.savingsAddedPaise).toBe(900_000);
    expect(analytics.savingsRate).toBeCloseTo(900_000 / 3_392_000, 8);
  });

  it('builds a six-point trend from July to December', () => {
    const state = createInitialFinanceState();
    const trend = getMonthlyTrend(state);
    expect(trend.map((point) => point.periodId)).toEqual([
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(trend.at(-1)?.isCurrent).toBe(true);
    expect(trend.at(-1)?.debitsPaise).toBe(1_211_000);
  });
});
