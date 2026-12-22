/** Pure DTO → Day 1 frontend contract adapters (see docs/API_CONTRACT.md §5). */
import type {
  AccountDto,
  BudgetDto,
  BudgetsResponseDto,
  DashboardSummaryDto,
  MonthlyAnalyticsDto,
  PeriodSummaryDto,
  SavingsGoalDto,
  SavingsOverviewDto,
  SavingsTransferDto,
  TransactionDto,
  UserDto,
  WishlistItemDto,
} from './api-types';
import { parseMoneyToPaise } from './money';
import { buildFinancialPeriod } from '@/utils/financialPeriods';
import type {
  Account,
  BucketBalances,
  Budget,
  BudgetCategory,
  BudgetStatus,
  FinanceState,
  FinancialPeriod,
  FinancialSummary,
  MonthlyAnalytics,
  MonthlyTrendPoint,
  OpeningBalance,
  SavingsContribution,
  SavingsGoal,
  Transaction,
  TransactionCategory,
  Transfer,
  User,
  UserPreferences,
  WishlistItem,
} from '@/types/finance';

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function dateOnlyParts(date: string): { year: number; month: number; day: number } {
  const [year, month, day] = date.split('-').map(Number);
  return { year, month, day };
}

/** "2026-12-04" + "2027-01-03" → "4 Dec – 3 Jan" (matches Day 1 shortLabel). */
export function shortRangeLabel(startDate: string, endDate: string): string {
  const start = dateOnlyParts(startDate);
  const end = dateOnlyParts(endDate);
  return `4 ${MONTHS_SHORT[start.month - 1]} – ${end.day} ${MONTHS_SHORT[end.month - 1]}`;
}

export function mapUser(dto: UserDto): { user: User; preferences: UserPreferences } {
  return {
    user: {
      id: dto.id,
      fullName: dto.fullName,
      email: dto.email,
      college: dto.college ?? '',
      course: dto.course ?? '',
      createdAt: dto.createdAt,
    },
    preferences: {
      budgetAlerts: dto.preferences.budgetAlerts,
      goalMilestones: dto.preferences.goalMilestones,
      reduceMotion: dto.preferences.reduceMotion,
    },
  };
}

export function mapPeriod(dto: PeriodSummaryDto | DashboardSummaryDto['period']): FinancialPeriod {
  const base = buildFinancialPeriod(dto.periodKey);
  const mapped: FinancialPeriod = {
    ...base,
    label: dto.label || base.label,
    rangeLabel: dto.rangeLabel || base.rangeLabel,
    shortLabel: shortRangeLabel(dto.startDate, dto.endDate),
    backendId: dto.id,
    status: dto.status,
    openingBankPaise: parseMoneyToPaise(dto.openingBankBalance),
  };
  if ('bank' in dto) {
    mapped.closingBankPaise = parseMoneyToPaise(dto.bank.balance);
    mapped.netTransfersPaise = parseMoneyToPaise(dto.bank.netTransfers);
    mapped.transactionCount = dto.transactionCount;
  }
  return mapped;
}

export function mapAccount(dto: AccountDto): Account {
  return {
    id: dto.id,
    name: dto.name,
    kind: 'bank',
    currency: dto.currency,
    institutionLabel: dto.institutionLabel ?? 'Local Financer backend',
    balancePaise: parseMoneyToPaise(dto.balance),
    asOfPeriodKey: dto.asOfPeriodKey ?? undefined,
    status: dto.status,
  };
}

export function mapTransaction(dto: TransactionDto): Transaction {
  const transaction: Transaction = {
    id: dto.id,
    type: dto.type,
    amountPaise: parseMoneyToPaise(dto.amount),
    category: dto.category as TransactionCategory,
    description: dto.description,
    counterparty: dto.counterparty,
    occurredAt: `${dto.date}T12:00:00+05:30`,
    periodId: dto.periodKey,
    accountId: dto.accountId,
    createdAt: dto.createdAt,
  };
  if (dto.transfer) {
    transaction.transfer = {
      bucket: dto.transfer.bucket,
      direction: dto.transfer.direction,
      goalId: dto.transfer.goalId,
    };
  }
  return transaction;
}

