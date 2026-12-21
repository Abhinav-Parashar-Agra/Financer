import { describe, expect, it } from 'vitest';

import type {
  AccountDto,
  BudgetsResponseDto,
  DashboardSummaryDto,
  MonthlyAnalyticsDto,
  PeriodSummaryDto,
  SavingsOverviewDto,
  SavingsTransferDto,
  TransactionDto,
  UserDto,
  WishlistItemDto,
} from './api-types';
import {
  buildLiveFinanceState,
  mapBudget,
  mapContributionFromTransfer,
  mapPeriod,
  mapTransaction,
  mapTransferFromDto,
  shortRangeLabel,
  type LiveSnapshotInput,
} from './live-adapters';
import {
  getBucketBalances,
  getBudgetProgressList,
  getFinancialSummary,
  getMonthlyAnalytics,
  getMonthlyTrend,
  getPeriodTransactions,
} from '@/utils/finance';

const USER: UserDto = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'aarav@example.com',
  fullName: 'Aarav Mehta',
  college: 'Sunrise Institute (test)',
  course: 'B.Tech CSE',
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  preferences: { budgetAlerts: true, goalMilestones: true, reduceMotion: false },
  createdAt: '2026-07-01T03:30:00.000Z',
  updatedAt: '2026-07-01T03:30:00.000Z',
};

const NOV_PERIOD: PeriodSummaryDto = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  periodKey: '2026-11',
  label: 'November 2026',
  rangeLabel: '4 Nov 2026 – 3 Dec 2026',
  startDate: '2026-11-04',
  endDate: '2026-12-03',
  openingBankBalance: '1000.00',
  status: 'closed',
  closedAt: '2026-12-04T00:00:00.000Z',
  createdAt: '2026-11-04T00:00:00.000Z',
  updatedAt: '2026-12-04T00:00:00.000Z',
  bank: {
    periodId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    periodKey: '2026-11',
    openingBalance: '1000.00',
    credits: '500.00',
    debits: '100.00',
    transfersToSavings: '0.00',
    transfersFromSavings: '0.00',
    netTransfers: '0.00',
    balance: '1400.00',
    isNegative: false,
  },
  transactionCount: 2,
};

const DEC_PERIOD: PeriodSummaryDto = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  periodKey: '2026-12',
  label: 'December 2026',
  rangeLabel: '4 Dec 2026 – 3 Jan 2027',
  startDate: '2026-12-04',
  endDate: '2027-01-03',
  openingBankBalance: '1400.00',
  status: 'open',
  closedAt: null,
  createdAt: '2026-12-04T00:00:00.000Z',
  updatedAt: '2026-12-04T00:00:00.000Z',
  bank: {
    periodId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    periodKey: '2026-12',
    openingBalance: '1400.00',
    credits: '1000.00',
    debits: '200.00',
    transfersToSavings: '500.00',
    transfersFromSavings: '0.00',
    netTransfers: '500.00',
    balance: '1700.00',
    isNegative: false,
  },
  transactionCount: 3,
};

function txn(overrides: Partial<TransactionDto>): TransactionDto {
  return {
    id: 'tx-default',
    type: 'debit',
    status: 'posted',
    amount: '200.00',
    category: 'zomato',
    categoryId: 'cat-zomato',
    categoryLabel: 'Zomato',
    description: 'Biryani',
    counterparty: 'Zomato',
    date: '2026-12-06',
    periodId: DEC_PERIOD.id,
    periodKey: '2026-12',
    accountId: 'acc-bank',
    transfer: null,
    createdAt: '2026-12-06T10:00:00.000Z',
    updatedAt: '2026-12-06T10:00:00.000Z',
    ...overrides,
  };
}

const NOV_TRANSACTIONS: TransactionDto[] = [
  txn({
    id: 'nov-credit',
    type: 'credit',
    amount: '500.00',
    category: 'allowance',
    description: 'Allowance',
    counterparty: 'Papa',
    date: '2026-11-05',
    periodId: NOV_PERIOD.id,
    periodKey: '2026-11',
  }),
  txn({
    id: 'nov-debit',
    type: 'debit',
    amount: '100.00',
    description: 'Snacks',
    date: '2026-11-06',
    periodId: NOV_PERIOD.id,
    periodKey: '2026-11',
  }),
];

