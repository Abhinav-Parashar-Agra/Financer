import { ArrowDownLeft, ArrowUpRight, HandCoins } from 'lucide-react';

import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';
import type { SavingsContribution } from '@/types/finance';
import { compareContributionsNewestFirst } from '@/utils/finance';
import { formatDate, formatINR } from '@/utils/format';

export interface ContributionListProps {
  items: SavingsContribution[];
  emptyTitle: string;
  emptyDescription: string;
  /** Show a short Contribution / Withdrawal label under each entry. */
  showKind?: boolean;
  className?: string;
}

export function ContributionList({
  items,
  emptyTitle,
  emptyDescription,
  showKind = false,
  className,
}: ContributionListProps) {
  if (items.length === 0) {
    return (
      <EmptyState
        compact
        icon={HandCoins}
        title={emptyTitle}
        description={emptyDescription}
        className={className}
      />
    );
  }

  const ordered = [...items].sort(compareContributionsNewestFirst);

  return (
    <ul className={cn('divide-y divide-[#F3EFE9]', className)}>
      {ordered.map((item) => {
        const isWithdrawal = item.kind === 'withdrawal';
        const Icon = isWithdrawal ? ArrowUpRight : ArrowDownLeft;
        return (
          <li key={item.id} className="flex items-center gap-3 py-3.5 first:pt-0 last:pb-0">
            <span
              className={cn(
                'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                isWithdrawal
                  ? 'bg-[#FDECEA] text-[#C43C3C]'
                  : 'bg-[#E9F6EF] text-[#1B7A57]',
              )}
              aria-hidden="true"
            >
              <Icon className="h-4 w-4" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] leading-snug font-semibold text-[#2B2926]">
                {item.note}
              </p>
              <p className="mt-0.5 text-[11.5px] text-[#77736D]">
                {formatDate(item.occurredAt)}
                {showKind ? (
                  <>
                    <span className="mx-1.5 text-[#C9C3BB]">·</span>
                    {isWithdrawal ? 'Withdrawal' : 'Contribution'}
                  </>
                ) : null}
              </p>
            </div>
            <span
              className={cn(
                'font-numeric shrink-0 text-[13px] font-bold whitespace-nowrap',
                isWithdrawal ? 'text-[#C43C3C]' : 'text-[#1B7A57]',
              )}
            >
              {isWithdrawal ? '−' : '+'}
              {formatINR(item.amountPaise)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
