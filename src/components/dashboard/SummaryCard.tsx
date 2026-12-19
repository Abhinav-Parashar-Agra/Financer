import { ArrowUpRight, Minus, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';

import { cn } from '@/lib/utils';
import { formatINR } from '@/utils/format';

export type SummaryTone = 'credit' | 'debit' | 'savings';

const TONE_META: Record<
  SummaryTone,
  { tileClass: string; dotClass: string; softClass: string }
> = {
  credit: {
    tileClass: 'bg-[#E9F6EF] text-[#1B7A57]',
    dotClass: 'bg-[#1B7A57]',
    softClass: 'bg-[#EAF6F0]',
  },
  debit: {
    tileClass: 'bg-[#FDECEA] text-[#C43C3C]',
    dotClass: 'bg-[#C43C3C]',
    softClass: 'bg-[#FDECEA]',
  },
  savings: {
    tileClass: 'bg-[#FFF4D9] text-[#946200]',
    dotClass: 'bg-[#D98A1C]',
    softClass: 'bg-[#FFF4D9]',
  },
};

export interface SummaryCardProps {
  label: string;
  valuePaise: number;
  icon: LucideIcon;
  tone: SummaryTone;
  to: string;
  /** Short trend chip, e.g. "+₹1,470". Omit when no comparison exists. */
  deltaText?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral';
  deltaDirection?: 'up' | 'down' | 'flat';
  deltaCaption?: string;
  footnote?: string;
}

export function SummaryCard({
  label,
  valuePaise,
  icon: Icon,
  tone,
  to,
  deltaText,
  deltaTone = 'neutral',
  deltaDirection = 'flat',
  deltaCaption,
  footnote,
}: SummaryCardProps) {
  const meta = TONE_META[tone];
  const DeltaIcon =
    deltaDirection === 'up' ? TrendingUp : deltaDirection === 'down' ? TrendingDown : Minus;

  return (
    <article className="group relative flex min-h-[200px] flex-col overflow-hidden rounded-[24px] border border-[#ECE8E1] bg-white p-5 shadow-card transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-card-hover">
      <Link
        to={to}
        aria-label={`${label}: ${formatINR(valuePaise)}. ${deltaCaption ?? footnote ?? 'Open details'}`}
        className="absolute inset-0 z-10 rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/45 focus-visible:ring-offset-2"
      />
      <div className="flex items-center gap-2.5 pr-8">
        <span
          className={cn(
            'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]',
            meta.tileClass,
          )}
        >
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
        </span>
        <p className="text-[12.5px] leading-tight font-semibold text-[#6B6862]">{label}</p>
      </div>

      <span className="absolute top-5 right-5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#EEE8DF] bg-[#FBFAF7] text-[#8C8881] transition-[transform,color,border-color] duration-200 group-hover:translate-x-0.5 group-hover:border-[#E4D7C8] group-hover:text-[#B54311]">
        <ArrowUpRight className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
      </span>

      <p className="font-numeric relative mt-4 font-display text-[25px] leading-none font-bold tracking-[-0.04em] text-[#242424] sm:text-[24px] 2xl:text-[28px]">
        {formatINR(valuePaise, { decimals: true })}
      </p>

      <div className="relative mt-auto flex items-end justify-between gap-2 pt-5">
        <div className="min-w-0">
          {deltaText ? (
            <span
              className={cn(
                'font-numeric inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] leading-none font-bold',
                deltaTone === 'positive' && 'bg-[#E9F6EF] text-[#176A4B]',
                deltaTone === 'negative' && 'bg-[#FDECEA] text-[#A52A22]',
                deltaTone === 'neutral' && 'bg-[#F3F1EC] text-[#5C5954]',
              )}
            >
              <DeltaIcon className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
              {deltaText}
            </span>
          ) : null}
          {deltaCaption ? (
            <p className="mt-1.5 text-[11px] leading-tight font-medium text-[#8A857E]">
              {deltaCaption}
            </p>
          ) : null}
        </div>
        {footnote ? (
          <span
            className={cn(
              'mb-0.5 h-2 w-2 shrink-0 rounded-full',
              meta.dotClass,
              deltaText ? 'hidden 2xl:block' : 'block',
            )}
            aria-hidden="true"
          />
        ) : null}
      </div>
    </article>
  );
}
