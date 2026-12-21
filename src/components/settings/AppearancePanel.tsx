import { Check, Info, Moon, Sun } from 'lucide-react';
import { useState } from 'react';

import { PanelHeading } from '@/components/settings/PanelHeading';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useFinance } from '@/context/finance-context';

export function AppearancePanel() {
  const { state, updatePreferences, mode } = useFinance();
  const { reduceMotion } = state.preferences;
  const [pending, setPending] = useState(false);

  return (
    <div>
      <PanelHeading
        title="Appearance"
        description={
          mode === 'demo'
            ? "Financer's warm orange-on-white identity is the focus of this milestone. Pick how much motion the interface uses; theme options that aren't built yet are clearly marked as planned."
            : 'Pick how much motion the interface uses. The motion preference is saved to your local profile; theme options that are not built yet stay clearly marked as planned.'
        }
      />

      <section aria-labelledby="theme-heading" className="mt-6">
        <div className="flex items-center justify-between gap-2">
          <h3 id="theme-heading" className="text-[13px] font-bold text-[#2F2C29]">
            Theme
          </h3>
          <span className="text-[11.5px] text-[#8A857E]">One active · one planned</span>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2" role="group" aria-label="Theme options">
          <div className="rounded-[20px] border-2 border-[#C94F16] bg-[#FFFCF9] p-3 shadow-[0_0_0_3px_rgba(201,79,22,0.08)]">
            <div className="flex h-[112px] gap-2 overflow-hidden rounded-[14px] border border-[#EFE8DF] bg-[#FAFAF8] p-2.5">
              <div className="flex w-[54px] flex-col gap-1.5 rounded-[9px] border border-[#ECE7DF] bg-white p-1.5">
                <div className="h-3 w-3 rounded-[4px] bg-[#F47738]" />
                <div className="h-2 w-full rounded-full bg-[#C94F16]" />
                <div className="h-1.5 w-4/5 rounded-full bg-[#EAE4DC]" />
                <div className="h-1.5 w-3/5 rounded-full bg-[#EAE4DC]" />
                <div className="h-1.5 w-4/5 rounded-full bg-[#EAE4DC]" />
              </div>
              <div className="flex flex-1 flex-col gap-1.5">
                <div className="h-8 rounded-[9px] bg-[linear-gradient(135deg,#F47738,#FF9B62)]" />
                <div className="grid flex-1 grid-cols-2 gap-1.5">
                  <div className="rounded-[8px] border border-[#EFE9E1] bg-white" />
                  <div className="rounded-[8px] border border-[#EFE9E1] bg-white" />
                </div>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 px-1 pb-0.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-[9px] bg-[#FFF1E8] text-[#B54311]">
                  <Sun className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[12.5px] leading-tight font-bold text-[#2B2926]">Warm light</p>
                  <p className="mt-0.5 text-[11px] leading-tight text-[#77736D]">
                    Orange, cream &amp; charcoal
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E9F6EF] px-2 py-1 text-[10.5px] font-bold text-[#1B7451]">
                <Check className="h-3 w-3" strokeWidth={2.4} aria-hidden="true" />
                Active
              </span>
            </div>
          </div>

          <div
            aria-disabled="true"
            className="relative rounded-[20px] border border-[#E9E3DA] bg-[#FCFBF9] p-3 opacity-80"
          >
            <div className="flex h-[112px] gap-2 overflow-hidden rounded-[14px] border border-[#34302B] bg-[#1F1C19] p-2.5">
              <div className="flex w-[54px] flex-col gap-1.5 rounded-[9px] border border-[#34302B] bg-[#282420] p-1.5">
                <div className="h-3 w-3 rounded-[4px] bg-[#F47738]" />
                <div className="h-2 w-full rounded-full bg-[#4A3125]" />
                <div className="h-1.5 w-4/5 rounded-full bg-[#3A342E]" />
                <div className="h-1.5 w-3/5 rounded-full bg-[#3A342E]" />
                <div className="h-1.5 w-4/5 rounded-full bg-[#3A342E]" />
              </div>
              <div className="flex flex-1 flex-col gap-1.5">
                <div className="h-8 rounded-[9px] bg-[linear-gradient(135deg,#8C3B16,#C7541E)]" />
                <div className="grid flex-1 grid-cols-2 gap-1.5">
                  <div className="rounded-[8px] border border-[#34302B] bg-[#282420]" />
                  <div className="rounded-[8px] border border-[#34302B] bg-[#282420]" />
                </div>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 px-1 pb-0.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-[9px] bg-[#F1ECE6] text-[#6B6B67]">
                  <Moon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[12.5px] leading-tight font-bold text-[#4E4B46]">Midnight</p>
                  <p className="mt-0.5 text-[11px] leading-tight text-[#8A857E]">
                    Dark mode preview
                  </p>
                </div>
              </div>
              <Badge variant="outline" size="sm">
                Planned
              </Badge>
            </div>
          </div>
        </div>
        <p className="mt-3 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[#77736D]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C8881]" aria-hidden="true" />
          Dark mode isn&apos;t implemented yet, so Midnight is shown as a preview and isn&apos;t
          selectable. No half-working theme switch here.
        </p>
      </section>

      <section aria-labelledby="motion-heading" className="mt-7 border-t border-[#F3EFE9] pt-6">
        <h3 id="motion-heading" className="text-[13px] font-bold text-[#2F2C29]">
          Motion
        </h3>
        <div className="mt-3 flex items-start justify-between gap-4 rounded-[20px] border border-[#EFE9E1] bg-[#FCFBF9] p-4">
          <div className="min-w-0">
            <label htmlFor="reduce-motion" className="text-[13px] font-bold text-[#2B2926]">
              Reduce motion in Financer
            </label>
            <p className="mt-1 max-w-[58ch] text-[12px] leading-relaxed text-[#6B6B67]">
              Minimises panel transitions, hover lifts, the floating coin and chart animations.
              Your operating system&apos;s reduced-motion setting is always respected, even with
              this off.
            </p>
            <p className="mt-2 text-[11.5px] font-semibold text-[#B54311]" aria-live="polite">
              {pending
                ? 'Saving motion preference…'
                : reduceMotion
                  ? 'Reduced motion is on'
                  : 'Full motion is on'}
            </p>
          </div>
          <Switch
            id="reduce-motion"
            checked={reduceMotion}
            disabled={pending}
            onCheckedChange={async (checked) => {
              setPending(true);
              try {
                await updatePreferences({ reduceMotion: checked });
              } finally {
                setPending(false);
              }
            }}
            aria-label="Reduce motion in Financer"
            className="mt-0.5"
          />
        </div>
      </section>

      <section aria-labelledby="type-heading" className="mt-7 border-t border-[#F3EFE9] pt-6">
        <h3 id="type-heading" className="text-[13px] font-bold text-[#2F2C29]">
          Typography
        </h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-[20px] border border-[#EFE9E1] bg-[#FCFBF9] p-4">
            <p className="font-display text-[28px] leading-none font-bold tracking-[-0.04em] text-[#242424]">
              Bricolage Grotesque
            </p>
            <p className="mt-2 text-[11.5px] leading-relaxed text-[#77736D]">
              Headings and financial figures. Bundled locally — no font CDN request.
            </p>
          </div>
          <div className="rounded-[20px] border border-[#EFE9E1] bg-[#FCFBF9] p-4">
            <p className="text-[24px] leading-none font-semibold tracking-[-0.02em] text-[#242424]">
              Manrope
            </p>
            <p className="mt-2 text-[11.5px] leading-relaxed text-[#77736D]">
              Interface copy, labels and tables. Also bundled locally with tabular numerals for
              money.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
