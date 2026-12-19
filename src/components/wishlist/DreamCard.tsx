import {
  CheckCircle2,
  ExternalLink,
  MoreHorizontal,
  PartyPopper,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ProductArt } from '@/components/wishlist/ProductArt';
import type { WishlistItem } from '@/types/finance';
import { getDreamDisplayStatus, getDreamProgress, type DreamDisplayStatus } from '@/utils/finance';
import { formatINR, formatPercent } from '@/utils/format';

const STATUS_META: Record<
  DreamDisplayStatus,
  { label: string; variant: BadgeProps['variant']; icon: typeof Sparkles }
> = {
  saving: { label: 'Saving up', variant: 'glass', icon: Sparkles },
  almost: { label: 'Almost there', variant: 'glass', icon: Sparkles },
  ready: { label: 'Ready to buy', variant: 'green', icon: CheckCircle2 },
  purchased: { label: 'Purchased', variant: 'dark', icon: CheckCircle2 },
};

export function DreamCard({
  item,
  onContribute,
  onEdit,
  onDelete,
}: {
  item: WishlistItem;
  onContribute: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const progress = getDreamProgress(item);
  const remaining = Math.max(item.pricePaise - item.savedPaise, 0);
  const displayStatus = getDreamDisplayStatus(item);
  const statusMeta = STATUS_META[displayStatus];
  const StatusIcon = statusMeta.icon;
  const isFunded = remaining <= 0;

  return (
    <article className="group flex flex-col overflow-hidden rounded-[26px] border border-[#ECE8E1] bg-white shadow-card transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-card-hover">
      <div className="relative aspect-[16/10] w-full overflow-hidden">
        <div className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.035]">
          <ProductArt artwork={item.artwork} label={item.name} />
        </div>
        <div className="absolute top-3 left-3">
          <Badge variant={statusMeta.variant} className="shadow-[0_4px_12px_rgba(60,30,10,0.08)]">
            <StatusIcon className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
            {statusMeta.label}
          </Badge>
        </div>
        <div className="absolute top-3 right-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`More actions for ${item.name}`}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/60 bg-white/85 text-[#3C3935] shadow-[0_4px_12px_rgba(60,30,10,0.1)] backdrop-blur-sm transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/40"
              >
                <MoreHorizontal className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil aria-hidden="true" />
                Edit dream
              </DropdownMenuItem>
              {item.productUrl ? (
                <DropdownMenuItem asChild>
                  <a href={item.productUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink aria-hidden="true" />
                    Open product link
                  </a>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="danger" onSelect={onDelete}>
                <Trash2 aria-hidden="true" />
                Remove dream
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {isFunded ? (
          <div className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-[#1B7A57] px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
            <PartyPopper className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            Fully funded
          </div>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-[18px] leading-snug font-semibold tracking-[-0.025em] text-[#242424]">
              {item.name}
            </h3>
            <p className="mt-1 text-xs text-[#77736D]">
              Price{' '}
              <span className="font-numeric font-semibold text-[#3C3935]">
                {formatINR(item.pricePaise)}
              </span>
            </p>
          </div>
          {item.productUrl ? (
            <a
              href={item.productUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open product reference for ${item.name} in a new tab`}
              title="Open product reference (demo link)"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#ECE6DD] bg-[#FBFAF7] text-[#77736D] transition-colors hover:border-[#E2D4C4] hover:text-[#B54311] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35"
            >
              <ExternalLink className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            </a>
          ) : (
            <span
              title="No product link added"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#F0EBE4] bg-[#FCFBF9] text-[#C2BCB4]"
            >
              <ExternalLink className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              <span className="sr-only">No product link added</span>
            </span>
          )}
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#5C5954]">
              <span className="font-numeric font-bold text-[#2B2926]">
                {formatINR(item.savedPaise)}
              </span>{' '}
              saved
            </span>
            <span className="font-numeric font-bold text-[#B54311]">
              {formatPercent(progress)}
            </span>
          </div>
          <Progress
            value={progress}
            label={`${item.name}: ${formatPercent(progress)} funded`}
            color={isFunded ? '#1B7A57' : '#F47738'}
            className="mt-2 h-2.5"
          />
          <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-[#77736D]">
            <span>Target {formatINR(item.pricePaise)}</span>
            <span>
              {isFunded ? (
                'Goal reached'
              ) : (
                <>
                  <span className="font-numeric font-semibold text-[#3C3935]">
                    {formatINR(remaining)}
                  </span>{' '}
                  to go
                </>
              )}
            </span>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2 border-t border-[#F3EFE9] pt-4">
          <Button className="flex-1" onClick={onContribute} disabled={isFunded}>
            <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
            {isFunded ? 'Fully funded' : 'Add money'}
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={onEdit}
            aria-label={`Edit ${item.name}`}
            title="Edit dream"
          >
            <Pencil className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </Button>
        </div>
      </div>
    </article>
  );
}
