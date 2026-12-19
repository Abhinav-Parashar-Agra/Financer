import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { useChartMotion } from '@/hooks/useChartMotion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { MonthlyAnalytics } from '@/types/finance';
import { cn } from '@/lib/utils';
import { formatINR, formatPercent } from '@/utils/format';

function ComparisonTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const entry = payload[0]?.payload as
    | { name: string; value: number; color: string }
    | undefined;
  if (!entry) return null;
  return (
    <div className="rounded-[16px] border border-[#E9E3DA] bg-white/96 px-3 py-2.5 shadow-dialog backdrop-blur-sm">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-[#6B6B67]">
        <span
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: entry.color }}
          aria-hidden="true"
        />
        {entry.name}
      </p>
      <p className="font-numeric mt-1 text-sm font-bold text-[#242424]">
        {formatINR(entry.value)}
      </p>
    </div>
  );
}

export function CreditDebitComparison({ analytics }: { analytics: MonthlyAnalytics }) {
  const reduceMotion = useChartMotion();
  const comparison = [
    { name: 'Credits', value: analytics.creditsPaise, color: '#2E9B6B' },
    { name: 'Debits', value: analytics.debitsPaise, color: '#D14343' },
  ];
  const keptRatio =
    analytics.creditsPaise > 0 ? analytics.netCashFlowPaise / analytics.creditsPaise : 0;

  return (
    <Card className="flex h-full flex-col lg:col-span-4">
      <CardHeader>
        <CardTitle>Credits vs debits</CardTitle>
        <CardDescription>
          Money in against real spending for {analytics.label}.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col pt-2">
        <div
          className="h-[124px] w-full"
          role="img"
          aria-label={`Comparison chart for ${analytics.label}: credits ${formatINR(analytics.creditsPaise)}, debits ${formatINR(analytics.debitsPaise)}.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={comparison}
              layout="vertical"
              margin={{ top: 6, right: 8, left: 0, bottom: 6 }}
              barCategoryGap={16}
            >
              <XAxis type="number" hide domain={[0, 'dataMax']} />
              <YAxis
                type="category"
                dataKey="name"
                width={58}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#4E4B46', fontSize: 12, fontWeight: 700 }}
              />
              <Tooltip
                cursor={{ fill: 'rgba(244,119,56,0.045)' }}
                content={(props) => (
                  <ComparisonTooltip active={props.active} payload={props.payload} />
                )}
              />
              <Bar
                dataKey="value"
                radius={[0, 8, 8, 0]}
                barSize={22}
                isAnimationActive={!reduceMotion}
                animationDuration={650}
              >
                {comparison.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-2 rounded-[18px] border border-[#F1ECE5] bg-[#FCFBF9] p-4">
          <p className="text-[11.5px] font-semibold text-[#77736D]">
            Net cash flow (credits − debits)
          </p>
          <p
            className={cn(
              'font-numeric mt-1 font-display text-[27px] leading-none font-bold tracking-[-0.035em]',
              analytics.netCashFlowPaise >= 0 ? 'text-[#1B6B4C]' : 'text-[#B42318]',
            )}
          >
            {analytics.netCashFlowPaise >= 0 ? '+' : '−'}
            {formatINR(Math.abs(analytics.netCashFlowPaise))}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#EEE8DF] pt-3 text-[11.5px]">
            <div>
              <p className="text-[#8A857E]">Kept after spending</p>
              <p className="font-numeric mt-0.5 text-[13px] font-bold text-[#2B2926]">
                {analytics.creditsPaise > 0 ? formatPercent(keptRatio, 1) : '—'}
              </p>
            </div>
            <div>
              <p className="text-[#8A857E]">Moved to savings</p>
              <p className="font-numeric mt-0.5 text-[13px] font-bold text-[#2B2926]">
                {analytics.creditsPaise > 0 ? formatPercent(analytics.savingsRate, 1) : '—'}
              </p>
            </div>
          </div>
        </div>

        <p className="mt-auto pt-4 text-[11.5px] leading-relaxed text-[#8A857E]">
          Internal transfers to savings are left out of both bars, so they can never look like
          spending.
        </p>
      </CardContent>
    </Card>
  );
}
