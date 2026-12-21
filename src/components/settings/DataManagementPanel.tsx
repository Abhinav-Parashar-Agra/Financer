import { Database, FlaskConical, Info, RefreshCcw, RefreshCw, RotateCcw } from 'lucide-react';

import { PanelHeading } from '@/components/settings/PanelHeading';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useFinance } from '@/context/finance-context';
import { formatDateTime } from '@/utils/format';

export function DataManagementPanel({ onRequestReset }: { onRequestReset: () => void }) {
  const {
    mode,
    setMode,
    isStale,
    lastSyncedAt,
    isRefreshing,
    refreshLive,
    liveStatus,
  } = useFinance();

  const facts =
    mode === 'demo'
      ? [
          { label: 'Where data lives', value: 'Browser memory (React state)' },
          { label: 'Survives a page refresh?', value: 'No' },
          { label: 'Writes to localStorage or cookies?', value: 'Never' },
          { label: 'Database or backend connected?', value: 'Demo mode only — live API available' },
          { label: 'Files downloaded or uploaded?', value: 'None' },
        ]
      : [
          { label: 'Where data lives', value: 'Local PostgreSQL via Financer API' },
          { label: 'Survives a page refresh?', value: 'Yes — re-confirmed from the backend' },
          { label: 'Writes to localStorage or cookies?', value: 'Never' },
          { label: 'Database or backend connected?', value: 'Yes — local API (/api/v1)' },
          { label: 'Files downloaded or uploaded?', value: 'None' },
        ];

  return (
    <div>
      <PanelHeading
        title="Data management"
        description={
          mode === 'demo'
            ? "Everything you see in Financer demo mode is fictional sample data held in memory. There is no database layer in this mode, so this page won't offer a pretend export or claim your data is stored securely."
            : 'Live mode reads and writes your local Financer PostgreSQL database through the Day 2 API. Financial writes are validated, atomic and idempotent; balances are only shown as live after a confirmed refresh.'
        }
      />

      <div className="mt-6 flex flex-col gap-4 rounded-[22px] border border-[#EFE9E1] bg-[#FCFBF9] p-5 sm:flex-row sm:items-start">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-white text-[#B54311] ring-1 ring-[#ECE6DD]">
          {mode === 'demo' ? (
            <FlaskConical className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <Database className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[#242424]">
              {mode === 'demo' ? 'Demo data lives in memory' : 'Live data lives in local PostgreSQL'}
            </p>
            <Badge variant={mode === 'demo' ? 'orange' : isStale ? 'amber' : 'green'} size="sm">
              {mode === 'demo' ? 'No persistence' : isStale ? 'Stale snapshot' : 'Confirmed'}
            </Badge>
          </div>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6B6B67]">
            {mode === 'demo'
              ? 'Refreshing the tab rebuilds the original fictional ledger, budgets, wishlist and savings history. Reset below does the same without a page reload and also restores the initial notifications.'
              : 'Balances, transactions, budgets, savings movements and wishlist items are loaded from the local API and stored in PostgreSQL. If a refresh fails, the last confirmed snapshot is clearly marked stale instead of being presented as live.'}
          </p>
          {mode === 'live' ? (
            <p className="mt-2 text-[11.5px] leading-relaxed text-[#77736D]">
              Session status: {liveStatus}
              {lastSyncedAt
                ? ` · last confirmed ${formatDateTime(lastSyncedAt)}`
                : ' · no confirmed snapshot yet'}
            </p>
          ) : null}
        </div>
      </div>

      <dl className="mt-4 grid gap-px overflow-hidden rounded-[20px] border border-[#ECE7DF] bg-[#ECE7DF] sm:grid-cols-2">
        {facts.map((fact) => (
          <div key={fact.label} className="bg-white px-4 py-3.5">
            <dt className="text-[11px] font-semibold text-[#8A857E]">{fact.label}</dt>
            <dd className="mt-1 text-[12.5px] font-semibold text-[#3C3935]">{fact.value}</dd>
          </div>
        ))}
        <div className="bg-white px-4 py-3.5 sm:col-span-2">
          <dt className="text-[11px] font-semibold text-[#8A857E]">Data source</dt>
          <dd className="mt-1 text-[12.5px] leading-relaxed text-[#5C5954]">
            {mode === 'demo'
              ? 'Demo mode is active. Switch to Live API to use the local backend; Google sign-in arrives in Day 4, so live mode will show a sign-in-required screen until then.'
              : 'Live API mode is active. Authentication remains a Day 4 prerequisite; until then the production backend rejects protected routes with 401, and this screen never substitutes demo data as live.'}
          </dd>
        </div>
      </dl>

      <div className="mt-6 flex flex-col gap-4 rounded-[20px] border border-[#E7E1D8] bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[#FFF1E8] text-[#B54311] ring-1 ring-[#F1E3D6]">
            <Database className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div>
            <p className="text-[13px] font-bold text-[#3A2317]">Choose the data source</p>
            <p className="mt-1 max-w-[56ch] text-[12px] leading-relaxed text-[#77524D]">
              Demo mode stays available as a fallback. Switching modes never copies demo balances
              into your database.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => setMode('demo')}
            disabled={mode === 'demo'}
            className="bg-white"
          >
            <FlaskConical className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            Use demo mode
          </Button>
          <Button
            variant="outline"
            onClick={() => setMode('live')}
            disabled={mode === 'live'}
            className="bg-white"
          >
            <Database className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            Connect live API
          </Button>
        </div>
      </div>

      {mode === 'demo' ? (
        <div className="mt-4 flex flex-col gap-4 rounded-[20px] border border-[#F3D6D3] bg-[#FFF9F8] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-white text-[#B42318] ring-1 ring-[#F3D6D3]">
              <RotateCcw className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <div>
              <p className="text-[13px] font-bold text-[#3A1F1C]">Reset demo data</p>
              <p className="mt-1 max-w-[54ch] text-[12px] leading-relaxed text-[#77524D]">
                Undo every transaction, contribution, dream edit, budget adjustment and preference
                change made in this demo tab. You&apos;ll be asked to confirm first.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={onRequestReset}
            className="shrink-0 border-[#EBC3BF] bg-white text-[#A52A22] hover:border-[#E2AAA5] hover:bg-[#FFF5F4]"
          >
            <RefreshCcw className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            Reset demo data
          </Button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4 rounded-[20px] border border-[#DCEBE2] bg-[#F6FBF8] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-white text-[#1B7451] ring-1 ring-[#DCEBE2]">
              <RefreshCw className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <div>
              <p className="text-[13px] font-bold text-[#1D4534]">Refresh live data</p>
              <p className="mt-1 max-w-[54ch] text-[12px] leading-relaxed text-[#4F6F60]">
                Re-load every balance, budget, transaction, savings movement and wishlist item from
                the local backend. If it fails, the displayed snapshot is marked stale.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => void refreshLive()}
            disabled={isRefreshing}
            className="shrink-0 border-[#CFE3D7] bg-white text-[#1B6B4C] hover:border-[#B8D7C6] hover:bg-[#F0FAF5]"
          >
            <RefreshCw
              className={isRefreshing ? 'h-4 w-4 animate-spin' : 'h-4 w-4'}
              strokeWidth={1.9}
              aria-hidden="true"
            />
            {isRefreshing ? 'Refreshing…' : 'Refresh from API'}
          </Button>
        </div>
      )}

      <p className="mt-4 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[#77736D]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C8881]" aria-hidden="true" />
        No export/import files are created in this milestone. Because data is stored locally,
        keep backups of your PostgreSQL volume outside the repository if you use live mode for
        real records.
      </p>
    </div>
  );
}