const DEC_TRANSACTIONS: TransactionDto[] = [
  txn({
    id: 'dec-credit',
    type: 'credit',
    amount: '1000.00',
    category: 'allowance',
    description: 'Allowance',
    counterparty: 'Papa',
    date: '2026-12-05',
  }),
  txn({ id: 'dec-debit', date: '2026-12-06' }),
  txn({
    id: 'dec-transfer',
    type: 'transfer',
    amount: '500.00',
    category: 'internal-transfer',
    description: 'Headphones',
    counterparty: 'Dream Savings',
    date: '2026-12-07',
    transfer: {
      id: 'tr-1',
      bucket: 'dream',
      direction: 'to-savings',
      goalId: 'goal-dream-1',
      fromAccountId: 'acc-bank',
      toAccountId: 'acc-dream',
    },
  }),
];

const TRANSFER: SavingsTransferDto = {
  id: 'tr-1',
  transactionId: 'dec-transfer',
  contributionId: 'con-1',
  periodId: DEC_PERIOD.id,
  goalId: 'goal-dream-1',
  bucket: 'dream',
  direction: 'to-savings',
  amount: '500.00',
  date: '2026-12-07',
  note: 'Headphones fund',
  transactionStatus: 'posted',
  fromAccount: { id: 'acc-bank', name: 'Primary Bank Account', type: 'bank' },
  toAccount: { id: 'acc-dream', name: 'Dream: Headphones', type: 'savings_dream' },
  reversalOfTransferId: null,
  createdAt: '2026-12-07T10:00:00.000Z',
};

const WISHLIST: WishlistItemDto = {
  id: 'goal-dream-1',
  goalId: 'goal-dream-1',
  accountId: 'acc-dream',
  name: 'Headphones',
  price: '2000.00',
  saved: '500.00',
  remaining: '1500.00',
  progressPercentage: 25,
  productUrl: 'https://example.com/headphones',
  artwork: 'headphones',
  purchaseStatus: 'saving',
  goalStatus: 'active',
  createdAt: '2026-07-10T04:30:00.000Z',
  updatedAt: '2026-12-07T10:00:00.000Z',
  purchasedAt: null,
};

const SAVINGS: SavingsOverviewDto = {
  buckets: { dream: '500.00', big: '0.00', emergency: '0.00', total: '500.00' },
  goals: {
    big: {
      id: 'goal-big',
      accountId: 'acc-big',
      bucket: 'big',
      title: 'Big Savings',
      status: 'active',
      target: '60000.00',
      balance: '0.00',
      remainingToTarget: '60000.00',
      progressPercentage: 0,
      isFullyFunded: false,
      wishlistItemId: null,
      accountStatus: 'active',
      createdAt: '2026-07-01T03:30:00.000Z',
      updatedAt: '2026-07-01T03:30:00.000Z',
    },
    emergency: {
      id: 'goal-emergency',
      accountId: 'acc-emergency',
      bucket: 'emergency',
      title: 'Emergency Fund',
      status: 'active',
      target: null,
      balance: '0.00',
      remainingToTarget: null,
      progressPercentage: null,
      isFullyFunded: false,
      wishlistItemId: null,
      accountStatus: 'active',
      createdAt: '2026-07-01T03:30:00.000Z',
      updatedAt: '2026-07-01T03:30:00.000Z',
    },
    dreams: [],
  },
  recentTransfers: [TRANSFER],
};

const BUDGETS_DEC: BudgetsResponseDto = {
  period: DEC_PERIOD,
  items: [
    {
      id: 'budget-zomato',
      periodId: DEC_PERIOD.id,
      category: 'zomato',
      categoryId: 'cat-zomato',
      categoryLabel: 'Zomato',
      limit: '600.00',
      spent: '200.00',
      remaining: '400.00',
      percentageUsed: 33.33,
      ratio: 0.3333,
      status: 'normal',
      warningLevel: 'none',
      overspentBy: '0.00',
      warning: null,
      createdAt: '2026-12-04T00:00:00.000Z',
      updatedAt: '2026-12-06T10:00:00.000Z',
    },
  ],
};

