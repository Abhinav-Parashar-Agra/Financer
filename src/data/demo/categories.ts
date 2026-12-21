import type {
  BudgetCategory,
  BudgetStatus,
  IncomeCategory,
  TransactionCategory,
} from '@/types/finance';

export interface CategoryMeta {
  label: string;
  /** Short helper shown in forms and legends. */
  hint: string;
  /** Hex colour used in charts, dots and icon tiles. */
  color: string;
}

export const BUDGET_CATEGORIES: BudgetCategory[] = [
  'zomato',
  'canteen',
  'shopping',
  'travel',
  'entertainment',
  'miscellaneous',
];

export const INCOME_CATEGORIES: IncomeCategory[] = [
  'allowance',
  'freelance',
  'refund',
  'gift',
];

export const CATEGORY_META: Record<TransactionCategory, CategoryMeta> = {
  zomato: {
    label: 'Zomato',
    hint: 'Food delivery & takeaway',
    color: '#F47738',
  },
  canteen: {
    label: 'Canteen',
    hint: 'Campus meals & snacks',
    color: '#FFAA72',
  },
  shopping: {
    label: 'Shopping',
    hint: 'Clothes, gear & essentials',
    color: '#E7B24B',
  },
  travel: {
    label: 'Travel',
    hint: 'Metro, cabs, trains & trips',
    color: '#6F9C8C',
  },
  entertainment: {
    label: 'Entertainment',
    hint: 'Movies, games & subscriptions',
    color: '#6B5B54',
  },
  miscellaneous: {
    label: 'Miscellaneous',
    hint: 'Recharge, health, laundry & more',
    color: '#C9B8A8',
  },
  allowance: {
    label: 'Allowance',
    hint: 'Monthly support from home',
    color: '#2E9B6B',
  },
  freelance: {
    label: 'Freelance',
    hint: 'Projects & side work',
    color: '#3B8C88',
  },
  refund: {
    label: 'Refund',
    hint: 'Cashback & reimbursements',
    color: '#7C9A92',
  },
  gift: {
    label: 'Gift',
    hint: 'Money received as a gift',
    color: '#E7B24B',
  },
  'internal-transfer': {
    label: 'Transfer',
    hint: 'Money moved between your own buckets',
    color: '#B4531C',
  },
};

export const DEFAULT_BUDGET_LIMITS_PAISE: Record<BudgetCategory, number> = {
  zomato: 2_500 * 100,
  canteen: 3_000 * 100,
  shopping: 5_000 * 100,
  travel: 2_000 * 100,
  entertainment: 1_500 * 100,
  miscellaneous: 2_500 * 100,
};

export interface BudgetStatusMeta {
  label: string;
  /** Short explanation for cards and legends. */
  hint: string;
  barColor: string;
  /** Accessible text colour on white/soft backgrounds for percentages. */
  textColor: string;
  badgeClass: string;
  cardClass: string;
}

export const BUDGET_STATUS_META: Record<BudgetStatus, BudgetStatusMeta> = {
  normal: {
    label: 'On track',
    hint: 'Under 70% of the budget used',
    barColor: '#F47738',
    textColor: '#1B7451',
    badgeClass: 'bg-[#EAF6F0] text-[#1B7451]',
    cardClass: 'border-[#ECE8E1] bg-white',
  },
  approaching: {
    label: 'Watch',
    hint: '70% or more used — slow down a little',
    barColor: '#D98A1C',
    textColor: '#8A5A00',
    badgeClass: 'bg-[#FFF4D9] text-[#8A5A00]',
    cardClass: 'border-[#F2DFC0] bg-[#FFFCF6]',
  },
  exhausted: {
    label: 'Limit reached',
    hint: 'Exactly 100% used — no room left',
    barColor: '#D15A1E',
    textColor: '#A13F10',
    badgeClass: 'bg-[#FFEDE3] text-[#A13F10]',
    cardClass: 'border-[#F2D2C2] bg-[#FFFAF7]',
  },
  overspent: {
    label: 'Over budget',
    hint: 'Past the limit — spending still allowed',
    barColor: '#D14343',
    textColor: '#B42318',
    badgeClass: 'bg-[#FDECEA] text-[#B42318]',
    cardClass: 'border-[#F3CBC7] bg-[#FFF9F8]',
  },
};

/** Matches the Day 2 backend contract: approaching begins at 70% used. */
export const BUDGET_APPROACHING_THRESHOLD = 0.7;

export function isBudgetCategory(value: string): value is BudgetCategory {
  return (BUDGET_CATEGORIES as string[]).includes(value);
}

export function isIncomeCategory(value: string): value is IncomeCategory {
  return (INCOME_CATEGORIES as string[]).includes(value);
}
