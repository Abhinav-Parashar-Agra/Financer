import { ArrowRight, ArrowUpRight, LifeBuoy, ShieldCheck, Sparkles, Target, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { formatINR, formatPercent } from '@/utils/format';

interface OverviewCardProps {
  name: string;
  job: string;
  valuePaise: number;
  icon: LucideIcon;
  tileClass: string;
  to: string;
  progress?: number;
  progressColor?: string;
  progressLabel?: string;
  footnote: string;
  flexible?: boolean;
}

function SavingsOverviewCard({
  name,
  job,
  valuePaise,
  icon: Icon,
  tileClass,
  to,
  progress,
  progressColor = '#F47738',
  progressLabel,
  footnote,
  flexible = false,
}: OverviewCardProps) {
  return (
    <Link
      to={to}
      className="group flex h-full flex-col rounded-[24px] border border-[#ECE8E1] bg-white p-5 shadow-card transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-0.5 hover:border-[#E4D8CA] hover:shadow-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/45 focus-visible:ring-offset-2"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]',
              tileClass,
            )}
          >
            <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-[16px] leading-tight font-semibold tracking-[-0.02em] text-[#242424]">
              {name}
            </p>
            <p className="mt-0.5 truncate text-[11.5px] font-medium text-[#77736D]">{job}</p>
          </div>
        </div>
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#EEE8DF] bg-[#FBFAF7] text-[#8C8881] transition-[transform,color,border-color] duration-200 group-hover:translate-x-0.5 group-hover:border-[#E4D7C8] group-hover:text-[#B54311]">
          <ArrowUpRight className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
        </span>
      </div>

      <p className="font-numeric mt-4 font-display text-[27px] leading-none font-bold tracking-[-0.04em] text-[#242424]">
        {formatINR(valuePaise)}
      </p>

      {flexible || progress === undefined ? (
        <div className="mt-4">
          <div className="flex items-center justify-between gap-2 rounded-[14px] bg-[#EEF7F1] px-3 py-2.5 text-[12px] font-semibold text-[#1B6B4C]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              No target. No deadline.
            </span>
            <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10.5px] font-bold">
              Flexible
            </span>
          </div>
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-[#77736D]">{footnote}</p>
        </div>
      ) : (
        <div className="mt-4">
          <div className="flex items-center justify-between gap-2 text-[11.5px]">
            <span className="truncate font-medium text-[#77736D]">{progressLabel}</span>
            <span className="font-numeric shrink-0 font-bold" style={{ color: progressColor }}>
              {formatPercent(progress)}
            </span>
          </div>
          <Progress
            value={progress}
            label={`${name} progress: ${formatPercent(progress)} funded`}
            color={progressColor}
            className="mt-2"
          />
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-[#77736D]">{footnote}</p>
        </div>
      )}
    </Link>
  );
}

export interface SavingsOverviewProps {
  dreamPaise: number;
  dreamTargetPaise: number;
  dreamCount: number;
  bigPaise: number;
  bigTargetPaise: number;
  emergencyPaise: number;
}

export function SavingsOverview({
  dreamPaise,
  dreamTargetPaise,
  dreamCount,
  bigPaise,
  bigTargetPaise,
  emergencyPaise,
}: SavingsOverviewProps) {
  const dreamProgress = dreamTargetPaise > 0 ? Math.min(dreamPaise / dreamTargetPaise, 1) : 0;
  const bigProgress = bigTargetPaise > 0 ? Math.min(bigPaise / bigTargetPaise, 1) : 0;
  const dreamRemaining = Math.max(dreamTargetPaise - dreamPaise, 0);
  const bigRemaining = Math.max(bigTargetPaise - bigPaise, 0);

  return (
    <section aria-labelledby="savings-overview-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="savings-overview-heading"
            className="font-display text-[22px] leading-tight font-semibold tracking-[-0.03em] sm:text-[24px]"
          >
            Savings overview
          </h2>
          <p className="mt-1 text-[13px] text-[#6B6B67]">
            Three buckets, three different jobs — never mixed together.
          </p>
        </div>
        <Link
          to="/savings"
          className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-bold text-[#B54311] underline-offset-4 transition-colors hover:text-[#963B0F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35"
        >
          Open Savings Centre
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <SavingsOverviewCard
          name="Dream Savings"
          job="Wishlist goals with names"
          valuePaise={dreamPaise}
          icon={Sparkles}
          tileClass="bg-[#FFF1E8] text-[#B54311]"
          to="/dream-board"
          progress={dreamProgress}
          progressColor="#F47738"
          progressLabel={
            dreamCount > 0
              ? `Across ${dreamCount} dream${dreamCount === 1 ? '' : 's'}`
              : 'No dreams yet'
          }
          footnote={
            dreamCount > 0
              ? `${formatINR(dreamRemaining)} to go across your wishlist.`
              : 'Add a dream to start giving this money a job.'
          }
        />
        <SavingsOverviewCard
          name="Big Savings"
          job="One bigger, longer-term target"
          valuePaise={bigPaise}
          icon={Target}
          tileClass="bg-[#FFF4D9] text-[#946200]"
          to="/big-savings"
          progress={bigProgress}
          progressColor="#D98A1C"
          progressLabel={`Target ${formatINR(bigTargetPaise)}`}
          footnote={`${formatINR(bigRemaining)} left to reach your big target.`}
        />
        <SavingsOverviewCard
          name="Emergency Fund"
          job="A cushion for real life"
          valuePaise={emergencyPaise}
          icon={LifeBuoy}
          tileClass="bg-[#E9F6EF] text-[#1B7451]"
          to="/emergency-fund"
          flexible
          footnote="Kept separate and easy to reach when something unexpected comes up."
        />
      </div>
    </section>
  );
}
