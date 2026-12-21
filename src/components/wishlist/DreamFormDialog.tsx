import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert, Info, Plus, Save } from 'lucide-react';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FieldError, FieldHint, Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  DREAM_ARTWORKS,
  DREAM_ARTWORK_LABELS,
} from '@/components/wishlist/artwork';
import { ProductArt } from '@/components/wishlist/ProductArt';
import { useFinance } from '@/context/finance-context';
import { cn } from '@/lib/utils';
import type { DreamArtwork, WishlistItem } from '@/types/finance';
import {
  formatEditableAmount,
  MAX_AMOUNT_PAISE,
  parseAmountToPaise,
} from '@/utils/format';

const ARTWORK_VALUES = [
  'headphones',
  'keyboard',
  'camera',
  'earbuds',
  'lamp',
  'sneakers',
  'generic',
] as const;

const dreamFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Give your dream a name (at least 2 characters).')
    .max(52, 'Keep the name under 52 characters.'),
  price: z
    .string()
    .trim()
    .min(1, 'Enter a target price.')
    .superRefine((value, ctx) => {
      const paise = parseAmountToPaise(value);
      if (paise === null) {
        ctx.addIssue({
          code: 'custom',
          message: 'Enter a valid amount with up to 2 decimal places.',
        });
      } else if (paise <= 0) {
        ctx.addIssue({ code: 'custom', message: 'Target price must be greater than zero.' });
      } else if (paise > MAX_AMOUNT_PAISE) {
        ctx.addIssue({
          code: 'custom',
          message: 'That price is larger than this demo allows (₹1,00,00,000 max).',
        });
      }
    }),
  productUrl: z
    .string()
    .trim()
    .max(2048, 'Keep the link under 2048 characters.')
    .refine((value) => {
      if (!value) return true;
      try {
        const url = new URL(value);
        return (
          (url.protocol === 'http:' || url.protocol === 'https:') &&
          url.hostname.length > 0 &&
          !url.username &&
          !url.password
        );
      } catch {
        return false;
      }
    }, 'Enter a full http:// or https:// link without embedded credentials.'),
  artwork: z.enum(ARTWORK_VALUES),
});

type DreamFormValues = z.infer<typeof dreamFormSchema>;

export interface DreamFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dream?: WishlistItem | null;
}

