import { ArrowRight, ArrowUpRight, Plus, Target } from 'lucide-react';
import { Link } from 'react-router-dom';

import { ContributionList } from '@/components/savings/ContributionList';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useFinance } from '@/context/finance-context';
import {
  getBucketBalances,
  getBucketGoal,
  getContributionsForBucket,
  getContributionTotals,
} from '@/utils/finance';
import { formatINR, formatPercent } from '@/utils/format';

export function BigBucketCard({ onAddMoney }: { onAddMoney: () => void }) {
  const { state, createSavingsGoal } = useFinance();
  const buckets = getBucketBalances(state);
  const goal = getBucketGoal(state, 'big');
  const hasGoal = state.goals.some((item) => item.bucket === 'big');
  const target = goal.targetPaise ?? 0;
  const current = buckets.big;
  const remaining = Math.max(target - current, 0);
  const progress = target > 0 ? Math.min(current / target, 1) : 0;
  const history = getContributionsForBucket(state, 'big');
  const totals = getContributionTotals(history);

  return (
    <Card id="big-savings" className="flex h-full scroll-mt-24 flex-col overflow-hidden">
      <div className="flex items-start justify-between gap-3 p-5 pb-4 sm:p-6 sm:pb-4">
        <div className="flex items-start gap-3.5">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#FFF4D9] text-[#946200]">
            <Target className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-[21px] leading-tight font-semibold tracking-[-0.03em]">
              Big Savings
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-[#6B6B67]">
              For plans that need more than a month of patience.
            </p>
          </div>
        </div>
        <Link
          to="/big-savings"
          aria-label="Open the Big Savings page"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#ECE6DD] bg-[#FBFAF7] text-[#77736D] transition-colors hover:border-[#E2D4C4] hover:text-[#B54311] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35"
        >
          <ArrowUpRight className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
        </Link>
      </div>

      <CardContent className="flex flex-1 flex-col pt-0">
        <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
          <div>
            <p className="text-[11.5px] font-semibold text-[#77736D]">Current savings</p>
            <p className="font-numeric mt-1 font-display text-[30px] leading-none font-bold tracking-[-0.04em] text-[#242424]">
              {formatINR(current, { decimals: true })}
            </p>
          </div>
          <p className="text-xs text-[#77736D]">
            Target{' '}
            <span className="font-numeric font-semibold text-[#3C3935]">{formatINR(target)}</span>
          </p>
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#77736D]">Progress to target</span>
            <span className="font-numeric font-bold text-[#8A5A00]">{formatPercent(progress, 1)}</span>
          </div>
          <Progress
            value={progress}
            label={`Big Savings progress: ${formatPercent(progress, 1)} of ${formatINR(target)}`}
            color="#D98A1C"
            className="mt-2 h-2.5"
          />
          <p className="mt-2 text-[11.5px] text-[#77736D]">
            <span className="font-numeric font-semibold text-[#3C3935]">{formatINR(remaining)}</span>{' '}
            left to reach this target.
          </p>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-[15px] border border-[#F1ECE5] bg-[#FCFBF9] px-3.5 py-3">
            <dt className="text-[11px] font-semibold text-[#8A857E]">Remaining</dt>
            <dd className="font-numeric mt-1 text-[15px] font-bold text-[#2B2926]">
              {formatINR(remaining)}
            </dd>
          </div>
          <div className="rounded-[15px] border border-[#F1ECE5] bg-[#FCFBF9] px-3.5 py-3">
            <dt className="text-[11px] font-semibold text-[#8A857E]">Contributed so far</dt>
            <dd className="font-numeric mt-1 text-[15px] font-bold text-[#2B2926]">
              {formatINR(totals.contributedPaise)}
            </dd>
          </div>
        </dl>

        <div className="mt-5 border-t border-[#F3EFE9] pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[12.5px] font-bold text-[#3C3935]">Recent contributions</h3>
            <span className="text-[11px] text-[#8A857E]">{history.length} total</span>
          </div>
          <div className="mt-3">
            <ContributionList
              items={history.slice(0, 3)}
              emptyTitle="No contributions yet"
              emptyDescription="Your first top-up to Big Savings will show up here."
            />
          </div>
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#F3EFE9] pt-5">
          {hasGoal ? (
            <Button size="sm" onClick={onAddMoney}>
              <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              Add money
            </Button>
          ) : (
            <Button size="sm" onClick={() => void createSavingsGoal('big')}>
              <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              Enable Big Savings
            </Button>
          )}
          <Link
            to="/big-savings"
            className="inline-flex items-center gap-1.5 rounded-full px-1 py-1 text-xs font-bold text-[#B54311] underline-offset-4 hover:underline"
          >
            Full history &amp; target
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
