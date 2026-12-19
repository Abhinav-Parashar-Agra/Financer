import { ArrowRight, HandCoins, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { ContributionList } from '@/components/savings/ContributionList';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ProductArt } from '@/components/wishlist/ProductArt';
import { useFinance } from '@/context/finance-context';
import {
  getBucketBalances,
  getDreamContributionHistory,
  getDreamProgress,
} from '@/utils/finance';
import { formatINR, formatPercent } from '@/utils/format';

export function DreamBucketSection({
  onAddContribution,
}: {
  onAddContribution: (goalId: string) => void;
}) {
  const { state } = useFinance();
  const activeDreams = state.wishlist.filter((item) => item.purchaseStatus !== 'purchased');
  const buckets = getBucketBalances(state);
  const [selectedDreamId, setSelectedDreamId] = useState(activeDreams[0]?.id ?? '');

  const selectedId = activeDreams.some((dream) => dream.id === selectedDreamId)
    ? selectedDreamId
    : (activeDreams[0]?.id ?? '');

  return (
    <Card id="dream-savings" className="scroll-mt-24 overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-[#F3EFE9] p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div className="flex items-start gap-3.5">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#FFF1E8] text-[#B54311]">
            <Sparkles className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-[21px] leading-tight font-semibold tracking-[-0.03em] sm:text-[23px]">
              Dream Savings
            </h2>
            <p className="mt-1 max-w-[52ch] text-[13px] leading-relaxed text-[#6B6B67]">
              Money with a name. Every wishlist goal keeps its own running total and history.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-5 rounded-[18px] border border-[#F1E4D8] bg-[#FFF8F2] px-4 py-3 sm:flex-col sm:items-end sm:gap-0.5 sm:border-0 sm:bg-transparent sm:p-0">
          <div className="sm:text-right">
            <p className="text-[11px] font-semibold text-[#8A857E]">Total allocated</p>
            <p className="font-numeric font-display text-[25px] leading-tight font-bold tracking-[-0.035em] text-[#242424]">
              {formatINR(buckets.dream)}
            </p>
          </div>
          <p className="text-[11.5px] font-medium text-[#8A857E]">
            {activeDreams.length} active dream{activeDreams.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {activeDreams.length === 0 ? (
        <div className="p-5 sm:p-6">
          <EmptyState
            icon={Sparkles}
            title="No dreams on the board yet"
            description="Add a wishlist goal and give your Dream Savings a purpose. Contributions you make will show up here."
            action={
              <Button asChild size="sm">
                <Link to="/dream-board">
                  Open Dream Board
                  <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </Link>
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[1.06fr_0.94fr]">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-bold text-[#2F2C29]">Your dream goals</h3>
              <Link
                to="/dream-board"
                className="rounded-full text-[11.5px] font-bold text-[#B54311] underline-offset-4 hover:underline"
              >
                Manage on Dream Board
              </Link>
            </div>
            <div className="space-y-3">
              {activeDreams.map((dream) => {
                const progress = getDreamProgress(dream);
                const remaining = Math.max(dream.pricePaise - dream.savedPaise, 0);
                return (
                  <div
                    key={dream.id}
                    className="rounded-[20px] border border-[#EFEAE3] bg-[#FCFBF9] p-4"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="h-[58px] w-[58px] shrink-0 overflow-hidden rounded-[16px] ring-1 ring-black/5">
                        <ProductArt artwork={dream.artwork} label={dream.name} decorative />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                          <div className="min-w-0">
                            <p className="text-[13.5px] leading-snug font-semibold text-[#2B2926]">
                              {dream.name}
                            </p>
                            <p className="mt-0.5 text-[11.5px] text-[#77736D]">
                              Price {formatINR(dream.pricePaise)}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-8 rounded-xl px-3 text-xs"
                            onClick={() => onAddContribution(dream.id)}
                            disabled={remaining <= 0}
                          >
                            {remaining <= 0 ? 'Fully funded' : 'Add money'}
                          </Button>
                        </div>
                        <Progress
                          value={progress}
                          label={`${dream.name} funding progress`}
                          color="#F47738"
                          className="mt-3 h-2"
                        />
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11.5px]">
                          <span className="text-[#5C5954]">
                            <span className="font-numeric font-bold text-[#2B2926]">
                              {formatINR(dream.savedPaise)}
                            </span>{' '}
                            saved
                          </span>
                          <span className="text-[#77736D]">
                            <span className="font-numeric font-semibold text-[#B54311]">
                              {formatPercent(progress)}
                            </span>{' '}
                            · {remaining > 0 ? `${formatINR(remaining)} to go` : 'Goal reached'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex min-w-0 flex-col rounded-[22px] border border-[#EFEAE3] bg-[#FCFBF9] p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[13px] font-bold text-[#2F2C29]">Contribution history</h3>
                <p className="mt-0.5 text-[11.5px] text-[#77736D]">
                  Every top-up, goal by goal.
                </p>
              </div>
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] bg-white text-[#B54311] ring-1 ring-[#EFE9E1]">
                <HandCoins className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              </span>
            </div>

            <Tabs value={selectedId} onValueChange={setSelectedDreamId} className="mt-4 flex flex-1 flex-col">
              <TabsList className="w-full justify-start">
                {activeDreams.map((dream) => (
                  <TabsTrigger key={dream.id} value={dream.id}>
                    <span className="max-w-[92px] truncate">
                      {dream.name.split(' ')[0]}
                    </span>
                  </TabsTrigger>
                ))}
              </TabsList>
              {activeDreams.map((dream) => {
                const history = getDreamContributionHistory(state, dream.id);
                return (
                  <TabsContent key={dream.id} value={dream.id} className="mt-4 flex-1">
                    <div className="mb-3 flex items-center justify-between gap-2 rounded-[12px] bg-white px-3 py-2 text-[11.5px] ring-1 ring-[#F1ECE5]">
                      <span className="truncate font-semibold text-[#4E4B46]">{dream.name}</span>
                      <span className="font-numeric shrink-0 font-bold text-[#2B2926]">
                        {formatINR(dream.savedPaise)} saved
                      </span>
                    </div>
                    <ContributionList
                      items={history}
                      emptyTitle="No contributions yet"
                      emptyDescription={`Use “Add money” on ${dream.name} and the first entry will appear here.`}
                      className="max-h-[318px] overflow-y-auto pr-1"
                    />
                  </TabsContent>
                );
              })}
            </Tabs>
          </div>
        </div>
      )}
    </Card>
  );
}