export function mapBudget(dto: BudgetDto, periodKeyByBackendId: Map<string, string>): Budget {
  const periodId = periodKeyByBackendId.get(dto.periodId) ?? dto.periodId;
  return {
    id: dto.id,
    periodId,
    category: dto.category as BudgetCategory,
    limitPaise: parseMoneyToPaise(dto.limit),
    serverProgress: {
      spentPaise: parseMoneyToPaise(dto.spent),
      remainingPaise: parseMoneyToPaise(dto.remaining),
      ratio: dto.ratio,
      status: dto.status as BudgetStatus,
      warningLevel: dto.warningLevel,
      warning: dto.warning,
      percentageUsed: dto.percentageUsed,
      overspentByPaise: parseMoneyToPaise(dto.overspentBy),
    },
  };
}

export function mapWishlistItem(dto: WishlistItemDto): WishlistItem {
  return {
    id: dto.id,
    name: dto.name,
    pricePaise: parseMoneyToPaise(dto.price),
    savedPaise: parseMoneyToPaise(dto.saved),
    productUrl: dto.productUrl ?? undefined,
    artwork: dto.artwork,
    purchaseStatus: dto.purchaseStatus,
    createdAt: dto.createdAt,
    purchasedAt: dto.purchasedAt ?? undefined,
  };
}

export function mapSavingsGoal(dto: SavingsGoalDto): SavingsGoal | null {
  if (dto.bucket === 'dream') return null;
  return {
    id: dto.id,
    bucket: dto.bucket,
    name: dto.title,
    targetPaise: dto.target === null ? null : parseMoneyToPaise(dto.target),
    openedAt: dto.createdAt,
  };
}

function periodKeyForTransfer(
  dto: SavingsTransferDto,
  periodKeyByBackendId: Map<string, string>,
): string {
  return periodKeyByBackendId.get(dto.periodId) ?? dto.periodId;
}

export function mapContributionFromTransfer(
  dto: SavingsTransferDto,
  periodKeyByBackendId: Map<string, string>,
): SavingsContribution {
  return {
    id: dto.contributionId,
    bucket: dto.bucket,
    goalId: dto.bucket === 'dream' ? dto.goalId : undefined,
    amountPaise: parseMoneyToPaise(dto.amount),
    kind: dto.direction === 'to-savings' ? 'contribution' : 'withdrawal',
    occurredAt: `${dto.date}T12:00:00+05:30`,
    periodId: periodKeyForTransfer(dto, periodKeyByBackendId),
    note: dto.note,
  };
}

export function mapTransferFromDto(
  dto: SavingsTransferDto,
  periodKeyByBackendId: Map<string, string>,
): Transfer {
  const toSavings = dto.direction === 'to-savings';
  return {
    id: dto.id,
    transactionId: dto.transactionId,
    contributionId: dto.contributionId,
    from: toSavings ? 'bank' : dto.bucket,
    to: toSavings ? dto.bucket : 'bank',
    amountPaise: parseMoneyToPaise(dto.amount),
    occurredAt: `${dto.date}T12:00:00+05:30`,
    periodId: periodKeyForTransfer(dto, periodKeyByBackendId),
    goalId: dto.bucket === 'dream' ? dto.goalId : undefined,
  };
}

