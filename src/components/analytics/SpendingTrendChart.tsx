import { useId } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { useChartMotion } from '@/hooks/useChartMotion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { MonthlyTrendPoint } from '@/types/finance';
import { formatCompactINR, formatINR } from '@/utils/format';

function SpendingTooltip({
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
    <div className="min-w-[196px] rounded-[18px] border border-[#E9E3DA] bg-white/96 p-3.5 shadow-dialog backdrop-blur-sm">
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
          <dt className="text-[#6B6B67]">Spending</dt>
          <dd className="font-numeric font-bold text-[#242424]">
            {formatINR(point.debitsPaise)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-[#6B6B67]">Credits</dt>
          <dd className="font-numeric font-bold text-[#242424]">
            {formatINR(point.creditsPaise)}
          </dd>
        </div>
        <div className="mt-1 flex items-center justify-between gap-4 border-t border-[#F0EBE4] pt-1.5">
          <dt className="text-[#6B6B67]">Moved to savings</dt>
          <dd className="font-numeric font-bold text-[#1B7A57]">
            {point.savingsAddedPaise >= 0 ? '+' : '−'}
            {formatINR(Math.abs(point.savingsAddedPaise))}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function SpendingTrendChart({ data }: { data: MonthlyTrendPoint[] }) {
  const reduceMotion = useChartMotion();
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const average =
    data.length > 0
      ? Math.round(data.reduce((sum, point) => sum + point.debitsPaise, 0) / data.length)
      : 0;

  const ariaLabel = `Area chart of monthly spending across ${data.length} financial periods: ${data
    .map((point) => `${point.fullLabel}, ${formatINR(point.debitsPaise)} spent`)
    .join('; ')}. Average ${formatINR(average)} per period.`;

  return (
    <Card className="flex h-full flex-col lg:col-span-8">
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Monthly expenditure</CardTitle>
          <CardDescription>
            Spending by financial period, with your average marked for context.
          </CardDescription>
        </div>
        <span className="font-numeric hidden shrink-0 rounded-full bg-[#FFF1E8] px-2.5 py-1 text-[11.5px] font-bold text-[#963B0F] sm:inline-flex">
          Avg {formatINR(average)} / period
        </span>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col pt-4">
        <div className="h-[250px] w-full sm:h-[272px]" role="img" aria-label={ariaLabel}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id={`spend-area-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F47738" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#F47738" stopOpacity={0.02} />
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
              <ReferenceLine y={average} stroke="#D9B7A3" strokeDasharray="5 5" strokeWidth={1.2} />
              <Tooltip
                cursor={{ stroke: '#E7D6C9', strokeWidth: 1 }}
                content={(props) => (
                  <SpendingTooltip active={props.active} payload={props.payload} />
                )}
              />
              <Area
                type="monotone"
                dataKey="debitsPaise"
                name="Spending"
                stroke="#F47738"
                strokeWidth={2.6}
                fill={`url(#spend-area-${gradientId})`}
                dot={{ r: 3.2, fill: '#FFFFFF', stroke: '#F47738', strokeWidth: 2 }}
                activeDot={{ r: 5.5, fill: '#F47738', stroke: '#FFFFFF', strokeWidth: 2.5 }}
                isAnimationActive={!reduceMotion}
                animationDuration={700}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[#F3EFE9] pt-3.5 text-[11.5px]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#5C5954]">
              <span className="h-2 w-2 rounded-full bg-[#F47738]" aria-hidden="true" />
              Spending per period
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#5C5954]">
              <span className="inline-block h-px w-4 border-t border-dashed border-[#C79E86]" aria-hidden="true" />
              Average spending
            </span>
          </div>
          <span className="text-[#8A857E]">The latest period is to date.</span>
        </div>
      </CardContent>
    </Card>
  );
}
