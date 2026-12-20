/**
 * System category catalogue (mirrors Day 1 frontend category slugs/labels).
 * Every user receives these categories at bootstrap; categories are owned per
 * user so budgets and transactions use composite ownership foreign keys.
 */
import type { CategoryKind } from '../generated/prisma/client.js';

export interface SystemCategoryDefinition {
  slug: string;
  name: string;
  kind: CategoryKind;
}

export const SYSTEM_CATEGORIES: readonly SystemCategoryDefinition[] = [
  { slug: 'zomato', name: 'Zomato', kind: 'EXPENSE' },
  { slug: 'canteen', name: 'Canteen', kind: 'EXPENSE' },
  { slug: 'shopping', name: 'Shopping', kind: 'EXPENSE' },
  { slug: 'travel', name: 'Travel', kind: 'EXPENSE' },
  { slug: 'entertainment', name: 'Entertainment', kind: 'EXPENSE' },
  { slug: 'miscellaneous', name: 'Miscellaneous', kind: 'EXPENSE' },
  { slug: 'allowance', name: 'Allowance', kind: 'INCOME' },
  { slug: 'freelance', name: 'Freelance', kind: 'INCOME' },
  { slug: 'refund', name: 'Refund', kind: 'INCOME' },
  { slug: 'gift', name: 'Gift', kind: 'INCOME' },
  { slug: 'internal-transfer', name: 'Transfer', kind: 'TRANSFER' },
];

export const EXPENSE_CATEGORY_SLUGS = [
  'zomato',
  'canteen',
  'shopping',
  'travel',
  'entertainment',
  'miscellaneous',
] as const;

export const INCOME_CATEGORY_SLUGS = ['allowance', 'freelance', 'refund', 'gift'] as const;

export const TRANSFER_CATEGORY_SLUG = 'internal-transfer';

export const DEFAULT_BUDGET_LIMITS_PAISE: Readonly<Record<string, bigint>> = {
  zomato: 250_000n,
  canteen: 300_000n,
  shopping: 500_000n,
  travel: 200_000n,
  entertainment: 150_000n,
  miscellaneous: 250_000n,
};

export const BUCKET_LABELS: Readonly<Record<'DREAM' | 'BIG' | 'EMERGENCY', string>> = {
  DREAM: 'Dream Savings',
  BIG: 'Big Savings',
  EMERGENCY: 'Emergency Fund',
};

export function expenseCategorySortIndex(slug: string): number {
  const index = (EXPENSE_CATEGORY_SLUGS as readonly string[]).indexOf(slug);
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}
