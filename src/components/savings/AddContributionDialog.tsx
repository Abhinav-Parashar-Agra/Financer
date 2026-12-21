import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert, Info, PiggyBank } from 'lucide-react';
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
import { createIdempotencyKey } from '@/lib/api-client';
import type { SavingsBucketId } from '@/types/finance';
import {
  getBucketBalances,
  getBucketGoal,
  getCurrentBankBalance,
} from '@/utils/finance';
import {
  formatINR,
  MAX_AMOUNT_PAISE,
  parseAmountToPaise,
} from '@/utils/format';

const contributionSchema = z.object({
  amount: z
    .string()
    .trim()
    .min(1, 'Enter an amount.')
    .superRefine((value, ctx) => {
      const paise = parseAmountToPaise(value);
      if (paise === null) {
        ctx.addIssue({
          code: 'custom',
          message: 'Enter a valid amount with up to 2 decimal places.',
        });
      } else if (paise <= 0) {
        ctx.addIssue({ code: 'custom', message: 'Amount must be greater than zero.' });
      } else if (paise > MAX_AMOUNT_PAISE) {
        ctx.addIssue({
          code: 'custom',
          message: 'That amount is larger than this demo allows (₹1,00,00,000 max).',
        });
      }
    }),
  date: z.string().min(1, 'Choose a date.'),
  note: z.string().trim().max(70, 'Keep the note under 70 characters.'),
});

type ContributionFormValues = z.infer<typeof contributionSchema>;

export interface AddContributionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bucket: SavingsBucketId;
  goalId?: string;
}

const BUCKET_COPY: Record<
  SavingsBucketId,
  { title: string; description: string }
> = {
  dream: {
    title: 'Add to your dream',
    description:
      "Move money from your bank balance into Dream Savings for this wishlist goal. It isn't counted as spending.",
  },
  big: {
    title: 'Add to Big Savings',
    description:
      "Top up your long-term target. Moving money into savings is an internal transfer, never an expense.",
  },
  emergency: {
    title: 'Add to Emergency Fund',
    description:
      "Strengthen your safety net. There's no target and no deadline — add whatever you can spare.",
  },
};

