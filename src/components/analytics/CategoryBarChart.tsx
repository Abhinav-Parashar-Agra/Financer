import { ChartPie } from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { useChartMotion } from '@/hooks/useChartMotion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { CATEGORY_META } from '@/data/demo/categories';
import type { CategorySpend } from '@/types/finance';
import { formatINR, formatPercent } from '@/utils/format';

interface CategoryChartDatum {
  name: string;
  value: number;
  color: string;
  share: number;
}

function CategoryTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload as CategoryChartDatum | undefined;
  if (!datum) return null;
  return (
    <div className="rounded-[16px] border border-[#E9E3DA] bg-white/96 px-3 py-2.5 shadow-dialog backdrop-blur-sm">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-[#5C5954]">
        <span
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: datum.color }}
          aria-hidden="true"
        />
        {datum.name}
      </p>
      <p className="font-numeric mt-1 text-sm font-bold text-[#242424]">
        {formatINR(datum.value)}
        <span className="ml-1.5 text-[11px] font-medium text-[#77736D]">
          {formatPercent(datum.share, 1)} of spending
        </span>
      </p>
    </div>
  );
}

export function CategoryBarChart({
  spending,
  periodLabel,
}: {
  spending: CategorySpend[];
  periodLabel: string;
}) {
  const reduceMotion = useChartMotion();
  const chartData: CategoryChartDatum[] = spending
    .filter((item) => item.amountPaise > 0)
    .map((item) => ({
      name: CATEGORY_META[item.category].label,
      value: item.amountPaise,
      color: CATEGORY_META[item.category].color,
      share: item.share,
    }));

  const ariaLabel = `Horizontal bar chart of spending by category for ${periodLabel}: ${chartData
    .map((item) => `${item.name} ${formatINR(item.value)}`)
    .join(', ')}.`;

  return (
    <Card className="flex h-full flex-col lg:col-span-7">
      <CardHeader>
        <CardTitle>Category-wise spending</CardTitle>
        <CardDescription>
          Every debit in {periodLabel}, grouped by category. Transfers are excluded.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col pt-3">
        {chartData.length === 0 ? (
          <EmptyState
            compact
            icon={ChartPie}
            title="No spending to break down"
            description={`There are no debits recorded for ${periodLabel} yet. Add one and the categories will appear here.`}
            className="my-auto"
          />
        ) : (
          <div
            className="w-full"
            style={{ height: Math.max(chartData.length * 44 + 26, 190) }}
            role="img"
            aria-label={ariaLabel}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 14, left: 4, bottom: 4 }}
                barCategoryGap={12}
              >
                <XAxis type="number" hide domain={[0, 'dataMax']} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={98}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#4E4B46', fontSize: 11.5, fontWeight: 650 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(244,119,56,0.045)' }}
                  content={(props) => (
                    <CategoryTooltip active={props.active} payload={props.payload} />
                  )}
                />
                <Bar
                  dataKey="value"
                  radius={[0, 8, 8, 0]}
                  barSize={18}
                  isAnimationActive={!reduceMotion}
                  animationDuration={650}
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#F3EFE9] pt-3.5 text-[11.5px] text-[#8A857E]">
          <span>Sorted from highest to lowest spending.</span>
          <span className="font-medium text-[#5C5954]">Amounts are also listed under Top spending categories.</span>
        </div>
      </CardContent>
    </Card>
  );
}
