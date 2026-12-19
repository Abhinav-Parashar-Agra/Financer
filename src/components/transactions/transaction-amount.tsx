import { CategoryIcon } from '@/components/transactions/category-icon';
import { categoryTint } from '@/components/transactions/category-colors';
import { CATEGORY_META } from '@/data/demo/categories';
import { cn } from '@/lib/utils';
import type { Transaction } from '@/types/finance';
import { formatINR } from '@/utils/format';

export function TransactionAmount({
  transaction,
  className,
  size = 'default',
}: {
  transaction: Transaction;
  className?: string;
  size?: 'sm' | 'default' | 'lg';
}) {
  const prefix =
    transaction.type === 'credit' ? '+' : transaction.type === 'debit' ? '−' : '';
  const toneClass =
    transaction.type === 'credit'
      ? 'text-[#1B7A57]'
      : transaction.type === 'debit'
        ? 'text-[#C43C3C]'
        : 'text-[#4E4B46]';

  return (
    <span
      className={cn(
        'font-numeric font-bold whitespace-nowrap',
        size === 'sm' && 'text-[12.5px]',
        size === 'default' && 'text-[13.5px]',
        size === 'lg' && 'text-base',
        toneClass,
        className,
      )}
    >
      {prefix}
      {formatINR(transaction.amountPaise)}
    </span>
  );
}

export function TransactionIconTile({
  transaction,
  className,
  size = 'default',
}: {
  transaction: Transaction;
  className?: string;
  size?: 'sm' | 'default';
}) {
  const isTransfer = transaction.type === 'transfer';
  const meta = CATEGORY_META[transaction.category];

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[13px]',
        size === 'sm' ? 'h-9 w-9 rounded-xl' : 'h-10 w-10',
        className,
      )}
      style={{
        backgroundColor: isTransfer ? '#FFF1E8' : categoryTint(meta.color),
        color: isTransfer ? '#B54311' : meta.color,
      }}
      aria-hidden="true"
    >
      <CategoryIcon
        category={transaction.category}
        className={size === 'sm' ? 'h-[17px] w-[17px]' : 'h-[18px] w-[18px]'}
      />
    </span>
  );
}
