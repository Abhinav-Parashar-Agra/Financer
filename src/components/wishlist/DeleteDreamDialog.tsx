import { Info, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useFinance } from '@/context/finance-context';
import type { WishlistItem } from '@/types/finance';
import { formatINR } from '@/utils/format';

export function DeleteDreamDialog({
  open,
  onOpenChange,
  dream,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dream: WishlistItem | null;
}) {
  const { removeDream } = useFinance();
  if (!dream) return null;

  const handleRemove = () => {
    const result = removeDream(dream.id);
    if (result.ok) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[460px]">
        <DialogHeader>
          <DialogTitle>Remove this dream?</DialogTitle>
          <DialogDescription>
            <span className="font-semibold text-[#3C3935]">{dream.name}</span> will be taken off
            your Dream Board. This can&apos;t be undone in the demo.
          </DialogDescription>
        </DialogHeader>

        {dream.savedPaise > 0 ? (
          <div className="flex items-start gap-2.5 rounded-[16px] border border-[#F1E3D6] bg-[#FFF8F2] px-3.5 py-3 text-[12.5px] leading-relaxed text-[#6E4A34]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#B54311]" strokeWidth={1.9} aria-hidden="true" />
            <p>
              The{' '}
              <span className="font-numeric font-bold">{formatINR(dream.savedPaise)}</span> you
              saved for it will move back to your bank account as an internal transfer. It will
              not be counted as income or spending.
            </p>
          </div>
        ) : (
          <p className="text-[12.5px] leading-relaxed text-[#77736D]">
            Nothing has been saved toward this dream yet, so no money needs to move.
          </p>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Keep dream
          </Button>
          <Button type="button" variant="destructive" onClick={handleRemove}>
            <Trash2 className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            Remove dream
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
