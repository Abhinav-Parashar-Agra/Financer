/**
 * Financer financial contracts.
 *
 * Day 1 rules:
 * - All money is stored as integer paise (₹1 = 100 paise). No floating-point
 *   arithmetic is used for balances.
 * - A financial period runs from the 4th of one month through the 3rd of the
 *   next month.
 * - Internal savings transfers are their own ledger type. They are never
 *   counted as income or expenditure.
 * - Frontend calculations are provisional until a validated backend exists.
 */

export type CurrencyCode = 'INR';

export interface User {
  id: string;
  fullName: string;
  email: string;
  college: string;
  course: string;
  createdAt: string;
}

export interface FinancialPeriod {
  /** Stable id in YYYY-MM form, based on the month in which the period starts. */
  id: string;
  /** Inclusive start date (YYYY-MM-DD). Always the 4th. */
  startDate: string;
  /** Inclusive end date (YYYY-MM-DD). Always the 3rd of the next month. */
  endDate: string;
  /** Human label, e.g. "December 2026". */
  label: string;
  /** Full range label, e.g. "4 Dec 2026 – 3 Jan 2027". */
  rangeLabel: string;
  /** Compact range label, e.g. "4 Dec – 3 Jan". */
  shortLabel: string;
  /** Backend UUID for live API periods (absent in demo data). */
  backendId?: string;
  status?: 'open' | 'closed';
  /** Backend-confirmed period figures (live only). */
  openingBankPaise?: number;
  closingBankPaise?: number;
  netTransfersPaise?: number;
  transactionCount?: number;
}

export interface Account {
  id: string;
  name: string;
  kind: 'bank';
  currency: CurrencyCode;
  /** Display-only label for the fictional demo institution. */
  institutionLabel: string;
  /** Live API balance snapshot (optional; demo data keeps balances in the ledger). */
  balancePaise?: number;
  asOfPeriodKey?: string;
  status?: 'active' | 'archived';
}

export interface OpeningBalance {
  id: string;
  accountId: string;
  periodId: string;
  /** Fixed snapshot at the start of the financial period. */
  amountPaise: number;
  recordedAt: string;
  note: string;
}

export type TransactionType = 'credit' | 'debit' | 'transfer';

export type BudgetCategory =
  | 'zomato'
  | 'canteen'
  | 'shopping'
  | 'travel'
  | 'entertainment'
  | 'miscellaneous';

export type IncomeCategory = 'allowance' | 'freelance' | 'refund' | 'gift';

export type TransactionCategory = BudgetCategory | IncomeCategory | 'internal-transfer';

export type SavingsBucketId = 'dream' | 'big' | 'emergency';

export interface TransferReference {
  bucket: SavingsBucketId;
  /** Whether money moved from the bank into savings, or back out. */
  direction: 'to-savings' | 'from-savings';
  goalId?: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  /** Always a positive integer amount in paise. Direction is carried by `type`. */
  amountPaise: number;
  category: TransactionCategory;
  description: string;
  /** Sender for credits, merchant/recipient for debits, bucket for transfers. */
  counterparty: string;
  /** ISO timestamp with the +05:30 offset used by the demo ledger. */
  occurredAt: string;
  /** Financial period this entry belongs to. */
  periodId: string;
  accountId: string;
  /** Present only for internal transfers. */
  transfer?: TransferReference;
  createdAt: string;
}

export type BudgetStatus = 'normal' | 'approaching' | 'exhausted' | 'overspent';

export interface BudgetServerProgress {
  spentPaise: number;
  remainingPaise: number;
  ratio: number;
  status: BudgetStatus;
  warningLevel?: string;
  warning?: { level: string; title: string; message: string } | null;
  percentageUsed?: number;
  overspentByPaise?: number;
}

export interface Budget {
  id: string;
  periodId: string;
  category: BudgetCategory;
  limitPaise: number;
  /** Authoritative backend progress for live data; absent in demo data. */
  serverProgress?: BudgetServerProgress;
}

export interface BudgetProgress {
  budget: Budget;
  spentPaise: number;
  remainingPaise: number;
  /** spent / limit. May exceed 1 when overspent. */
  ratio: number;
  status: BudgetStatus;
  /** Backend warning level when available (70 / 90 / 100 / over detail). */
  warningLevel?: string;
  /** Human-readable backend warning message, when present. */
  warningMessage?: string;
  overspentByPaise?: number;
}

/** Ledger-level record of money moving between the bank and a savings bucket. */
export interface Transfer {
  id: string;
  transactionId: string;
  contributionId: string;
  from: 'bank' | SavingsBucketId;
  to: 'bank' | SavingsBucketId;
  amountPaise: number;
  occurredAt: string;
  periodId: string;
  goalId?: string;
}

export type ContributionKind = 'contribution' | 'withdrawal';

export interface SavingsContribution {
  id: string;
  bucket: SavingsBucketId;
  /** Set for Dream Savings contributions tied to a specific dream. */
  goalId?: string;
  /** Always positive. `kind` carries the direction. */
  amountPaise: number;
  kind: ContributionKind;
  occurredAt: string;
  periodId: string;
  note: string;
}

export type DreamArtwork =
  | 'headphones'
  | 'keyboard'
  | 'camera'
  | 'earbuds'
  | 'lamp'
  | 'sneakers'
  | 'generic';

export type DreamPurchaseStatus = 'saving' | 'ready' | 'purchased';

