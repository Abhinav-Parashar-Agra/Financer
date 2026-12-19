import type { Transaction } from '@/types/finance';

export function transactionTypeLabel(transaction: Transaction): string {
  if (transaction.type === 'credit') return 'Credit';
  if (transaction.type === 'debit') return 'Debit';
  return 'Transfer';
}
