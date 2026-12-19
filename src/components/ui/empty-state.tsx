import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-[22px] border border-dashed border-[#E3DCD2] bg-[#FCFBF9] px-5 text-center',
        compact ? 'py-7' : 'py-10 sm:py-12',
        className,
      )}
    >
      <span className="mb-3.5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF1E8] text-[#B54311]">
        <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <h3 className="font-display text-[17px] font-semibold tracking-[-0.02em]">{title}</h3>
      <p className="mt-1 max-w-[38ch] text-[13px] leading-relaxed text-[#6B6B67]">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
