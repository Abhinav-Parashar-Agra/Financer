import { CalendarDays } from 'lucide-react';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { useFinance } from '@/context/finance-context';

export function PeriodSelector() {
  const { state, selectedPeriod, currentPeriod, setSelectedPeriod } = useFinance();
  const ordered = [...state.periods].sort((a, b) => b.id.localeCompare(a.id));

  return (
    <Select value={selectedPeriod.id} onValueChange={setSelectedPeriod}>
      <SelectTrigger
        aria-label={`Financial period: ${selectedPeriod.label} (${selectedPeriod.rangeLabel})`}
        className="h-10 w-10 shrink-0 justify-center rounded-full border-[#E7E1D8] bg-white px-0 text-[13px] font-semibold shadow-none [&>span]:flex [&>span]:items-center [&>span]:gap-2 [&>svg:last-child]:hidden sm:w-auto sm:justify-between sm:gap-2 sm:px-3.5 sm:[&>svg:last-child]:block"
      >
        <span>
          <CalendarDays className="h-4 w-4 text-[#B54311]" strokeWidth={1.9} aria-hidden="true" />
          <span className="hidden sm:inline">{selectedPeriod.shortLabel}</span>
        </span>
      </SelectTrigger>
      <SelectContent align="end" className="w-[276px]">
        {ordered.map((period) => (
          <SelectItem key={period.id} value={period.id} className="py-2.5">
            <span className="flex flex-col items-start gap-0.5">
              <span className="flex items-center gap-1.5">
                {period.label}
                {period.id === currentPeriod.id ? (
                  <span className="rounded-full bg-[#FFF1E8] px-1.5 py-0.5 text-[10px] font-bold text-[#963B0F]">
                    Current
                  </span>
                ) : null}
              </span>
              <span className="text-[11px] font-normal text-[#77736D]">
                {period.rangeLabel}
              </span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
