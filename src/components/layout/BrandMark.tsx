import { cn } from '@/lib/utils';

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-[linear-gradient(140deg,#F47738_0%,#E36226_52%,#C94F16_100%)] text-white shadow-[0_10px_20px_-10px_rgba(201,79,22,0.75),inset_0_1px_0_rgba(255,255,255,0.28)]',
        className,
      )}
    >
      <span className="absolute -top-3 -right-3 h-8 w-8 rounded-full bg-white/20 blur-[2px]" />
      <svg viewBox="0 0 64 64" className="relative h-[62%] w-[62%]" fill="none">
        <path d="M21 46V18h23v8H30.5v5.5h11.3V39H30.5v7H21Z" fill="currentColor" />
        <circle cx="46.5" cy="43.5" r="5.5" fill="#FFD9C2" />
      </svg>
    </span>
  );
}

export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'font-display text-[23px] leading-none font-bold tracking-[-0.05em] text-[#242424]',
        className,
      )}
    >
      financer<span className="text-[#F47738]">.</span>
    </span>
  );
}
