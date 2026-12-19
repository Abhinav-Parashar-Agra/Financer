import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export interface PageHeaderProps {
  title: string;
  description?: string;
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({ title, description, meta, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between',
        className,
      )}
    >
      <div className="min-w-0">
        {meta ? <div className="mb-2.5 flex flex-wrap items-center gap-2">{meta}</div> : null}
        <h1 className="text-[29px] leading-[1.08] font-semibold tracking-[-0.04em] sm:text-[33px] lg:text-[35px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-[64ch] text-[13.5px] leading-relaxed text-[#68655F] sm:text-sm">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>
      ) : null}
    </header>
  );
}
