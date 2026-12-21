import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert, Save } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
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
import { useFinance } from '@/context/finance-context';
import { BUDGET_STATUS_META, CATEGORY_META } from '@/data/demo/categories';
import type { BudgetProgress } from '@/types/finance';
import { getBudgetStatus } from '@/utils/finance';
import {
  formatEditableAmount,
  formatINR,
  formatPercent,
  MAX_AMOUNT_PAISE,
  parseAmountToPaise,
} from '@/utils/format';

const adjustSchema = z.object({
  limit: z
    .string()
    .trim()
    .min(1, 'Enter a budget limit.')
    .superRefine((value, ctx) => {
      const paise = parseAmountToPaise(value);
      if (paise === null) {
        ctx.addIssue({
          code: 'custom',
          message: 'Enter a valid amount with up to 2 decimal places.',
        });
      } else if (paise <= 0) {
        ctx.addIssue({ code: 'custom', message: 'Budget limit must be greater than zero.' });
      } else if (paise > MAX_AMOUNT_PAISE) {
        ctx.addIssue({
          code: 'custom',
          message: 'That limit is larger than this demo allows (₹1,00,00,000 max).',
        });
      }
    }),
});

type AdjustFormValues = z.infer<typeof adjustSchema>;

export interface AdjustBudgetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  progress: BudgetProgress | null;
}

export function AdjustBudgetDialog({ open, onOpenChange, progress }: AdjustBudgetDialogProps) {
  const { updateBudgetLimit, selectedPeriod } = useFinance();
  const inFlightRef = useRef(false);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AdjustFormValues>({
    resolver: zodResolver(adjustSchema),
    defaultValues: { limit: '' },
    mode: 'onSubmit',
  });

  useEffect(() => {
    if (open && progress) {
      reset({ limit: formatEditableAmount(progress.budget.limitPaise) });
    }
  }, [open, progress, reset]);

  if (!progress) return null;

  const meta = CATEGORY_META[progress.budget.category];
  const enteredPaise = parseAmountToPaise(watch('limit') ?? '');
  const previewLimit = enteredPaise && enteredPaise > 0 ? enteredPaise : null;
  const previewRatio = previewLimit ? progress.spentPaise / previewLimit : null;
  const previewStatus = previewLimit ? getBudgetStatus(progress.spentPaise, previewLimit) : null;

  const onSubmit = async (values: AdjustFormValues) => {
    const limitPaise = parseAmountToPaise(values.limit);
    if (limitPaise === null || inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const result = await updateBudgetLimit(progress.budget.id, limitPaise);
      if (!result.ok) {
        const message = result.error ?? 'That budget could not be updated.';
        setError('limit', { type: 'server', message: result.fieldErrors?.limit ?? message });
        setError('root', { type: 'server', message });
        return;
      }
      onOpenChange(false);
    } finally {
      inFlightRef.current = false;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Adjust {meta.label} budget</DialogTitle>
          <DialogDescription>
            Set the limit for {selectedPeriod.label}. Lowering a limit can put a category over
            budget, but it never blocks spending.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          <div className="grid grid-cols-2 gap-3 rounded-[18px] border border-[#EEE8DF] bg-[#FCFBF9] p-4">
            <div>
              <p className="text-[11.5px] font-semibold text-[#77736D]">Spent so far</p>
              <p className="font-numeric mt-1 font-display text-[20px] font-bold tracking-[-0.03em] text-[#242424]">
                {formatINR(progress.spentPaise)}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-semibold text-[#77736D]">Current limit</p>
              <p className="font-numeric mt-1 font-display text-[20px] font-bold tracking-[-0.03em] text-[#242424]">
                {formatINR(progress.budget.limitPaise)}
              </p>
            </div>
          </div>

          <div>
            <Label htmlFor="budget-limit">New monthly limit</Label>
            <div className="relative mt-2">
              <span
                className="font-display pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[21px] font-semibold text-[#B54311]"
                aria-hidden="true"
              >
                ₹
              </span>
              <Input
                id="budget-limit"
                inputMode="decimal"
                autoComplete="off"
                aria-invalid={Boolean(errors.limit)}
                aria-describedby={errors.limit ? 'budget-limit-error' : 'budget-limit-hint'}
                className="font-numeric h-14 rounded-[16px] border-[#E4DCD1] bg-[#FCFBF9] pr-4 pl-9 font-display text-[24px] font-bold tracking-[-0.03em] focus-visible:bg-white"
                {...register('limit')}
              />
            </div>
            <div className="mt-2">
              {errors.limit ? (
                <FieldError id="budget-limit-error" message={errors.limit.message} />
              ) : (
                <FieldHint id="budget-limit-hint">
                  Leave it above ₹0. You can adjust it as often as you like in this demo.
                </FieldHint>
              )}
            </div>
          </div>

          {previewLimit !== null && previewRatio !== null && previewStatus ? (
            <div
              className={`flex items-start gap-2.5 rounded-[16px] border border-[#F0E8DE] px-3.5 py-3 text-[12.5px] leading-relaxed ${BUDGET_STATUS_META[previewStatus].badgeClass}`}
            >
              <span className="font-semibold">
                At {formatINR(previewLimit)}, you&apos;d have used {formatPercent(previewRatio)} of
                this budget — {BUDGET_STATUS_META[previewStatus].label.toLowerCase()}.
              </span>
            </div>
          ) : null}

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
              <Save className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              {isSubmitting ? 'Saving…' : 'Save budget'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
