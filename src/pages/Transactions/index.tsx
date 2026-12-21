import {
  ChevronLeft,
  ChevronRight,
  Info,
  MoreHorizontal,
  Pencil,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  SearchX,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { DataStatusBadge } from '@/components/layout/DataStatusBadge';
import { PageHeader } from '@/components/layout/PageHeader';
import { AddTransactionDialog } from '@/components/transactions/AddTransactionDialog';
import {
  TransactionActionDialog,
  type TransactionActionKind,
  type TransactionActionTarget,
} from '@/components/transactions/TransactionActionDialog';
import {
  TransactionAmount,
  TransactionIconTile,
} from '@/components/transactions/transaction-amount';
import { transactionTypeLabel } from '@/components/transactions/transaction-utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useFinance } from '@/context/finance-context';
import { BUDGET_CATEGORIES, CATEGORY_META, INCOME_CATEGORIES } from '@/data/demo/categories';
import type { Transaction, TransactionCategory, TransactionType } from '@/types/finance';
import { compareNewestFirst, getPeriodTransactions, getTotalsForPeriod } from '@/utils/finance';
import { formatDate, formatINR } from '@/utils/format';

const PAGE_SIZE = 8;

type TypeFilter = 'all' | TransactionType;
type SortOption = 'newest' | 'oldest' | 'amount-desc' | 'amount-asc';
type CategoryFilter = 'all' | TransactionCategory;

const TYPE_FILTERS: Array<{ value: TypeFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'credit', label: 'Credits' },
  { value: 'debit', label: 'Debits' },
  { value: 'transfer', label: 'Transfers' },
];

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'amount-desc', label: 'Highest amount' },
  { value: 'amount-asc', label: 'Lowest amount' },
];

const ALL_CATEGORIES: TransactionCategory[] = [
  ...BUDGET_CATEGORIES,
  ...INCOME_CATEGORIES,
  'internal-transfer',
];

function isTypeFilter(value: string | null): value is 'credit' | 'debit' | 'transfer' {
  return value === 'credit' || value === 'debit' || value === 'transfer';
}

function TypeBadge({ transaction }: { transaction: Transaction }) {
  if (transaction.type === 'credit') {
    return (
      <Badge variant="green" size="sm">
        Credit
      </Badge>
    );
  }
  if (transaction.type === 'debit') {
    return (
      <Badge variant="red" size="sm">
        Debit
      </Badge>
    );
  }
  return (
    <Badge variant="orange" size="sm">
      Transfer
    </Badge>
  );
}

