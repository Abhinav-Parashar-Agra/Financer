import { CircleAlert, Info, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';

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
import { createIdempotencyKey } from '@/lib/api-client';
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
  const { removeDream, mode } = useFinance();
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  if (!dream) return null;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setError(null);
      setIsSubmitting(false);
      idempotencyKeyRef.current = null;
    }
    onOpenChange(nextOpen);
  };

  const handleRemove = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = createIdempotencyKey();
    }
    try {
      const result = await removeDream(dream.id, {
        idempotencyKey: idempotencyKeyRef.current,
      });
      if (!result.ok) {
        setError(result.error ?? 'That dream could not be removed.');
        return;
      }
      idempotencyKeyRef.current = null;
      handleOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-[460px]">
        <DialogHeader>
          <DialogTitle>Remove this dream?</DialogTitle>
          <DialogDescription>
            <span className="font-semibold text-[#3C3935]">{dream.name}</span> will be taken off
            your Dream Board. {mode === 'demo' ? 'This can’t be undone in the demo.' : 'The dream is archived in your local database.'}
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

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[16px] border border-[#F3CBC7] bg-[#FFF7F6] px-3.5 py-3 text-[12.5px] leading-relaxed font-medium text-[#9E2A21]"
          >
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            <p>{error}</p>
          </div>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
            Keep dream
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleRemove()}
            disabled={isSubmitting}
            aria-busy={isSubmitting}
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            {isSubmitting ? 'Removing…' : 'Remove dream'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
