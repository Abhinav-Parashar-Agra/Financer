import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert, Plus } from 'lucide-react';

import { useEffect, useState } from 'react';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useFinance } from '@/context/finance-context';
import { CATEGORY_META } from '@/data/demo/categories';
import type { BudgetCategory } from '@/types/finance';
import { MAX_AMOUNT_PAISE, parseAmountToPaise } from '@/utils/format';

const budgetSchema = z.object({
  category: z.string().min(1, 'Choose a category.'),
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
          message: 'That limit is larger than ₹1,00,00,000.',
        });
      }
    }),
});

type BudgetFormValues = z.infer<typeof budgetSchema>;

export function AddBudgetDialog({
  open,
  onOpenChange,
  availableCategories,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  availableCategories: BudgetCategory[];
}) {
  const { addBudget, selectedPeriod } = useFinance();
  const [rootError, setRootError] = useState<string | null>(null);
  const [serverFieldErrors, setServerFieldErrors] = useState<Record<string, string>>({});

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<BudgetFormValues>({
    resolver: zodResolver(budgetSchema),
    defaultValues: { category: '', limit: '' },
    mode: 'onSubmit',
  });

  useEffect(() => {
    if (open) {
      // Only reset when the dialog opens — never when a background refresh
      // re-creates the availableCategories array while the user is typing.
      reset({ category: availableCategories[0] ?? '', limit: '' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reset]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setRootError(null);
      setServerFieldErrors({});
    }
    onOpenChange(nextOpen);
  };

  const onSubmit = async (values: BudgetFormValues) => {
    const limitPaise = parseAmountToPaise(values.limit);
    if (limitPaise === null) return;
    setRootError(null);
    setServerFieldErrors({});
    const result = await addBudget(values.category as BudgetCategory, limitPaise);
    if (!result.ok) {
      const message = result.error ?? 'That budget could not be created.';
      const fieldErrors = result.fieldErrors ?? {};
      if (fieldErrors.limit) setError('limit', { type: 'server', message: fieldErrors.limit });
      if (fieldErrors.category) {
        setError('category', { type: 'server', message: fieldErrors.category });
      }
      setServerFieldErrors(fieldErrors);
      setRootError(message);
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Add a category budget</DialogTitle>
          <DialogDescription>
            Create a monthly limit for {selectedPeriod.label}. Spending past the limit is still
            recorded and flagged as an overspending warning — never blocked.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          <div>
            <Label htmlFor="budget-new-category">Category</Label>
            <Controller
              control={control}
              name="category"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id="budget-new-category"
                    className="mt-2"
                    aria-invalid={Boolean(errors.category)}
                  >
                    <SelectValue placeholder="Choose a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableCategories.map((category) => (
                      <SelectItem key={category} value={category}>
                        <span className="flex items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: CATEGORY_META[category].color }}
                            aria-hidden="true"
                          />
                          {CATEGORY_META[category].label}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <div className="mt-2">
              <FieldError
                id="budget-new-category-error"
                message={errors.category?.message ?? serverFieldErrors.category}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="budget-new-limit">Monthly limit</Label>
            <div className="relative mt-2">
              <span
                className="font-display pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[21px] font-semibold text-[#B54311]"
                aria-hidden="true"
              >
                ₹
              </span>
              <Input
                id="budget-new-limit"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                aria-invalid={Boolean(errors.limit)}
                aria-describedby={errors.limit ? 'budget-new-limit-error' : 'budget-new-limit-hint'}
                className="font-numeric h-14 rounded-[16px] border-[#E4DCD1] bg-[#FCFBF9] pr-4 pl-9 font-display text-[24px] font-bold tracking-[-0.03em] focus-visible:bg-white"
                {...register('limit')}
              />
            </div>
            <div className="mt-2">
              {errors.limit ? (
                <FieldError id="budget-new-limit-error" message={errors.limit.message} />
              ) : (
                <FieldHint id="budget-new-limit-hint">
                  Saved as a decimal rupee limit and validated by the backend.
                </FieldHint>
              )}
            </div>
          </div>

          {rootError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[16px] border border-[#F3CBC7] bg-[#FFF7F6] px-3.5 py-3 text-[12.5px] leading-relaxed font-medium text-[#9E2A21]"
            >
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
              <p>{rootError}</p>
            </div>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
              <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              {isSubmitting ? 'Creating…' : 'Create budget'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
