import { ArrowRight, Landmark } from 'lucide-react';
import { Link } from 'react-router-dom';

import type { FinancialSummary, FinancialPeriod } from '@/types/finance';
import { formatINR, formatPercent } from '@/utils/format';

export interface BalanceHeroProps {
  summary: FinancialSummary;
  period: FinancialPeriod;
  isCurrentPeriod: boolean;
  priorBankBalancePaise: number | null;
  accountName?: string;
  isDemo?: boolean;
}

export function BalanceHero({
  summary,
  period,
  isCurrentPeriod,
  priorBankBalancePaise,
  accountName = 'Student Savings Account',
  isDemo = true,
}: BalanceHeroProps) {
  const delta =
    priorBankBalancePaise && priorBankBalancePaise > 0
      ? (summary.bankBalancePaise - priorBankBalancePaise) / priorBankBalancePaise
      : null;

  return (
    <section
      aria-label="Bank balance"
      className="relative flex min-h-[200px] flex-col overflow-hidden rounded-[26px] border border-[#F58B52]/60 bg-[linear-gradient(135deg,#F47738_0%,#FA8F54_48%,#FF9B62_100%)] p-5 text-[#2B160A] shadow-hero sm:col-span-2 sm:p-6 xl:col-span-1"
    >
      <div className="hero-grain pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
      <svg
        viewBox="0 0 240 240"
        className="pointer-events-none absolute -right-16 -bottom-24 h-64 w-64 opacity-70"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="120" cy="120" r="116" stroke="rgba(43,22,10,0.12)" strokeWidth="1.5" />
        <circle cx="120" cy="120" r="88" stroke="rgba(255,255,255,0.42)" strokeWidth="1.5" />
        <circle cx="120" cy="120" r="62" stroke="rgba(43,22,10,0.13)" strokeWidth="1.5" strokeDasharray="3 7" />
      </svg>

      <div
        className="coin-float pointer-events-none absolute top-5 right-5 flex h-12 w-12 items-center justify-center rounded-full bg-[radial-gradient(circle_at_32%_26%,#FFF9F4_0%,#FFD9C2_34%,#F6925B_72%,#D65B20_100%)] font-display text-[20px] font-bold text-[#6E2D0E] shadow-[0_14px_22px_-10px_rgba(94,35,8,0.55),inset_0_-3px_6px_rgba(126,45,10,0.25),inset_0_2px_4px_rgba(255,255,255,0.65)] ring-1 ring-white/60"
        aria-hidden="true"
      >
        ₹
      </div>

      <div className="relative flex flex-1 flex-col">
        <div className="flex items-center gap-2.5 pr-16">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] border border-white/45 bg-white/28 text-[#3A1D0B] backdrop-blur-sm">
            <Landmark className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] leading-tight font-bold tracking-[-0.01em]">
              {isCurrentPeriod ? 'Current bank balance' : `${period.label} closing balance`}
            </p>
            <p className="mt-0.5 text-[11.5px] leading-tight font-medium text-[#4A2410]">
              {isCurrentPeriod
                ? `${accountName}${isDemo ? ' · demo' : ''}`
                : period.rangeLabel}
            </p>
          </div>
        </div>

        <p className="font-numeric mt-5 font-display text-[31px] leading-none font-bold tracking-[-0.045em] text-[#2B160A] sm:text-[35px] xl:text-[31px] 2xl:text-[36px]">
          {formatINR(summary.bankBalancePaise, { decimals: true })}
        </p>
        <p className="mt-2 text-[12px] font-semibold text-[#4A2410]">
          Opening snapshot {formatINR(summary.openingBankPaise)}
        </p>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-5">
          {delta !== null ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2B160A]/12 px-2.5 py-1 text-[11.5px] font-bold text-[#2B160A]">
              {delta >= 0 ? '▲' : '▼'} {delta >= 0 ? '+' : '−'}
              {formatPercent(Math.abs(delta), 1)} vs previous period
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2B160A]/12 px-2.5 py-1 text-[11.5px] font-bold text-[#2B160A]">
              Opening period
            </span>
          )}
          <Link
            to="/transactions"
            className="group inline-flex items-center gap-2 rounded-full text-[12px] font-bold text-[#2B160A] underline-offset-4 transition-colors hover:text-[#4A2410] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B160A]/45"
          >
            View ledger
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#2B160A] text-[#FFE4D2] transition-transform duration-200 group-hover:translate-x-0.5">
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