export function AddContributionDialog({
  open,
  onOpenChange,
  bucket,
  goalId,
}: AddContributionDialogProps) {
  const { state, currentPeriod, today, mode, addContribution } = useFinance();
  const idempotencyKeyRef = useRef<string | null>(null);

  const bankBalance = getCurrentBankBalance(state);
  const buckets = getBucketBalances(state);
  const dream = bucket === 'dream' ? state.wishlist.find((item) => item.id === goalId) : undefined;
  const bigTarget = getBucketGoal(state, 'big').targetPaise ?? 0;

  let maxAllowed = bankBalance;
  let label = bucket === 'dream' ? 'Dream Savings' : 'Emergency Fund';
  let remainingToGoal: number | null = null;

  if (bucket === 'dream' && dream) {
    label = dream.name;
    remainingToGoal = Math.max(dream.pricePaise - dream.savedPaise, 0);
    maxAllowed = Math.min(bankBalance, remainingToGoal);
  } else if (bucket === 'big') {
    label = 'Big Savings';
    remainingToGoal = Math.max(bigTarget - buckets.big, 0);
    maxAllowed = Math.min(bankBalance, remainingToGoal);
  }

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ContributionFormValues>({
    resolver: zodResolver(contributionSchema),
    defaultValues: { amount: '', date: today, note: '' },
    mode: 'onSubmit',
  });

  useEffect(() => {
    idempotencyKeyRef.current = null;
    if (open) {
      reset({ amount: '', date: today, note: '' });
    }
  }, [open, bucket, goalId, today, reset]);

  const enteredPaise = parseAmountToPaise(watch('amount') ?? '');
  const safeEntered = enteredPaise && enteredPaise > 0 ? enteredPaise : null;
  const bankAfter = safeEntered ? bankBalance - safeEntered : null;
  const presets = [500, 1000, 2000].filter((rupees) => rupees * 100 <= maxAllowed);
  const canContribute = maxAllowed > 0;

  const onSubmit = async (values: ContributionFormValues) => {
    const amountPaise = parseAmountToPaise(values.amount);
    if (amountPaise === null) return;
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = createIdempotencyKey();
    }
    const result = await addContribution(
      {
        bucket,
        goalId: bucket === 'dream' ? goalId : undefined,
        amountPaise,
        date: values.date,
        note: values.note,
      },
      { idempotencyKey: idempotencyKeyRef.current },
    );
    if (!result.ok) {
      const message = result.error ?? 'That contribution could not be added.';
      const fieldErrors = result.fieldErrors ?? {};
      if (fieldErrors.amount) setError('amount', { type: 'server', message: fieldErrors.amount });
      if (fieldErrors.date) setError('date', { type: 'server', message: fieldErrors.date });
      if (fieldErrors.note) setError('note', { type: 'server', message: fieldErrors.note });
      if (fieldErrors.goalId) setError('root', { type: 'server', message: fieldErrors.goalId });
      if (!fieldErrors.amount && !fieldErrors.date && !fieldErrors.note) {
        const lower = message.toLowerCase();
        if (
          lower.includes('bank balance') ||
          lower.includes('more than') ||
          lower.includes('fully funded') ||
          lower.includes('up to')
        ) {
          setError('amount', { type: 'server', message });
        } else if (lower.includes('date') || lower.includes('period')) {
          setError('date', { type: 'server', message });
        }
      }
      setError('root', { type: 'server', message });
      return;
    }
    idempotencyKeyRef.current = null;
    onOpenChange(false);
  };

  const title = bucket === 'dream' && dream ? `Add to ${dream.name}` : BUCKET_COPY[bucket].title;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{BUCKET_COPY[bucket].description}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          <div className="grid grid-cols-2 gap-3 rounded-[18px] border border-[#EEE8DF] bg-[#FCFBF9] p-4">
            <div>
              <p className="text-[11.5px] font-semibold text-[#77736D]">Available in bank</p>
              <p className="font-numeric mt-1 font-display text-[20px] leading-none font-bold tracking-[-0.03em] text-[#242424]">
                {formatINR(bankBalance)}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-semibold text-[#77736D]">
                {remainingToGoal !== null ? 'Still needed' : 'Emergency balance'}
              </p>
              <p className="font-numeric mt-1 font-display text-[20px] leading-none font-bold tracking-[-0.03em] text-[#242424]">
                {remainingToGoal !== null ? formatINR(remainingToGoal) : formatINR(buckets.emergency)}
              </p>
            </div>
          </div>

          {!canContribute ? (
            <div className="flex items-start gap-2.5 rounded-[16px] border border-[#F2DFC0] bg-[#FFFBF2] px-3.5 py-3 text-[12.5px] leading-relaxed text-[#7C560F]">
              <Info className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
              <p>
                {bankBalance <= 0
                  ? "There's no bank balance available to move right now. Add a credit in Transactions first."
                  : 'This goal is already fully funded. Nothing more is needed.'}
              </p>
            </div>
          ) : null}

          <div>
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="contribution-amount">Amount</Label>
              {presets.length > 0 ? (
                <div className="flex items-center gap-1.5">
                  {presets.map((rupees) => (
                    <button
                      key={rupees}
                      type="button"
                      onClick={() =>
                        setValue('amount', String(rupees), { shouldValidate: true })
                      }
                      className="font-numeric rounded-full border border-[#E9E2D8] bg-[#FCFBF9] px-2.5 py-1 text-[11px] font-semibold text-[#5C5954] transition-colors hover:border-[#D9C9B7] hover:bg-[#FFF5EE] hover:text-[#963B0F]"
                    >
                      +₹{rupees.toLocaleString('en-IN')}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="relative mt-2">
              <span
                className="font-display pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[24px] font-semibold text-[#B54311]"
                aria-hidden="true"
              >
                ₹
              </span>
              <Input
                id="contribution-amount"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={errors.amount ? 'contribution-amount-error' : 'contribution-amount-hint'}
                className="font-numeric h-16 rounded-[18px] border-[#E4DCD1] bg-[#FCFBF9] pr-4 pl-9 font-display text-[28px] font-bold tracking-[-0.03em] placeholder:text-[#B8B1A8] focus-visible:bg-white"
                {...register('amount')}
              />
            </div>
            <div className="mt-2">
              {errors.amount ? (
                <FieldError id="contribution-amount-error" message={errors.amount.message} />
              ) : (
                <FieldHint id="contribution-amount-hint">
                  {canContribute
                    ? `You can move up to ${formatINR(maxAllowed)} right now.`
                    : 'No amount can be moved for this goal at the moment.'}
                </FieldHint>
              )}
            </div>
            {safeEntered && canContribute && safeEntered <= maxAllowed ? (
              <p className="mt-2 text-[11.5px] leading-relaxed text-[#77736D]">
                After this transfer, your bank balance would be{' '}
                <span className="font-numeric font-semibold text-[#3C3935]">
                  {formatINR(bankAfter ?? bankBalance)}
                </span>
                . {label} would grow by {formatINR(safeEntered)}.
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <Label htmlFor="contribution-date">Date</Label>
              <Input
                id="contribution-date"
                type="date"
                min={currentPeriod.startDate}
                max={today}
                aria-invalid={Boolean(errors.date)}
                aria-describedby={errors.date ? 'contribution-date-error' : 'contribution-date-hint'}
                className="mt-2"
                {...register('date')}
              />
              <div className="mt-2">
                {errors.date ? (
                  <FieldError id="contribution-date-error" message={errors.date.message} />
                ) : (
                  <FieldHint id="contribution-date-hint">
                    Inside the current period: {currentPeriod.rangeLabel}.
                  </FieldHint>
                )}
              </div>
            </div>
            <div className="min-w-0">
              <Label htmlFor="contribution-note">
                Note <span className="font-medium text-[#8C8881]">(optional)</span>
              </Label>
              <Input
                id="contribution-note"
                autoComplete="off"
                placeholder="e.g. Freelance payout share"
                aria-invalid={Boolean(errors.note)}
                aria-describedby={errors.note ? 'contribution-note-error' : undefined}
                className="mt-2"
                {...register('note')}
              />
              <div className="mt-2">
                <FieldError id="contribution-note-error" message={errors.note?.message} />
              </div>
            </div>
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

          <div className="flex items-start gap-2 rounded-[14px] bg-[#FAF8F4] px-3 py-2.5 text-[11.5px] leading-relaxed text-[#77736D]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C8881]" aria-hidden="true" />
            <p>
              {mode === 'demo'
                ? 'Recorded as an internal transfer. It changes your bank and savings balances but is never counted as income or spending. Resets on refresh.'
                : 'Recorded as an atomic internal transfer in your local database. It changes your bank and savings balances but is never counted as income or spending.'}
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canContribute || isSubmitting} aria-busy={isSubmitting}>
              <PiggyBank className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              {isSubmitting ? 'Saving…' : 'Add to savings'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
