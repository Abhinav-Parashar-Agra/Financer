import { CornerDownLeft, Search } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';

import { CategoryIcon } from '@/components/transactions/category-icon';
import { categoryTint } from '@/components/transactions/category-colors';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { useFinance } from '@/context/finance-context';
import { CATEGORY_META } from '@/data/demo/categories';
import { cn } from '@/lib/utils';
import { NAV_ITEMS, type NavItem } from '@/routes/navigation';
import type { Transaction } from '@/types/finance';
import { compareNewestFirst } from '@/utils/finance';
import { formatDateShort, formatINR } from '@/utils/format';

type FlatResult =
  | { key: string; kind: 'page'; item: NavItem }
  | { key: string; kind: 'transaction'; item: Transaction };

const IS_MAC =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);

export function SearchCommand() {
  const { state, mode } = useFinance();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((previous) => !previous);
        setQuery('');
        setActiveIndex(0);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const normalizedQuery = query.trim().toLowerCase();

  const pageMatches = useMemo(() => {
    if (!normalizedQuery) return NAV_ITEMS;
    return NAV_ITEMS.filter((item) =>
      `${item.label} ${item.description} ${item.keywords.join(' ')}`
        .toLowerCase()
        .includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  const transactionMatches = useMemo(() => {
    if (!normalizedQuery) return [];
    return state.transactions
      .filter((transaction) => {
        const haystack = `${transaction.description} ${transaction.counterparty} ${CATEGORY_META[transaction.category].label} ${transaction.type}`.toLowerCase();
        return haystack.includes(normalizedQuery);
      })
      .sort(compareNewestFirst)
      .slice(0, 6);
  }, [normalizedQuery, state.transactions]);

  const flatResults = useMemo<FlatResult[]>(
    () => [
      ...pageMatches.map((item) => ({
        key: `page-${item.to}`,
        kind: 'page' as const,
        item,
      })),
      ...transactionMatches.map((item) => ({
        key: `tx-${item.id}`,
        kind: 'transaction' as const,
        item,
      })),
    ],
    [pageMatches, transactionMatches],
  );

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    setQuery('');
    setActiveIndex(0);
  };

  const selectResult = (result: FlatResult | undefined) => {
    if (!result) return;
    setOpen(false);
    if (result.kind === 'page') {
      navigate(result.item.to);
    } else {
      navigate(`/transactions?q=${encodeURIComponent(result.item.description)}`);
    }
  };

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((previous) =>
        flatResults.length === 0 ? 0 : (previous + 1) % flatResults.length,
      );
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((previous) =>
        flatResults.length === 0
          ? 0
          : (previous - 1 + flatResults.length) % flatResults.length,
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      selectResult(flatResults[activeIndex]);
    }
  };

  const transactionOffset = pageMatches.length;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label="Search Financer — pages and transactions"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full border border-[#E7E1D8] bg-white text-[13px] font-medium text-[#77736D] shadow-[0_1px_2px_rgba(36,36,36,0.03)] transition-[border-color,color,background-color] hover:border-[#D6CCBE] hover:text-[#242424] md:w-auto md:justify-start md:px-3.5 xl:min-w-[208px]"
        >
          <Search className="h-4 w-4 shrink-0 text-[#6B6B67]" strokeWidth={1.9} aria-hidden="true" />
          <span className="hidden md:inline">Search Financer</span>
          <kbd className="ml-auto hidden items-center gap-0.5 rounded-md border border-[#EAE4DB] bg-[#FAF8F4] px-1.5 py-0.5 font-sans text-[10.5px] font-semibold text-[#8C8881] xl:inline-flex">
            {IS_MAC ? '⌘ K' : 'Ctrl K'}
          </kbd>
        </button>
      </DialogTrigger>

      <DialogContent
        showCloseButton={false}
        className="top-[10vh] max-w-[620px] translate-y-0 gap-0 overflow-hidden p-0 sm:top-[12vh]"
      >
        <DialogTitle className="sr-only">Search Financer</DialogTitle>
        <DialogDescription className="sr-only">
          Search for pages, {mode === 'demo' ? 'fictional demo' : 'confirmed'} transactions,
          merchants and categories. Use arrow keys to move and Enter to open a result.
        </DialogDescription>

        <div className="flex items-center gap-3 border-b border-[#EFEAE3] px-4 py-3.5 sm:px-5">
          <Search className="h-[18px] w-[18px] shrink-0 text-[#B54311]" strokeWidth={1.9} aria-hidden="true" />
          <input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Search pages, transactions, categories…"
            aria-label="Search Financer"
            role="combobox"
            aria-expanded="true"
            aria-controls="financer-search-results"
            aria-autocomplete="list"
            aria-activedescendant={
              flatResults[activeIndex] ? `search-option-${activeIndex}` : undefined
            }
            className="h-8 min-w-0 flex-1 bg-transparent text-[15px] font-medium text-[#242424] outline-none placeholder:text-[#99948B]"
          />
          <button
            type="button"
            onClick={() => handleOpenChange(false)}
            className="hidden h-7 items-center rounded-lg border border-[#EAE4DB] bg-[#FAF8F4] px-2 text-[11px] font-semibold text-[#77736D] transition-colors hover:text-[#242424] sm:inline-flex"
          >
            Esc
          </button>
        </div>

        <div
          id="financer-search-results"
          role="listbox"
          aria-label="Search results"
          className="max-h-[min(440px,58vh)] overflow-y-auto p-2 sm:p-2.5"
        >
          {flatResults.length === 0 ? (
            <EmptyState
              compact
              icon={Search}
              title="No matches found"
              description={`Nothing in pages or ${mode === 'demo' ? 'demo ' : ''}transactions matches “${query.trim()}”. Try a shorter word like “Zomato” or “savings”.`}
              className="border-0 bg-transparent"
            />
          ) : (
            <>
              {pageMatches.length > 0 ? (
                <div>
                  <p className="px-2.5 pt-1.5 pb-1.5 text-[11px] font-semibold text-[#8C8881]">
                    {normalizedQuery ? 'Pages' : 'Jump to'}
                  </p>
                  {pageMatches.map((item, index) => {
                    const active = activeIndex === index;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.to}
                        id={`search-option-${index}`}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => selectResult(flatResults[index])}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-[14px] px-2.5 py-2.5 text-left transition-colors',
                          active ? 'bg-[#FFF2E9]' : 'bg-transparent',
                        )}
                      >
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#B54311] shadow-[0_1px_2px_rgba(36,36,36,0.06)] ring-1 ring-[#F0E8DE]">
                          <Icon className="h-[17px] w-[17px]" strokeWidth={1.8} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-semibold text-[#242424]">
                            {item.label}
                          </span>
                          <span className="block truncate text-xs text-[#77736D]">
                            {item.description}
                          </span>
                        </span>
                        <CornerDownLeft
                          className={cn(
                            'h-3.5 w-3.5 shrink-0 text-[#B54311] transition-opacity',
                            active ? 'opacity-100' : 'opacity-0',
                          )}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {transactionMatches.length > 0 ? (
                <div className={pageMatches.length > 0 ? 'mt-2 border-t border-[#F1ECE5] pt-2' : ''}>
                  <p className="px-2.5 pt-1.5 pb-1.5 text-[11px] font-semibold text-[#8C8881]">
                    {mode === 'demo' ? 'Demo transactions' : 'Confirmed transactions'}
                  </p>
                  {transactionMatches.map((transaction, localIndex) => {
                    const index = transactionOffset + localIndex;
                    const active = activeIndex === index;
                    const meta = CATEGORY_META[transaction.category];
                    const isCredit = transaction.type === 'credit';
                    const isDebit = transaction.type === 'debit';
                    return (
                      <button
                        key={transaction.id}
                        id={`search-option-${index}`}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => selectResult(flatResults[index])}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-[14px] px-2.5 py-2.5 text-left transition-colors',
                          active ? 'bg-[#FFF2E9]' : 'bg-transparent',
                        )}
                      >
                        <span
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: categoryTint(meta.color), color: meta.color }}
                        >
                          <CategoryIcon category={transaction.category} className="h-[17px] w-[17px]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-semibold text-[#242424]">
                            {transaction.description}
                          </span>
                          <span className="block truncate text-xs text-[#77736D]">
                            {meta.label} · {transaction.counterparty} ·{' '}
                            {formatDateShort(transaction.occurredAt)}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'font-numeric shrink-0 text-[13px] font-bold',
                            isCredit && 'text-[#1B7A57]',
                            isDebit && 'text-[#C43C3C]',
                            !isCredit && !isDebit && 'text-[#5C5954]',
                          )}
                        >
                          {isCredit ? '+' : isDebit ? '−' : ''}
                          {formatINR(transaction.amountPaise)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#EFEAE3] bg-[#FCFBF9] px-4 py-2.5 text-[11.5px] text-[#77736D] sm:px-5">
          <span className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded-md border border-[#E7E1D8] bg-white px-1.5 py-0.5 font-sans text-[10.5px] font-semibold">↑</kbd>
              <kbd className="rounded-md border border-[#E7E1D8] bg-white px-1.5 py-0.5 font-sans text-[10.5px] font-semibold">↓</kbd>
            </span>
            to move
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="rounded-md border border-[#E7E1D8] bg-white px-1.5 py-0.5 font-sans text-[10.5px] font-semibold">↵</kbd>
            to open
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
