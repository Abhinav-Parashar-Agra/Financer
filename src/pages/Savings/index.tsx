import { FlaskConical, PiggyBank, Plus, ShieldCheck, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { PageHeader } from '@/components/layout/PageHeader';
import { AddContributionDialog } from '@/components/savings/AddContributionDialog';
import { BigBucketCard } from '@/components/savings/BigBucketCard';
import { DreamBucketSection } from '@/components/savings/DreamBucketSection';
import { EmergencyBucketCard } from '@/components/savings/EmergencyBucketCard';
import { WithdrawEmergencyDialog } from '@/components/savings/WithdrawEmergencyDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useFinance } from '@/context/finance-context';
import { DEMO_TODAY } from '@/data/demo/finance';
import type { SavingsBucketId } from '@/types/finance';
import { getBucketBalances } from '@/utils/finance';
import { formatDateLong, formatINR, formatPercent, occurredAtFromDateInput } from '@/utils/format';

interface ContributionTarget {
  bucket: SavingsBucketId;
  goalId?: string;
}

export default function SavingsCentrePage() {
  const { state } = useFinance();
  const [target, setTarget] = useState<ContributionTarget | null>(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const buckets = getBucketBalances(state);

  const shares = useMemo(() => {
    const total = buckets.total;
    return {
      dream: total > 0 ? buckets.dream / total : 0,
      big: total > 0 ? buckets.big / total : 0,
      emergency: total > 0 ? buckets.emergency / total : 0,
    };
  }, [buckets]);

  const composition = [
    { label: 'Dream Savings', value: buckets.dream, share: shares.dream, color: '#F47738' },
    { label: 'Big Savings', value: buckets.big, share: shares.big, color: '#E7B24B' },
    { label: 'Emergency Fund', value: buckets.emergency, share: shares.emergency, color: '#58B38A' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Savings Centre"
        description="Three separate buckets, three different jobs: wishlist dreams, one bigger target and a no-questions-asked emergency cushion. Money moves between them as internal transfers — never as spending."
        meta={
          <>
            <Badge variant="orange">
              <FlaskConical className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              Demo balances · {formatDateLong(occurredAtFromDateInput(DEMO_TODAY, '09:00'))}
            </Badge>
            <Badge variant="outline">Buckets stay independent</Badge>
          </>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/dream-board">
                <Sparkles className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                Dream Board
              </Link>
            </Button>
            <Button onClick={() => setTarget({ bucket: 'big' })}>
              <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              Add money
            </Button>
          </>
        }
      />

      <section
        aria-label="Total savings across all buckets"
        className="relative overflow-hidden rounded-[28px] bg-[#26211D] p-6 text-[#FAF7F2] shadow-card sm:p-8"
      >
        <div
          className="pointer-events-none absolute -top-28 -right-16 h-80 w-80 rounded-full bg-[#F47738]/25 blur-3xl"
          aria-hidden="true"
        />
        <svg
          viewBox="0 0 360 360"
          className="pointer-events-none absolute -right-16 -bottom-32 h-[340px] w-[340px] opacity-60"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="180" cy="180" r="150" stroke="rgba(250,247,242,0.08)" strokeWidth="1.5" />
          <circle cx="180" cy="180" r="112" stroke="rgba(244,119,56,0.28)" strokeWidth="1.5" />
          <circle
            cx="180"
            cy="180"
            r="76"
            stroke="rgba(250,247,242,0.14)"
            strokeWidth="1.5"
            strokeDasharray="4 8"
          />
        </svg>

        <div className="relative grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-end">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-[13px] border border-white/10 bg-white/[0.08] text-[#FFB185]">
                <PiggyBank className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div>
                <p className="text-[13px] leading-tight font-bold text-[#FAF7F2]">Total saved</p>
                <p className="mt-0.5 text-[11.5px] leading-tight text-[#C2B9AF]">
                  Across all three buckets
                </p>
              </div>
            </div>
            <p className="font-numeric mt-5 font-display text-[42px] leading-none font-bold tracking-[-0.045em] text-[#FFFBF6] sm:text-[52px]">
              {formatINR(buckets.total, { decimals: true })}
            </p>
            <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#C2B9AF]">
              <ShieldCheck className="h-4 w-4 text-[#8FD1B4]" strokeWidth={1.9} aria-hidden="true" />
              Every bucket keeps its own balance. Savings transfers never count as expenses.
            </p>
          </div>

          <div className="rounded-[22px] border border-white/10 bg-white/[0.055] p-4 backdrop-blur-sm sm:p-5">
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
              {composition.map((item) => (
                <div
                  key={item.label}
                  className="h-full first:rounded-l-full last:rounded-r-full"
                  style={{
                    width: `${item.share * 100}%`,
                    backgroundColor: item.color,
                    minWidth: item.value > 0 ? '4px' : '0px',
                  }}
                />
              ))}
            </div>
            <ul className="mt-4 space-y-3">
              {composition.map((item) => (
                <li key={item.label} className="flex items-center gap-2.5 text-[12.5px]">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  <span className="flex-1 font-medium text-[#E8E1D9]">{item.label}</span>
                  <span className="font-numeric text-[11.5px] text-[#B8AFA4]">
                    {formatPercent(item.share)}
                  </span>
                  <span className="font-numeric w-[78px] text-right font-bold text-[#FFFBF6]">
                    {formatINR(item.value)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <DreamBucketSection onAddContribution={(goalId) => setTarget({ bucket: 'dream', goalId })} />

      <section aria-label="Big Savings and Emergency Fund" className="grid gap-4 lg:grid-cols-2">
        <BigBucketCard onAddMoney={() => setTarget({ bucket: 'big' })} />
        <EmergencyBucketCard
          onAddMoney={() => setTarget({ bucket: 'emergency' })}
          onWithdraw={() => setWithdrawOpen(true)}
        />
      </section>

      <p className="px-1 text-[11.5px] leading-relaxed text-[#8A857E]">
        All balances on this page are fictional demo figures held in browser memory. A backend
        ledger and database will replace this in a later milestone.
      </p>

      <AddContributionDialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        bucket={target?.bucket ?? 'big'}
        goalId={target?.goalId}
      />
      <WithdrawEmergencyDialog open={withdrawOpen} onOpenChange={setWithdrawOpen} />
    </div>
  );
}