export function mapMonthlyAnalytics(dto: MonthlyAnalyticsDto): MonthlyAnalytics {
  return {
    periodId: dto.periodKey,
    label: dto.label,
    creditsPaise: parseMoneyToPaise(dto.credits),
    debitsPaise: parseMoneyToPaise(dto.debits),
    savingsAddedPaise: parseMoneyToPaise(dto.savingsAdded),
    netCashFlowPaise: parseMoneyToPaise(dto.netCashFlow),
    savingsRate: dto.savingsRate,
    spendingByCategory: dto.spendingByCategory.map((item) => ({
      category: item.category as BudgetCategory,
      amountPaise: parseMoneyToPaise(item.amount),
      share: item.share,
    })),
  };
}

export function mapMonthlyTrend(dto: MonthlyAnalyticsDto): MonthlyTrendPoint[] {
  return dto.trend.map((point) => ({
    periodId: point.periodKey,
    label: point.label,
    fullLabel: point.fullLabel,
    creditsPaise: parseMoneyToPaise(point.credits),
    debitsPaise: parseMoneyToPaise(point.debits),
    savingsAddedPaise: parseMoneyToPaise(point.savingsAdded),
    savingsBalancePaise: parseMoneyToPaise(point.savingsBalance),
    isCurrent: point.isCurrent,
  }));
}

export interface LiveSnapshotInput {
  me: UserDto;
  periods: PeriodSummaryDto[];
  transactionsByPeriod: TransactionDto[][];
  budgetsByPeriod: BudgetsResponseDto[];
  transfers: SavingsTransferDto[];
  savings: SavingsOverviewDto;
  wishlist: WishlistItemDto[];
  accounts: AccountDto[];
  dashboard: DashboardSummaryDto;
  analytics: MonthlyAnalyticsDto;
  selectedPeriodKey?: string;
}

