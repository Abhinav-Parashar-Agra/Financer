import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert, Save } from 'lucide-react';
import { useEffect } from 'react';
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
import { getBucketBalances, getBucketGoal } from '@/utils/finance';
import {
  formatEditableAmount,
  formatINR,
  MAX_AMOUNT_PAISE,
  parseAmountToPaise,
} from '@/utils/format';

const targetSchema = z.object({
  target: z
    .string()
    .trim()
    .min(1, 'Enter a target amount.')
    .superRefine((value, ctx) => {
      const paise = parseAmountToPaise(value);
      if (paise === null) {
        ctx.addIssue({
          code: 'custom',
          message: 'Enter a valid amount with up to 2 decimal places.',
        });
      } else if (paise <= 0) {
        ctx.addIssue({ code: 'custom', message: 'Target must be greater than zero.' });
      } else if (paise > MAX_AMOUNT_PAISE) {
        ctx.addIssue({
          code: 'custom',
          message: 'That target is larger than this demo allows (₹1,00,00,000 max).',
        });
      }
    }),
});

type TargetFormValues = z.infer<typeof targetSchema>;

export function EditBigTargetDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { state, updateBigTarget } = useFinance();
  const buckets = getBucketBalances(state);
  const currentTarget = getBucketGoal(state, 'big').targetPaise ?? 0;

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<TargetFormValues>({
    resolver: zodResolver(targetSchema),
    defaultValues: { target: formatEditableAmount(currentTarget) },
    mode: 'onSubmit',
  });

  useEffect(() => {
    if (open) reset({ target: formatEditableAmount(currentTarget) });
  }, [open, currentTarget, reset]);

  const entered = parseAmountToPaise(watch('target') ?? '');
  const presets = [50_000, 60_000, 75_000, 1_00_000].filter(
    (rupees) => rupees * 100 > buckets.big && rupees * 100 !== currentTarget,
  );

  const onSubmit = async (values: TargetFormValues) => {
    const targetPaise = parseAmountToPaise(values.target);
    if (targetPaise === null) return;
    const result = await updateBigTarget(targetPaise);
    if (!result.ok) {
      const message = result.error ?? 'That target could not be saved.';
      setError('target', { type: 'server', message: result.fieldErrors?.target ?? message });
      setError('root', { type: 'server', message });
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Set a new Big Savings target</DialogTitle>
          <DialogDescription>
            Choose what you&apos;re aiming for. The target must stay above the{' '}
            <span className="font-semibold text-[#3C3935]">{formatINR(buckets.big)}</span> you&apos;ve
            already saved.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          <div className="grid grid-cols-2 gap-3 rounded-[18px] border border-[#EEE8DF] bg-[#FCFBF9] p-4">
            <div>
              <p className="text-[11.5px] font-semibold text-[#77736D]">Saved so far</p>
              <p className="font-numeric mt-1 font-display text-[20px] font-bold tracking-[-0.03em] text-[#242424]">
                {formatINR(buckets.big)}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-semibold text-[#77736D]">Current target</p>
              <p className="font-numeric mt-1 font-display text-[20px] font-bold tracking-[-0.03em] text-[#242424]">
                {formatINR(currentTarget)}
              </p>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="big-target">New target amount</Label>
              {presets.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {presets.slice(0, 3).map((rupees) => (
                    <button
                      key={rupees}
                      type="button"
                      onClick={() =>
                        setValue('target', String(rupees), { shouldValidate: true })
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
                className="font-display pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[21px] font-semibold text-[#B54311]"
                aria-hidden="true"
              >
                ₹
              </span>
              <Input
                id="big-target"
                inputMode="decimal"
                autoComplete="off"
                aria-invalid={Boolean(errors.target)}
                aria-describedby={errors.target ? 'big-target-error' : 'big-target-hint'}
                className="font-numeric h-14 rounded-[16px] border-[#E4DCD1] bg-[#FCFBF9] pr-4 pl-9 font-display text-[24px] font-bold tracking-[-0.03em] focus-visible:bg-white"
                {...register('target')}
              />
            </div>
            <div className="mt-2">
              {errors.target ? (
                <FieldError id="big-target-error" message={errors.target.message} />
              ) : (
                <FieldHint id="big-target-hint">
                  {entered && entered > buckets.big
                    ? `That would leave ${formatINR(entered - buckets.big)} to save.`
                    : 'Try a modest stretch — you can change it whenever you like.'}
                </FieldHint>
              )}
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

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
              <Save className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              {isSubmitting ? 'Saving…' : 'Save target'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
