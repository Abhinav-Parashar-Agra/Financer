import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] leading-none font-semibold whitespace-nowrap [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        neutral: 'bg-[#F3F1EC] text-[#5C5954]',
        orange: 'bg-[#FFF1E8] text-[#963B0F]',
        green: 'bg-[#E9F6EF] text-[#176A4B]',
        red: 'bg-[#FDECEA] text-[#A52A22]',
        amber: 'bg-[#FFF4D9] text-[#805300]',
        dark: 'bg-[#24211E] text-[#FAFAF8]',
        outline: 'border border-[#E4DED5] bg-white/80 text-[#5C5954]',
        glass: 'border border-white/40 bg-white/70 text-[#3D2516] backdrop-blur-sm',
      },
      size: {
        sm: 'px-2 py-0.5 text-[11px]',
        default: 'px-2.5 py-1 text-[11.5px]',
      },
    },
    defaultVariants: {
      variant: 'neutral',
      size: 'default',
    },
  },
);

export interface BadgeProps
  extends ComponentProps<'span'>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, size, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant, size }), className)}
      {...props}
    />
  );
}
