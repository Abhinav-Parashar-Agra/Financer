import {
  ArrowDownLeft,
  ArrowUpRight,
  HandCoins,
  Info,
  LifeBuoy,
  Minus,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import { DataStatusBadge } from '@/components/layout/DataStatusBadge';
import { PageHeader } from '@/components/layout/PageHeader';
import { AddContributionDialog } from '@/components/savings/AddContributionDialog';
import { ContributionList } from '@/components/savings/ContributionList';
import { WithdrawEmergencyDialog } from '@/components/savings/WithdrawEmergencyDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFinance } from '@/context/finance-context';
import {
  getBucketBalances,
  getContributionsForBucket,
  getContributionTotals,
} from '@/utils/finance';
import { formatINR } from '@/utils/format';

type ActivityTab = 'all' | 'contributions' | 'withdrawals';

export default function EmergencyFundPage() {
  const { state, mode, createSavingsGoal } = useFinance();
  const [addOpen, setAddOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [activityTab, setActivityTab] = useState<ActivityTab>('all');

  const buckets = getBucketBalances(state);
  const hasGoal = state.goals.some((item) => item.bucket === 'emergency');
  const history = useMemo(() => getContributionsForBucket(state, 'emergency'), [state]);
  const totals = getContributionTotals(history);
  const contributions = history.filter((item) => item.kind === 'contribution');
  const withdrawals = history.filter((item) => item.kind === 'withdrawal');

  const filtered =
    activityTab === 'contributions'
      ? contributions
      : activityTab === 'withdrawals'
        ? withdrawals
        : history;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Emergency Fund"
        description="A cushion with no target and no deadline. Add a little when you can, and move it back to your bank when real life shows up — it's your money, just kept aside."
        meta={
          <>
            <DataStatusBadge demoLabel="Demo fund" />
            <Badge variant="outline">No target required</Badge>
          </>
        }
        actions={
          hasGoal ? (
            <>
              <Button variant="outline" onClick={() => setWithdrawOpen(true)}>
                <Minus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                Record withdrawal
              </Button>
              <Button onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                Add money
              </Button>
            </>
          ) : (
            <Button onClick={() => void createSavingsGoal('emergency')}>
              <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              Enable Emergency Fund
            </Button>
          )
        }
      />

      {!hasGoal ? (
        <div className="flex items-start gap-2.5 rounded-[18px] border border-[#DCEBE2] bg-[#F6FBF8] px-4 py-3 text-[12.5px] leading-relaxed text-[#1D4534]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1B7451]" strokeWidth={1.9} aria-hidden="true" />
          <p>
            Emergency Fund is not enabled yet. Use <strong>Enable Emergency Fund</strong> above to
            create your no-target cushion, then start adding money.
          </p>
        </div>
      ) : null}

      <section
        aria-labelledby="emergency-balance-heading"
        className="relative overflow-hidden rounded-[28px] border border-[#DCEBE2] bg-[linear-gradient(125deg,#F9FCFA_0%,#EEF8F1_56%,#E2F2E8_100%)] p-6 shadow-card sm:p-8"
      >
        <div
          className="pointer-events-none absolute -top-24 -right-12 h-72 w-72 rounded-full bg-white/70 blur-3xl"
          aria-hidden="true"
        />
        <svg
          viewBox="0 0 420 420"
          className="pointer-events-none absolute -bottom-36 -left-20 h-[360px] w-[360px] opacity-70"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="210" cy="210" r="188" stroke="rgba(27,122,87,0.1)" strokeWidth="1.5" />
          <circle cx="210" cy="210" r="148" stroke="rgba(27,122,87,0.14)" strokeWidth="1.5" strokeDasharray="4 8" />
        </svg>

        <div className="relative grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-[13px] bg-white text-[#1B7451] shadow-[0_8px_18px_-12px_rgba(27,116,81,0.45)]">
                <LifeBuoy className="h-[19px] w-[19px]" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div>
                <h2
                  id="emergency-balance-heading"
                  className="text-[13px] leading-tight font-bold text-[#1D4534]"
                >
                  Emergency Fund balance
                </h2>
                <p className="mt-0.5 text-[11.5px] leading-tight text-[#5C7C6C]">
                  Always flexible · no target, no lock-in
                </p>
              </div>
            </div>

            <p className="font-numeric mt-5 font-display text-[42px] leading-none font-bold tracking-[-0.045em] text-[#163E2E] sm:text-[50px]">
              {formatINR(buckets.emergency, { decimals: true })}
            </p>
            <p className="mt-3 max-w-[48ch] text-[13px] leading-relaxed text-[#4F6F60]">
              This isn&apos;t money you&apos;re trying to hit a number on. It&apos;s the buffer that
              keeps a surprise clinic visit or a last-minute trip from turning into a crisis.
            </p>

            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/70 px-3 py-1.5 text-[11.5px] font-semibold text-[#2B5A46] backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              {withdrawals.length === 0
                ? 'No withdrawals ever — a very boring emergency fund.'
                : `${withdrawals.length} withdrawal${withdrawals.length === 1 ? '' : 's'} recorded so far — every one moved back to your bank.`}
            </div>
          </div>

          <div className="rounded-[24px] border border-white/85 bg-white/78 p-5 shadow-[0_18px_36px_-28px_rgba(23,74,54,0.4)] backdrop-blur-sm sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[16px] font-semibold tracking-[-0.02em] text-[#1F3E30]">
                Cushion at a glance
              </h3>
              <span className="rounded-full bg-[#E9F6EF] px-2.5 py-1 text-[10.5px] font-bold text-[#1B6B4C]">
                All-time
              </span>
            </div>
            <dl className="mt-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-[12.5px] font-medium text-[#557263]">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-[9px] bg-[#E9F6EF] text-[#1B7A57]">
                    <ArrowDownLeft className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  </span>
                  Total contributions
                </dt>
                <dd className="font-numeric text-[14px] font-bold text-[#1B6B4C]">
                  +{formatINR(totals.contributedPaise)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-[12.5px] font-medium text-[#557263]">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-[9px] bg-[#F3EFE9] text-[#5C5954]">
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  </span>
                  Total withdrawals
                </dt>
                <dd className="font-numeric text-[14px] font-bold text-[#2B2926]">
                  {totals.withdrawnPaise > 0 ? `−${formatINR(totals.withdrawnPaise)}` : formatINR(0)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-[#E8F0EB] pt-3">
                <dt className="text-[12.5px] font-bold text-[#1F3E30]">Available now</dt>
                <dd className="font-numeric font-display text-[22px] leading-none font-bold tracking-[-0.03em] text-[#163E2E]">
                  {formatINR(buckets.emergency)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <section aria-label="Emergency Fund activity and guidance" className="grid gap-4 lg:grid-cols-12">
        <Card className="flex flex-col lg:col-span-8">
          <CardHeader className="pb-3">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <CardTitle>Activity history</CardTitle>
                <CardDescription>
                  Contributions and withdrawals, newest first. {history.length} total entries.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col pt-1">
            <Tabs
              value={activityTab}
              onValueChange={(value) => setActivityTab(value as ActivityTab)}
              className="flex flex-1 flex-col"
            >
              <TabsList className="grid w-full grid-cols-3 sm:inline-flex sm:w-fit">
                <TabsTrigger value="all" className="px-2 text-[11.5px] sm:px-3.5 sm:text-xs">
                  All
                  <span className="font-numeric ml-0.5 rounded-full bg-[#EFEAE3] px-1.5 py-0.5 text-[10px] leading-none font-bold text-[#6B6B67]">
                    {history.length}
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="contributions"
                  className="px-2 text-[11.5px] sm:px-3.5 sm:text-xs"
                >
                  Contributions
                  <span className="font-numeric ml-0.5 rounded-full bg-[#EFEAE3] px-1.5 py-0.5 text-[10px] leading-none font-bold text-[#6B6B67]">
                    {contributions.length}
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="withdrawals"
                  className="px-2 text-[11.5px] sm:px-3.5 sm:text-xs"
                >
                  Withdrawals
                  <span className="font-numeric ml-0.5 rounded-full bg-[#EFEAE3] px-1.5 py-0.5 text-[10px] leading-none font-bold text-[#6B6B67]">
                    {withdrawals.length}
                  </span>
                </TabsTrigger>
              </TabsList>

              <TabsContent value="all" className="mt-4 flex-1">
                <ContributionList
                  items={filtered}
                  showKind
                  emptyTitle="No activity yet"
                  emptyDescription="Add money to start building your emergency cushion. Every entry will appear here."
                />
              </TabsContent>
              <TabsContent value="contributions" className="mt-4 flex-1">
                <ContributionList
                  items={filtered}
                  showKind
                  emptyTitle="No contributions yet"
                  emptyDescription="Add money whenever you can spare it — there's no fixed amount or schedule."
                />
              </TabsContent>
              <TabsContent value="withdrawals" className="mt-4 flex-1">
                <ContributionList
                  items={filtered}
                  showKind
                  emptyTitle="No withdrawals recorded"
                  emptyDescription="When something unexpected comes up, record a withdrawal and it will show up here."
                />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <Card className="flex flex-col lg:col-span-4">
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-[12px] bg-[#E9F6EF] text-[#1B7451]">
                <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div>
                <CardTitle className="text-[18px]">How this fund works</CardTitle>
                <CardDescription>Simple rules, no pressure.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col pt-1">
            <ul className="space-y-4">
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] bg-[#F7F3EE] text-[#B54311]">
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[12.5px] font-bold text-[#2F2C29]">No target, no deadline</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-[#6B6B67]">
                    Contribute any amount that fits your month. There is no goal percentage to
                    chase here.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] bg-[#E9F6EF] text-[#1B7451]">
                  <HandCoins className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[12.5px] font-bold text-[#2F2C29]">Withdraw without guilt</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-[#6B6B67]">
                    Recording a withdrawal moves money back to your bank account as an internal
                    transfer. Add a short note so future-you remembers why.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] bg-[#FFF4D9] text-[#946200]">
                  <Info className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[12.5px] font-bold text-[#2F2C29]">Never counted as spending</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-[#6B6B67]">
                    Withdrawals reduce this bucket, not your spending totals. Your monthly debits
                    stay untouched.
                  </p>
                </div>
              </li>
            </ul>

            <div className="mt-auto space-y-2.5 pt-6">
              <Button className="w-full" onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                Add money to Emergency Fund
              </Button>
              <Button variant="outline" className="w-full" onClick={() => setWithdrawOpen(true)}>
                <Minus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                Record a withdrawal
              </Button>
              <p className="pt-1 text-center text-[11px] leading-relaxed text-[#8A857E]">
                {mode === 'demo'
                  ? 'Demo only. Changes stay in this tab and reset on refresh.'
                  : 'Live mode. Changes are saved in local PostgreSQL and confirmed after each update.'}
              </p>
            </div>
          </CardContent>
        </Card>
      </section>

      <AddContributionDialog open={addOpen} onOpenChange={setAddOpen} bucket="emergency" />
      <WithdrawEmergencyDialog open={withdrawOpen} onOpenChange={setWithdrawOpen} />
    </div>
  );
}
