import { useId } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { useChartMotion } from '@/hooks/useChartMotion';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { MonthlyTrendPoint } from '@/types/finance';
import { formatCompactINR, formatINR } from '@/utils/format';

function SavingsTooltip({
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
    <div className="min-w-[192px] rounded-[18px] border border-[#E9E3DA] bg-white/96 p-3.5 shadow-dialog backdrop-blur-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold text-[#242424]">{point.fullLabel}</p>
        {point.isCurrent ? (
          <span className="rounded-full bg-[#FFF1E8] px-2 py-0.5 text-[10px] font-bold text-[#963B0F]">
            Now
          </span>
        ) : null}
      </div>
      <dl className="mt-2.5 space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-[#6B6B67]">Savings balance</dt>
          <dd className="font-numeric font-bold text-[#1B6B4C]">
            {formatINR(point.savingsBalancePaise)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-[#6B6B67]">Moved this period</dt>
          <dd className="font-numeric font-bold text-[#242424]">
            {point.savingsAddedPaise >= 0 ? '+' : '−'}
            {formatINR(Math.abs(point.savingsAddedPaise))}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function SavingsGrowthChart({ data }: { data: MonthlyTrendPoint[] }) {
  const reduceMotion = useChartMotion();
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const latest = data[data.length - 1];
  const positive = (latest?.savingsAddedPaise ?? 0) >= 0;

  const ariaLabel = `Area chart of total savings balance at the end of each period: ${data
    .map((point) => `${point.fullLabel}, ${formatINR(point.savingsBalancePaise)}`)
    .join('; ')}.`;

  return (
    <Card className="flex h-full flex-col lg:col-span-7">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Savings growth</CardTitle>
          <CardDescription>
            Total across all three buckets at the end of each period.
          </CardDescription>
        </div>
        {latest ? (
          <Badge variant={positive ? 'green' : 'neutral'} className="hidden shrink-0 sm:inline-flex">
            {positive ? '+' : '−'}
            {formatINR(Math.abs(latest.savingsAddedPaise))} in {latest.label}
          </Badge>
        ) : null}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col pt-4">
        <div className="h-[236px] w-full" role="img" aria-label={ariaLabel}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id={`savings-area-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2E9B6B" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#2E9B6B" stopOpacity={0.02} />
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
                width={54}
                tickFormatter={(value: number) => formatCompactINR(value)}
                tick={{ fill: '#8A857E', fontSize: 11 }}
              />
              <Tooltip
                cursor={{ stroke: '#CFE0D6', strokeWidth: 1 }}
                content={(props) => (
                  <SavingsTooltip active={props.active} payload={props.payload} />
                )}
              />
              <Area
                type="monotone"
                dataKey="savingsBalancePaise"
                name="Savings balance"
                stroke="#2E9B6B"
                strokeWidth={2.6}
                fill={`url(#savings-area-${gradientId})`}
                dot={{ r: 3.2, fill: '#FFFFFF', stroke: '#2E9B6B', strokeWidth: 2 }}
                activeDot={{ r: 5.5, fill: '#2E9B6B', stroke: '#FFFFFF', strokeWidth: 2.5 }}
                isAnimationActive={!reduceMotion}
                animationDuration={700}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[#F3EFE9] pt-3.5 text-[11.5px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#5C5954]">
            <span className="h-2 w-2 rounded-full bg-[#2E9B6B]" aria-hidden="true" />
            Closing savings balance per period
          </span>
          <span className="text-[#8A857E]">
            Contributions add; withdrawals subtract. Neither counts as spending.
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
