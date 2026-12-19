import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[14px] text-sm font-semibold transition-[background-color,border-color,color,box-shadow,transform] duration-200 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAFAF8] disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          'bg-[#C94F16] text-white shadow-[0_12px_24px_-14px_rgba(201,79,22,0.8)] hover:bg-[#B54311]',
        secondary: 'bg-[#FFF1E8] text-[#963B0F] hover:bg-[#FFE4D3]',
        outline:
          'border border-[#E0D9CE] bg-white text-[#242424] hover:border-[#CFC5B7] hover:bg-[#FCFBF9]',
        ghost: 'text-[#4E4B46] hover:bg-[#F2EEE8] hover:text-[#242424]',
        destructive: 'bg-[#C43C3C] text-white hover:bg-[#AC3030]',
        credit: 'bg-[#1B7A57] text-white hover:bg-[#166649]',
        link: 'h-auto rounded-md p-0 text-[#B54311] underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-9 px-3.5 text-[13px]',
        default: 'h-11 px-5',
        lg: 'h-12 px-6 text-[15px]',
        icon: 'h-11 w-11',
        iconSm: 'h-9 w-9 rounded-xl',
        iconXs: 'h-8 w-8 rounded-[10px]',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends ComponentProps<'button'>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