const ACCOUNTS: AccountDto[] = [
  {
    id: 'acc-bank',
    name: 'Primary Bank Account',
    type: 'bank',
    status: 'active',
    currency: 'INR',
    institutionLabel: 'Demo Bank',
    balance: '1700.00',
    isNegative: false,
    asOfPeriodId: DEC_PERIOD.id,
    asOfPeriodKey: '2026-12',
    savings: null,
    createdAt: '2026-07-01T03:30:00.000Z',
    updatedAt: '2026-12-06T10:00:00.000Z',
  },
];

const DASHBOARD: DashboardSummaryDto = {
  user: USER,
  period: DEC_PERIOD,
  bank: DEC_PERIOD.bank,
  summary: {
    openingBankBalance: '1400.00',
    credits: '1000.00',
    debits: '200.00',
    transfersToSavings: '500.00',
    transfersFromSavings: '0.00',
    netTransfers: '500.00',
    bankBalance: '1700.00',
    isBankBalanceNegative: false,
    totalSavings: '500.00',
    totalBalance: '2200.00',
    savingsBuckets: { dream: '500.00', big: '0.00', emergency: '0.00', total: '500.00' },
  },
  budgets: BUDGETS_DEC.items,
  savings: { buckets: SAVINGS.buckets, goals: SAVINGS.goals },
  recentTransactions: [DEC_TRANSACTIONS[2], DEC_TRANSACTIONS[1]],
  currentPeriodId: DEC_PERIOD.id,
  currentPeriodKey: '2026-12',
  today: '2026-12-19',
};

const ANALYTICS_DEC: MonthlyAnalyticsDto = {
  period: DEC_PERIOD,
  periodId: DEC_PERIOD.id,
  periodKey: '2026-12',
  label: 'December 2026',
  credits: '1000.00',
  debits: '200.00',
  netCashFlow: '800.00',
  savingsAdded: '500.00',
  savingsRate: 0.5,
  spendingByCategory: [
    { category: 'zomato', categoryId: 'cat-zomato', categoryLabel: 'Zomato', amount: '200.00', share: 1 },
    { category: 'canteen', categoryId: 'cat-canteen', categoryLabel: 'Canteen', amount: '0.00', share: 0 },
    { category: 'shopping', categoryId: 'cat-shopping', categoryLabel: 'Shopping', amount: '0.00', share: 0 },
    { category: 'travel', categoryId: 'cat-travel', categoryLabel: 'Travel', amount: '0.00', share: 0 },
    { category: 'entertainment', categoryId: 'cat-ent', categoryLabel: 'Entertainment', amount: '0.00', share: 0 },
    { category: 'miscellaneous', categoryId: 'cat-misc', categoryLabel: 'Miscellaneous', amount: '0.00', share: 0 },
  ],
  budgetUtilisation: BUDGETS_DEC.items,
  trend: [
    {
      periodId: NOV_PERIOD.id,
      periodKey: '2026-11',
      label: 'Nov',
      fullLabel: 'November 2026',
      credits: '500.00',
      debits: '100.00',
      savingsAdded: '0.00',
      netCashFlow: '400.00',
      savingsBalance: '0.00',
      isCurrent: false,
    },
    {
      periodId: DEC_PERIOD.id,
      periodKey: '2026-12',
      label: 'Dec',
      fullLabel: 'December 2026',
      credits: '1000.00',
      debits: '200.00',
      savingsAdded: '500.00',
      netCashFlow: '800.00',
      savingsBalance: '500.00',
      isCurrent: true,
    },
  ],
};

function makeSnapshotInput(overrides: Partial<LiveSnapshotInput> = {}): LiveSnapshotInput {
  return {
    me: USER,
    periods: [NOV_PERIOD, DEC_PERIOD],
    transactionsByPeriod: [NOV_TRANSACTIONS, DEC_TRANSACTIONS],
    budgetsByPeriod: [
      { period: NOV_PERIOD, items: [] },
      BUDGETS_DEC,
    ],
    transfers: [TRANSFER],
    savings: SAVINGS,
    wishlist: [WISHLIST],
    accounts: ACCOUNTS,
    dashboard: DASHBOARD,
    analytics: ANALYTICS_DEC,
    ...overrides,
  };
}

