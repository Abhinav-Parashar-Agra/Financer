import { ArrowRight, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { BUDGET_STATUS_META, CATEGORY_META } from '@/data/demo/categories';
import { cn } from '@/lib/utils';
import type { BudgetProgress } from '@/types/finance';
import { formatINR, formatPercent } from '@/utils/format';

export function BudgetSnapshot({
  items,
  periodLabel,
  className,
  title = 'Budget overview',
  description,
}: {
  items: BudgetProgress[];
  periodLabel: string;
  className?: string;
  title?: string;
  description?: string;
}) {
  const totalLimit = items.reduce((sum, item) => sum + item.budget.limitPaise, 0);
  const totalSpent = items.reduce((sum, item) => sum + item.spentPaise, 0);
  const overallRatio = totalLimit > 0 ? totalSpent / totalLimit : 0;
  const overallColor = overallRatio > 1 ? '#D14343' : overallRatio >= 0.75 ? '#D98A1C' : '#F47738';

  return (
    <Card className={cn('flex h-full flex-col lg:col-span-4', className)}>
      <CardHeader className="flex-row items-start justify-between gap-3 pb-3">
        <div>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description ?? `Category limits for ${periodLabel}.`}</CardDescription>
        </div>
        <Link
          to="/budgets"
          className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-bold text-[#B54311] underline-offset-4 transition-colors hover:text-[#963B0F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35"
        >
          Manage
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
        </Link>
      </CardHeader>

      {items.length === 0 ? (
        <div className="px-5 pb-5 sm:px-6 sm:pb-6">
          <EmptyState
            compact
            icon={Wallet}
            title="No budget plan for this period"
            description="Open Budgets to review your category limits."
          />
        </div>
      ) : (
        <CardContent className="flex flex-1 flex-col pt-1">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[11.5px] font-semibold text-[#77736D]">Spent so far</p>
              <p className="font-numeric mt-1 font-display text-[25px] leading-none font-bold tracking-[-0.035em] text-[#242424]">
                {formatINR(totalSpent)}
                <span className="ml-1.5 font-sans text-[12.5px] font-medium text-[#77736D]">
                  of {formatINR(totalLimit)}
                </span>
              </p>
            </div>
            <span className="font-numeric mb-0.5 rounded-full bg-[#FFF1E8] px-2.5 py-1 text-[11px] font-bold text-[#963B0F]">
              {formatPercent(overallRatio)} used
            </span>
          </div>
          <Progress
            value={overallRatio}
            label={`Overall budget used: ${formatPercent(overallRatio)}`}
            color={overallColor}
            markerAt={0.75}
            className="mt-3"
          />

          <ul className="mt-5 space-y-3.5">
            {items.map((item) => {
              const meta = CATEGORY_META[item.budget.category];
              const status = BUDGET_STATUS_META[item.status];
              return (
                <li key={item.budget.id}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 font-semibold text-[#3C3935]">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: meta.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{meta.label}</span>
                    </span>
                    <span className="font-numeric shrink-0 text-[11.5px] text-[#77736D]">
                      {formatINR(item.spentPaise)}
                      <span className="text-[#ABA59D]"> / {formatINR(item.budget.limitPaise)}</span>
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2.5">
                    <Progress
                      value={item.ratio}
                      label={`${meta.label} budget: ${formatPercent(item.ratio)} used — ${status.label}`}
                      color={status.barColor}
                      markerAt={0.75}
                      className="h-1.5 flex-1"
                    />
                    <span
                      className="font-numeric w-9 shrink-0 text-right text-[11px] font-bold"
                      style={{ color: status.textColor }}
                    >
                      {formatPercent(item.ratio)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </CardContent>
      )}
    </Card>
  );
}
