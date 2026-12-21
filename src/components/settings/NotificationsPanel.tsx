import { BellOff, Info } from 'lucide-react';
import { useState } from 'react';

import { PanelHeading } from '@/components/settings/PanelHeading';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useFinance } from '@/context/finance-context';

export function NotificationsPanel() {
  const { state, updatePreferences, mode } = useFinance();
  const { budgetAlerts, goalMilestones } = state.preferences;
  const [pending, setPending] = useState<'budgetAlerts' | 'goalMilestones' | null>(null);

  const handleToggle = async (
    key: 'budgetAlerts' | 'goalMilestones',
    checked: boolean,
  ) => {
    setPending(key);
    try {
      await updatePreferences({ [key]: checked });
    } finally {
      setPending(null);
    }
  };

  return (
    <div>
      <PanelHeading
        title="Notifications"
        description={
          mode === 'demo'
            ? 'Financer only shows in-app notices — the bell menu and transient toasts. There are no emails, push notifications, webhooks or trackers, so these switches only affect what happens inside this tab.'
            : 'Financer only shows in-app notices — the bell menu and transient toasts. These preferences are saved through PATCH /me; there are still no emails, push notifications, webhooks or trackers.'
        }
      />

      <div className="mt-6 space-y-3">
        <div className="flex items-start justify-between gap-4 rounded-[20px] border border-[#EFE9E1] bg-[#FCFBF9] p-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="pref-budget-alerts" className="text-[13px] font-bold text-[#2B2926]">
                Budget warnings
              </label>
              <Badge variant={budgetAlerts ? 'green' : 'neutral'} size="sm">
                {budgetAlerts ? 'On' : 'Off'}
              </Badge>
            </div>
            <p className="mt-1 max-w-[58ch] text-[12px] leading-relaxed text-[#6B6B67]">
              Show a warning toast and notification when a debit pushes a category to 70%, 90%,
              reaches 100%, or crosses its budget limit. The transaction is always accepted first.
            </p>
          </div>
          <Switch
            id="pref-budget-alerts"
            checked={budgetAlerts}
            onCheckedChange={(checked) => void handleToggle('budgetAlerts', checked)}
            disabled={pending !== null}
            aria-label="Budget warnings"
            className="mt-0.5"
          />
        </div>

        <div className="flex items-start justify-between gap-4 rounded-[20px] border border-[#EFE9E1] bg-[#FCFBF9] p-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="pref-goal-milestones"
                className="text-[13px] font-bold text-[#2B2926]"
              >
                Dream funded milestones
              </label>
              <Badge variant={goalMilestones ? 'green' : 'neutral'} size="sm">
                {goalMilestones ? 'On' : 'Off'}
              </Badge>
            </div>
            <p className="mt-1 max-w-[58ch] text-[12px] leading-relaxed text-[#6B6B67]">
              Celebrate when a contribution fully funds a wishlist goal on your Dream Board. The
              dream still moves to “Ready to buy” when this is off — only the milestone notice is
              skipped.
            </p>
          </div>
          <Switch
            id="pref-goal-milestones"
            checked={goalMilestones}
            onCheckedChange={(checked) => void handleToggle('goalMilestones', checked)}
            disabled={pending !== null}
            aria-label="Dream funded milestones"
            className="mt-0.5"
          />
        </div>
      </div>

      <div className="mt-6 border-t border-[#F3EFE9] pt-6">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-bold text-[#2F2C29]">Not built yet</h3>
          <Badge variant="outline" size="sm">
            Planned
          </Badge>
        </div>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {[
            {
              title: 'Contribution reminders',
              copy: 'Optional local nudges to top up savings before the period ends.',
            },
            {
              title: 'Weekly email digest',
              copy: 'A private summary — requires the future backend before any email is sent.',
            },
          ].map((item) => (
            <div
              key={item.title}
              aria-disabled="true"
              className="flex items-start justify-between gap-3 rounded-[18px] border border-[#EEE8DF] bg-[#FCFBF9] p-4 opacity-70"
            >
              <div>
                <p className="text-[12.5px] font-semibold text-[#4E4B46]">{item.title}</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-[#77736D]">{item.copy}</p>
              </div>
              <BellOff className="mt-0.5 h-4 w-4 shrink-0 text-[#A39E97]" aria-hidden="true" />
            </div>
          ))}
        </div>
      </div>

      <p className="mt-4 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[#77736D]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C8881]" aria-hidden="true" />
        Turning a switch off stops future notices of that kind. Existing entries stay in the bell
        menu until you mark them read.{' '}
        {mode === 'demo' ? 'All preferences reset on refresh.' : 'Preferences are saved to your local database.'}
      </p>
    </div>
  );
}