describe('DTO adapters', () => {
  it('maps period UUIDs to frontend periodKey ids and keeps backendId', () => {
    const period = mapPeriod(DEC_PERIOD);
    expect(period.id).toBe('2026-12');
    expect(period.backendId).toBe(DEC_PERIOD.id);
    expect(period.status).toBe('open');
    expect(period.shortLabel).toBe('4 Dec – 3 Jan');
    expect(shortRangeLabel('2027-01-04', '2027-02-03')).toBe('4 Jan – 3 Feb');
  });

  it('maps transaction money and date without floating point', () => {
    const transaction = mapTransaction(
      txn({ amount: '2050.05', date: '2026-12-19', transfer: null }),
    );
    expect(transaction.amountPaise).toBe(205005);
    expect(transaction.occurredAt).toBe('2026-12-19T12:00:00+05:30');
    expect(transaction.periodId).toBe('2026-12');
  });

  it('maps transfer/contribution direction and bucket legs', () => {
    const periodMap = new Map([[DEC_PERIOD.id, '2026-12']]);
    const contribution = mapContributionFromTransfer(TRANSFER, periodMap);
    expect(contribution).toMatchObject({
      id: 'con-1',
      bucket: 'dream',
      goalId: 'goal-dream-1',
      kind: 'contribution',
      amountPaise: 50000,
      periodId: '2026-12',
      note: 'Headphones fund',
    });
    const transfer = mapTransferFromDto(TRANSFER, periodMap);
    expect(transfer).toMatchObject({
      from: 'bank',
      to: 'dream',
      amountPaise: 50000,
      goalId: 'goal-dream-1',
    });

    const withdrawal = mapContributionFromTransfer(
      { ...TRANSFER, id: 'tr-2', direction: 'from-savings', note: 'Clinic', bucket: 'emergency' },
      periodMap,
    );
    expect(withdrawal.kind).toBe('withdrawal');
    expect(withdrawal.goalId).toBeUndefined();
    const withdrawalTransfer = mapTransferFromDto(
      { ...TRANSFER, id: 'tr-2', direction: 'from-savings', note: 'Clinic', bucket: 'emergency' },
      periodMap,
    );
    expect(withdrawalTransfer.from).toBe('emergency');
    expect(withdrawalTransfer.to).toBe('bank');
  });

  it('maps budgets with authoritative server progress and periodKey', () => {
    const budget = mapBudget(
      { ...BUDGETS_DEC.items[0], spent: '420.00', remaining: '180.00', ratio: 0.7, status: 'approaching', warningLevel: 'informational' },
      new Map([[DEC_PERIOD.id, '2026-12']]),
    );
    expect(budget.periodId).toBe('2026-12');
    expect(budget.limitPaise).toBe(60000);
    expect(budget.serverProgress).toMatchObject({
      spentPaise: 42000,
      remainingPaise: 18000,
      ratio: 0.7,
      status: 'approaching',
      warningLevel: 'informational',
    });
  });
});

