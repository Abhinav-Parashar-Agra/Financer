import { Database, FlaskConical } from 'lucide-react';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { useFinance, type FinanceMode } from '@/context/finance-context';
import { cn } from '@/lib/utils';

export function DataSourceControl() {
  const { mode, setMode, isStale } = useFinance();

  return (
    <Select value={mode} onValueChange={(value) => setMode(value as FinanceMode)}>
      <SelectTrigger
        aria-label={`Data source: ${mode === 'demo' ? 'demo sample data' : isStale ? 'live API, stale data' : 'live local API'}`}
        className="h-10 w-10 shrink-0 justify-center rounded-full border-[#E7E1D8] bg-white px-0 text-[12.5px] font-semibold shadow-none [&>span]:flex [&>span]:items-center [&>span]:gap-2 [&>svg:last-child]:hidden sm:w-auto sm:justify-between sm:gap-2 sm:px-3.5 sm:[&>svg:last-child]:block"
      >
        <span>
          {mode === 'demo' ? (
            <FlaskConical className="h-4 w-4 text-[#B54311]" strokeWidth={1.9} aria-hidden="true" />
          ) : (
            <Database
              className={cn('h-4 w-4', isStale ? 'text-[#B26A00]' : 'text-[#1B7A57]')}
              strokeWidth={1.9}
              aria-hidden="true"
            />
          )}
          <span className="hidden sm:inline">{mode === 'demo' ? 'Demo' : 'Live API'}</span>
        </span>
      </SelectTrigger>
      <SelectContent align="end" className="w-[260px]">
        <SelectItem value="demo" className="py-2.5">
          <span className="flex flex-col items-start gap-0.5">
            <span className="flex items-center gap-1.5">
              Demo mode
              <span className="rounded-full bg-[#FFF1E8] px-1.5 py-0.5 text-[10px] font-bold text-[#963B0F]">
                In-memory sample
              </span>
            </span>
            <span className="text-[11px] font-normal text-[#77736D]">
              Fictional data, resets on refresh
            </span>
          </span>
        </SelectItem>
        <SelectItem value="live" className="py-2.5">
          <span className="flex flex-col items-start gap-0.5">
            <span className="flex items-center gap-1.5">
              Live API
              <span className="rounded-full bg-[#E9F6EF] px-1.5 py-0.5 text-[10px] font-bold text-[#1B6B4C]">
                Local PostgreSQL
              </span>
            </span>
            <span className="text-[11px] font-normal text-[#77736D]">
              Backend-validated data (sign-in needed until Day 4)
            </span>
          </span>
        </SelectItem>
      </SelectContent>
    </Select>
  );
}
