import {
  CircleAlert,
  CircleCheck,
  Clock3,
  Info,
  Plus,
  SlidersHorizontal,
  TriangleAlert,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import { AddBudgetDialog } from '@/components/budgets/AddBudgetDialog';
import { AdjustBudgetDialog } from '@/components/budgets/AdjustBudgetDialog';
import { DataStatusBadge } from '@/components/layout/DataStatusBadge';
import { PageHeader } from '@/components/layout/PageHeader';
import { AddTransactionDialog } from '@/components/transactions/AddTransactionDialog';
import { CategoryIcon } from '@/components/transactions/category-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { useFinance } from '@/context/finance-context';
import {
  BUDGET_CATEGORIES,
  BUDGET_STATUS_META,
  CATEGORY_META,
} from '@/data/demo/categories';
import { cn } from '@/lib/utils';
import type { BudgetProgress, BudgetStatus } from '@/types/finance';
import { getBudgetProgressList } from '@/utils/finance';
import { formatINR, formatPercent } from '@/utils/format';

const STATUS_ICONS: Record<BudgetStatus, LucideIcon> = {
  normal: CircleCheck,
  approaching: Clock3,
  exhausted: CircleAlert,
  overspent: TriangleAlert,
};

const STATUS_ORDER: BudgetStatus[] = ['normal', 'approaching', 'exhausted', 'overspent'];

function BudgetCard({
  progress,
  onAdjust,
}: {
  progress: BudgetProgress;
  onAdjust: () => void;
}) {
  const categoryMeta = CATEGORY_META[progress.budget.category];
  const statusMeta = BUDGET_STATUS_META[progress.status];
  const StatusIcon = STATUS_ICONS[progress.status];
  const isOverspent = progress.status === 'overspent';
  // Backend warning levels distinguish 70% informational from 90% warning.
  const badgeLabel =
    progress.warningLevel === 'warning' ? 'Close to limit' : statusMeta.label;
  const alertCopy = isOverspent
    ? 'Spending is still accepted. Financer flags this as a warning, never as a block.'
    : progress.warningMessage ?? statusMeta.hint;

  const remainingCopy = isOverspent
    ? `Over by ${formatINR(Math.abs(progress.remainingPaise))}`
    : progress.status === 'exhausted'
      ? '₹0 left — limit reached'
      : `${formatINR(progress.remainingPaise)} left`;

  return (
    <article
      className={cn(
        'flex flex-col rounded-[24px] border p-5 shadow-card transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-card-hover sm:p-6',
        statusMeta.cardClass,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#FFF3EA] text-[#B54311]">
            <CategoryIcon category={progress.budget.category} className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-[19px] leading-tight font-semibold tracking-[-0.025em] text-[#242424]">
              {categoryMeta.label}
            </h2>
            <p className="mt-0.5 text-[11.5px] leading-snug font-medium text-[#77736D]">
              {categoryMeta.hint}
            </p>
          </div>
        </div>
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] leading-none font-bold whitespace-nowrap',
            statusMeta.badgeClass,
          )}
        >
          <StatusIcon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          {badgeLabel}
        </span>
      </div>

      <div className="mt-5">
        <p className="text-[11.5px] font-semibold text-[#77736D]">Spent of monthly budget</p>
        <p className="font-numeric mt-1.5 font-display text-[28px] leading-none font-bold tracking-[-0.04em] text-[#242424]">
          {formatINR(progress.spentPaise, { decimals: true })}
          <span className="ml-1.5 font-sans text-[13px] font-medium tracking-normal text-[#77736D]">
            of {formatINR(progress.budget.limitPaise)}
          </span>
        </p>
      </div>

      <div className="mt-5">
        <Progress
          value={progress.ratio}
          label={`${categoryMeta.label} budget: ${formatPercent(progress.ratio)} used — ${statusMeta.label}`}
          color={statusMeta.barColor}
          markerAt={0.7}
          className="h-2.5"
        />
        <div className="mt-2.5 flex items-center justify-between gap-3 text-[12px]">
          <span
            className={cn(
              'font-semibold',
              isOverspent ? 'text-[#B42318]' : 'text-[#55524D]',
            )}
          >
            {remainingCopy}
          </span>
          <span
            className="font-numeric shrink-0 text-[12.5px] font-bold"
            style={{ color: statusMeta.textColor }}
          >
            {formatPercent(progress.ratio)} used
          </span>
        </div>
      </div>

      <div
        className={cn(
          'mt-4 flex items-start gap-2 rounded-[14px] px-3 py-2.5 text-[11.5px] leading-relaxed font-medium',
          statusMeta.badgeClass,
        )}
      >
        <StatusIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
        <p>{alertCopy}</p>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-black/[0.06] pt-4">
        <span className="text-[11.5px] font-medium text-[#8A857E]">
          Marker shows the 70% watch point
        </span>
        <Button variant="outline" size="sm" onClick={onAdjust} className="bg-white/80">
          <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
          Adjust budget
        </Button>
      </div>
    </article>
  );
}

export default function BudgetsPage() {
  const { state, selectedPeriod, mode } = useFinance();
  const [addOpen, setAddOpen] = useState(false);
  const [budgetAddOpen, setBudgetAddOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetProgress | null>(null);

  const items = useMemo(
    () => getBudgetProgressList(state, selectedPeriod.id),
    [state, selectedPeriod.id],
  );
  const availableCategories = useMemo(
    () =>
      BUDGET_CATEGORIES.filter(
        (category) => !items.some((item) => item.budget.category === category),
      ),
    [items],
  );

  const totalLimit = items.reduce((sum, item) => sum + item.budget.limitPaise, 0);
  const totalSpent = items.reduce((sum, item) => sum + item.spentPaise, 0);
  const remaining = totalLimit - totalSpent;
  const overallRatio = totalLimit > 0 ? totalSpent / totalLimit : 0;
  const overallColor = overallRatio > 1 ? '#D14343' : overallRatio >= 0.7 ? '#D98A1C' : '#F47738';

  const statusCounts = useMemo(() => {
    const counts: Record<BudgetStatus, number> = {
      normal: 0,
      approaching: 0,
      exhausted: 0,
      overspent: 0,
    };
    for (const item of items) counts[item.status] += 1;
    return counts;
  }, [items]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Budgets"
        description="Give every category a monthly limit, see how much room is left, and get a nudge as you approach the edge. Financer warns — it never stops you from spending."
        meta={
          <>
            <DataStatusBadge demoLabel="Demo plan" />
            <Badge variant="outline">
              {selectedPeriod.label} · {selectedPeriod.rangeLabel}
            </Badge>
          </>
        }
        actions={
          <>
            {mode === 'live' && availableCategories.length > 0 ? (
              <Button variant="outline" onClick={() => setBudgetAddOpen(true)}>
                <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                Add budget
              </Button>
            ) : null}
            <Button onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              Add transaction
            </Button>
          </>
        }
      />

      <div className="flex items-start gap-2.5 rounded-[18px] border border-[#F1E3D6] bg-[#FFF8F2] px-4 py-3 text-[12.5px] leading-relaxed text-[#6E4A34]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#B54311]" strokeWidth={1.9} aria-hidden="true" />
        <p>
          {mode === 'demo'
            ? 'Budgets are calculated on the frontend from demo debits only — transfers to savings never touch them. Add a debit above a limit to see an in-app warning while the transaction is still accepted.'
            : 'Budgets and warning levels come from the backend ledger. Only posted debits count — transfers to savings never touch them, and spending past a limit is still accepted with an overspending warning.'}
        </p>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No budget plan for this period"
          description="There are no category budgets to show for this financial period yet."
          action={
            mode === 'live' && availableCategories.length > 0 ? (
              <Button size="sm" onClick={() => setBudgetAddOpen(true)}>
                <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                Create a budget
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <section aria-label="Budget health summary" className="grid gap-4 lg:grid-cols-12">
            <Card className="relative overflow-hidden lg:col-span-7">
              <div
                className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-[#FFF1E8] blur-2xl"
                aria-hidden="true"
              />
              <CardHeader className="relative flex-row items-start justify-between gap-3">
                <div>
                  <CardTitle>Budget health</CardTitle>
                  <CardDescription>
                    Your whole plan for {selectedPeriod.label}, rolled into one view.
                  </CardDescription>
                </div>
                <span className="font-numeric shrink-0 rounded-full bg-[#FFF1E8] px-2.5 py-1 text-[11.5px] font-bold text-[#963B0F]">
                  {formatPercent(overallRatio)} used
                </span>
              </CardHeader>
              <CardContent className="relative">
                <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
                  <p className="font-numeric font-display text-[36px] leading-none font-bold tracking-[-0.045em] text-[#242424] sm:text-[42px]">
                    {formatINR(totalSpent, { decimals: true })}
                  </p>
                  <p className="mb-1 text-[13px] font-medium text-[#77736D]">
                    spent of{' '}
                    <span className="font-numeric font-semibold text-[#4E4B46]">
                      {formatINR(totalLimit)}
                    </span>
                  </p>
                </div>

                <Progress
                  value={overallRatio}
                  label={`Overall budget used: ${formatPercent(overallRatio)}`}
                  color={overallColor}
                  markerAt={0.7}
                  className="mt-5 h-3"
                />

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="font-medium text-[#77736D]">
                    {remaining >= 0 ? (
                      <>
                        <span className="font-numeric font-bold text-[#242424]">
                          {formatINR(remaining)}
                        </span>{' '}
                        still available across all categories
                      </>
                    ) : (
                      <>
                        <span className="font-numeric font-bold text-[#B42318]">
                          {formatINR(Math.abs(remaining))}
                        </span>{' '}
                        over the total plan
                      </>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8A857E]">
                    <span className="inline-block h-2 w-px bg-[#B9B1A6]" aria-hidden="true" />
                    70% watch marker
                  </span>
                </div>

                <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-[#F3EFE9] pt-4 sm:grid-cols-4">
                  <div>
                    <dt className="text-[11.5px] font-semibold text-[#8A857E]">Categories</dt>
                    <dd className="font-numeric mt-1 font-display text-[20px] font-bold text-[#242424]">
                      {items.length}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] font-semibold text-[#8A857E]">Room left</dt>
                    <dd className="font-numeric mt-1 font-display text-[20px] font-bold text-[#242424]">
                      {remaining >= 0 ? formatINR(remaining) : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] font-semibold text-[#8A857E]">Transfers counted</dt>
                    <dd className="font-numeric mt-1 font-display text-[20px] font-bold text-[#242424]">
                      ₹0
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11.5px] font-semibold text-[#8A857E]">Warnings block?</dt>
                    <dd className="mt-1 font-display text-[20px] font-bold text-[#242424]">Never</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Spending states</CardTitle>
                <CardDescription>
                  Four clear signals help you read every category at a glance.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-2">
                <ul className="grid grid-cols-2 gap-3">
                  {STATUS_ORDER.map((status) => {
                    const meta = BUDGET_STATUS_META[status];
                    const Icon = STATUS_ICONS[status];
                    return (
                      <li
                        key={status}
                        className="rounded-[18px] border border-[#F0EAE2] bg-[#FCFBF9] p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              'inline-flex h-8 w-8 items-center justify-center rounded-[11px]',
                              meta.badgeClass,
                            )}
                          >
                            <Icon className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                          </span>
                          <span className="font-numeric font-display text-[24px] leading-none font-bold text-[#242424]">
                            {statusCounts[status]}
                          </span>
                        </div>
                        <p className="mt-3 text-[12.5px] font-bold text-[#2F2C29]">{meta.label}</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[#77736D]">
                          {meta.hint}
                        </p>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-4 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[#8A857E]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Counts reflect {selectedPeriod.label}. Budget states are recalculated whenever
                  you add a debit or adjust a limit.
                </p>
              </CardContent>
            </Card>
          </section>

          <section aria-labelledby="budget-categories-heading" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2
                  id="budget-categories-heading"
                  className="font-display text-[22px] leading-tight font-semibold tracking-[-0.03em] sm:text-[24px]"
                >
                  Category budgets
                </h2>
                <p className="mt-1 text-[13px] text-[#6B6B67]">
                  Limits apply per financial period. Adjust any card to see the state change
                  instantly.
                </p>
              </div>
              <span className="text-[11.5px] font-medium text-[#8A857E]">
                {mode === 'demo'
                  ? 'Frontend-only calculations in demo mode'
                  : 'Backend-validated budgets and thresholds'}
              </span>
            </div>

            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {items.map((item) => (
                <BudgetCard
                  key={item.budget.id}
                  progress={item}
                  onAdjust={() => setEditing(item)}
                />
              ))}
            </div>
          </section>
        </>
      )}

      <AddTransactionDialog open={addOpen} onOpenChange={setAddOpen} />
      <AddBudgetDialog
        open={budgetAddOpen}
        onOpenChange={setBudgetAddOpen}
        availableCategories={availableCategories}
      />
      <AdjustBudgetDialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        progress={editing}
      />
    </div>
  );
}