describe('live snapshot reconciliation', () => {
  const state = buildLiveFinanceState(makeSnapshotInput());

  it('marks state as live and maps user, account, period and goals', () => {
    expect(state.dataSource).toBe('live');
    expect(state.today).toBe('2026-12-19');
    expect(state.selectedPeriodId).toBe('2026-12');
    expect(state.currentPeriodId).toBe('2026-12');
    expect(state.user).toMatchObject({ fullName: 'Aarav Mehta', email: 'aarav@example.com' });
    expect(state.preferences).toEqual(USER.preferences);
    expect(state.account).toMatchObject({
      id: 'acc-bank',
      name: 'Primary Bank Account',
      balancePaise: 170000,
      asOfPeriodKey: '2026-12',
    });
    expect(state.goals.map((goal) => [goal.bucket, goal.id, goal.targetPaise])).toEqual([
      ['big', 'goal-big', 6_000_000],
      ['emergency', 'goal-emergency', null],
    ]);
    expect(state.wishlist[0]).toMatchObject({
      id: 'goal-dream-1',
      pricePaise: 200000,
      savedPaise: 50000,
      purchaseStatus: 'saving',
      artwork: 'headphones',
    });
  });

  it('reconciles period totals, bank balance and savings buckets', () => {
    const dec = getFinancialSummary(state, '2026-12');
    expect(dec.openingBankPaise).toBe(140000);
    expect(dec.creditsPaise).toBe(100000);
    expect(dec.debitsPaise).toBe(20000);
    expect(dec.transfersToSavingsPaise).toBe(50000);
    expect(dec.transfersFromSavingsPaise).toBe(0);
    expect(dec.netTransfersPaise).toBe(50000);
    expect(dec.bankBalancePaise).toBe(170000);
    expect(dec.totalSavingsPaise).toBe(50000);
    expect(dec.totalBalancePaise).toBe(220000);

    const nov = getFinancialSummary(state, '2026-11');
    expect(nov.bankBalancePaise).toBe(140000);

    const buckets = getBucketBalances(state);
    expect(buckets).toEqual({ dream: 50000, big: 0, emergency: 0, total: 50000 });
    expect(state.account.balancePaise).toBe(dec.bankBalancePaise);
  });

  it('reconciles budgets using backend progress and date filtering', () => {
    const progress = getBudgetProgressList(state, '2026-12');
    expect(progress).toHaveLength(1);
    expect(progress[0]).toMatchObject({
      spentPaise: 20000,
      remainingPaise: 40000,
      ratio: 0.3333,
      status: 'normal',
    });
    expect(getPeriodTransactions(state, '2026-12')).toHaveLength(3);
  });

  it('reconciles monthly analytics and trend against backend values', () => {
    const analytics = getMonthlyAnalytics(state, '2026-12');
    expect(analytics.creditsPaise).toBe(100000);
    expect(analytics.debitsPaise).toBe(20000);
    expect(analytics.netCashFlowPaise).toBe(80000);
    expect(analytics.savingsAddedPaise).toBe(50000);
    expect(analytics.savingsRate).toBeCloseTo(0.5, 8);
    expect(analytics.spendingByCategory.find((item) => item.category === 'zomato')).toMatchObject({
      amountPaise: 20000,
      share: 1,
    });

    const trend = getMonthlyTrend(state, '2026-12');
    expect(trend.map((point) => point.periodId)).toEqual(['2026-11', '2026-12']);
    expect(trend[0]).toMatchObject({
      creditsPaise: 50000,
      debitsPaise: 10000,
      savingsAddedPaise: 0,
      savingsBalancePaise: 0,
      isCurrent: false,
    });
    expect(trend[1]).toMatchObject({
      creditsPaise: 100000,
      debitsPaise: 20000,
      savingsAddedPaise: 50000,
      savingsBalancePaise: 50000,
      isCurrent: true,
    });

    const historicalTrend = getMonthlyTrend(state, '2026-11');
    expect(historicalTrend.map((point) => point.periodId)).toEqual(['2026-11']);
  });

  it('prefers backend-authoritative summary, bucket and analytics values in live mode', () => {
    const authoritative = buildLiveFinanceState(
      makeSnapshotInput({
        dashboard: {
          ...DASHBOARD,
          summary: {
            ...DASHBOARD.summary,
            bankBalance: '1800.00',
            totalSavings: '650.00',
            totalBalance: '2450.00',
          },
        },
        savings: {
          ...SAVINGS,
          buckets: { dream: '550.00', big: '100.00', emergency: '0.00', total: '650.00' },
        },
        analytics: {
          ...ANALYTICS_DEC,
          credits: '1111.00',
          spendingByCategory: [
            { category: 'zomato', categoryId: 'cat-zomato', categoryLabel: 'Zomato', amount: '222.00', share: 1 },
          ],
        },
      }),
    );

    // Transaction rows alone would calculate ₹1,700; the backend summary wins.
    expect(getFinancialSummary(authoritative, '2026-12')).toMatchObject({
      bankBalancePaise: 180000,
      totalSavingsPaise: 65000,
      totalBalancePaise: 245000,
    });
    expect(getBucketBalances(authoritative)).toEqual({
      dream: 55000,
      big: 10000,
      emergency: 0,
      total: 65000,
    });
    expect(getMonthlyAnalytics(authoritative, '2026-12')).toMatchObject({
      creditsPaise: 111100,
      spendingByCategory: [{ category: 'zomato', amountPaise: 22200, share: 1 }],
    });
    // Historical period summary also comes from backend period summaries.
    expect(getFinancialSummary(authoritative, '2026-11')).toMatchObject({
      bankBalancePaise: 140000,
      totalSavingsPaise: 65000,
      totalBalancePaise: 205000,
    });
  });

  it('handles empty periods (zero transactions, budgets and wishlist) without fabricating data', () => {
    const emptyPeriod: PeriodSummaryDto = {
      ...DEC_PERIOD,
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      periodKey: '2026-12',
      openingBankBalance: '0.00',
      bank: {
        ...DEC_PERIOD.bank,
        periodId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        openingBalance: '0.00',
        credits: '0.00',
        debits: '0.00',
        transfersToSavings: '0.00',
        transfersFromSavings: '0.00',
        netTransfers: '0.00',
        balance: '0.00',
      },
      transactionCount: 0,
    };
    const emptyDashboard: DashboardSummaryDto = {
      ...DASHBOARD,
      period: emptyPeriod,
      bank: emptyPeriod.bank,
      summary: {
        openingBankBalance: '0.00',
        credits: '0.00',
        debits: '0.00',
        transfersToSavings: '0.00',
        transfersFromSavings: '0.00',
        netTransfers: '0.00',
        bankBalance: '0.00',
        isBankBalanceNegative: false,
        totalSavings: '0.00',
        totalBalance: '0.00',
        savingsBuckets: { dream: '0.00', big: '0.00', emergency: '0.00', total: '0.00' },
      },
      budgets: [],
      savings: {
        buckets: { dream: '0.00', big: '0.00', emergency: '0.00', total: '0.00' },
        goals: { big: SAVINGS.goals.big, emergency: SAVINGS.goals.emergency, dreams: [] },
      },
      recentTransactions: [],
    };
    const emptyAnalytics: MonthlyAnalyticsDto = {
      ...ANALYTICS_DEC,
      period: emptyPeriod,
      periodId: emptyPeriod.id,
      credits: '0.00',
      debits: '0.00',
      netCashFlow: '0.00',
      savingsAdded: '0.00',
      savingsRate: 0,
      spendingByCategory: ANALYTICS_DEC.spendingByCategory.map((item) => ({
        ...item,
        amount: '0.00',
        share: 0,
      })),
      budgetUtilisation: [],
      trend: [
        {
          periodId: emptyPeriod.id,
          periodKey: '2026-12',
          label: 'Dec',
          fullLabel: 'December 2026',
          credits: '0.00',
          debits: '0.00',
          savingsAdded: '0.00',
          netCashFlow: '0.00',
          savingsBalance: '0.00',
          isCurrent: true,
        },
      ],
    };
    const emptyState = buildLiveFinanceState({
      me: USER,
      periods: [emptyPeriod],
      transactionsByPeriod: [[]],
      budgetsByPeriod: [{ period: emptyPeriod, items: [] }],
      transfers: [],
      savings: emptyDashboard.savings as unknown as SavingsOverviewDto,
      wishlist: [],
      accounts: [{ ...ACCOUNTS[0], balance: '0.00' }],
      dashboard: emptyDashboard,
      analytics: emptyAnalytics,
    });

    expect(getFinancialSummary(emptyState, '2026-12')).toMatchObject({
      openingBankPaise: 0,
      creditsPaise: 0,
      debitsPaise: 0,
      bankBalancePaise: 0,
      totalSavingsPaise: 0,
      totalBalancePaise: 0,
    });
    expect(getBucketBalances(emptyState)).toEqual({ dream: 0, big: 0, emergency: 0, total: 0 });
    expect(getBudgetProgressList(emptyState, '2026-12')).toEqual([]);
    expect(getPeriodTransactions(emptyState, '2026-12')).toEqual([]);
    expect(getMonthlyAnalytics(emptyState, '2026-12')).toMatchObject({
      creditsPaise: 0,
      debitsPaise: 0,
      netCashFlowPaise: 0,
      savingsAddedPaise: 0,
      savingsRate: 0,
    });
    expect(getMonthlyAnalytics(emptyState, '2026-12').spendingByCategory.every((c) => c.amountPaise === 0 && c.share === 0)).toBe(true);
    expect(getMonthlyTrend(emptyState, '2026-12')).toHaveLength(1);
    expect(getMonthlyTrend(emptyState, '2026-12')[0]).toMatchObject({
      creditsPaise: 0,
      debitsPaise: 0,
      savingsBalancePaise: 0,
      isCurrent: true,
    });
  });
});
