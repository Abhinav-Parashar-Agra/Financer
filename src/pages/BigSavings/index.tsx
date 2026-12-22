import {
  CheckCircle2,
  Circle,
  Clock3,
  Info,
  Pencil,
  Plus,
  Target,
  Timer,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import { DataStatusBadge } from '@/components/layout/DataStatusBadge';
import { PageHeader } from '@/components/layout/PageHeader';
import { AddContributionDialog } from '@/components/savings/AddContributionDialog';
import { ContributionList } from '@/components/savings/ContributionList';
import { EditBigTargetDialog } from '@/components/savings/EditBigTargetDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useFinance } from '@/context/finance-context';
import {
  getBucketBalances,
  getBucketGoal,
  getContributionsForBucket,
  getContributionTotals,
} from '@/utils/finance';
import { formatINR, formatPercent } from '@/utils/format';

export default function BigSavingsPage() {
  const { state, currentPeriod, mode, createSavingsGoal } = useFinance();
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const buckets = getBucketBalances(state);
  const current = buckets.big;
  const goal = getBucketGoal(state, 'big');
  const hasGoal = state.goals.some((item) => item.bucket === 'big');
  const target = goal.targetPaise ?? 0;
  const remaining = Math.max(target - current, 0);
  const progress = target > 0 ? Math.min(current / target, 1) : 0;

  const history = useMemo(() => getContributionsForBucket(state, 'big'), [state]);
  const totals = getContributionTotals(history);

  const pace = useMemo(() => {
    const periods = new Set(history.map((item) => item.periodId));
    const avgPerPeriod = periods.size > 0 ? totals.contributedPaise / periods.size : 0;
    const periodsToTarget = avgPerPeriod > 0 ? Math.ceil(remaining / avgPerPeriod) : null;
    const thisPeriod = history
      .filter((item) => item.periodId === currentPeriod.id && item.kind === 'contribution')
      .reduce((sum, item) => sum + item.amountPaise, 0);
    return {
      periodsCount: periods.size,
      avgPerPeriod,
      periodsToTarget,
      thisPeriod,
    };
  }, [currentPeriod.id, history, remaining, totals.contributedPaise]);

  const milestones = [0.25, 0.5, 0.75, 1].map((fraction) => {
    const amount = Math.round(target * fraction);
    const reached = current >= amount && target > 0;
    return {
      fraction,
      amount,
      reached,
      toGo: Math.max(amount - current, 0),
    };
  });
  const nextMilestone = milestones.find((milestone) => !milestone.reached);

  const radius = 86;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Big Savings"
        description="One dedicated target for the bigger things — a new laptop, a certification, a trip. It sits apart from your wishlist and emergency cushion, with its own history and pace."
        meta={
          <>
            <DataStatusBadge demoLabel="Demo target" />
            <Badge variant="outline">No auto-debits · manual contributions only</Badge>
          </>
        }
        actions={
          hasGoal ? (
            <>
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <Pencil className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                Edit target
              </Button>
              <Button onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                Add contribution
              </Button>
            </>
          ) : (
            <Button onClick={() => void createSavingsGoal('big')}>
              <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              Enable Big Savings
            </Button>
          )
        }
      />

      {!hasGoal ? (
        <div className="flex items-start gap-2.5 rounded-[18px] border border-[#F1E3D6] bg-[#FFF8F2] px-4 py-3 text-[12.5px] leading-relaxed text-[#6E4A34]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#B54311]" strokeWidth={1.9} aria-hidden="true" />
          <p>
            Big Savings is not enabled yet. Use <strong>Enable Big Savings</strong> above, then set
            a target with <strong>Edit target</strong> before adding money.
          </p>
        </div>
      ) : null}

      <section
        aria-labelledby="big-savings-progress-heading"
        className="relative overflow-hidden rounded-[28px] border border-[#F1E1CB] bg-[linear-gradient(125deg,#FFFCF7_0%,#FFF4E4_55%,#FFEAD2_100%)] p-6 shadow-card sm:p-8"
      >
        <div
          className="pointer-events-none absolute -top-24 -left-20 h-72 w-72 rounded-full bg-white/60 blur-3xl"
          aria-hidden="true"
        />
        <svg
          viewBox="0 0 420 420"
          className="pointer-events-none absolute -right-24 -bottom-36 h-[380px] w-[380px] opacity-70"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="210" cy="210" r="190" stroke="rgba(180,83,28,0.08)" strokeWidth="1.5" />
          <circle cx="210" cy="210" r="150" stroke="rgba(217,138,28,0.14)" strokeWidth="1.5" strokeDasharray="4 8" />
        </svg>

        <div className="relative grid gap-8 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-[13px] bg-white text-[#946200] shadow-[0_8px_18px_-12px_rgba(148,98,0,0.45)]">
                <Target className="h-[19px] w-[19px]" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div>
                <h2
                  id="big-savings-progress-heading"
                  className="text-[13px] leading-tight font-bold text-[#3D2A16]"
                >
                  Big Savings target
                </h2>
                <p className="mt-0.5 text-[11.5px] leading-tight text-[#8A6A45]">
                  Kept separate from Dream Savings and Emergency Fund
                </p>
              </div>
            </div>

            <p className="mt-5 text-[11.5px] font-semibold text-[#8A6A45]">Current savings</p>
            <p className="font-numeric mt-1 font-display text-[40px] leading-none font-bold tracking-[-0.045em] text-[#2B1B0C] sm:text-[48px]">
              {formatINR(current, { decimals: true })}
            </p>
            <p className="mt-2 text-[13px] font-medium text-[#7A5E3E]">
              of <span className="font-numeric font-semibold text-[#3D2A16]">{formatINR(target)}</span>{' '}
              target
            </p>

            <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-[18px] border border-white/80 bg-white/70 px-4 py-3.5 backdrop-blur-sm">
                <dt className="text-[11px] font-semibold text-[#8A6A45]">Remaining</dt>
                <dd className="font-numeric mt-1 font-display text-[20px] leading-none font-bold tracking-[-0.03em] text-[#2B1B0C]">
                  {formatINR(remaining)}
                </dd>
              </div>
              <div className="rounded-[18px] border border-white/80 bg-white/70 px-4 py-3.5 backdrop-blur-sm">
                <dt className="text-[11px] font-semibold text-[#8A6A45]">Contributed</dt>
                <dd className="font-numeric mt-1 font-display text-[20px] leading-none font-bold tracking-[-0.03em] text-[#2B1B0C]">
                  {formatINR(totals.contributedPaise)}
                </dd>
              </div>
              <div className="col-span-2 rounded-[18px] border border-white/80 bg-white/70 px-4 py-3.5 backdrop-blur-sm sm:col-span-1">
                <dt className="text-[11px] font-semibold text-[#8A6A45]">Added this period</dt>
                <dd className="font-numeric mt-1 font-display text-[20px] leading-none font-bold tracking-[-0.03em] text-[#2B1B0C]">
                  +{formatINR(pace.thisPeriod)}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-[#7A5E3E]">
              {nextMilestone ? (
                <span className="inline-flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 text-[#946200]" strokeWidth={2} aria-hidden="true" />
                  Next checkpoint: {formatPercent(nextMilestone.fraction)} ·{' '}
                  <span className="font-numeric font-semibold text-[#3D2A16]">
                    {formatINR(nextMilestone.toGo)}
                  </span>{' '}
                  to go
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B6B4C]">
                  <CheckCircle2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  Every milestone reached — target fully funded.
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center justify-center">
            <div
              className="relative h-[218px] w-[218px]"
              role="img"
              aria-label={`Big Savings progress ring: ${formatPercent(progress, 1)} of the ${formatINR(target)} target saved.`}
            >
              <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90" aria-hidden="true">
                <defs>
                  <linearGradient id="big-savings-ring" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#F47738" />
                    <stop offset="100%" stopColor="#E7B24B" />
                  </linearGradient>
                </defs>
                <circle
                  cx="100"
                  cy="100"
                  r={radius}
                  fill="none"
                  stroke="#F6E6D2"
                  strokeWidth="15"
                />
                <circle
                  cx="100"
                  cy="100"
                  r={radius}
                  fill="none"
                  stroke="url(#big-savings-ring)"
                  strokeWidth="15"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-[stroke-dashoffset] duration-700 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-semibold text-[#8A6A45]">Funded</span>
                <span className="font-numeric font-display text-[40px] leading-none font-bold tracking-[-0.045em] text-[#2B1B0C]">
                  {formatPercent(progress, 1)}
                </span>
                <span className="mt-1.5 max-w-[120px] text-[11px] leading-snug text-[#8A6A45]">
                  {formatINR(current)} of {formatINR(target)}
                </span>
              </div>
            </div>
            <p className="mt-3 text-center text-[11.5px] text-[#8A6A45]">
              Every contribution moves the ring.
            </p>
          </div>
        </div>
      </section>

      <section aria-label="Big Savings history and pace" className="grid gap-4 lg:grid-cols-12">
        <Card className="flex flex-col lg:col-span-7">
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>Contribution history</CardTitle>
              <CardDescription>
                Every top-up to Big Savings, newest first. {history.length} entries.
              </CardDescription>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              Add
            </Button>
          </CardHeader>
          <CardContent className="max-h-[470px] overflow-y-auto pt-2">
            <ContributionList
              items={history}
              emptyTitle="No contributions yet"
              emptyDescription="Add your first contribution and it will be listed here with its date and note."
            />
          </CardContent>
        </Card>

        <Card className="flex flex-col lg:col-span-5">
          <CardHeader>
            <CardTitle>Your pace</CardTitle>
            <CardDescription>
              A simple read on how your contributions are adding up — illustrative only.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col pt-2">
            <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-[18px] border border-[#EEE8DF] bg-[#EEE8DF]">
              <div className="bg-[#FCFBF9] px-3 py-3">
                <dt className="text-[10.5px] font-semibold text-[#8A857E]">This period</dt>
                <dd className="font-numeric mt-1 text-[15px] font-bold text-[#2B2926]">
                  {formatINR(pace.thisPeriod)}
                </dd>
              </div>
              <div className="bg-[#FCFBF9] px-3 py-3">
                <dt className="text-[10.5px] font-semibold text-[#8A857E]">Avg / period</dt>
                <dd className="font-numeric mt-1 text-[15px] font-bold text-[#2B2926]">
                  {formatINR(Math.round(pace.avgPerPeriod))}
                </dd>
              </div>
              <div className="bg-[#FCFBF9] px-3 py-3">
                <dt className="text-[10.5px] font-semibold text-[#8A857E]">Active periods</dt>
                <dd className="font-numeric mt-1 text-[15px] font-bold text-[#2B2926]">
                  {pace.periodsCount}
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex items-start gap-2.5 rounded-[16px] border border-[#F1E6D6] bg-[#FFFBF6] px-3.5 py-3">
              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] bg-[#FFF3E1] text-[#946200]">
                <Timer className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <p className="text-[12.5px] leading-relaxed text-[#6A553D]">
                {remaining <= 0 ? (
                  'You reached this target. Set a new one whenever you are ready for the next big thing.'
                ) : pace.periodsToTarget !== null ? (
                  <>
                    At your average pace of{' '}
                    <span className="font-numeric font-semibold text-[#3D2A16]">
                      {formatINR(Math.round(pace.avgPerPeriod))}
                    </span>{' '}
                    per period, you&apos;d reach the target in about{' '}
                    <span className="font-semibold text-[#3D2A16]">
                      {pace.periodsToTarget} more period{pace.periodsToTarget === 1 ? '' : 's'}
                    </span>
                    . This is an estimate, not a scheduled payment.
                  </>
                ) : (
                  'Add a contribution to see an illustrative pace estimate.'
                )}
              </p>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[12.5px] font-bold text-[#3C3935]">Milestones</h3>
                <Clock3 className="h-3.5 w-3.5 text-[#A39E97]" strokeWidth={1.9} aria-hidden="true" />
              </div>
              <ol className="mt-3 space-y-2.5">
                {milestones.map((milestone) => (
                  <li
                    key={milestone.fraction}
                    className="flex items-center gap-2.5 rounded-[13px] border border-[#F2EDE6] bg-[#FCFBF9] px-3 py-2.5"
                  >
                    {milestone.reached ? (
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-[#1B7A57]"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle
                        className="h-4 w-4 shrink-0 text-[#BDB6AC]"
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                    )}
                    <span className="flex-1 text-[12px] font-semibold text-[#3C3935]">
                      {formatPercent(milestone.fraction)} funded
                    </span>
                    <span className="font-numeric text-[11.5px] text-[#77736D]">
                      {formatINR(milestone.amount)}
                    </span>
                    <span
                      className={
                        milestone.reached
                          ? 'w-[64px] text-right text-[11px] font-bold text-[#1B7451]'
                          : 'font-numeric w-[64px] text-right text-[11px] font-medium text-[#8A857E]'
                      }
                    >
                      {milestone.reached ? 'Reached' : `${formatINR(milestone.toGo)} left`}
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            <p className="mt-auto flex items-start gap-1.5 pt-5 text-[11.5px] leading-relaxed text-[#8A857E]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {mode === 'demo'
                ? 'Frontend-only demo: targets and contributions reset when you refresh. No bank mandate, auto-debit or investment product is involved.'
                : 'Live mode: targets and contributions are stored in local PostgreSQL through the backend API. No bank mandate, auto-debit or investment product is involved.'}
            </p>
          </CardContent>
        </Card>
      </section>

      <AddContributionDialog open={addOpen} onOpenChange={setAddOpen} bucket="big" />
      <EditBigTargetDialog open={editOpen} onOpenChange={setEditOpen} />
    </div>
  );
}
