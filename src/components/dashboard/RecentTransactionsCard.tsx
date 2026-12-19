import { ArrowRight, Plus, ReceiptText } from 'lucide-react';
import { Link } from 'react-router-dom';

import {
  TransactionAmount,
  TransactionIconTile,
} from '@/components/transactions/transaction-amount';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { CATEGORY_META } from '@/data/demo/categories';
import { cn } from '@/lib/utils';
import type { FinancialPeriod, Transaction } from '@/types/finance';
import { formatDateShort } from '@/utils/format';

const RECENT_LIMIT = 5;

export function RecentTransactionsCard({
  transactions,
  period,
  onAddTransaction,
  className,
  title = 'Recent transactions',
  description,
}: {
  transactions: Transaction[];
  period: FinancialPeriod;
  onAddTransaction: () => void;
  className?: string;
  title?: string;
  description?: string;
}) {
  const visible = transactions.slice(0, RECENT_LIMIT);

  return (
    <Card className={cn('flex h-full flex-col lg:col-span-8', className)}>
      <CardHeader className="flex-row items-start justify-between gap-3 pb-4">
        <div>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description ?? `Latest activity for ${period.label}.`}</CardDescription>
        </div>
        <Link
          to="/transactions"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-xs font-bold text-[#B54311] underline-offset-4 transition-colors hover:text-[#963B0F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35"
        >
          View all
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
        </Link>
      </CardHeader>

      {visible.length === 0 ? (
        <div className="px-5 pb-5 sm:px-6 sm:pb-6">
          <EmptyState
            compact
            icon={ReceiptText}
            title="Nothing recorded in this period"
            description="Add a credit, debit or savings transfer to start building this period's story."
            action={
              <Button size="sm" onClick={onAddTransaction}>
                <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                Add transaction
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <ul className="flex-1 divide-y divide-[#F3EFE9] border-t border-[#F3EFE9]">
            {visible.map((transaction) => (
              <li
                key={transaction.id}
                className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-[#FCFBF9] sm:px-6"
              >
                <TransactionIconTile transaction={transaction} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] leading-snug font-semibold text-[#2B2926]">
                    {transaction.description}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[#77736D]">
                    {transaction.counterparty}
                    <span className="mx-1.5 text-[#C9C3BB]">·</span>
                    {formatDateShort(transaction.occurredAt)}
                    {transaction.type === 'transfer' ? (
                      <span className="ml-2 rounded-full bg-[#FFF1E8] px-1.5 py-0.5 text-[10px] font-bold text-[#963B0F]">
                        Transfer
                      </span>
                    ) : null}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <TransactionAmount transaction={transaction} className="block" />
                  <p className="mt-0.5 text-[11px] font-medium text-[#8A857E]">
                    {CATEGORY_META[transaction.category].label}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F3EFE9] px-5 py-3.5 sm:px-6">
            <p className="text-[11.5px] text-[#8A857E]">
              Showing {visible.length} of {transactions.length} entries
            </p>
            <button
              type="button"
              onClick={onAddTransaction}
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-bold text-[#B54311] underline-offset-4 transition-colors hover:text-[#963B0F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
              Add transaction
            </button>
          </div>
        </>
      )}
    </Card>
  );
}