export function buildLiveFinanceState(input: LiveSnapshotInput): FinanceState {
  const periods = [...input.periods]
    .map(mapPeriod)
    .sort((a, b) => a.id.localeCompare(b.id));
  const periodKeyByBackendId = new Map<string, string>();
  for (const period of input.periods) {
    periodKeyByBackendId.set(period.id, period.periodKey);
  }
  const periodKeys = new Set(periods.map((period) => period.id));

  const currentPeriodId =
    (input.dashboard.currentPeriodKey && periodKeys.has(input.dashboard.currentPeriodKey)
      ? input.dashboard.currentPeriodKey
      : undefined) ??
    (input.dashboard.currentPeriodId
      ? periodKeyByBackendId.get(input.dashboard.currentPeriodId)
      : undefined) ??
    periods[periods.length - 1]?.id ??
    '';
  const selectedPeriodId =
    input.selectedPeriodKey && periodKeys.has(input.selectedPeriodKey)
      ? input.selectedPeriodKey
      : currentPeriodId;

  const bankAccountDto =
    input.accounts.find((account) => account.type === 'bank' && account.status === 'active') ??
    input.accounts.find((account) => account.type === 'bank');
  const account: Account = bankAccountDto
    ? mapAccount(bankAccountDto)
    : {
        id: 'live-bank-account',
        name: 'Primary Bank Account',
        kind: 'bank',
        currency: 'INR',
        institutionLabel: 'Local Financer backend',
      };

  const { user, preferences } = mapUser(input.me);

  const openingBalances: OpeningBalance[] = input.periods
    .slice()
    .sort((a, b) => a.periodKey.localeCompare(b.periodKey))
    .map((period) => ({
      id: `ob-${period.periodKey}`,
      accountId: account.id,
      periodId: period.periodKey,
      amountPaise: parseMoneyToPaise(period.openingBankBalance),
      recordedAt: `${period.startDate}T00:00:00+05:30`,
      note: 'Opening bank balance snapshot',
    }));

  const transactionMap = new Map<string, Transaction>();
  for (const page of input.transactionsByPeriod) {
    for (const dto of page) {
      if (!transactionMap.has(dto.id)) {
        transactionMap.set(dto.id, mapTransaction(dto));
      }
    }
  }

  const budgetMap = new Map<string, Budget>();
  for (const response of input.budgetsByPeriod) {
    for (const dto of response.items) {
      if (!budgetMap.has(dto.id)) {
        budgetMap.set(dto.id, mapBudget(dto, periodKeyByBackendId));
      }
    }
  }
  for (const dto of input.dashboard.budgets) {
    if (!budgetMap.has(dto.id)) {
      budgetMap.set(dto.id, mapBudget(dto, periodKeyByBackendId));
    }
  }

  const goalMap = new Map<string, SavingsGoal>();
  for (const dto of [input.savings.goals.big, input.savings.goals.emergency]) {
    if (!dto) continue;
    const goal = mapSavingsGoal(dto);
    if (goal) goalMap.set(goal.id, goal);
  }

  // Backend-authoritative bucket balances and per-period summaries.
  const serverBuckets: BucketBalances = {
    dream: parseMoneyToPaise(input.savings.buckets.dream),
    big: parseMoneyToPaise(input.savings.buckets.big),
    emergency: parseMoneyToPaise(input.savings.buckets.emergency),
    total: parseMoneyToPaise(input.savings.buckets.total),
  };
  const serverSummaries: Record<string, FinancialSummary> = {};
  for (const period of input.periods) {
    const openingBankPaise = parseMoneyToPaise(period.openingBankBalance);
    const totals = {
      creditsPaise: parseMoneyToPaise(period.bank.credits),
      debitsPaise: parseMoneyToPaise(period.bank.debits),
      transfersToSavingsPaise: parseMoneyToPaise(period.bank.transfersToSavings),
      transfersFromSavingsPaise: parseMoneyToPaise(period.bank.transfersFromSavings),
      netTransfersPaise: parseMoneyToPaise(period.bank.netTransfers),
    };
    const bankBalancePaise = parseMoneyToPaise(period.bank.balance);
    serverSummaries[period.periodKey] = {
      ...totals,
      openingBankPaise,
      bankBalancePaise,
      totalSavingsPaise: serverBuckets.total,
      totalBalancePaise: bankBalancePaise + serverBuckets.total,
    };
  }
  // The selected period's dashboard summary is the most authoritative response.
  const dashboardSummary = input.dashboard.summary;
  const dashboardPeriodKey = input.dashboard.period.periodKey;
  serverSummaries[dashboardPeriodKey] = {
    creditsPaise: parseMoneyToPaise(dashboardSummary.credits),
    debitsPaise: parseMoneyToPaise(dashboardSummary.debits),
    transfersToSavingsPaise: parseMoneyToPaise(dashboardSummary.transfersToSavings),
    transfersFromSavingsPaise: parseMoneyToPaise(dashboardSummary.transfersFromSavings),
    netTransfersPaise: parseMoneyToPaise(dashboardSummary.netTransfers),
    openingBankPaise: parseMoneyToPaise(dashboardSummary.openingBankBalance),
    bankBalancePaise: parseMoneyToPaise(dashboardSummary.bankBalance),
    totalSavingsPaise: parseMoneyToPaise(dashboardSummary.totalSavings),
    totalBalancePaise: parseMoneyToPaise(dashboardSummary.totalBalance),
  };

  return {
    user,
    account,
    periods,
    openingBalances,
    transactions: [...transactionMap.values()],
    budgets: [...budgetMap.values()],
    wishlist: input.wishlist.map(mapWishlistItem),
    contributions: input.transfers.map((dto) =>
      mapContributionFromTransfer(dto, periodKeyByBackendId),
    ),
    transfers: input.transfers.map((dto) => mapTransferFromDto(dto, periodKeyByBackendId)),
    goals: [...goalMap.values()],
    preferences,
    selectedPeriodId,
    dataSource: 'live',
    currentPeriodId,
    today: input.dashboard.today,
    serverSummaries,
    serverBuckets,
    serverAnalytics: mapMonthlyAnalytics(input.analytics),
    serverTrend: mapMonthlyTrend(input.analytics),
  };
}
