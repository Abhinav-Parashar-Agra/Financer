import { Database, Info, RefreshCcw, RotateCcw } from 'lucide-react';

import { PanelHeading } from '@/components/settings/PanelHeading';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function DataManagementPanel({ onRequestReset }: { onRequestReset: () => void }) {
  const facts = [
    { label: 'Where data lives', value: 'Browser memory (React state)' },
    { label: 'Survives a page refresh?', value: 'No' },
    { label: 'Writes to localStorage or cookies?', value: 'Never' },
    { label: 'Database or backend connected?', value: 'Not yet' },
    { label: 'Files downloaded or uploaded?', value: 'None' },
  ];

  return (
    <div>
      <PanelHeading
        title="Data management"
        description="Everything you see in Financer today is fictional sample data held in memory. There is no database layer, so this page won't offer a pretend export or claim your data is stored securely."
      />

      <div className="mt-6 flex flex-col gap-4 rounded-[22px] border border-[#EFE9E1] bg-[#FCFBF9] p-5 sm:flex-row sm:items-start">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-white text-[#B54311] ring-1 ring-[#ECE6DD]">
          <Database className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[#242424]">
              Demo data lives in memory
            </p>
            <Badge variant="orange" size="sm">
              No persistence
            </Badge>
          </div>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6B6B67]">
            Refreshing the tab rebuilds the original fictional ledger, budgets, wishlist and
            savings history. Reset below does the same without a page reload and also restores
            the initial notifications.
          </p>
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
          <dt className="text-[11px] font-semibold text-[#8A857E]">Planned for later milestones</dt>
          <dd className="mt-1 text-[12.5px] leading-relaxed text-[#5C5954]">
            Local PostgreSQL storage, account-scoped backups, validated exports and monthly PDF
            reports — each arriving with a real backend behind it.
          </dd>
        </div>
      </dl>

      <div className="mt-6 flex flex-col gap-4 rounded-[20px] border border-[#F3D6D3] bg-[#FFF9F8] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-white text-[#B42318] ring-1 ring-[#F3D6D3]">
            <RotateCcw className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div>
            <p className="text-[13px] font-bold text-[#3A1F1C]">Reset demo data</p>
            <p className="mt-1 max-w-[54ch] text-[12px] leading-relaxed text-[#77524D]">
              Undo every transaction, contribution, dream edit, budget adjustment and preference
              change made in this tab. You&apos;ll be asked to confirm first.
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

      <p className="mt-4 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[#77736D]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C8881]" aria-hidden="true" />
        Because nothing is persisted, closing this tab is also a complete reset. Real financial
        information should not be entered until the authenticated, local-first backend is in place.
      </p>
    </div>
  );
}
