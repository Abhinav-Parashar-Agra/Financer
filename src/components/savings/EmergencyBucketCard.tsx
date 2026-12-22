import { ArrowRight, ArrowUpRight, LifeBuoy, Minus, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';

import { ContributionList } from '@/components/savings/ContributionList';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useFinance } from '@/context/finance-context';
import {
  getBucketBalances,
  getContributionsForBucket,
  getContributionTotals,
} from '@/utils/finance';
import { formatDate, formatINR } from '@/utils/format';

export function EmergencyBucketCard({
  onAddMoney,
  onWithdraw,
}: {
  onAddMoney: () => void;
  onWithdraw: () => void;
}) {
  const { state, createSavingsGoal } = useFinance();
  const buckets = getBucketBalances(state);
  const hasGoal = state.goals.some((item) => item.bucket === 'emergency');
  const history = getContributionsForBucket(state, 'emergency');
  const totals = getContributionTotals(history);
  const lastWithdrawal = history.find((item) => item.kind === 'withdrawal');

  return (
    <Card id="emergency-fund" className="flex h-full scroll-mt-24 flex-col overflow-hidden">
      <div className="flex items-start justify-between gap-3 p-5 pb-4 sm:p-6 sm:pb-4">
        <div className="flex items-start gap-3.5">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#E9F6EF] text-[#1B7451]">
            <LifeBuoy className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-[21px] leading-tight font-semibold tracking-[-0.03em]">
              Emergency Fund
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-[#6B6B67]">
              No target. No deadline. Just a cushion for real life.
            </p>
          </div>
        </div>
        <Link
          to="/emergency-fund"
          aria-label="Open the Emergency Fund page"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#ECE6DD] bg-[#FBFAF7] text-[#77736D] transition-colors hover:border-[#E2D4C4] hover:text-[#1B7451] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7451]/35"
        >
          <ArrowUpRight className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
        </Link>
      </div>

      <CardContent className="flex flex-1 flex-col pt-0">
        <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
          <div>
            <p className="text-[11.5px] font-semibold text-[#77736D]">Available right now</p>
            <p className="font-numeric mt-1 font-display text-[30px] leading-none font-bold tracking-[-0.04em] text-[#1B6B4C]">
              {formatINR(buckets.emergency, { decimals: true })}
            </p>
          </div>
          <span className="rounded-full bg-[#EEF7F1] px-2.5 py-1 text-[11px] font-bold text-[#1B6B4C]">
            Flexible cushion
          </span>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-[15px] border border-[#E6F0EA] bg-[#F7FBF8] px-3.5 py-3">
            <dt className="text-[11px] font-semibold text-[#6D857A]">Total contributions</dt>
            <dd className="font-numeric mt-1 text-[15px] font-bold text-[#1B6B4C]">
              +{formatINR(totals.contributedPaise)}
            </dd>
          </div>
          <div className="rounded-[15px] border border-[#F1ECE5] bg-[#FCFBF9] px-3.5 py-3">
            <dt className="text-[11px] font-semibold text-[#8A857E]">Total withdrawals</dt>
            <dd className="font-numeric mt-1 text-[15px] font-bold text-[#2B2926]">
              {totals.withdrawnPaise > 0
                ? `−${formatINR(totals.withdrawnPaise)}`
                : formatINR(0)}
            </dd>
          </div>
        </dl>

        <div className="mt-4">
          {lastWithdrawal ? (
            <div className="rounded-[16px] border border-[#F3D6D3] bg-[#FFF8F7] px-3.5 py-3">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] bg-[#FDECEA] text-[#B42318]">
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-bold text-[#A52A22]">
                      Latest withdrawal · {formatDate(lastWithdrawal.occurredAt)}
                    </p>
                    <span className="font-numeric shrink-0 text-[12.5px] font-bold text-[#B42318]">
                      −{formatINR(lastWithdrawal.amountPaise)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[12px] text-[#6B4A46]">
                    {lastWithdrawal.note}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-[16px] border border-[#E6F0EA] bg-[#F7FBF8] px-3.5 py-3 text-[12px] text-[#4E6B5D]">
              No withdrawals recorded yet — that&apos;s exactly how an emergency fund should look.
            </div>
          )}
        </div>

        <div className="mt-5 border-t border-[#F3EFE9] pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[12.5px] font-bold text-[#3C3935]">Recent activity</h3>
            <span className="text-[11px] text-[#8A857E]">{history.length} entries</span>
          </div>
          <div className="mt-3">
            <ContributionList
              items={history.slice(0, 2)}
              showKind
              emptyTitle="No activity yet"
              emptyDescription="Add money to start building your emergency cushion."
            />
          </div>
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#F3EFE9] pt-5">
          <div className="flex flex-wrap items-center gap-2">
            {hasGoal ? (
              <>
                <Button size="sm" onClick={onAddMoney}>
                  <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                  Add money
                </Button>
                <Button size="sm" variant="outline" onClick={onWithdraw}>
                  <Minus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                  Withdraw
                </Button>
              </>
            ) : (
              <Button size="sm" onClick={() => void createSavingsGoal('emergency')}>
                <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                Enable Emergency Fund
              </Button>
            )}
          </div>
          <Link
            to="/emergency-fund"
            className="inline-flex items-center gap-1.5 rounded-full px-1 py-1 text-xs font-bold text-[#1B6B4C] underline-offset-4 hover:underline"
          >
            Full history
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