export interface WishlistItem {
  id: string;
  name: string;
  pricePaise: number;
  savedPaise: number;
  productUrl?: string;
  /** Built-in local placeholder artwork. No external image URLs are fetched. */
  artwork: DreamArtwork;
  purchaseStatus: DreamPurchaseStatus;
  createdAt: string;
  purchasedAt?: string;
}

export interface SavingsGoal {
  /** Demo uses stable slugs; live API uses UUIDs. Treat as opaque. */
  id: string;
  bucket: 'big' | 'emergency';
  name: string;
  /** Emergency Savings intentionally has no target. */
  targetPaise: number | null;
  openedAt: string;
}

export interface UserPreferences {
  /** In-app budget threshold warnings (70%, 90%, 100%, over limit). */
  budgetAlerts: boolean;
  /** In-app milestone when a wishlist dream becomes fully funded. */
  goalMilestones: boolean;
  /** Minimise transitions and chart animations inside the app. */
  reduceMotion: boolean;
}

export type FinanceDataSource = 'demo' | 'live';

export interface FinanceState {
  user: User;
  account: Account;
  periods: FinancialPeriod[];
  openingBalances: OpeningBalance[];
  transactions: Transaction[];
  budgets: Budget[];
  wishlist: WishlistItem[];
  contributions: SavingsContribution[];
  transfers: Transfer[];
  goals: SavingsGoal[];
  preferences: UserPreferences;
  selectedPeriodId: string;
  /** 'demo' for in-memory sample data; 'live' for backend-confirmed data. */
  dataSource?: FinanceDataSource;
  /** Backend period key that contains today (defaults to the latest period). */
  currentPeriodId?: string;
  /** Today in the user's timezone from the backend (demo uses DEMO_TODAY). */
  today?: string;
  /** Backend-authoritative financial summaries keyed by periodKey (live only). */
  serverSummaries?: Record<string, FinancialSummary>;
  /** Backend-authoritative current savings bucket balances (live only). */
  serverBuckets?: BucketBalances;
  /** Backend-authoritative analytics for the selected period (live only). */
  serverAnalytics?: MonthlyAnalytics;
  /** Backend-authoritative trend ending at the selected period (live only). */
  serverTrend?: MonthlyTrendPoint[];
}

export interface PeriodTotals {
  creditsPaise: number;
  debitsPaise: number;
  transfersToSavingsPaise: number;
  transfersFromSavingsPaise: number;
  netTransfersPaise: number;
}

export interface FinancialSummary extends PeriodTotals {
  openingBankPaise: number;
  bankBalancePaise: number;
  totalSavingsPaise: number;
  totalBalancePaise: number;
}

export interface BucketBalances {
  dream: number;
  big: number;
  emergency: number;
  total: number;
}

export interface MonthlyTrendPoint {
  periodId: string;
  label: string;
  fullLabel: string;
  creditsPaise: number;
  debitsPaise: number;
  savingsAddedPaise: number;
  savingsBalancePaise: number;
  isCurrent: boolean;
}

export interface CategorySpend {
  category: BudgetCategory;
  amountPaise: number;
  share: number;
}

export interface MonthlyAnalytics {
  periodId: string;
  label: string;
  creditsPaise: number;
  debitsPaise: number;
  savingsAddedPaise: number;
  netCashFlowPaise: number;
  /** Share of credits moved into savings, as a fraction (0–1+). */
  savingsRate: number;
  spendingByCategory: CategorySpend[];
}

export interface NewCreditOrDebitInput {
  type: 'credit' | 'debit';
  amountPaise: number;
  category: TransactionCategory;
  description: string;
  counterparty: string;
  date: string;
  periodId: string;
}

export interface NewTransferInput {
  type: 'transfer';
  amountPaise: number;
  destination: SavingsBucketId;
  goalId?: string;
  description: string;
  date: string;
  periodId: string;
}

export type NewTransactionInput = NewCreditOrDebitInput | NewTransferInput;

export interface ContributionInput {
  bucket: SavingsBucketId;
  goalId?: string;
  amountPaise: number;
  /** YYYY-MM-DD */
  date: string;
  note: string;
}

export interface WithdrawalInput {
  amountPaise: number;
  /** YYYY-MM-DD */
  date: string;
  note: string;
}

export interface DreamDraft {
  name: string;
  pricePaise: number;
  productUrl?: string;
  artwork: DreamArtwork;
}

export interface SetupInitializeInput {
  periodKey: string;
  openingBalancePaise: number;
  budgets: Array<{ category: BudgetCategory; limitPaise: number }>;
  bigSavingsTargetPaise: number | null;
  emergencyFund: boolean;
  wishlist: Array<{ name: string; pricePaise: number; productUrl?: string; artwork: DreamArtwork }>;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  /** Stable backend error code when available (e.g. PERIOD_CLOSED). */
  code?: string;
  /** Field-level validation messages keyed by request field name. */
  fieldErrors?: Record<string, string>;
  /** True when retrying with the same input/idempotency key is meaningful. */
  retryable?: boolean;
}

export interface MutationOptions {
  /** Caller-owned idempotency key, reused across retries of the same submission. */
  idempotencyKey?: string;
}

export interface TransactionMetadataInput {
  description?: string;
  counterparty?: string;
  category?: TransactionCategory;
}

export interface TransactionCorrectInput {
  reason: string;
  amountPaise?: number;
  category?: TransactionCategory;
  description?: string;
  counterparty?: string;
  date?: string;
}

export interface AddTransactionResult extends ActionResult {
  warnings?: Array<{ title: string; message: string }>;
}