function TransactionRowActions({
  transaction,
  onAction,
}: {
  transaction: Transaction;
  onAction: (transaction: Transaction, action: TransactionActionKind) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Actions for ${transaction.description}`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#ECE6DD] bg-white text-[#6B6B67] transition-colors hover:border-[#D9C9B7] hover:text-[#B54311] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35"
        >
          <MoreHorizontal className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {transaction.type !== 'transfer' ? (
          <DropdownMenuItem onSelect={() => onAction(transaction, 'edit')}>
            <Pencil aria-hidden="true" />
            Edit details
          </DropdownMenuItem>
        ) : null}
        {transaction.type !== 'transfer' ? (
          <DropdownMenuItem onSelect={() => onAction(transaction, 'correct')}>
            <SlidersHorizontal aria-hidden="true" />
            Correct transaction
          </DropdownMenuItem>
        ) : null}
        {transaction.type !== 'transfer' ? <DropdownMenuSeparator /> : null}
        <DropdownMenuItem variant="danger" onSelect={() => onAction(transaction, 'reverse')}>
          <RotateCcw aria-hidden="true" />
          Reverse transaction
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface TransactionsLedgerProps {
  periodLabel: string;
  periodTransactions: Transaction[];
  initialSearch: string;
  initialType: TypeFilter;
  onAdd: () => void;
  showActions: boolean;
  onAction: (transaction: Transaction, action: TransactionActionKind) => void;
}

function TransactionsLedger({
  periodLabel,
  periodTransactions,
  initialSearch,
  initialType,
  onAdd,
  showActions,
  onAction,
}: TransactionsLedgerProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(initialSearch);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(initialType);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [sort, setSort] = useState<SortOption>('newest');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = periodTransactions.filter((transaction) => {
      if (typeFilter !== 'all' && transaction.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && transaction.category !== categoryFilter) return false;
      if (!query) return true;
      const haystack =
        `${transaction.description} ${transaction.counterparty} ${CATEGORY_META[transaction.category].label}`.toLowerCase();
      return haystack.includes(query);
    });

    return list.sort((a, b) => {
      if (sort === 'oldest') return -compareNewestFirst(a, b);
      if (sort === 'amount-desc') {
        return b.amountPaise - a.amountPaise || compareNewestFirst(a, b);
      }
      if (sort === 'amount-asc') {
        return a.amountPaise - b.amountPaise || compareNewestFirst(a, b);
      }
      return compareNewestFirst(a, b);
    });
  }, [categoryFilter, periodTransactions, search, sort, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const paged = filtered.slice(startIndex, startIndex + PAGE_SIZE);
  const filtersActive =
    search.trim().length > 0 || typeFilter !== 'all' || categoryFilter !== 'all' || sort !== 'newest';

  const resetFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setSort('newest');
    setPage(1);
    if ([...searchParams.keys()].length > 0) {
      setSearchParams({}, { replace: true });
    }
  };

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle>Ledger</CardTitle>
            <CardDescription>
              {periodLabel} · showing {filtered.length} of {periodTransactions.length} entries
              {search.trim() ? ` matching “${search.trim()}”` : ''}.
            </CardDescription>
          </div>
          {filtersActive ? (
            <button
              type="button"
              onClick={resetFilters}
              className="self-start rounded-full text-xs font-bold text-[#B54311] underline-offset-4 transition-colors hover:underline sm:self-auto"
            >
              Reset filters
            </button>
          ) : null}
        </div>
      </CardHeader>

      <div className="space-y-3 border-t border-[#F3EFE9] px-5 py-4 sm:px-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-[320px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8C8881]"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search description, merchant or category…"
              aria-label="Search transactions"
              className="h-10 rounded-xl pr-9 pl-10 text-[13px]"
            />
            {search ? (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#8C8881] transition-colors hover:bg-[#F3EFE9] hover:text-[#242424]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <SegmentedControl
            options={TYPE_FILTERS}
            value={typeFilter}
            onValueChange={(value) => {
              setTypeFilter(value);
              setPage(1);
            }}
            ariaLabel="Filter by transaction type"
            className="self-start lg:self-auto"
          />
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <Select
            value={categoryFilter}
            onValueChange={(value) => {
              setCategoryFilter(value as CategoryFilter);
              setPage(1);
            }}
          >
            <SelectTrigger size="sm" aria-label="Filter by category" className="w-full sm:w-[172px]">
              <SelectValue placeholder="All categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {ALL_CATEGORIES.map((category) => (
                <SelectItem key={category} value={category}>
                  {CATEGORY_META[category].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={sort}
            onValueChange={(value) => {
              setSort(value as SortOption);
              setPage(1);
            }}
          >
            <SelectTrigger size="sm" aria-label="Sort transactions" className="w-full sm:w-[160px]">
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {paged.length === 0 ? (
        <div className="border-t border-[#F3EFE9] p-5 sm:p-6">
          <EmptyState
            icon={filtersActive ? SearchX : ReceiptText}
            title={
              filtersActive
                ? 'No transactions match these filters'
                : `No transactions in ${periodLabel}`
            }
            description={
              filtersActive
                ? 'Try a shorter search, switch the type or category filter, or clear everything and start again.'
                : 'Add a credit, debit or savings transfer to begin writing this period’s ledger.'
            }
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button size="sm" onClick={onAdd}>
                  <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                  Add transaction
                </Button>
              )
            }
          />
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto border-t border-[#F3EFE9] md:block">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <caption className="sr-only">
                Transactions in {periodLabel}, sorted by {sort.replace('-', ' ')}
              </caption>
              <thead>
                <tr className="bg-[#FCFBF9] text-[11px] font-semibold text-[#8A857E]">
                  <th scope="col" className="px-6 py-3 font-semibold">
                    Transaction
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Category
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Date
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Type
                  </th>
                  <th scope="col" className="px-6 py-3 text-right font-semibold">
                    Amount
                  </th>
                  {showActions ? (
                    <th scope="col" className="w-[64px] px-4 py-3 text-right font-semibold">
                      <span className="sr-only">Actions</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EFE9]">
                {paged.map((transaction) => {
                  const meta = CATEGORY_META[transaction.category];
                  return (
                    <tr key={transaction.id} className="transition-colors hover:bg-[#FCFBF9]">
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-3">
                          <TransactionIconTile transaction={transaction} />
                          <div className="min-w-0">
                            <p className="max-w-[270px] truncate text-[13.5px] leading-snug font-semibold text-[#2B2926]">
                              {transaction.description}
                            </p>
                            <p className="mt-0.5 max-w-[270px] truncate text-xs text-[#77736D]">
                              {transaction.counterparty}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F3EE] px-2.5 py-1 text-[11.5px] font-semibold whitespace-nowrap text-[#55524D]">
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: meta.color }}
                            aria-hidden="true"
                          />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-[12.5px] whitespace-nowrap text-[#6B6B67]">
                        {formatDate(transaction.occurredAt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <TypeBadge transaction={transaction} />
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <TransactionAmount transaction={transaction} size="lg" />
                        <span className="sr-only">{transactionTypeLabel(transaction)}</span>
                      </td>
                      {showActions ? (
                        <td className="px-4 py-3.5 text-right">
                          <TransactionRowActions transaction={transaction} onAction={onAction} />
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile list */}
          <ul className="divide-y divide-[#F3EFE9] border-t border-[#F3EFE9] md:hidden">
            {paged.map((transaction) => {
              const meta = CATEGORY_META[transaction.category];
              return (
                <li key={transaction.id} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                  <TransactionIconTile transaction={transaction} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] leading-snug font-semibold text-[#2B2926]">
                      {transaction.description}
                    </p>
                    <p className="mt-0.5 text-xs text-[#77736D]">
                      {transaction.counterparty} · {formatDate(transaction.occurredAt)}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <TypeBadge transaction={transaction} />
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F3EE] px-2.5 py-1 text-[11px] font-semibold text-[#55524D]">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: meta.color }}
                          aria-hidden="true"
                        />
                        {meta.label}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <TransactionAmount transaction={transaction} className="pt-0.5" />
                    {showActions ? (
                      <TransactionRowActions transaction={transaction} onAction={onAction} />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-col gap-3 border-t border-[#F3EFE9] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="text-xs text-[#77736D]">
              Showing{' '}
              <span className="font-numeric font-semibold text-[#3C3935]">
                {startIndex + 1}–{Math.min(startIndex + PAGE_SIZE, filtered.length)}
              </span>{' '}
              of <span className="font-numeric font-semibold text-[#3C3935]">{filtered.length}</span>{' '}
              entries
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((previous) => Math.max(1, previous - 1))}
                disabled={currentPage <= 1}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                Previous
              </Button>
              <span className="font-numeric px-1 text-xs font-semibold text-[#5C5954]">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((previous) => Math.min(totalPages, previous + 1))}
                disabled={currentPage >= totalPages}
                aria-label="Next page"
              >
                Next
                <ChevronRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </Button>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}

export default function TransactionsPage() {
  const { state, selectedPeriod, currentPeriod, mode } = useFinance();
  const [searchParams] = useSearchParams();
  const [addOpen, setAddOpen] = useState(false);
  const [actionTarget, setActionTarget] = useState<TransactionActionTarget | null>(null);

  const handleLedgerAction = (transaction: Transaction, action: TransactionActionKind) => {
    setActionTarget({ transaction, action });
  };

  const isCurrentPeriod = selectedPeriod.id === currentPeriod.id;
  const periodTransactions = useMemo(
    () => getPeriodTransactions(state, selectedPeriod.id),
    [state, selectedPeriod.id],
  );
  const totals = getTotalsForPeriod(state, selectedPeriod.id);

  const counts = useMemo(() => {
    let credits = 0;
    let debits = 0;
    let transfers = 0;
    for (const transaction of periodTransactions) {
      if (transaction.type === 'credit') credits += 1;
      else if (transaction.type === 'debit') debits += 1;
      else transfers += 1;
    }
    return { credits, debits, transfers };
  }, [periodTransactions]);

  const queryParam = searchParams.get('q') ?? '';
  const typeParam = searchParams.get('type');
  const ledgerKey = `${selectedPeriod.id}|${queryParam}|${typeParam ?? ''}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transactions"
        description="Every credit, debit and internal transfer in one place. Transfers move your own money and never count as spending."
        meta={
          <>
            <DataStatusBadge demoLabel="Demo data" />
            <Badge variant="outline">
              {selectedPeriod.label}
              {isCurrentPeriod ? ' · current period' : ' · historical period'}
            </Badge>
          </>
        }
        actions={
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
            Add transaction
          </Button>
        }
      />

      <div className="flex items-start gap-2.5 rounded-[18px] border border-[#F1E3D6] bg-[#FFF8F2] px-4 py-3 text-[12.5px] leading-relaxed text-[#6E4A34]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#B54311]" strokeWidth={1.9} aria-hidden="true" />
        <p>
          {mode === 'demo'
            ? 'This is a fictional sample ledger. Entries you add live in this tab only and reset on refresh — no database or backend is connected yet.'
            : 'This ledger is loaded from your local Financer backend. Every new entry is validated and saved atomically in PostgreSQL, then the confirmed balances are refreshed.'}
        </p>
      </div>

      <section
        aria-label={`Ledger totals for ${selectedPeriod.label}`}
        className="grid grid-cols-2 gap-px overflow-hidden rounded-[22px] border border-[#ECE8E1] bg-[#ECE8E1] shadow-card xl:grid-cols-4"
      >
        <div className="bg-white p-4 sm:px-5 sm:py-4">
          <p className="text-[11.5px] font-semibold text-[#77736D]">Money in</p>
          <p className="font-numeric mt-1.5 font-display text-[22px] leading-none font-bold tracking-[-0.035em] text-[#1B7A57]">
            +{formatINR(totals.creditsPaise)}
          </p>
          <p className="mt-1.5 text-[11.5px] text-[#8A857E]">
            {counts.credits} credit{counts.credits === 1 ? '' : 's'}
          </p>
        </div>
        <div className="bg-white p-4 sm:px-5 sm:py-4">
          <p className="text-[11.5px] font-semibold text-[#77736D]">Money out</p>
          <p className="font-numeric mt-1.5 font-display text-[22px] leading-none font-bold tracking-[-0.035em] text-[#C43C3C]">
            −{formatINR(totals.debitsPaise)}
          </p>
          <p className="mt-1.5 text-[11.5px] text-[#8A857E]">
            {counts.debits} debit{counts.debits === 1 ? '' : 's'} · real spending
          </p>
        </div>
        <div className="bg-white p-4 sm:px-5 sm:py-4">
          <p className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-semibold text-[#77736D]">
            Net moved to savings
            <span className="rounded-full bg-[#FFF1E8] px-1.5 py-0.5 text-[10px] font-bold text-[#963B0F]">
              Not spending
            </span>
          </p>
          <p className="font-numeric mt-1.5 font-display text-[22px] leading-none font-bold tracking-[-0.035em] text-[#242424]">
            {formatINR(Math.abs(totals.netTransfersPaise))}
          </p>
          <p className="mt-1.5 text-[11.5px] text-[#8A857E]">
            {counts.transfers} internal transfer{counts.transfers === 1 ? '' : 's'}
          </p>
        </div>
        <div className="bg-white p-4 sm:px-5 sm:py-4">
          <p className="text-[11.5px] font-semibold text-[#77736D]">Period entries</p>
          <p className="font-numeric mt-1.5 font-display text-[22px] leading-none font-bold tracking-[-0.035em] text-[#242424]">
            {periodTransactions.length}
          </p>
          <p className="mt-1.5 text-[11.5px] text-[#8A857E]">{selectedPeriod.rangeLabel}</p>
        </div>
      </section>

      <TransactionsLedger
        key={ledgerKey}
        periodLabel={selectedPeriod.label}
        periodTransactions={periodTransactions}
        initialSearch={queryParam}
        initialType={isTypeFilter(typeParam) ? typeParam : 'all'}
        onAdd={() => setAddOpen(true)}
        showActions={mode === 'live'}
        onAction={handleLedgerAction}
      />

      <p className="px-1 text-[11.5px] leading-relaxed text-[#8A857E]">
        Debits count as spending. Transfers and savings withdrawals change where your money sits,
        never your income or expenditure totals.
      </p>

      <AddTransactionDialog open={addOpen} onOpenChange={setAddOpen} />
      <TransactionActionDialog
        key={actionTarget ? `${actionTarget.transaction.id}:${actionTarget.action}` : 'closed'}
        target={actionTarget}
        onClose={() => setActionTarget(null)}
      />
    </div>
  );
}
