import { FlaskConical, Plus, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';

import { PageHeader } from '@/components/layout/PageHeader';
import { AddContributionDialog } from '@/components/savings/AddContributionDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { DeleteDreamDialog } from '@/components/wishlist/DeleteDreamDialog';
import { DreamCard } from '@/components/wishlist/DreamCard';
import { DreamFormDialog } from '@/components/wishlist/DreamFormDialog';
import { useFinance } from '@/context/finance-context';
import { DEMO_TODAY } from '@/data/demo/finance';
import type { WishlistItem } from '@/types/finance';
import { formatDateLong, formatINR, formatPercent, occurredAtFromDateInput } from '@/utils/format';

export default function DreamBoardPage() {
  const { state } = useFinance();
  const [formOpen, setFormOpen] = useState(false);
  const [editingDream, setEditingDream] = useState<WishlistItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WishlistItem | null>(null);
  const [contributionGoalId, setContributionGoalId] = useState<string | null>(null);

  const activeDreams = useMemo(
    () => state.wishlist.filter((item) => item.purchaseStatus !== 'purchased'),
    [state.wishlist],
  );

  const totals = useMemo(() => {
    const target = activeDreams.reduce((sum, item) => sum + item.pricePaise, 0);
    const saved = activeDreams.reduce((sum, item) => sum + item.savedPaise, 0);
    return {
      target,
      saved,
      remaining: Math.max(target - saved, 0),
      progress: target > 0 ? Math.min(saved / target, 1) : 0,
      ready: activeDreams.filter((item) => item.savedPaise >= item.pricePaise).length,
    };
  }, [activeDreams]);

  const openNewDream = () => {
    setEditingDream(null);
    setFormOpen(true);
  };

  const openEditDream = (dream: WishlistItem) => {
    setEditingDream(dream);
    setFormOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dream Board"
        description="A wishlist with a plan. Give each thing you want a price, watch your progress add up, and move money toward it whenever you can."
        meta={
          <>
            <Badge variant="orange">
              <FlaskConical className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              Demo wishlist · {formatDateLong(occurredAtFromDateInput(DEMO_TODAY, '09:00'))}
            </Badge>
            <Badge variant="outline">{activeDreams.length} dreams on the board</Badge>
          </>
        }
        actions={
          <Button onClick={openNewDream}>
            <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
            New dream
          </Button>
        }
      />

      {activeDreams.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="Your Dream Board is waiting"
          description="Add something you'd genuinely love to own — headphones, a trip, a new camera. Give it a fictional price and start saving toward it."
          action={
            <Button onClick={openNewDream}>
              <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              Create your first dream
            </Button>
          }
        />
      ) : (
        <>
          <section
            aria-label="Wishlist progress"
            className="rounded-[26px] border border-[#F0E3D6] bg-[linear-gradient(125deg,#FFF9F4_0%,#FFF1E6_100%)] p-5 sm:p-6"
          >
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3.5">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-white text-[#B54311] shadow-[0_8px_18px_-12px_rgba(180,83,28,0.5)]">
                  <Sparkles className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-[21px] leading-tight font-semibold tracking-[-0.03em] text-[#2B1A10]">
                    Wishlist progress
                  </h2>
                  <p className="mt-1 max-w-[56ch] text-[13px] leading-relaxed text-[#7A5E4D]">
                    You&apos;ve saved{' '}
                    <span className="font-numeric font-bold text-[#3A2317]">
                      {formatINR(totals.saved)}
                    </span>{' '}
                    of{' '}
                    <span className="font-numeric font-bold text-[#3A2317]">
                      {formatINR(totals.target)}
                    </span>{' '}
                    across {activeDreams.length} dream{activeDreams.length === 1 ? '' : 's'}.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <div className="rounded-[16px] border border-white/70 bg-white/65 px-3.5 py-2.5 backdrop-blur-sm">
                  <p className="text-[10.5px] font-semibold text-[#8A6A55]">Still needed</p>
                  <p className="font-numeric mt-0.5 text-[15px] font-bold text-[#3A2317]">
                    {formatINR(totals.remaining)}
                  </p>
                </div>
                <div className="rounded-[16px] border border-white/70 bg-white/65 px-3.5 py-2.5 backdrop-blur-sm">
                  <p className="text-[10.5px] font-semibold text-[#8A6A55]">Ready to buy</p>
                  <p className="font-numeric mt-0.5 text-[15px] font-bold text-[#3A2317]">
                    {totals.ready} of {activeDreams.length}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5">
              <Progress
                value={totals.progress}
                label={`Wishlist progress: ${formatPercent(totals.progress)} saved across all dreams`}
                color="#F47738"
                className="h-2.5 bg-white/70"
              />
              <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] font-medium text-[#7A5E4D]">
                <span>{formatPercent(totals.progress)} funded overall</span>
                <span>{formatINR(totals.remaining)} to go</span>
              </div>
            </div>
          </section>

          <section aria-label="Dream wishlist" className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
            {activeDreams.map((dream) => (
              <DreamCard
                key={dream.id}
                item={dream}
                onContribute={() => setContributionGoalId(dream.id)}
                onEdit={() => openEditDream(dream)}
                onDelete={() => setDeleteTarget(dream)}
              />
            ))}
          </section>
        </>
      )}

      <p className="px-1 text-[11.5px] leading-relaxed text-[#8A857E]">
        Product links are saved only as references (demo links use example.com). Financer does not
        sync with any store, scrape prices, or fetch external product images. Illustrations are
        built-in placeholders.
      </p>

      <DreamFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditingDream(null);
        }}
        dream={editingDream}
      />
      <DeleteDreamDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        dream={deleteTarget}
      />
      <AddContributionDialog
        open={contributionGoalId !== null}
        onOpenChange={(open) => {
          if (!open) setContributionGoalId(null);
        }}
        bucket="dream"
        goalId={contributionGoalId ?? undefined}
      />
    </div>
  );
}
