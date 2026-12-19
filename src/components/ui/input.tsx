import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/lib/utils';

export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'flex h-11 w-full min-w-0 rounded-[13px] border border-[#E2DCD2] bg-white px-3.5 text-sm text-[#242424] shadow-[0_1px_1px_rgba(36,36,36,0.02)] transition-[border-color,box-shadow,background-color] duration-200 outline-none placeholder:text-[#99948B] hover:border-[#D3CABD] focus-visible:border-[#C94F16] focus-visible:ring-2 focus-visible:ring-[#C94F16]/15 disabled:cursor-not-allowed disabled:bg-[#F7F5F1] disabled:opacity-70 aria-invalid:border-[#D14343] aria-invalid:ring-2 aria-invalid:ring-[#D14343]/12',
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'flex min-h-[92px] w-full rounded-[13px] border border-[#E2DCD2] bg-white px-3.5 py-3 text-sm leading-relaxed text-[#242424] transition-[border-color,box-shadow] duration-200 outline-none placeholder:text-[#99948B] hover:border-[#D3CABD] focus-visible:border-[#C94F16] focus-visible:ring-2 focus-visible:ring-[#C94F16]/15 disabled:cursor-not-allowed disabled:bg-[#F7F5F1] aria-invalid:border-[#D14343] aria-invalid:ring-2 aria-invalid:ring-[#D14343]/12',
        className,
      )}
      {...props}
    />
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-xs leading-snug font-medium text-[#B42318]">
      {message}
    </p>
  );
}

export function FieldHint({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="text-xs leading-relaxed text-[#77736D]">
      {children}
    </p>
  );
}
