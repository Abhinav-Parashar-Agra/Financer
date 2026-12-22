import type { ReactNode } from 'react';
import {
  CloudOff,
  Database,
  FlaskConical,
  KeyRound,
  LoaderCircle,
  RefreshCw,
  ServerCrash,
  Wallet,
} from 'lucide-react';

import { BrandMark, BrandWordmark } from '@/components/layout/BrandMark';
import { FirstRunSetup } from '@/components/setup/FirstRunSetup';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useFinance } from '@/context/finance-context';

function ConnectionScreen() {
  const {
    mode,
    liveStatus,
    liveError,
    liveErrorCode,
    setMode,
    refreshLive,
    isRefreshing,
  } = useFinance();

  const connecting = liveStatus === 'connecting' || liveStatus === 'idle' || isRefreshing;

  const content =
    liveStatus === 'unauthorized'
      ? {
          icon: KeyRound,
          badge: liveErrorCode ?? 'LOCAL_OWNER_UNAVAILABLE',
          title: 'Local owner profile is not ready',
          description:
            liveError ??
            'The local backend is reachable, but the single local owner profile could not be resolved from PostgreSQL. Check that the database is migrated and the backend is running, then retry.',
        }
      : liveStatus === 'empty'
        ? {
            icon: Wallet,
            badge: liveErrorCode ?? 'NO_PERIODS',
            title: 'No financial period yet',
            description:
              'This account exists, but it has no open financial period. Open a period through the backend API first (POST /financial-periods), then retry. Demo mode is available right now.',
          }
        : connecting
          ? {
              icon: LoaderCircle,
              badge: 'Connecting',
              title: 'Connecting to your local Financer API',
              description:
                'Checking database readiness and loading confirmed balances, budgets, savings and wishlist from the backend.',
            }
          : liveStatus === 'unavailable'
            ? {
                icon: ServerCrash,
                badge: liveErrorCode ?? 'SERVICE_UNAVAILABLE',
                title: 'Backend database is not ready',
                description:
                  liveError ??
                  'The backend reported that PostgreSQL or its schema is unavailable. Check that PostgreSQL is running and migrations are applied, then retry.',
              }
            : liveStatus === 'offline'
              ? {
                  icon: CloudOff,
                  badge: liveErrorCode ?? 'OFFLINE',
                  title: 'Cannot reach the local API',
                  description:
                    liveError ??
                    'The backend or network is unavailable. No demo balances are shown as live data. Retry when the connection returns, or continue in demo mode.',
                }
              : {
                  icon: Database,
                  badge: liveErrorCode ?? 'API_ERROR',
                  title: 'Live data could not be loaded',
                  description:
                    liveError ??
                    'The backend request failed before a confirmed snapshot could be loaded. Retry, or continue in demo mode.',
                };

  const Icon = content.icon;
  const showRetry = liveStatus !== 'empty';

  return (
    <div className="app-canvas flex min-h-dvh items-center justify-center px-4 py-10">
      <Card className="w-full max-w-[620px] overflow-hidden">
        <div className="flex items-center gap-3 border-b border-[#F3EFE9] px-6 py-5 sm:px-8">
          <BrandMark />
          <BrandWordmark />
          <span className="ml-auto">
            <Badge variant={liveStatus === 'unauthorized' ? 'amber' : 'orange'}>
              {mode === 'live' ? 'Live API' : 'Demo'}
            </Badge>
          </span>
        </div>

        <div className="px-6 py-7 sm:px-8">
          <div className="flex items-start gap-4">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-[#FFF1E8] text-[#B54311]">
              <Icon
                className={connecting && liveStatus !== 'unauthorized' ? 'h-5 w-5 animate-spin' : 'h-5 w-5'}
                strokeWidth={1.9}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold tracking-wide text-[#8A857E] uppercase">
                {content.badge}
              </p>
              <h1 className="mt-1 font-display text-[26px] leading-tight font-semibold tracking-[-0.035em] text-[#242424]">
                {content.title}
              </h1>
              <p className="mt-2.5 max-w-[52ch] text-[13px] leading-relaxed text-[#6B6B67]">
                {content.description}
              </p>
            </div>
          </div>

          {connecting && liveStatus !== 'unauthorized' ? (
            <div role="status" aria-live="polite" className="mt-6 space-y-3">
              <span className="sr-only">Loading confirmed live data…</span>
              <Skeleton className="h-24 w-full rounded-[20px]" />
              <div className="grid gap-3 sm:grid-cols-3">
                <Skeleton className="h-16 rounded-[18px]" />
                <Skeleton className="h-16 rounded-[18px]" />
                <Skeleton className="h-16 rounded-[18px]" />
              </div>
            </div>
          ) : null}

          {liveStatus === 'unauthorized' ? (
            <div className="mt-6 flex items-start gap-2.5 rounded-[16px] border border-[#F1E3D6] bg-[#FFF8F2] px-4 py-3 text-[12.5px] leading-relaxed text-[#6E4A34]">
              <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-[#B54311]" aria-hidden="true" />
              <p>
                Financer uses one server-side local owner profile — there is no Google sign-in or
                registration. If this persists, verify that migration
                <code className="mx-1 rounded bg-white px-1 py-0.5 text-[11px]">db:deploy</code>
                was applied and that PostgreSQL is reachable on 127.0.0.1.
              </p>
            </div>
          ) : null}

          <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11.5px] leading-relaxed text-[#8A857E]">
              Demo mode stays available as a clearly labelled, in-memory fallback. Nothing is
              written to your database unless live mode is active and confirmed.
            </p>
            <div className="flex shrink-0 flex-wrap gap-2">
              {showRetry ? (
                <Button
                  variant="outline"
                  onClick={() => void refreshLive()}
                  disabled={connecting}
                >
                  <RefreshCw
                    className={connecting ? 'h-4 w-4 animate-spin' : 'h-4 w-4'}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  Retry connection
                </Button>
              ) : null}
              <Button onClick={() => setMode('demo')}>
                <FlaskConical className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                Continue in demo mode
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

/**
 * Renders the app shell only when live mode has a backend-confirmed snapshot
 * (or when demo mode is active). Prevents demo data from ever appearing while
 * live mode is selected but not loaded.
 */
export function DataSourceGate({ children }: { children: ReactNode }) {
  const { mode, hasLiveSnapshot, liveStatus } = useFinance();
  if (mode === 'live' && !hasLiveSnapshot) {
    if (liveStatus === 'empty') {
      return <FirstRunSetup />;
    }
    return <ConnectionScreen />;
  }
  return <>{children}</>;
}
