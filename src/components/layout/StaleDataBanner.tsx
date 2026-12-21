import { CloudOff, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useFinance } from '@/context/finance-context';
import { formatDateTime } from '@/utils/format';

/** Shown inside the shell whenever live data could not be re-confirmed. */
export function StaleDataBanner() {
  const { mode, isStale, lastSyncedAt, liveError, refreshLive, isRefreshing } = useFinance();
  if (mode !== 'live' || !isStale) return null;

  return (
    <div
      role="alert"
      className="mb-5 flex flex-col gap-3 rounded-[18px] border border-[#F2DFC0] bg-[#FFFBF2] px-4 py-3 text-[12.5px] leading-relaxed text-[#7C560F] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-[#B26A00]" strokeWidth={1.9} aria-hidden="true" />
        <p>
          <span className="font-bold">Stale data — not live confirmed.</span> Showing the last
          confirmed snapshot from{' '}
          <span className="font-semibold">
            {lastSyncedAt ? formatDateTime(lastSyncedAt) : 'an earlier session'}
          </span>
          . {liveError ?? 'The latest refresh did not complete.'}
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => void refreshLive()}
        disabled={isRefreshing}
        className="shrink-0 self-start border-[#EBCFA0] bg-white text-[#7C560F] hover:bg-[#FFF7E6] sm:self-auto"
      >
        <RefreshCw
          className={isRefreshing ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'}
          strokeWidth={2}
          aria-hidden="true"
        />
        {isRefreshing ? 'Refreshing…' : 'Refresh now'}
      </Button>
    </div>
  );
}
