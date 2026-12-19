import { cn } from '@/lib/utils';

export interface ProgressProps {
  /** Fraction from 0 to 1. Visual fill is clamped; the accessible value reflects the clamp. */
  value: number;
  /** Accessible description, e.g. "Zomato budget used". */
  label: string;
  color?: string;
  className?: string;
  trackClassName?: string;
  /** Optional marker position (fraction 0–1), used for the 75% budget warning line. */
  markerAt?: number;
}

export function Progress({
  value,
  label,
  color = '#F47738',
  className,
  trackClassName,
  markerAt,
}: ProgressProps) {
  const safeValue = Number.isFinite(value) ? Math.max(0, value) : 0;
  const width = `${Math.min(safeValue, 1) * 100}%`;
  const ariaValue = Math.round(Math.min(safeValue, 1) * 100);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={ariaValue}
      className={cn(
        'relative h-2 w-full overflow-hidden rounded-full bg-[#F1EDE6]',
        trackClassName,
        className,
      )}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500 ease-out"
        style={{ width, backgroundColor: color }}
      />
      {markerAt !== undefined ? (
        <span
          aria-hidden="true"
          className="absolute top-0 bottom-0 w-px bg-white/80"
          style={{ left: `${Math.min(Math.max(markerAt, 0), 1) * 100}%` }}
        />
      ) : null}
    </div>
  );
}
