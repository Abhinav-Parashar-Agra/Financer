import {
  BUDGET_CATEGORIES,
  DEFAULT_BUDGET_LIMITS_PAISE,
} from '@/data/demo/categories';
import type {
  Account,
  Budget,
  FinanceState,
  FinancialPeriod,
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
import {
  buildFinancialPeriod,
  periodIdForDateString,
  periodLabel,
  periodMonthShort,
} from '@/utils/financialPeriods';
import { occurredAtFromDateInput } from '@/utils/format';

/**
 * ─────────────────────────────────────────────────────────────
 * FICTIONAL DEMO DATASET — Day 1
 * ─────────────────────────────────────────────────────────────
 * Everything below is sample data created for product demonstration.
 * It is not real financial information. It lives only in browser
 * memory and is reset on refresh. Do not add personal transactions,
 * real balances or account numbers to this file.
 */

export const DEMO_TODAY = '2026-12-19';
export const DEMO_CURRENT_PERIOD_ID = '2026-12';
export const DEMO_PERIOD_IDS = ['2026-09', '2026-10', '2026-11', '2026-12'] as const;

export const DEMO_PERIODS: FinancialPeriod[] = DEMO_PERIOD_IDS.map(buildFinancialPeriod);
export const DEMO_CURRENT_PERIOD: FinancialPeriod =
  DEMO_PERIODS[DEMO_PERIODS.length - 1];

export const DEMO_USER: User = {
  id: 'user-demo-aarav',
  fullName: 'Aarav Mehta',
  email: 'aarav.mehta@example.com',
  college: 'Sunrise Institute of Technology (demo)',
  course: 'B.Tech, Computer Science · 3rd year',
  createdAt: '2026-07-01T09:00:00+05:30',
};

export const DEMO_ACCOUNT: Account = {
  id: 'acc-demo-bank',
  name: 'Student Savings Account',
  kind: 'bank',
  currency: 'INR',
  institutionLabel: 'Demo Bank · Fictional',
};

export const DEMO_PREFERENCES: UserPreferences = {
  budgetAlerts: true,
  goalMilestones: true,
  reduceMotion: false,
};

export const DEMO_GOALS: SavingsGoal[] = [
  {
    id: 'big-savings',
    bucket: 'big',
    name: 'Big Savings',
    targetPaise: 60_000 * 100,
    openedAt: '2026-07-04T00:00:00+05:30',
  },
  {
    id: 'emergency-fund',
    bucket: 'emergency',
    name: 'Emergency Fund',
    // Emergency Savings deliberately has no target and no deadline.
    targetPaise: null,
    openedAt: '2026-07-04T00:00:00+05:30',
  },
];

const rupee = (amount: number) => amount * 100;

/* ── Opening balance snapshots (fixed at the start of each period) ───────── */

const OPENING_BANK_RUPEES: Record<string, number> = {
  '2026-09': 12_500,
  '2026-10': 19_650,
  '2026-11': 29_950,
  '2026-12': 36_900,
};

export const DEMO_OPENING_BALANCES: OpeningBalance[] = DEMO_PERIOD_IDS.map(
  (periodId) => {
    const period = buildFinancialPeriod(periodId);
    return {
      id: `ob-${periodId}`,
      accountId: DEMO_ACCOUNT.id,
      periodId,
      amountPaise: rupee(OPENING_BANK_RUPEES[periodId]),
      recordedAt: `${period.startDate}T00:00:00+05:30`,
      note: 'Opening bank balance snapshot',
    };
  },
);

/* ── Monthly budgets (same plan for each demo period) ───────────────────── */

export const DEMO_BUDGETS: Budget[] = DEMO_PERIOD_IDS.flatMap((periodId) =>
  BUDGET_CATEGORIES.map((category) => ({
    id: `budget-${periodId}-${category}`,
    periodId,
    category,
    limitPaise: DEFAULT_BUDGET_LIMITS_PAISE[category],
  })),
);

/* ── Wishlist / Dream Board ─────────────────────────────────────────────── */

export const DEMO_WISHLIST: WishlistItem[] = [
  {
    id: 'dream-sony-xm5',
    name: 'Sony WH-1000XM5 Headphones',
    pricePaise: rupee(29_990),
    savedPaise: rupee(6_800),
    productUrl: 'https://www.example.com/products/sony-wh1000xm5',
    artwork: 'headphones',
    purchaseStatus: 'saving',
    createdAt: '2026-07-10T10:00:00+05:30',
  },
  {
    id: 'dream-keychron-k2',
    name: 'Keychron K2 Mechanical Keyboard',
    pricePaise: rupee(8_999),
    savedPaise: rupee(3_200),
    productUrl: 'https://www.example.com/products/keychron-k2',
    artwork: 'keyboard',
    purchaseStatus: 'saving',
    createdAt: '2026-09-18T10:00:00+05:30',
  },
  {
    id: 'dream-instax-mini',
    name: 'Fujifilm Instax Mini 12',
    pricePaise: rupee(7_499),
    savedPaise: rupee(1_600),
    productUrl: 'https://www.example.com/products/fujifilm-instax-mini-12',
    artwork: 'camera',
    purchaseStatus: 'saving',
    createdAt: '2026-10-20T10:00:00+05:30',
  },
  {
    id: 'dream-earbuds',
    name: 'Noise-Cancelling Earbuds',
    pricePaise: rupee(4_999),
    savedPaise: rupee(800),
    productUrl: 'https://www.example.com/products/wireless-earbuds',
    artwork: 'earbuds',
    purchaseStatus: 'saving',
    createdAt: '2026-11-16T10:00:00+05:30',
  },
];

/* ── Savings contribution & withdrawal history ──────────────────────────── */

interface ContributionSeed {
  id: string;
  bucket: SavingsContribution['bucket'];
  goalId?: string;
  amount: number;
  kind?: SavingsContribution['kind'];
  date: string;
  time: string;
  note: string;
}

const CONTRIBUTION_SEEDS: ContributionSeed[] = [
  // Dream Savings — Sony WH-1000XM5 (total ₹6,800)
  { id: 'con-d01', bucket: 'dream', goalId: 'dream-sony-xm5', amount: 1_000, date: '2026-07-12', time: '10:05', note: 'Headphones fund' },
  { id: 'con-d02', bucket: 'dream', goalId: 'dream-sony-xm5', amount: 1_200, date: '2026-08-14', time: '10:10', note: 'Headphones fund' },
  { id: 'con-d03', bucket: 'dream', goalId: 'dream-sony-xm5', amount: 800, date: '2026-09-10', time: '10:00', note: 'Headphones fund' },
  { id: 'con-d04', bucket: 'dream', goalId: 'dream-keychron-k2', amount: 600, date: '2026-09-22', time: '18:15', note: 'Keyboard fund' },
  { id: 'con-d05', bucket: 'dream', goalId: 'dream-sony-xm5', amount: 700, date: '2026-10-09', time: '10:20', note: 'Headphones fund' },
  { id: 'con-d06', bucket: 'dream', goalId: 'dream-keychron-k2', amount: 1_000, date: '2026-10-18', time: '12:30', note: 'Keyboard fund' },
  { id: 'con-d07', bucket: 'dream', goalId: 'dream-instax-mini', amount: 400, date: '2026-10-24', time: '11:10', note: 'Camera fund' },
  { id: 'con-d08', bucket: 'dream', goalId: 'dream-instax-mini', amount: 700, date: '2026-11-09', time: '11:15', note: 'Camera fund' },
  { id: 'con-d09', bucket: 'dream', goalId: 'dream-keychron-k2', amount: 600, date: '2026-11-12', time: '17:40', note: 'Keyboard fund' },
  { id: 'con-d10', bucket: 'dream', goalId: 'dream-sony-xm5', amount: 600, date: '2026-11-15', time: '10:30', note: 'Headphones fund' },
  { id: 'con-d11', bucket: 'dream', goalId: 'dream-earbuds', amount: 800, date: '2026-11-21', time: '12:00', note: 'Earbuds fund' },
  { id: 'con-d12', bucket: 'dream', goalId: 'dream-sony-xm5', amount: 1_000, date: '2026-12-06', time: '10:15', note: 'Headphones fund' },
  { id: 'con-d13', bucket: 'dream', goalId: 'dream-keychron-k2', amount: 700, date: '2026-12-11', time: '18:00', note: 'Keyboard fund' },
  { id: 'con-d14', bucket: 'dream', goalId: 'dream-sony-xm5', amount: 1_500, date: '2026-12-15', time: '10:30', note: 'Headphones fund' },
  { id: 'con-d15', bucket: 'dream', goalId: 'dream-instax-mini', amount: 500, date: '2026-12-15', time: '10:31', note: 'Camera fund' },
  { id: 'con-d16', bucket: 'dream', goalId: 'dream-keychron-k2', amount: 300, date: '2026-12-18', time: '12:20', note: 'Keyboard fund' },

  // Big Savings (total ₹16,500, target ₹60,000)
  { id: 'con-b01', bucket: 'big', amount: 1_500, date: '2026-07-08', time: '09:00', note: 'Monthly big-goal contribution' },
  { id: 'con-b02', bucket: 'big', amount: 2_000, date: '2026-08-10', time: '09:00', note: 'Monthly big-goal contribution' },
  { id: 'con-b03', bucket: 'big', amount: 2_500, date: '2026-09-07', time: '09:10', note: 'Monthly big-goal contribution' },
  { id: 'con-b04', bucket: 'big', amount: 4_000, date: '2026-10-07', time: '09:20', note: 'Freelance payout share' },
  { id: 'con-b05', bucket: 'big', amount: 4_500, date: '2026-11-06', time: '09:15', note: 'Monthly big-goal contribution' },
  { id: 'con-b06', bucket: 'big', amount: 1_200, date: '2026-12-07', time: '09:30', note: 'Monthly big-goal contribution' },
  { id: 'con-b07', bucket: 'big', amount: 800, date: '2026-12-17', time: '09:15', note: 'Leftover allowance top-up' },

  // Emergency Fund (contributions ₹20,300 − withdrawals ₹2,000 = ₹18,300)
  { id: 'con-e01', bucket: 'emergency', amount: 4_000, date: '2026-07-05', time: '10:00', note: 'Starting the safety net' },
  { id: 'con-e02', bucket: 'emergency', amount: 3_000, date: '2026-08-06', time: '10:00', note: 'Monthly safety top-up' },
  { id: 'con-e03', bucket: 'emergency', amount: 3_500, date: '2026-09-05', time: '10:05', note: 'Monthly safety top-up' },
  { id: 'con-e04', bucket: 'emergency', amount: 2_800, date: '2026-10-12', time: '10:10', note: 'Monthly safety top-up' },
  { id: 'con-w01', bucket: 'emergency', amount: 2_000, kind: 'withdrawal', date: '2026-10-20', time: '16:45', note: 'Clinic visit & medicines' },
  { id: 'con-e05', bucket: 'emergency', amount: 4_000, date: '2026-11-08', time: '10:20', note: 'Monthly safety top-up' },
  { id: 'con-e06', bucket: 'emergency', amount: 1_500, date: '2026-12-05', time: '10:00', note: 'Start-of-cycle safety buffer' },
  { id: 'con-e07', bucket: 'emergency', amount: 1_500, date: '2026-12-14', time: '09:00', note: 'Mid-cycle top-up' },
];

export const DEMO_CONTRIBUTIONS: SavingsContribution[] = CONTRIBUTION_SEEDS.map((seed) => ({
  id: seed.id,
  bucket: seed.bucket,
  goalId: seed.goalId,
  amountPaise: rupee(seed.amount),
  kind: seed.kind ?? 'contribution',
  occurredAt: occurredAtFromDateInput(seed.date, seed.time),
  periodId: periodIdForDateString(seed.date),
  note: seed.note,
}));

/* ── Credit & debit transaction seeds ───────────────────────────────────── */

interface LedgerSeed {
  id: string;
  type: 'credit' | 'debit';
  category: TransactionCategory;
  description: string;
  counterparty: string;
  amount: number;
  date: string;
  time: string;
}

const LEDGER_SEEDS: LedgerSeed[] = [
  // ── September 2026 period (4 Sep – 3 Oct): credits ₹25,000, debits ₹10,450
  { id: 'sep-c1', type: 'credit', category: 'allowance', description: 'Monthly allowance', counterparty: 'Papa', amount: 25_000, date: '2026-09-05', time: '09:10' },
  { id: 'sep-d0', type: 'debit', category: 'travel', description: 'Monthly bus pass', counterparty: 'City Bus', amount: 1_200, date: '2026-09-05', time: '08:20' },
  { id: 'sep-d1', type: 'debit', category: 'zomato', description: 'Sunday biryani bowl', counterparty: 'Zomato', amount: 420, date: '2026-09-06', time: '21:40' },
  { id: 'sep-d2', type: 'debit', category: 'canteen', description: 'Canteen lunch with batchmates', counterparty: 'Campus canteen', amount: 420, date: '2026-09-05', time: '13:05' },
  { id: 'sep-d3', type: 'debit', category: 'shopping', description: 'Backpack for semester', counterparty: 'Amazon', amount: 1_299, date: '2026-09-08', time: '12:20' },
  { id: 'sep-d4', type: 'debit', category: 'canteen', description: 'Snacks after lab', counterparty: 'Campus canteen', amount: 360, date: '2026-09-09', time: '17:30' },
  { id: 'sep-d5', type: 'debit', category: 'miscellaneous', description: 'Lab manual & printouts', counterparty: 'Campus Xerox', amount: 1_499, date: '2026-09-11', time: '15:10' },
  { id: 'sep-d6', type: 'debit', category: 'shopping', description: 'Water bottle & lunchbox', counterparty: 'Flipkart', amount: 599, date: '2026-09-12', time: '16:45' },
  { id: 'sep-d7', type: 'debit', category: 'zomato', description: 'Late-night momos', counterparty: 'Zomato', amount: 280, date: '2026-09-13', time: '22:15' },
  { id: 'sep-d8', type: 'debit', category: 'canteen', description: 'Hostel farewell treat', counterparty: 'Campus canteen', amount: 780, date: '2026-09-15', time: '19:50' },
  { id: 'sep-d9', type: 'debit', category: 'entertainment', description: 'Campus fest concert pass', counterparty: 'Cultural Fest', amount: 900, date: '2026-09-19', time: '18:00' },
  { id: 'sep-d10', type: 'debit', category: 'zomato', description: 'Pizza study break', counterparty: 'Zomato', amount: 540, date: '2026-09-20', time: '20:30' },
  { id: 'sep-d11', type: 'debit', category: 'travel', description: 'Auto to railway station', counterparty: 'Auto', amount: 500, date: '2026-09-21', time: '07:35' },
  { id: 'sep-d12', type: 'debit', category: 'miscellaneous', description: 'Laundry pickup', counterparty: 'UClean', amount: 401, date: '2026-09-22', time: '10:25' },
  { id: 'sep-d13', type: 'debit', category: 'shopping', description: 'Phone case & cable', counterparty: 'Amazon', amount: 502, date: '2026-09-25', time: '11:15' },
  { id: 'sep-d14', type: 'debit', category: 'entertainment', description: 'Gaming top-up', counterparty: 'Steam', amount: 450, date: '2026-09-27', time: '22:10' },
  { id: 'sep-d15', type: 'debit', category: 'entertainment', description: 'Movie rental', counterparty: 'Prime Video', amount: 300, date: '2026-09-29', time: '21:00' },

  // ── October 2026 period (4 Oct – 3 Nov): credits ₹29,800, debits ₹12,600
  { id: 'oct-c1', type: 'credit', category: 'allowance', description: 'Monthly allowance', counterparty: 'Papa', amount: 25_000, date: '2026-10-05', time: '09:05' },
  { id: 'oct-d1', type: 'debit', category: 'travel', description: 'Metro card recharge', counterparty: 'Delhi Metro', amount: 500, date: '2026-10-06', time: '08:25' },
  { id: 'oct-d2', type: 'debit', category: 'canteen', description: 'Lunch after practical', counterparty: 'Campus canteen', amount: 420, date: '2026-10-06', time: '13:15' },
  { id: 'oct-d3', type: 'debit', category: 'zomato', description: 'Family pizza night', counterparty: 'Zomato', amount: 650, date: '2026-10-08', time: '20:40' },
  { id: 'oct-d4', type: 'debit', category: 'miscellaneous', description: 'Stationery & printouts', counterparty: 'Campus Xerox', amount: 999, date: '2026-10-09', time: '14:40' },
  { id: 'oct-d5', type: 'debit', category: 'shopping', description: 'Winter hoodie', counterparty: 'Myntra', amount: 1_499, date: '2026-10-10', time: '19:10' },
  { id: 'oct-d6', type: 'debit', category: 'entertainment', description: 'Stand-up comedy show', counterparty: 'Laugh Club', amount: 800, date: '2026-10-11', time: '19:30' },
  { id: 'oct-d7', type: 'debit', category: 'shopping', description: 'Study desk lamp', counterparty: 'Amazon', amount: 899, date: '2026-10-14', time: '11:25' },
  { id: 'oct-d8', type: 'debit', category: 'canteen', description: "Friends' chai break", counterparty: 'Campus canteen', amount: 560, date: '2026-10-15', time: '17:40' },
  { id: 'oct-c2', type: 'credit', category: 'freelance', description: 'Campus poster illustrations', counterparty: 'Design Circle', amount: 4_500, date: '2026-10-16', time: '18:30' },
  { id: 'oct-d9', type: 'debit', category: 'zomato', description: 'Hostel dinner order', counterparty: 'Zomato', amount: 720, date: '2026-10-17', time: '21:20' },
  { id: 'oct-d10', type: 'debit', category: 'entertainment', description: 'Gaming season pass', counterparty: 'Steam', amount: 500, date: '2026-10-19', time: '22:00' },
  { id: 'oct-d11', type: 'debit', category: 'travel', description: 'Train ticket home', counterparty: 'IRCTC', amount: 1_100, date: '2026-10-21', time: '07:50' },
  { id: 'oct-c3', type: 'credit', category: 'refund', description: 'UPI cashback', counterparty: 'Demo Bank', amount: 300, date: '2026-10-22', time: '12:10' },
  { id: 'oct-d12', type: 'debit', category: 'travel', description: 'Cab share to station', counterparty: 'Uber', amount: 600, date: '2026-10-22', time: '06:35' },
  { id: 'oct-d13', type: 'debit', category: 'miscellaneous', description: 'Laundry pickup', counterparty: 'UClean', amount: 401, date: '2026-10-23', time: '10:15' },
  { id: 'oct-d14', type: 'debit', category: 'zomato', description: 'Sunday brunch box', counterparty: 'Zomato', amount: 730, date: '2026-10-25', time: '12:30' },
  { id: 'oct-d15', type: 'debit', category: 'miscellaneous', description: 'Mobile recharge', counterparty: 'Jio', amount: 400, date: '2026-10-25', time: '09:45' },
  { id: 'oct-d16', type: 'debit', category: 'shopping', description: 'Sketch pens & journal', counterparty: 'Flipkart', amount: 702, date: '2026-10-26', time: '15:35' },
  { id: 'oct-d17', type: 'debit', category: 'canteen', description: 'Canteen dinner treat', counterparty: 'Campus canteen', amount: 820, date: '2026-10-27', time: '19:55' },
  { id: 'oct-d18', type: 'debit', category: 'entertainment', description: 'Movie night rental', counterparty: 'Prime Video', amount: 300, date: '2026-10-28', time: '21:15' },

  // ── November 2026 period (4 Nov – 3 Dec): credits ₹32,450, debits ₹14,300
  { id: 'nov-c1', type: 'credit', category: 'allowance', description: 'Monthly allowance', counterparty: 'Papa', amount: 25_000, date: '2026-11-05', time: '09:00' },
  { id: 'nov-d1', type: 'debit', category: 'canteen', description: 'Chai & samosa', counterparty: 'Campus canteen', amount: 300, date: '2026-11-06', time: '17:15' },
  { id: 'nov-d2', type: 'debit', category: 'zomato', description: 'Exam-week biryani', counterparty: 'Zomato', amount: 540, date: '2026-11-08', time: '21:30' },
  { id: 'nov-d3', type: 'debit', category: 'travel', description: 'Metro card recharge', counterparty: 'Delhi Metro', amount: 300, date: '2026-11-10', time: '08:40' },
  { id: 'nov-d4', type: 'debit', category: 'shopping', description: 'Puffer jacket', counterparty: 'Myntra', amount: 1_799, date: '2026-11-11', time: '18:40' },
  { id: 'nov-d5', type: 'debit', category: 'canteen', description: 'Lunch with seniors', counterparty: 'Campus canteen', amount: 450, date: '2026-11-13', time: '13:20' },
  { id: 'nov-d6', type: 'debit', category: 'entertainment', description: 'Campus fest concert pass', counterparty: 'Cultural Fest', amount: 1_200, date: '2026-11-14', time: '19:00' },
  { id: 'nov-d7', type: 'debit', category: 'zomato', description: 'Pizza with project team', counterparty: 'Zomato', amount: 610, date: '2026-11-16', time: '20:50' },
  { id: 'nov-c2', type: 'credit', category: 'freelance', description: 'Event identity design', counterparty: 'Campus E-Cell', amount: 7_200, date: '2026-11-17', time: '19:10' },
  { id: 'nov-d8', type: 'debit', category: 'miscellaneous', description: 'Semester exam fee', counterparty: 'College accounts', amount: 1_200, date: '2026-11-18', time: '11:05' },
  { id: 'nov-d9', type: 'debit', category: 'shopping', description: 'Running shoes', counterparty: 'Flipkart', amount: 1_299, date: '2026-11-19', time: '14:20' },
  { id: 'nov-d10', type: 'debit', category: 'canteen', description: 'Canteen treat', counterparty: 'Campus canteen', amount: 600, date: '2026-11-20', time: '18:30' },
  { id: 'nov-d11', type: 'debit', category: 'entertainment', description: 'Arcade night', counterparty: 'GameZone', amount: 600, date: '2026-11-21', time: '20:25' },
  { id: 'nov-d12', type: 'debit', category: 'zomato', description: 'Late-night burger meal', counterparty: 'Zomato', amount: 700, date: '2026-11-22', time: '23:05' },
  { id: 'nov-d13', type: 'debit', category: 'miscellaneous', description: 'Mobile recharge', counterparty: 'Jio', amount: 500, date: '2026-11-23', time: '09:30' },
  { id: 'nov-c3', type: 'credit', category: 'refund', description: 'Bill cashback', counterparty: 'Demo Bank', amount: 250, date: '2026-11-24', time: '11:30' },
  { id: 'nov-d14', type: 'debit', category: 'shopping', description: 'Books & notebooks', counterparty: 'Amazon', amount: 802, date: '2026-11-25', time: '12:35' },
  { id: 'nov-d15', type: 'debit', category: 'travel', description: 'Bus ticket home', counterparty: 'State Roadways', amount: 900, date: '2026-11-27', time: '07:25' },
  { id: 'nov-d16', type: 'debit', category: 'zomato', description: 'Momos & shakes', counterparty: 'Zomato', amount: 500, date: '2026-11-28', time: '21:55' },
  { id: 'nov-d17', type: 'debit', category: 'travel', description: 'Auto fare', counterparty: 'Auto', amount: 450, date: '2026-11-28', time: '08:15' },
  { id: 'nov-d18', type: 'debit', category: 'entertainment', description: 'Game DLC', counterparty: 'Steam', amount: 350, date: '2026-11-29', time: '22:40' },
  { id: 'nov-d19', type: 'debit', category: 'canteen', description: 'Post-exam snacks', counterparty: 'Campus canteen', amount: 600, date: '2026-11-30', time: '16:45' },
  { id: 'nov-d20', type: 'debit', category: 'miscellaneous', description: 'Medicines & thermometer', counterparty: 'Apollo Pharmacy', amount: 600, date: '2026-11-30', time: '19:15' },

  // ── December 2026 period (4 Dec – 3 Jan): credits ₹33,920, debits ₹12,110
  { id: 'dec-c1', type: 'credit', category: 'allowance', description: 'Monthly allowance', counterparty: 'Papa', amount: 25_000, date: '2026-12-05', time: '09:15' },
  { id: 'dec-d01', type: 'debit', category: 'canteen', description: 'Lunch with friends', counterparty: 'Campus canteen', amount: 240, date: '2026-12-05', time: '13:10' },
  { id: 'dec-d02', type: 'debit', category: 'zomato', description: 'Late-night biryani order', counterparty: 'Zomato', amount: 460, date: '2026-12-06', time: '23:10' },
  { id: 'dec-d03', type: 'debit', category: 'miscellaneous', description: 'Mobile recharge', counterparty: 'Jio', amount: 299, date: '2026-12-06', time: '11:00' },
  { id: 'dec-d04', type: 'debit', category: 'shopping', description: 'Oversized hoodie', counterparty: 'Myntra', amount: 1_799, date: '2026-12-07', time: '19:20' },
  { id: 'dec-d05', type: 'debit', category: 'canteen', description: 'Chai & bread pakoda', counterparty: 'Campus canteen', amount: 160, date: '2026-12-08', time: '10:40' },
  { id: 'dec-d06', type: 'debit', category: 'entertainment', description: 'Movie night — IMAX', counterparty: 'PVR Cinemas', amount: 680, date: '2026-12-08', time: '20:10' },
  { id: 'dec-d07', type: 'debit', category: 'travel', description: 'Metro card recharge', counterparty: 'Delhi Metro', amount: 500, date: '2026-12-09', time: '08:30' },
  { id: 'dec-d08', type: 'debit', category: 'zomato', description: 'Paneer wrap combo', counterparty: 'Zomato', amount: 320, date: '2026-12-09', time: '20:15' },
  { id: 'dec-d09', type: 'debit', category: 'canteen', description: 'Rajma chawal thali', counterparty: 'Campus canteen', amount: 280, date: '2026-12-10', time: '13:25' },
  { id: 'dec-d10', type: 'debit', category: 'miscellaneous', description: 'Photocopy of notes', counterparty: 'Campus Xerox', amount: 80, date: '2026-12-10', time: '15:35' },
  { id: 'dec-d11', type: 'debit', category: 'shopping', description: 'Study desk lamp', counterparty: 'Amazon', amount: 849, date: '2026-12-11', time: '16:05' },
  { id: 'dec-c2', type: 'credit', category: 'freelance', description: 'Landing page design', counterparty: 'Studio Nine', amount: 8_500, date: '2026-12-12', time: '18:40' },
  { id: 'dec-d12', type: 'debit', category: 'zomato', description: 'Study-night pizza', counterparty: 'Zomato', amount: 640, date: '2026-12-12', time: '21:30' },
  { id: 'dec-d13', type: 'debit', category: 'canteen', description: 'Cold coffee & fries', counterparty: 'Campus canteen', amount: 190, date: '2026-12-13', time: '17:20' },
  { id: 'dec-d14', type: 'debit', category: 'entertainment', description: 'Spotify Student plan', counterparty: 'Spotify', amount: 119, date: '2026-12-13', time: '12:00' },
  { id: 'dec-d15', type: 'debit', category: 'travel', description: 'Cab back to hostel', counterparty: 'Uber', amount: 260, date: '2026-12-14', time: '18:15' },
  { id: 'dec-d16', type: 'debit', category: 'miscellaneous', description: 'Laundry pickup', counterparty: 'UClean', amount: 240, date: '2026-12-14', time: '10:20' },
  { id: 'dec-d17', type: 'debit', category: 'zomato', description: 'Cold coffee & sandwich', counterparty: 'Zomato', amount: 330, date: '2026-12-15', time: '17:45' },
  { id: 'dec-d18', type: 'debit', category: 'entertainment', description: 'Bowling with hostel crew', counterparty: 'Bling Bowling', amount: 712, date: '2026-12-15', time: '19:40' },
  { id: 'dec-d19', type: 'debit', category: 'canteen', description: 'Batch lunch treat', counterparty: 'Campus canteen', amount: 420, date: '2026-12-16', time: '13:00' },
  { id: 'dec-d20', type: 'debit', category: 'travel', description: 'Home trip train ticket', counterparty: 'IRCTC', amount: 1_240, date: '2026-12-16', time: '07:45' },
  { id: 'dec-c3', type: 'credit', category: 'refund', description: 'UPI cashback', counterparty: 'Demo Bank', amount: 420, date: '2026-12-16', time: '11:20' },
  { id: 'dec-d21', type: 'debit', category: 'shopping', description: 'Running shoes', counterparty: 'Flipkart', amount: 952, date: '2026-12-17', time: '14:30' },
  { id: 'dec-d22', type: 'debit', category: 'canteen', description: 'Brunch after lab', counterparty: 'Campus canteen', amount: 250, date: '2026-12-18', time: '11:10' },
  { id: 'dec-d23', type: 'debit', category: 'entertainment', description: 'Indie game bundle', counterparty: 'Steam', amount: 229, date: '2026-12-18', time: '16:25' },
  { id: 'dec-d24', type: 'debit', category: 'zomato', description: 'Momos craving', counterparty: 'Zomato', amount: 300, date: '2026-12-18', time: '22:05' },
  { id: 'dec-d25', type: 'debit', category: 'canteen', description: 'Chole bhature breakfast', counterparty: 'Campus canteen', amount: 200, date: '2026-12-19', time: '09:50' },
  { id: 'dec-d26', type: 'debit', category: 'miscellaneous', description: 'Cold medicine & lozenges', counterparty: 'Apollo Pharmacy', amount: 361, date: '2026-12-19', time: '08:15' },
];

const DREAM_GOAL_NAMES: Record<string, string> = {
  'dream-sony-xm5': 'Sony WH-1000XM5 Headphones',
  'dream-keychron-k2': 'Keychron K2 Mechanical Keyboard',
  'dream-instax-mini': 'Fujifilm Instax Mini 12',
  'dream-earbuds': 'Noise-Cancelling Earbuds',
};

const BUCKET_LABELS = {
  dream: 'Dream Savings',
  big: 'Big Savings',
  emergency: 'Emergency Fund',
} as const;

function buildDerivedTransfers(contributions: SavingsContribution[]): {
  transactions: Transaction[];
  transfers: Transfer[];
} {
  const transactions: Transaction[] = [];
  const transfers: Transfer[] = [];

  for (const contribution of contributions) {
    const isWithdrawal = contribution.kind === 'withdrawal';
    const bucketLabel = BUCKET_LABELS[contribution.bucket];
    const dreamName = contribution.goalId
      ? DREAM_GOAL_NAMES[contribution.goalId] ?? bucketLabel
      : bucketLabel;

    const description = isWithdrawal
      ? `Withdrawal from ${bucketLabel}`
      : contribution.bucket === 'dream'
        ? dreamName
        : `${bucketLabel} top-up`;
    const counterparty = isWithdrawal ? DEMO_ACCOUNT.name : bucketLabel;

    const transactionId = `tx-${contribution.id}`;
    transactions.push({
      id: transactionId,
      type: 'transfer',
      amountPaise: contribution.amountPaise,
      category: 'internal-transfer',
      description,
      counterparty,
      occurredAt: contribution.occurredAt,
      periodId: contribution.periodId,
      accountId: DEMO_ACCOUNT.id,
      transfer: {
        bucket: contribution.bucket,
        direction: isWithdrawal ? 'from-savings' : 'to-savings',
        goalId: contribution.goalId,
      },
      createdAt: contribution.occurredAt,
    });

    transfers.push({
      id: `tr-${contribution.id}`,
      transactionId,
      contributionId: contribution.id,
      from: isWithdrawal ? contribution.bucket : 'bank',
      to: isWithdrawal ? 'bank' : contribution.bucket,
      amountPaise: contribution.amountPaise,
      occurredAt: contribution.occurredAt,
      periodId: contribution.periodId,
      goalId: contribution.goalId,
    });
  }

  return { transactions, transfers };
}

const derived = buildDerivedTransfers(DEMO_CONTRIBUTIONS);

export const DEMO_TRANSACTIONS: Transaction[] = [
  ...LEDGER_SEEDS.map((seed) => {
    const occurredAt = occurredAtFromDateInput(seed.date, seed.time);
    return {
      id: `tx-${seed.id}`,
      type: seed.type,
      amountPaise: rupee(seed.amount),
      category: seed.category,
      description: seed.description,
      counterparty: seed.counterparty,
      occurredAt,
      periodId: periodIdForDateString(seed.date),
      accountId: DEMO_ACCOUNT.id,
      createdAt: occurredAt,
    } satisfies Transaction;
  }),
  ...derived.transactions,
];

export const DEMO_TRANSFERS: Transfer[] = derived.transfers;

/**
 * July and August trend points sit before the selectable demo periods.
 * Periods from September onward are computed live from the ledger, so the
 * Analytics charts update when the user adds a transaction or contribution.
 */
const JULY_AUGUST_SEED: Array<{
  periodId: string;
  credits: number;
  debits: number;
  savingsAdded: number;
  savingsBalance: number;
}> = [
  { periodId: '2026-07', credits: 25_000, debits: 9_800, savingsAdded: 6_500, savingsBalance: 6_500 },
  { periodId: '2026-08', credits: 26_200, debits: 10_650, savingsAdded: 6_200, savingsBalance: 12_700 },
];

export const DEMO_BASE_TREND: MonthlyTrendPoint[] = JULY_AUGUST_SEED.map((point) => ({
  periodId: point.periodId,
  label: periodMonthShort(point.periodId),
  fullLabel: periodLabel(point.periodId),
  creditsPaise: rupee(point.credits),
  debitsPaise: rupee(point.debits),
  savingsAddedPaise: rupee(point.savingsAdded),
  savingsBalancePaise: rupee(point.savingsBalance),
  isCurrent: false,
}));

/** Build a fresh, independent copy of the fictional demo state. */
export function createInitialFinanceState(): FinanceState {
  return {
    user: { ...DEMO_USER },
    account: { ...DEMO_ACCOUNT },
    periods: DEMO_PERIODS.map((period) => ({ ...period })),
    openingBalances: DEMO_OPENING_BALANCES.map((item) => ({ ...item })),
    transactions: DEMO_TRANSACTIONS.map((item) => ({
      ...item,
      transfer: item.transfer ? { ...item.transfer } : undefined,
    })),
    budgets: DEMO_BUDGETS.map((item) => ({ ...item })),
    wishlist: DEMO_WISHLIST.map((item) => ({ ...item })),
    contributions: DEMO_CONTRIBUTIONS.map((item) => ({ ...item })),
    transfers: DEMO_TRANSFERS.map((item) => ({ ...item })),
    goals: DEMO_GOALS.map((item) => ({ ...item })),
    preferences: { ...DEMO_PREFERENCES },
    selectedPeriodId: DEMO_CURRENT_PERIOD_ID,
  };
}
