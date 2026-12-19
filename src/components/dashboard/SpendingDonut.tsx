import { ArrowUpRight, ChartPie } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';

import { useChartMotion } from '@/hooks/useChartMotion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { CATEGORY_META } from '@/data/demo/categories';
import type { CategorySpend } from '@/types/finance';
import { formatINR, formatPercent } from '@/utils/format';

export function SpendingDonut({
  spending,
  totalDebitsPaise,
}: {
  spending: CategorySpend[];
  totalDebitsPaise: number;
}) {
  const reduceMotion = useChartMotion();
  const pieData = spending
    .filter((item) => item.amountPaise > 0)
    .map((item) => ({
      name: CATEGORY_META[item.category].label,
      value: item.amountPaise,
      color: CATEGORY_META[item.category].color,
    }));
  const hasSpending = pieData.length > 0;
  const labelSummary = spending
    .filter((item) => item.amountPaise > 0)
    .map(
      (item) =>
        `${CATEGORY_META[item.category].label} ${formatPercent(item.share)} (${formatINR(item.amountPaise)})`,
    )
    .join(', ');

  return (
    <Card className="flex h-full flex-col lg:col-span-4">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Spending mix</CardTitle>
          <CardDescription>Where this period&apos;s money went.</CardDescription>
        </div>
        <Link
          to="/analytics"
          aria-label="Open spending analytics"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#ECE6DD] bg-[#FBFAF7] text-[#77736D] transition-colors hover:border-[#E2D4C4] hover:text-[#B54311] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35"
        >
          <ArrowUpRight className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
        </Link>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col pt-2">
        {hasSpending ? (
          <>
            <div
              className="relative mx-auto h-[198px] w-full max-w-[240px]"
              role="img"
              aria-label={`Spending by category donut chart. Total spent ${formatINR(totalDebitsPaise)}. ${labelSummary}.`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={[{ name: 'Track', value: 1 }]}
                    dataKey="value"
                    innerRadius={62}
                    outerRadius={86}
                    fill="#F3EFE9"
                    stroke="none"
                    isAnimationActive={false}
                  />
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={62}
                    outerRadius={86}
                    paddingAngle={3}
                    cornerRadius={6}
                    stroke="none"
                    startAngle={90}
                    endAngle={-270}
                    isAnimationActive={!reduceMotion}
                    animationDuration={700}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[10.5px] font-semibold text-[#8A857E]">Spent</span>
                <span className="font-numeric font-display text-[22px] leading-tight font-bold tracking-[-0.035em] text-[#242424]">
                  {formatINR(totalDebitsPaise)}
                </span>
              </div>
            </div>

            <ul className="mt-3 space-y-2.5">
              {spending.map((item) => {
                const meta = CATEGORY_META[item.category];
                return (
                  <li key={item.category} className="flex items-center gap-2 text-xs">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: meta.color }}
                      aria-hidden="true"
                    />
                    <span
                      className={
                        item.amountPaise > 0
                          ? 'min-w-0 flex-1 truncate font-medium text-[#4E4B46]'
                          : 'min-w-0 flex-1 truncate font-medium text-[#A39E97]'
                      }
                    >
                      {meta.label}
                    </span>
                    <span className="font-numeric w-9 text-right text-[11px] text-[#8A857E]">
                      {formatPercent(item.share)}
                    </span>
                    <span
                      className={
                        item.amountPaise > 0
                          ? 'font-numeric w-[58px] text-right text-[12px] font-semibold text-[#2D2B28]'
                          : 'font-numeric w-[58px] text-right text-[12px] font-semibold text-[#A39E97]'
                      }
                    >
                      {formatINR(item.amountPaise)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <EmptyState
            compact
            icon={ChartPie}
            title="No spending yet"
            description="Debits you add for this period will show up here as a category breakdown."
            className="my-auto"
          />
        )}
      </CardContent>
    </Card>
  );
}