export function DreamFormDialog({ open, onOpenChange, dream }: DreamFormDialogProps) {
  const { addDream, updateDream, mode } = useFinance();
  const isEditing = Boolean(dream);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<DreamFormValues>({
    resolver: zodResolver(dreamFormSchema),
    defaultValues: {
      name: '',
      price: '',
      productUrl: '',
      artwork: 'generic',
    },
    mode: 'onSubmit',
  });

  useEffect(() => {
    if (!open) return;
    if (dream) {
      reset({
        name: dream.name,
        price: formatEditableAmount(dream.pricePaise),
        productUrl: dream.productUrl ?? '',
        artwork: dream.artwork as (typeof ARTWORK_VALUES)[number],
      });
    } else {
      reset({ name: '', price: '', productUrl: '', artwork: 'generic' });
    }
  }, [open, dream, reset]);

  const onSubmit = async (values: DreamFormValues) => {
    const pricePaise = parseAmountToPaise(values.price);
    if (pricePaise === null) return;
    const draft = {
      name: values.name,
      pricePaise,
      productUrl: values.productUrl.trim() || undefined,
      artwork: values.artwork as DreamArtwork,
    };
    const result = await (dream ? updateDream(dream.id, draft) : addDream(draft));
    if (!result.ok) {
      const message = result.error ?? 'That dream could not be saved.';
      const fieldErrors = result.fieldErrors ?? {};
      let matched = false;
      for (const field of ['name', 'price', 'productUrl', 'artwork'] as const) {
        if (fieldErrors[field]) {
          setError(field, { type: 'server', message: fieldErrors[field] });
          matched = true;
        }
      }
      if (!matched) {
        const lower = message.toLowerCase();
        if (lower.includes('already') || lower.includes('name'))
          setError('name', { type: 'server', message });
        else if (lower.includes('link') || lower.includes('url'))
          setError('productUrl', { type: 'server', message });
        else if (lower.includes('price') || lower.includes('amount'))
          setError('price', { type: 'server', message });
      }
      setError('root', { type: 'server', message });
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit dream' : 'New dream'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update this wishlist goal. If you set the price at or below what you have already saved, it moves to “Ready to buy”.'
              : 'Add something worth saving for. You can start contributing right after it lands on your board.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          <div>
            <Label htmlFor="dream-name">Dream name</Label>
            <Input
              id="dream-name"
              autoComplete="off"
              placeholder="e.g. Noise-cancelling headphones"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'dream-name-error' : undefined}
              className="mt-2"
              {...register('name')}
            />
            <div className="mt-2">
              <FieldError id="dream-name-error" message={errors.name?.message} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <Label htmlFor="dream-price">Target price</Label>
              <div className="relative mt-2">
                <span
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-semibold text-[#B54311]"
                  aria-hidden="true"
                >
                  ₹
                </span>
                <Input
                  id="dream-price"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  aria-invalid={Boolean(errors.price)}
                  aria-describedby={errors.price ? 'dream-price-error' : 'dream-price-hint'}
                  className="font-numeric pl-8 font-semibold"
                  {...register('price')}
                />
              </div>
              <div className="mt-2">
                {errors.price ? (
                  <FieldError id="dream-price-error" message={errors.price.message} />
                ) : (
                  <FieldHint id="dream-price-hint">
                    {mode === 'demo' ? 'A fictional demo price is fine.' : 'Saved as a decimal rupee amount.'}
                  </FieldHint>
                )}
              </div>
            </div>

            <div className="min-w-0">
              <Label htmlFor="dream-url">
                Product link <span className="font-medium text-[#8C8881]">(optional)</span>
              </Label>
              <Input
                id="dream-url"
                type="url"
                inputMode="url"
                autoComplete="off"
                placeholder="https://…"
                aria-invalid={Boolean(errors.productUrl)}
                aria-describedby={errors.productUrl ? 'dream-url-error' : 'dream-url-hint'}
                className="mt-2"
                {...register('productUrl')}
              />
              <div className="mt-2">
                {errors.productUrl ? (
                  <FieldError id="dream-url-error" message={errors.productUrl.message} />
                ) : (
                  <FieldHint id="dream-url-hint">Stored as a reference you can open later.</FieldHint>
                )}
              </div>
            </div>
          </div>

          <div>
            <Label>Placeholder artwork</Label>
            <Controller
              control={control}
              name="artwork"
              render={({ field }) => (
                <div
                  role="radiogroup"
                  aria-label="Choose placeholder artwork"
                  className="mt-2 grid grid-cols-3 gap-2.5 sm:grid-cols-4"
                >
                  {DREAM_ARTWORKS.map((artwork) => {
                    const selected = field.value === artwork;
                    return (
                      <button
                        key={artwork}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => field.onChange(artwork)}
                        className={cn(
                          'group overflow-hidden rounded-[16px] border bg-white p-1.5 text-left transition-[border-color,box-shadow,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35',
                          selected
                            ? 'border-[#C94F16] shadow-[0_0_0_3px_rgba(201,79,22,0.12)]'
                            : 'border-[#EAE3D9] hover:border-[#D6C9BA]',
                        )}
                      >
                        <span className="block h-[62px] w-full overflow-hidden rounded-[11px]">
                          <ProductArt artwork={artwork} label={DREAM_ARTWORK_LABELS[artwork]} decorative />
                        </span>
                        <span
                          className={cn(
                            'mt-1.5 block truncate px-1 pb-0.5 text-[11px] font-semibold',
                            selected ? 'text-[#963B0F]' : 'text-[#6B6B67]',
                          )}
                        >
                          {DREAM_ARTWORK_LABELS[artwork]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            />
            <p className="mt-2 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[#77736D]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C8881]" aria-hidden="true" />
              Built-in local illustrations are used as placeholder product images — no external
              image is fetched.
            </p>
          </div>

          {errors.root?.message ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[16px] border border-[#F3CBC7] bg-[#FFF7F6] px-3.5 py-3 text-[12.5px] leading-relaxed font-medium text-[#9E2A21]"
            >
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
              <p>{errors.root.message}</p>
            </div>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
              {isEditing ? (
                <Save className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              )}
              {isSubmitting ? 'Saving…' : isEditing ? 'Save dream' : 'Add dream'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
