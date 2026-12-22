import { AnimatePresence, motion } from 'framer-motion';
import {
  BellRing,
  CalendarRange,
  Coins,
  Database,
  KeyRound,
  Palette,
  RotateCcw,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';

import { DataStatusBadge } from '@/components/layout/DataStatusBadge';
import { PageHeader } from '@/components/layout/PageHeader';
import { AppearancePanel } from '@/components/settings/AppearancePanel';
import { DataManagementPanel } from '@/components/settings/DataManagementPanel';
import {
  AuthenticationPanel,
  CurrencyPanel,
  FinancialPreferencesPanel,
  PrivacyPanel,
} from '@/components/settings/InfoPanels';
import { NotificationsPanel } from '@/components/settings/NotificationsPanel';
import { PeriodsPanel } from '@/components/settings/PeriodsPanel';
import { ProfilePanel } from '@/components/settings/ProfilePanel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useFinance } from '@/context/finance-context';
import { cn } from '@/lib/utils';
import { formatDateTime } from '@/utils/format';

type SettingsSection =
  | 'profile'
  | 'appearance'
  | 'currency'
  | 'financial'
  | 'notifications'
  | 'periods'
  | 'privacy'
  | 'data'
  | 'auth';

interface SettingsNavItem {
  id: SettingsSection;
  label: string;
  hint: string;
  icon: LucideIcon;
}

const SETTINGS_NAV: SettingsNavItem[] = [
  { id: 'profile', label: 'Profile', hint: 'Name, email & college', icon: UserRound },
  { id: 'appearance', label: 'Appearance', hint: 'Theme & motion', icon: Palette },
  { id: 'currency', label: 'Currency', hint: 'INR & precision', icon: Coins },
  {
    id: 'financial',
    label: 'Financial preferences',
    hint: 'The 4th-to-3rd cycle',
    icon: CalendarRange,
  },
  { id: 'notifications', label: 'Notifications', hint: 'In-app alerts only', icon: BellRing },
  { id: 'periods', label: 'Financial periods', hint: '4th–3rd cycle', icon: CalendarRange },
  { id: 'privacy', label: 'Privacy', hint: 'Local-first guarantees', icon: ShieldCheck },
  { id: 'data', label: 'Data management', hint: 'Refresh & persistence', icon: Database },
  { id: 'auth', label: 'Local owner', hint: 'Single-user local identity', icon: KeyRound },
];

export default function SettingsPage() {
  const { resetDemo, mode, isStale, lastSyncedAt, liveStatus } = useFinance();
  const [section, setSection] = useState<SettingsSection>('profile');
  const [resetOpen, setResetOpen] = useState(false);

  const activeItem = SETTINGS_NAV.find((item) => item.id === section) ?? SETTINGS_NAV[0];

  const handleConfirmReset = () => {
    resetDemo();
    setResetOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description={
          mode === 'demo'
            ? 'Shape how Financer looks and behaves, and see exactly how your privacy and demo data are handled. Every preference in demo mode is in-memory.'
            : 'Shape how Financer looks and behaves, and see how live mode stores your data. Profile and preference changes are saved to your local Financer database.'
        }
        meta={
          <>
            <DataStatusBadge demoLabel="Demo workspace" liveLabel="Live workspace" />
            {mode === 'demo' ? (
              <Badge variant="outline">In-memory only · resets on refresh</Badge>
            ) : (
              <Badge variant={isStale ? 'amber' : 'outline'}>
                {isStale
                  ? `Stale · last confirmed ${lastSyncedAt ? formatDateTime(lastSyncedAt) : 'unknown'}`
                  : liveStatus === 'ready'
                    ? 'Local PostgreSQL · confirmed'
                    : `Local API · ${liveStatus}`}
              </Badge>
            )}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[264px_minmax(0,1fr)] lg:items-start">
        <Card className="min-w-0 max-w-full overflow-hidden p-2 lg:sticky lg:top-[92px]">
          <nav aria-label="Settings sections" className="min-w-0 max-w-full">
            <ul className="flex w-full max-w-full gap-1 overflow-x-auto scrollbar-none lg:flex-col lg:gap-0.5 lg:overflow-visible">
              {SETTINGS_NAV.map((item) => {
                const Icon = item.icon;
                const active = item.id === section;
                return (
                  <li key={item.id} className="shrink-0 lg:shrink">
                    <button
                      type="button"
                      onClick={() => setSection(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition-[background-color,color] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35',
                        active
                          ? 'bg-[#FFF1E8] text-[#8E390F]'
                          : 'text-[#5C5954] hover:bg-[#F8F5F0] hover:text-[#242424]',
                      )}
                    >
                      <Icon
                        className={cn('h-4 w-4 shrink-0', active ? 'text-[#B54311]' : 'text-[#8C8881]')}
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block text-[13px] leading-tight font-semibold whitespace-nowrap">
                          {item.label}
                        </span>
                        <span
                          className={cn(
                            'mt-0.5 hidden text-[11px] leading-tight lg:block',
                            active ? 'text-[#9A5A38]' : 'text-[#8A857E]',
                          )}
                        >
                          {item.id === 'data'
                            ? mode === 'demo'
                              ? 'In-memory demo data'
                              : 'Local PostgreSQL'
                            : item.hint}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </Card>

        <Card className="min-w-0">
          <div className="p-5 sm:p-6 lg:p-7">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={section}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                <p className="sr-only" aria-live="polite">
                  {activeItem.label} settings
                </p>
                {section === 'profile' ? <ProfilePanel /> : null}
                {section === 'appearance' ? <AppearancePanel /> : null}
                {section === 'currency' ? <CurrencyPanel /> : null}
                {section === 'financial' ? <FinancialPreferencesPanel /> : null}
                {section === 'notifications' ? <NotificationsPanel /> : null}
                {section === 'periods' ? <PeriodsPanel /> : null}
                {section === 'privacy' ? <PrivacyPanel /> : null}
                {section === 'data' ? (
                  <DataManagementPanel onRequestReset={() => setResetOpen(true)} />
                ) : null}
                {section === 'auth' ? <AuthenticationPanel /> : null}
              </motion.div>
            </AnimatePresence>
          </div>
        </Card>
      </div>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Reset all demo data?</DialogTitle>
            <DialogDescription>
              This restores the original fictional sample ledger, budgets, wishlist, savings
              history and preferences. Notifications added in this tab are cleared too. It
              can&apos;t be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-[16px] border border-[#F1E3D6] bg-[#FFF8F2] px-3.5 py-3 text-[12.5px] leading-relaxed text-[#6E4A34]">
            This only affects the in-memory demo in this tab. No real financial data is involved.
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetOpen(false)}>
              Keep my changes
            </Button>
            <Button variant="destructive" onClick={handleConfirmReset}>
              <RotateCcw className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              Reset demo data
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
