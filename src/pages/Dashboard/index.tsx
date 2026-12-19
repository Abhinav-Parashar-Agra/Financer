import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  FlaskConical,
  PiggyBank,
  Plus,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { BudgetSnapshot } from '@/components/dashboard/BudgetSnapshot';
import { BalanceHero } from '@/components/dashboard/BalanceHero';
import { CashFlowChart } from '@/components/dashboard/CashFlowChart';
import { RecentTransactionsCard } from '@/components/dashboard/RecentTransactionsCard';
import { SavingsOverview } from '@/components/dashboard/SavingsOverview';
import { SpendingDonut } from '@/components/dashboard/SpendingDonut';
import { SummaryCard } from '@/components/dashboard/SummaryCard';
import { PageHeader } from '@/components/layout/PageHeader';
import { AddTransactionDialog } from '@/components/transactions/AddTransactionDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useFinance } from '@/context/finance-context';
import { DEMO_TODAY } from '@/data/demo/finance';
import {
  getBucketBalances,
  getBucketGoal,
  getBudgetProgressList,
  getCategorySpending,
  getFinancialSummary,
  getMonthlyTrend,
  getPeriodTransactions,
  getTotalsForPeriod,
} from '@/utils/finance';
import { shiftPeriodId } from '@/utils/financialPeriods';
import { formatDateLong, formatINR, occurredAtFromDateInput } from '@/utils/format';

export default function DashboardPage() {
  const { state, selectedPeriod, currentPeriod } = useFinance();
  const [addOpen, setAddOpen] = useState(false);

  const isCurrentPeriod = selectedPeriod.id === currentPeriod.id;
  const summary = getFinancialSummary(state, selectedPeriod.id);
  const priorPeriod = state.periods.find(
    (period) => period.id === shiftPeriodId(selectedPeriod.id, -1),
  );
  const priorSummary = priorPeriod ? getFinancialSummary(state, priorPeriod.id) : null;
  const priorTotals = priorPeriod ? getTotalsForPeriod(state, priorPeriod.id) : null;

  const periodTransactions = getPeriodTransactions(state, selectedPeriod.id);
  const spending = getCategorySpending(periodTransactions);
  const budgets = getBudgetProgressList(state, selectedPeriod.id);
  const buckets = getBucketBalances(state);
  const trend = useMemo(() => getMonthlyTrend(state), [state]);

  const activeDreams = state.wishlist.filter((item) => item.purchaseStatus !== 'purchased');
  const dreamTarget = activeDreams.reduce((sum, item) => sum + item.pricePaise, 0);
  const bigTarget = getBucketGoal(state, 'big').targetPaise ?? 0;

  const creditDelta = priorSummary ? summary.creditsPaise - priorSummary.creditsPaise : null;
  const debitDelta = priorTotals ? summary.debitsPaise - priorTotals.debitsPaise : null;
  const savingsMoved = summary.netTransfersPaise;

  const signed = (value: number) =>
    `${value >= 0 ? '+' : '−'}${formatINR(Math.abs(value))}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description={
          isCurrentPeriod
            ? `Here's how your money is doing this financial period (${selectedPeriod.rangeLabel}).`
            : `A look back at ${selectedPeriod.label} (${selectedPeriod.rangeLabel}). Savings balances always show where they stand today.`
        }
        meta={
          <>
            <Badge variant="orange">
              <FlaskConical className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              Demo snapshot · {formatDateLong(occurredAtFromDateInput(DEMO_TODAY, '09:00'))}
            </Badge>
            <Badge variant="outline">
              <CalendarDays className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              {selectedPeriod.rangeLabel}
              {isCurrentPeriod ? ' · current' : ' · historical period'}
            </Badge>
          </>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/analytics">Open Analytics</Link>
            </Button>
            <Button onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              Add transaction
            </Button>
          </>
        }
      />

      <section
        aria-label="Financial summary"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.35fr_1fr_1fr_1fr]"
      >
        <BalanceHero
          summary={summary}
          period={selectedPeriod}
          isCurrentPeriod={isCurrentPeriod}
          priorBankBalancePaise={priorSummary?.bankBalancePaise ?? null}
        />

        <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3 xl:col-span-3">
          <SummaryCard
            label="Monthly credits"
            valuePaise={summary.creditsPaise}
            icon={ArrowDownLeft}
            tone="credit"
            to="/transactions?type=credit"
            deltaText={creditDelta !== null ? signed(creditDelta) : undefined}
            deltaTone={creditDelta === null ? 'neutral' : creditDelta >= 0 ? 'positive' : 'negative'}
            deltaDirection={
              creditDelta === null ? 'flat' : creditDelta > 0 ? 'up' : creditDelta < 0 ? 'down' : 'flat'
            }
            deltaCaption={priorTotals ? 'vs previous period' : 'No earlier demo period'}
          />
          <SummaryCard
            label="Monthly debits"
            valuePaise={summary.debitsPaise}
            icon={ArrowUpRight}
            tone="debit"
            to="/transactions?type=debit"
            deltaText={debitDelta !== null ? signed(debitDelta) : undefined}
            deltaTone={debitDelta === null ? 'neutral' : debitDelta <= 0 ? 'positive' : 'negative'}
            deltaDirection={
              debitDelta === null ? 'flat' : debitDelta > 0 ? 'up' : debitDelta < 0 ? 'down' : 'flat'
            }
            deltaCaption={priorTotals ? 'vs previous period' : 'No earlier demo period'}
          />
          <SummaryCard
            label="Total savings"
            valuePaise={buckets.total}
            icon={PiggyBank}
            tone="savings"
            to="/savings"
            deltaText={signed(savingsMoved)}
            deltaTone={savingsMoved >= 0 ? 'positive' : 'negative'}
            deltaDirection={savingsMoved > 0 ? 'up' : savingsMoved < 0 ? 'down' : 'flat'}
            deltaCaption="net moved this period"
          />
        </div>
      </section>

      <section aria-label="Cash flow and spending mix" className="grid gap-4 lg:grid-cols-12">
        <CashFlowChart trend={trend} />
        <SpendingDonut spending={spending} totalDebitsPaise={summary.debitsPaise} />
      </section>

      <section aria-label="Activity and budgets" className="grid gap-4 lg:grid-cols-12">
        <RecentTransactionsCard
          transactions={periodTransactions}
          period={selectedPeriod}
          onAddTransaction={() => setAddOpen(true)}
        />
        <BudgetSnapshot items={budgets} periodLabel={selectedPeriod.label} />
      </section>

      <SavingsOverview
        dreamPaise={buckets.dream}
        dreamTargetPaise={dreamTarget}
        dreamCount={activeDreams.length}
        bigPaise={buckets.big}
        bigTargetPaise={bigTarget}
        emergencyPaise={buckets.emergency}
      />

      <AddTransactionDialog open={addOpen} onOpenChange={setAddOpen} />
    </div>
  );
}
