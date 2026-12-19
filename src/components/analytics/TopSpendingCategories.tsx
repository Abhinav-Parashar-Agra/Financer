import { ArrowRight, ChartPie } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { CATEGORY_META } from '@/data/demo/categories';
import type { CategorySpend } from '@/types/finance';
import { formatINR, formatPercent } from '@/utils/format';

export function TopSpendingCategories({
  spending,
  periodLabel,
}: {
  spending: CategorySpend[];
  periodLabel: string;
}) {
  const top = spending.filter((item) => item.amountPaise > 0).slice(0, 5);
  const highest = top[0]?.amountPaise ?? 0;

  return (
    <Card className="flex h-full flex-col lg:col-span-5">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Top spending categories</CardTitle>
          <CardDescription>Ranked by amount for {periodLabel}.</CardDescription>
        </div>
        <Link
          to="/transactions?type=debit"
          aria-label="View all debits in Transactions"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#ECE6DD] bg-[#FBFAF7] text-[#77736D] transition-colors hover:border-[#E2D4C4] hover:text-[#B54311] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35"
        >
          <ArrowRight className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
        </Link>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col pt-3">
        {top.length === 0 ? (
          <EmptyState
            compact
            icon={ChartPie}
            title="Nothing spent yet"
            description={`Add a debit for ${periodLabel} and your highest spending categories will be ranked here.`}
            className="my-auto"
          />
        ) : (
          <ol className="space-y-4">
            {top.map((item, index) => {
              const meta = CATEGORY_META[item.category];
              return (
                <li key={item.category}>
                  <div className="flex items-center gap-3">
                    <span className="font-numeric inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F6F2EC] text-[11px] font-bold text-[#6B6B67]">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-[13px] leading-tight font-semibold text-[#2B2926]">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: meta.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{meta.label}</span>
                      </p>
                      <p className="mt-1 pl-4 text-[11px] text-[#8A857E]">
                        {formatPercent(item.share, 1)} of this period&apos;s spending
                      </p>
                    </div>
                    <span className="font-numeric shrink-0 text-[13.5px] font-bold text-[#242424]">
                      {formatINR(item.amountPaise)}
                    </span>
                  </div>
                  <div className="mt-2 pl-10">
                    <Progress
                      value={highest > 0 ? item.amountPaise / highest : 0}
                      label={`${meta.label}: ${formatINR(item.amountPaise)}, ${formatPercent(item.share, 1)} of spending`}
                      color={meta.color}
                      className="h-1.5"
                    />
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#F3EFE9] pt-4 text-[11.5px] text-[#8A857E]">
          <span>Bars are scaled against your highest category.</span>
          <Link
            to="/transactions?type=debit"
            className="rounded-full font-bold text-[#B54311] underline-offset-4 hover:underline"
          >
            View all debits
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
