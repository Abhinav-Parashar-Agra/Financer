/** Backend DTO shapes (docs/API_CONTRACT.md v1). Money is always a decimal string. */

export interface ApiSuccessEnvelope<T, M = Record<string, unknown>> {
  success: true;
  data: T;
  meta: { requestId?: string } & M;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    requestId?: string;
    details?: Record<string, unknown>;
  };
}

export interface ValidationIssue {
  path: string;
  message: string;
  code?: string;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface HealthDto {
  status: 'ok';
  service: string;
  version: string;
  uptimeSeconds: number;
  timestamp: string;
}

export interface ReadyDto {
  status: 'ready';
  database: { status: 'up'; latencyMs: number };
}

export interface UserPreferencesDto {
  budgetAlerts: boolean;
  goalMilestones: boolean;
  reduceMotion: boolean;
}

export interface UserDto {
  id: string;
  email: string;
  fullName: string;
  college: string | null;
  course: string | null;
  currency: 'INR';
  timezone: string;
  preferences: UserPreferencesDto;
  createdAt: string;
  updatedAt: string;
}

export type PeriodStatusDto = 'open' | 'closed';

export interface PeriodDto {
  id: string;
  periodKey: string;
  label: string;
  rangeLabel: string;
  startDate: string;
  endDate: string;
  openingBankBalance: string;
  status: PeriodStatusDto;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BankBalanceDto {
  periodId: string;
  periodKey: string;
  openingBalance: string;
  credits: string;
  debits: string;
  transfersToSavings: string;
  transfersFromSavings: string;
  netTransfers: string;
  balance: string;
  isNegative: boolean;
}

export interface PeriodSummaryDto extends PeriodDto {
  bank: BankBalanceDto;
  transactionCount: number;
}

export interface SetupInitializeResponseDto {
  period: PeriodDto;
  openingBalance: string;
  summary: {
    budgets: number;
    savingsGoals: number;
    wishlistItems: number;
  };
}

export interface AccountSavingsDto {
  goalId: string;
  bucket: 'dream' | 'big' | 'emergency';
  goalStatus: 'active' | 'achieved' | 'archived';
  wishlistItemId: string | null;
}

export interface AccountDto {
  id: string;
  name: string;
  type: 'bank' | 'savings_dream' | 'savings_big' | 'savings_emergency';
  status: 'active' | 'archived';
  currency: 'INR';
  institutionLabel: string | null;
  balance: string;
  isNegative: boolean;
  asOfPeriodId: string | null;
  asOfPeriodKey: string | null;
  savings: AccountSavingsDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionTransferDto {
  id: string;
  bucket: 'dream' | 'big' | 'emergency';
  direction: 'to-savings' | 'from-savings';
  goalId: string;
  fromAccountId: string;
  toAccountId: string;
}

export interface TransactionDto {
  id: string;
  type: 'credit' | 'debit' | 'transfer';
  status: 'posted' | 'reversed' | 'reversal';
  amount: string;
  category: string;
  categoryId: string;
  categoryLabel: string;
  description: string;
  counterparty: string;
  date: string;
  periodId: string;
  periodKey: string;
  periodLabel?: string;
  accountId: string;
  transfer: TransactionTransferDto | null;
  reversalOfId?: string | null;
  reversedByTransactionId?: string | null;
  correctsTransactionId?: string | null;
  correctedByTransactionId?: string | null;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface BudgetWarningDto {
  level: 'none' | 'informational' | 'warning' | 'exhausted' | 'overspending';
  title: string;
  message: string;
}

export interface BudgetDto {
  id: string;
  periodId: string;
  category: string;
  categoryId: string;
  categoryLabel: string;
  limit: string;
  spent: string;
  remaining: string;
  percentageUsed: number;
  ratio: number;
  status: 'normal' | 'approaching' | 'exhausted' | 'overspent';
  warningLevel: 'none' | 'informational' | 'warning' | 'exhausted' | 'overspending';
  overspentBy: string;
  warning: BudgetWarningDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface SavingsGoalDto {
  id: string;
  accountId: string;
  bucket: 'dream' | 'big' | 'emergency';
  title: string;
  status: 'active' | 'achieved' | 'archived';
  target: string | null;
  balance: string;
  remainingToTarget: string | null;
  progressPercentage: number | null;
  isFullyFunded: boolean;
  wishlistItemId: string | null;
  accountStatus: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface TransferAccountRefDto {
  id: string;
  name: string;
  type: 'bank' | 'savings_dream' | 'savings_big' | 'savings_emergency';
}

export interface SavingsTransferDto {
  id: string;
  transactionId: string;
  contributionId: string;
  periodId: string;
  goalId: string;
  bucket: 'dream' | 'big' | 'emergency';
  direction: 'to-savings' | 'from-savings';
  amount: string;
  date: string;
  note: string;
  transactionStatus: 'posted' | 'reversed' | 'reversal';
  fromAccount: TransferAccountRefDto;
  toAccount: TransferAccountRefDto;
  reversalOfTransferId: string | null;
  createdAt: string;
}

export interface SavingsOverviewDto {
  buckets: { dream: string; big: string; emergency: string; total: string };
  goals: {
    big: SavingsGoalDto | null;
    emergency: SavingsGoalDto | null;
    dreams: SavingsGoalDto[];
  };
  recentTransfers: SavingsTransferDto[];
}

export interface SavingsGoalsResponseDto {
  items: SavingsGoalDto[];
  buckets: { dream: string; big: string; emergency: string; total: string };
}

export interface ContributionDto {
  id: string;
  accountId: string;
  goalId: string;
  periodId: string;
  transactionId: string;
  kind: 'contribution' | 'withdrawal';
  amount: string;
  date: string;
  note: string;
  createdAt: string;
}

export interface WishlistItemDto {
  id: string;
  goalId: string;
  accountId: string;
  name: string;
  price: string;
  saved: string;
  remaining: string;
  progressPercentage: number;
  productUrl: string | null;
  artwork: 'headphones' | 'keyboard' | 'camera' | 'earbuds' | 'lamp' | 'sneakers' | 'generic';
  purchaseStatus: 'saving' | 'ready' | 'purchased';
  goalStatus: 'active' | 'achieved' | 'archived';
  createdAt: string;
  updatedAt: string;
  purchasedAt: string | null;
}

export interface DashboardSummaryDto {
  user: UserDto;
  period: PeriodDto;
  bank: BankBalanceDto;
  summary: {
    openingBankBalance: string;
    credits: string;
    debits: string;
    transfersToSavings: string;
    transfersFromSavings: string;
    netTransfers: string;
    bankBalance: string;
    isBankBalanceNegative: boolean;
    totalSavings: string;
    totalBalance: string;
    savingsBuckets: { dream: string; big: string; emergency: string; total: string };
  };
  budgets: BudgetDto[];
  savings: {
    buckets: { dream: string; big: string; emergency: string; total: string };
    goals: SavingsOverviewDto['goals'];
  };
  recentTransactions: TransactionDto[];
  currentPeriodId: string | null;
  currentPeriodKey: string;
  today: string;
}

export interface TransactionTotalsDto {
  credits: string;
  debits: string;
  transfersToSavings: string;
  transfersFromSavings: string;
  netTransfers: string;
}

export interface TransactionListDataDto {
  items: TransactionDto[];
  totals: TransactionTotalsDto;
}

export interface TransactionCreateDataDto {
  transaction: TransactionDto;
  budget: BudgetDto | null;
  bankBalance: BankBalanceDto;
  warnings: Array<{ code: string; message: string }>;
}

export interface SavingsTransferCreateDataDto {
  transfer: SavingsTransferDto;
  transaction: TransactionDto;
  contribution: ContributionDto;
  bankBalance: BankBalanceDto;
  savings: {
    accountId: string;
    goalId: string;
    bucket: 'dream' | 'big' | 'emergency';
    balance: string;
    goal: SavingsGoalDto;
    wishlistItem: WishlistItemDto | null;
  };
  warnings: Array<{ code: string; message: string }>;
}

export interface WishlistDeleteDataDto {
  removed: true;
  id: string;
  refunded: string;
  refund: {
    transfer: { id: string; bucket: string; direction: string; amount: string; date: string };
    transaction: TransactionDto;
    contribution: ContributionDto;
  } | null;
  bankBalance: BankBalanceDto | null;
  warnings: Array<{ code: string; message: string }>;
  archivedAt: string;
}

export interface CategorySpendDto {
  category: string;
  categoryId: string;
  categoryLabel: string;
  amount: string;
  share: number;
}

export interface MonthlyTrendPointDto {
  periodId: string;
  periodKey: string;
  label: string;
  fullLabel: string;
  credits: string;
  debits: string;
  savingsAdded: string;
  netCashFlow: string;
  savingsBalance: string;
  isCurrent: boolean;
}

export interface MonthlyAnalyticsDto {
  period: PeriodDto;
  periodId: string;
  periodKey: string;
  label: string;
  credits: string;
  debits: string;
  netCashFlow: string;
  savingsAdded: string;
  savingsRate: number;
  spendingByCategory: CategorySpendDto[];
  budgetUtilisation: BudgetDto[];
  trend: MonthlyTrendPointDto[];
}

export interface BudgetsResponseDto {
  period: PeriodDto;
  items: BudgetDto[];
}
