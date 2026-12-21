import { CloudOff, Database, FlaskConical } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { useFinance } from '@/context/finance-context';
import { formatDateLong, formatDateTime, occurredAtFromDateInput } from '@/utils/format';

/**
 * Page-level data-source badge. Demo keeps the Day 1 wording; live mode never
 * labels backend data as demo and clearly marks stale snapshots.
 */
export function DataStatusBadge({
  demoLabel,
  liveLabel = 'Live API',
}: {
  demoLabel: string;
  liveLabel?: string;
}) {
  const { mode, today, isStale, lastSyncedAt, isRefreshing } = useFinance();

  if (mode === 'demo') {
    return (
      <Badge variant="orange">
        <FlaskConical className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
        {demoLabel} · {formatDateLong(occurredAtFromDateInput(today, '09:00'))}
      </Badge>
    );
  }

  if (isStale) {
    return (
      <Badge variant="amber">
        <CloudOff className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
        Stale · last confirmed{' '}
        {lastSyncedAt ? formatDateTime(lastSyncedAt) : 'unknown'}
      </Badge>
    );
  }

  return (
    <Badge variant="orange">
      <Database className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
      {liveLabel}
      {isRefreshing ? ' · refreshing' : ' · confirmed'} ·{' '}
      {formatDateLong(occurredAtFromDateInput(today, '09:00'))}
    </Badge>
  );
}
