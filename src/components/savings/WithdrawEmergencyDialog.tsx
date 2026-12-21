import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert, Info, Minus } from 'lucide-react';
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
import {
  getBucketBalances,
  getCurrentBankBalance,
} from '@/utils/finance';
import { formatINR, MAX_AMOUNT_PAISE, parseAmountToPaise } from '@/utils/format';

const withdrawalSchema = z.object({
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
  note: z
    .string()
    .trim()
    .min(3, 'Add a short reason (at least 3 characters).')
    .max(80, 'Keep the reason under 80 characters.'),
});

type WithdrawalFormValues = z.infer<typeof withdrawalSchema>;

export function WithdrawEmergencyDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { state, currentPeriod, today, mode, withdrawEmergency } = useFinance();
  const idempotencyKeyRef = useRef<string | null>(null);

  const buckets = getBucketBalances(state);
  const bankBalance = getCurrentBankBalance(state);
  const canWithdraw = buckets.emergency > 0;

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<WithdrawalFormValues>({
    resolver: zodResolver(withdrawalSchema),
    defaultValues: { amount: '', date: today, note: '' },
    mode: 'onSubmit',
  });

  useEffect(() => {
    idempotencyKeyRef.current = null;
    if (open) {
      reset({ amount: '', date: today, note: '' });
    }
  }, [open, today, reset]);

  const enteredPaise = parseAmountToPaise(watch('amount') ?? '');
  const safeEntered = enteredPaise && enteredPaise > 0 ? enteredPaise : null;
  const presets = [500, 1000, 2000].filter((rupees) => rupees * 100 <= buckets.emergency);

  const onSubmit = async (values: WithdrawalFormValues) => {
    const amountPaise = parseAmountToPaise(values.amount);
    if (amountPaise === null) return;
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = createIdempotencyKey();
    }
    const result = await withdrawEmergency(
      {
        amountPaise,
        date: values.date,
        note: values.note,
      },
      { idempotencyKey: idempotencyKeyRef.current },
    );
    if (!result.ok) {
      const message = result.error ?? 'That withdrawal could not be recorded.';
      const fieldErrors = result.fieldErrors ?? {};
      if (fieldErrors.amount) setError('amount', { type: 'server', message: fieldErrors.amount });
      if (fieldErrors.date) setError('date', { type: 'server', message: fieldErrors.date });
      if (fieldErrors.note) setError('note', { type: 'server', message: fieldErrors.note });
      if (!fieldErrors.amount && !fieldErrors.date && !fieldErrors.note) {
        const lower = message.toLowerCase();
        if (lower.includes('withdraw up to') || lower.includes('greater than zero')) {
          setError('amount', { type: 'server', message });
        } else if (lower.includes('date') || lower.includes('period')) {
          setError('date', { type: 'server', message });
        } else if (lower.includes('reason')) {
          setError('note', { type: 'server', message });
        }
      }
      setError('root', { type: 'server', message });
      return;
    }
    idempotencyKeyRef.current = null;
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Record a withdrawal</DialogTitle>
          <DialogDescription>
            Move money from your Emergency Fund back to your bank account for an unexpected
            expense. It&apos;s an internal transfer — never counted as spending.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          <div className="grid grid-cols-2 gap-3 rounded-[18px] border border-[#EEE8DF] bg-[#FCFBF9] p-4">
            <div>
              <p className="text-[11.5px] font-semibold text-[#77736D]">Emergency balance</p>
              <p className="font-numeric mt-1 font-display text-[20px] leading-none font-bold tracking-[-0.03em] text-[#1B6B4C]">
                {formatINR(buckets.emergency)}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-semibold text-[#77736D]">Bank balance now</p>
              <p className="font-numeric mt-1 font-display text-[20px] leading-none font-bold tracking-[-0.03em] text-[#242424]">
                {formatINR(bankBalance)}
              </p>
            </div>
          </div>

          {!canWithdraw ? (
            <div className="flex items-start gap-2.5 rounded-[16px] border border-[#F2DFC0] bg-[#FFFBF2] px-3.5 py-3 text-[12.5px] leading-relaxed text-[#7C560F]">
              <Info className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
              <p>Your Emergency Fund is empty right now, so there is nothing to withdraw.</p>
            </div>
          ) : null}

          <div>
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="withdrawal-amount">Withdrawal amount</Label>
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
                      ₹{rupees.toLocaleString('en-IN')}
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
                id="withdrawal-amount"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={errors.amount ? 'withdrawal-amount-error' : 'withdrawal-amount-hint'}
                className="font-numeric h-16 rounded-[18px] border-[#E4DCD1] bg-[#FCFBF9] pr-4 pl-9 font-display text-[28px] font-bold tracking-[-0.03em] placeholder:text-[#B8B1A8] focus-visible:bg-white"
                {...register('amount')}
              />
            </div>
            <div className="mt-2">
              {errors.amount ? (
                <FieldError id="withdrawal-amount-error" message={errors.amount.message} />
              ) : (
                <FieldHint id="withdrawal-amount-hint">
                  {canWithdraw
                    ? `You can withdraw up to ${formatINR(buckets.emergency)}.`
                    : 'No funds are available to withdraw.'}
                </FieldHint>
              )}
            </div>
            {safeEntered && canWithdraw && safeEntered <= buckets.emergency ? (
              <p className="mt-2 text-[11.5px] leading-relaxed text-[#77736D]">
                Emergency Fund would fall to{' '}
                <span className="font-numeric font-semibold text-[#3C3935]">
                  {formatINR(buckets.emergency - safeEntered)}
                </span>
                , and your bank balance would rise to{' '}
                <span className="font-numeric font-semibold text-[#3C3935]">
                  {formatINR(bankBalance + safeEntered)}
                </span>
                .
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <Label htmlFor="withdrawal-date">Date</Label>
              <Input
                id="withdrawal-date"
                type="date"
                min={currentPeriod.startDate}
                max={today}
                aria-invalid={Boolean(errors.date)}
                aria-describedby={errors.date ? 'withdrawal-date-error' : 'withdrawal-date-hint'}
                className="mt-2"
                {...register('date')}
              />
              <div className="mt-2">
                {errors.date ? (
                  <FieldError id="withdrawal-date-error" message={errors.date.message} />
                ) : (
                  <FieldHint id="withdrawal-date-hint">
                    Inside the current period: {currentPeriod.rangeLabel}.
                  </FieldHint>
                )}
              </div>
            </div>
            <div className="min-w-0">
              <Label htmlFor="withdrawal-note">What was it for?</Label>
              <Input
                id="withdrawal-note"
                autoComplete="off"
                placeholder="e.g. Clinic visit & medicines"
                aria-invalid={Boolean(errors.note)}
                aria-describedby={errors.note ? 'withdrawal-note-error' : undefined}
                className="mt-2"
                {...register('note')}
              />
              <div className="mt-2">
                <FieldError id="withdrawal-note-error" message={errors.note?.message} />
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
                ? 'Withdrawals appear in Emergency Fund history and the ledger as transfers. They never increase your monthly spending total. Resets on refresh.'
                : 'Withdrawals are saved atomically in your local database, appear in Emergency Fund history and the ledger as transfers, and never increase your monthly spending total.'}
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canWithdraw || isSubmitting} aria-busy={isSubmitting}>
              <Minus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              {isSubmitting ? 'Recording…' : 'Record withdrawal'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
