import { useId, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { useChartMotion } from '@/hooks/useChartMotion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import type { MonthlyTrendPoint } from '@/types/finance';
import { formatCompactINR, formatINR } from '@/utils/format';

type RangeOption = '6' | '3';

const RANGE_OPTIONS: Array<{ value: RangeOption; label: string }> = [
  { value: '6', label: '6 periods' },
  { value: '3', label: '3 periods' },
];

function CashFlowTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as MonthlyTrendPoint | undefined;
  if (!point) return null;

  return (
    <div className="min-w-[200px] rounded-[18px] border border-[#E9E3DA] bg-white/96 p-3.5 shadow-dialog backdrop-blur-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold text-[#242424]">{point.fullLabel}</p>
        {point.isCurrent ? (
          <span className="rounded-full bg-[#FFF1E8] px-2 py-0.5 text-[10px] font-bold text-[#963B0F]">
            To date
          </span>
        ) : null}
      </div>
      <dl className="mt-2.5 space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-4">
          <dt className="flex items-center gap-1.5 text-[#6B6B67]">
            <span className="h-2 w-2 rounded-full bg-[#F3AE86]" aria-hidden="true" />
            Money in
          </dt>
          <dd className="font-numeric font-bold text-[#242424]">
            {formatINR(point.creditsPaise)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="flex items-center gap-1.5 text-[#6B6B67]">
            <span className="h-2 w-2 rounded-full bg-[#F47738]" aria-hidden="true" />
            Spending
          </dt>
          <dd className="font-numeric font-bold text-[#242424]">
            {formatINR(point.debitsPaise)}
          </dd>
        </div>
        <div className="mt-1 flex items-center justify-between gap-4 border-t border-[#F0EBE4] pt-1.5">
          <dt className="flex items-center gap-1.5 text-[#6B6B67]">
            <span className="h-2 w-2 rounded-full bg-[#1B7A57]" aria-hidden="true" />
            Moved to savings
          </dt>
          <dd className="font-numeric font-bold text-[#1B7A57]">
            {point.savingsAddedPaise >= 0 ? '+' : '−'}
            {formatINR(Math.abs(point.savingsAddedPaise))}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function CashFlowChart({ trend }: { trend: MonthlyTrendPoint[] }) {
  const [range, setRange] = useState<RangeOption>('6');
  const reduceMotion = useChartMotion();
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const data = useMemo(() => trend.slice(-Number(range)), [range, trend]);

  const ariaLabel = `Grouped bar chart of income and spending for the last ${data.length} financial periods: ${data
    .map(
      (point) =>
        `${point.fullLabel}, income ${formatINR(point.creditsPaise)}, spending ${formatINR(point.debitsPaise)}`,
    )
    .join('; ')}.`;

  return (
    <Card className="flex h-full flex-col lg:col-span-8">
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Cash flow</CardTitle>
          <CardDescription>Income against spending, period by period.</CardDescription>
        </div>
        <SegmentedControl
          options={RANGE_OPTIONS}
          value={range}
          onValueChange={setRange}
          ariaLabel="Cash flow chart range"
          size="sm"
          className="shrink-0"
        />
      </CardHeader>

      <CardContent className="flex flex-1 flex-col pt-4">
        <div className="h-[236px] w-full sm:h-[252px]" role="img" aria-label={ariaLabel}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 4, left: -18, bottom: 0 }} barGap={8}>
              <defs>
                <linearGradient id={`in-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FFD5BC" />
                  <stop offset="100%" stopColor="#FFE8D9" />
                </linearGradient>
                <linearGradient id={`out-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F47738" />
                  <stop offset="100%" stopColor="#FFB085" />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#F0EBE4" strokeDasharray="3 5" />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                dy={8}
                tick={{ fill: '#8A857E', fontSize: 11.5, fontWeight: 600 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={52}
                tickFormatter={(value: number) => formatCompactINR(value)}
                tick={{ fill: '#8A857E', fontSize: 11 }}
              />
              <Tooltip
                cursor={{ fill: 'rgba(244,119,56,0.055)', radius: 12 }}
                content={(props) => (
                  <CashFlowTooltip active={props.active} payload={props.payload} />
                )}
              />
              <Bar
                dataKey="creditsPaise"
                name="Money in"
                fill={`url(#in-${gradientId})`}
                radius={[7, 7, 3, 3]}
                maxBarSize={22}
                isAnimationActive={!reduceMotion}
                animationDuration={650}
              />
              <Bar
                dataKey="debitsPaise"
                name="Spending"
                fill={`url(#out-${gradientId})`}
                radius={[7, 7, 3, 3]}
                maxBarSize={22}
                isAnimationActive={!reduceMotion}
                animationDuration={650}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[#F3EFE9] pt-3.5 text-[11.5px]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#5C5954]">
              <span className="h-2 w-2 rounded-full bg-[#FFD0B3]" aria-hidden="true" />
              Money in
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#5C5954]">
              <span className="h-2 w-2 rounded-full bg-[#F47738]" aria-hidden="true" />
              Spending
            </span>
          </div>
          <span className="text-[#8A857E]">The latest period is still in progress.</span>
        </div>
      </CardContent>
    </Card>
  );
}
