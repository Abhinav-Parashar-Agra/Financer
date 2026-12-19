import {
  ChartPie,
  FlaskConical,
  LockKeyhole,
  PiggyBank,
  ReceiptText,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import { CategoryBarChart } from '@/components/analytics/CategoryBarChart';
import { CreditDebitComparison } from '@/components/analytics/CreditDebitComparison';
import { SavingsGrowthChart } from '@/components/analytics/SavingsGrowthChart';
import { SpendingTrendChart } from '@/components/analytics/SpendingTrendChart';
import { TopSpendingCategories } from '@/components/analytics/TopSpendingCategories';
import { BudgetSnapshot } from '@/components/dashboard/BudgetSnapshot';
import { RecentTransactionsCard } from '@/components/dashboard/RecentTransactionsCard';
import { PageHeader } from '@/components/layout/PageHeader';
import { AddTransactionDialog } from '@/components/transactions/AddTransactionDialog';
import { CategoryIcon } from '@/components/transactions/category-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useFinance } from '@/context/finance-context';
import { CATEGORY_META } from '@/data/demo/categories';
import { DEMO_TODAY } from '@/data/demo/finance';
import { cn } from '@/lib/utils';
import {
  getBudgetProgressList,
  getMonthlyAnalytics,
  getMonthlyTrend,
  getPeriodTransactions,
} from '@/utils/finance';
import { formatDateLong, formatINR, formatPercent, occurredAtFromDateInput } from '@/utils/format';

type TrendRange = '6' | '3';

const RANGE_OPTIONS: Array<{ value: TrendRange; label: string }> = [
  { value: '6', label: '6 periods' },
  { value: '3', label: '3 periods' },
];

export default function AnalyticsPage() {
  const { state, selectedPeriod } = useFinance();
  const [range, setRange] = useState<TrendRange>('6');
  const [addOpen, setAddOpen] = useState(false);

  const fullTrend = useMemo(() => getMonthlyTrend(state), [state]);
  const trend = useMemo(() => fullTrend.slice(-Number(range)), [fullTrend, range]);
  const analytics = useMemo(
    () => getMonthlyAnalytics(state, selectedPeriod.id),
    [state, selectedPeriod.id],
  );
  const budgets = useMemo(
    () => getBudgetProgressList(state, selectedPeriod.id),
    [state, selectedPeriod.id],
  );
  const transactions = useMemo(
    () => getPeriodTransactions(state, selectedPeriod.id),
    [state, selectedPeriod.id],
  );

  const averageSpend = useMemo(() => {
    if (trend.length === 0) return 0;
    return Math.round(trend.reduce((sum, point) => sum + point.debitsPaise, 0) / trend.length);
  }, [trend]);

  const topCategory = analytics.spendingByCategory.find((item) => item.amountPaise > 0);
  const topMeta = topCategory ? CATEGORY_META[topCategory.category] : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description={`Trend charts follow the range on the right; category, top-spending and budget cards follow the period selected in the top bar (${selectedPeriod.label}). Internal transfers never appear as spending.`}
        meta={
          <>
            <Badge variant="orange">
              <FlaskConical className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              Demo analytics · {formatDateLong(occurredAtFromDateInput(DEMO_TODAY, '09:00'))}
            </Badge>
            <Badge variant="outline">{selectedPeriod.rangeLabel}</Badge>
          </>
        }
        actions={
          <div className="flex items-center gap-2.5">
            <span className="hidden text-xs font-semibold text-[#77736D] md:inline">
              Trend range
            </span>
            <SegmentedControl
              options={RANGE_OPTIONS}
              value={range}
              onValueChange={setRange}
              ariaLabel="Analytics trend range"
            />
          </div>
        }
      />

      <section
        aria-label="Analytics highlights"
        className="grid grid-cols-2 gap-px overflow-hidden rounded-[24px] border border-[#ECE8E1] bg-[#ECE8E1] shadow-card xl:grid-cols-4"
      >
        <div className="bg-white p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-[9px] bg-[#FFF1E8] text-[#B54311]">
              <ReceiptText className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <p className="text-[11.5px] font-semibold text-[#77736D]">Average spending</p>
          </div>
          <p className="font-numeric mt-3 font-display text-[25px] leading-none font-bold tracking-[-0.035em] text-[#242424] sm:text-[27px]">
            {formatINR(averageSpend)}
          </p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-[#8A857E]">
            Per financial period, last {trend.length} period{trend.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-7 w-7 items-center justify-center rounded-[9px]"
              style={{
                backgroundColor: topMeta ? `${topMeta.color}1F` : '#F3F1EC',
                color: topMeta ? '#7A4A1A' : '#77736D',
              }}
            >
              {topCategory ? (
                <CategoryIcon category={topCategory.category} className="h-3.5 w-3.5" />
              ) : (
                <ChartPie className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
              )}
            </span>
            <p className="text-[11.5px] font-semibold text-[#77736D]">Top category</p>
          </div>
          <p className="mt-3 font-display text-[22px] leading-none font-bold tracking-[-0.03em] text-[#242424] sm:text-[25px]">
            {topMeta?.label ?? 'No spending'}
          </p>
          <p className="font-numeric mt-2 text-[11.5px] leading-relaxed text-[#8A857E]">
            {topCategory
              ? `${formatINR(topCategory.amountPaise)} · ${formatPercent(topCategory.share, 1)} of spending`
              : `No debits recorded in ${selectedPeriod.label}`}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-[9px] bg-[#E9F6EF] text-[#1B7451]">
              <PiggyBank className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <p className="text-[11.5px] font-semibold text-[#77736D]">Savings rate</p>
          </div>
          <p className="font-numeric mt-3 font-display text-[25px] leading-none font-bold tracking-[-0.035em] text-[#242424] sm:text-[27px]">
            {analytics.creditsPaise > 0 ? formatPercent(analytics.savingsRate, 1) : '—'}
          </p>
          <p className="font-numeric mt-2 text-[11.5px] leading-relaxed text-[#8A857E]">
            {formatINR(analytics.savingsAddedPaise)} net moved to savings in this period
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded-[9px]',
                analytics.netCashFlowPaise >= 0
                  ? 'bg-[#E9F6EF] text-[#1B7451]'
                  : 'bg-[#FDECEA] text-[#B42318]',
              )}
            >
              <TrendingUp className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <p className="text-[11.5px] font-semibold text-[#77736D]">Net cash flow</p>
          </div>
          <p
            className={cn(
              'font-numeric mt-3 font-display text-[25px] leading-none font-bold tracking-[-0.035em] sm:text-[27px]',
              analytics.netCashFlowPaise >= 0 ? 'text-[#1B6B4C]' : 'text-[#B42318]',
            )}
          >
            {analytics.netCashFlowPaise >= 0 ? '+' : '−'}
            {formatINR(Math.abs(analytics.netCashFlowPaise))}
          </p>
          <p className="font-numeric mt-2 text-[11.5px] leading-relaxed text-[#8A857E]">
            Credits {formatINR(analytics.creditsPaise)} − debits {formatINR(analytics.debitsPaise)}
          </p>
        </div>
      </section>

      <section aria-label="Spending trend and credit comparison" className="grid gap-4 lg:grid-cols-12">
        <SpendingTrendChart data={trend} />
        <CreditDebitComparison analytics={analytics} />
      </section>

      <section aria-label="Category and budget analysis" className="grid gap-4 lg:grid-cols-12">
        <CategoryBarChart spending={analytics.spendingByCategory} periodLabel={selectedPeriod.label} />
        <BudgetSnapshot
          items={budgets}
          periodLabel={selectedPeriod.label}
          className="lg:col-span-5"
          title="Budget utilisation"
          description={`Category limits against real debits for ${selectedPeriod.label}.`}
        />
      </section>

      <section aria-label="Savings growth and top categories" className="grid gap-4 lg:grid-cols-12">
        <SavingsGrowthChart data={trend} />
        <TopSpendingCategories
          spending={analytics.spendingByCategory}
          periodLabel={selectedPeriod.label}
        />
      </section>

      <section aria-label="Recent activity and reports" className="grid gap-4 lg:grid-cols-12">
        <RecentTransactionsCard
          transactions={transactions}
          period={selectedPeriod}
          onAddTransaction={() => setAddOpen(true)}
          title="Recent financial activity"
          description={`A quick look at the latest ledger entries in ${selectedPeriod.label}.`}
        />

        <Card className="flex h-full flex-col overflow-hidden border-dashed border-[#DDD5CA] bg-[#FCFBF9] shadow-none lg:col-span-4">
          <CardContent className="flex flex-1 flex-col p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-[14px] bg-white text-[#8B8178] ring-1 ring-[#EAE3DA]">
                <ReceiptText className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <Badge variant="outline">Planned · later milestone</Badge>
            </div>

            <h2 className="mt-4 font-display text-[20px] leading-tight font-semibold tracking-[-0.03em] text-[#2B2926]">
              Monthly PDF report
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[#6B6B67]">
              A downloadable, printable summary of your financial period is on the roadmap. It
              isn&apos;t generated yet, and this card doesn&apos;t pretend otherwise.
            </p>

            <div className="mt-4">
              <p className="text-[11px] font-bold text-[#8A857E]">Planned contents</p>
              <ul className="mt-2 space-y-1.5 text-[12px] leading-relaxed text-[#55524D]">
                <li className="flex items-start gap-2">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#C9B8A8]" aria-hidden="true" />
                  Income, spending and net cash flow summary
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#C9B8A8]" aria-hidden="true" />
                  Category breakdown and budget states
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#C9B8A8]" aria-hidden="true" />
                  Savings contributions and withdrawals
                </li>
              </ul>
            </div>

            <div className="mt-auto pt-5">
              <Button
                variant="outline"
                disabled
                aria-disabled="true"
                className="w-full border-dashed border-[#DDD5CA] bg-white/70 text-[#77736D] disabled:opacity-100"
              >
                <LockKeyhole className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                PDF export coming later
              </Button>
              <p className="mt-2 text-center text-[11px] leading-relaxed text-[#8A857E]">
                No report files are created in this milestone.
              </p>
            </div>
          </CardContent>
        </Card>
      </section>

      <AddTransactionDialog open={addOpen} onOpenChange={setAddOpen} />
    </div>
  );
}
