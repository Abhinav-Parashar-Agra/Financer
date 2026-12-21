import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CircleAlert,
  Info,
  Plus,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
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
import {
  BUDGET_CATEGORIES,
  CATEGORY_META,
  INCOME_CATEGORIES,
} from '@/data/demo/categories';
import { createIdempotencyKey } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import type { TransactionCategory } from '@/types/finance';
import { formatINR, MAX_AMOUNT_PAISE, parseAmountToPaise } from '@/utils/format';

const transactionFormSchema = z
  .object({
    type: z.enum(['credit', 'debit', 'transfer']),
    amount: z.string().trim().min(1, 'Enter an amount.'),
    category: z.string().optional(),
    destination: z.string().optional(),
    goalId: z.string().optional(),
    description: z
      .string()
      .trim()
      .min(2, 'Add a short description (at least 2 characters).')
      .max(60, 'Keep the description under 60 characters.'),
    counterparty: z
      .string()
      .trim()
      .max(40, 'Keep this under 40 characters.')
      .optional(),
    date: z.string().min(1, 'Choose a date.'),
  })
  .superRefine((values, ctx) => {
    const amountPaise = parseAmountToPaise(values.amount);
    if (amountPaise === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Enter a valid amount with up to 2 decimal places.',
      });
    } else if (amountPaise <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Amount must be greater than zero.',
      });
    } else if (amountPaise > MAX_AMOUNT_PAISE) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'That amount is larger than this demo allows (₹1,00,00,000 max).',
      });
    }

    if (values.type === 'credit' || values.type === 'debit') {
      if (!values.category) {
        ctx.addIssue({
          code: 'custom',
          path: ['category'],
          message: 'Choose a category.',
        });
      }
      if (!values.counterparty || values.counterparty.trim().length < 2) {
        ctx.addIssue({
          code: 'custom',
          path: ['counterparty'],
          message:
            values.type === 'credit'
              ? 'Add who sent this money.'
              : 'Add who received this payment.',
        });
      }
    }

    if (values.type === 'transfer') {
      if (!values.destination) {
        ctx.addIssue({
          code: 'custom',
          path: ['destination'],
          message: 'Choose where the money should go.',
        });
      }
      if (values.destination === 'dream' && !values.goalId) {
        ctx.addIssue({
          code: 'custom',
          path: ['goalId'],
          message: 'Choose which dream this contribution is for.',
        });
      }
    }
  });

type TransactionFormValues = z.infer<typeof transactionFormSchema>;

type TypeOption = {
  value: TransactionFormValues['type'];
  label: string;
  icon: typeof ArrowDownLeft;
};

const TYPE_OPTIONS: TypeOption[] = [
  { value: 'debit', label: 'Debit', icon: ArrowUpRight },
  { value: 'credit', label: 'Credit', icon: ArrowDownLeft },
  { value: 'transfer', label: 'Transfer', icon: ArrowLeftRight },
];

export interface AddTransactionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AddTransactionDialog({ open, onOpenChange }: AddTransactionDialogProps) {
  const { state, selectedPeriod, currentPeriod, today, mode, addTransaction } = useFinance();
  const isCurrentPeriod = selectedPeriod.id === currentPeriod.id;
  const idempotencyKeyRef = useRef<string | null>(null);

  const activeDreams = state.wishlist.filter(
    (item) => item.purchaseStatus !== 'purchased' && item.savedPaise < item.pricePaise,
  );
  const defaultGoalId = activeDreams[0]?.id ?? '';
  const defaultDate = isCurrentPeriod ? today : selectedPeriod.startDate;

  const getDefaults = (): TransactionFormValues => ({
    type: 'debit',
    amount: '',
    category: '',
    destination: 'big',
    goalId: defaultGoalId,
    description: '',
    counterparty: '',
    date: defaultDate,
  });

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: getDefaults(),
    mode: 'onSubmit',
  });

  const type = watch('type');
  const destination = watch('destination');
  const category = watch('category');

  useEffect(() => {
    if (!open) {
      idempotencyKeyRef.current = null;
      return;
    }
    idempotencyKeyRef.current = null;
    reset({
      type: 'debit',
      amount: '',
      category: '',
      destination: 'big',
      goalId: defaultGoalId,
      description: '',
      counterparty: '',
      date: defaultDate,
    });
  }, [open, defaultDate, defaultGoalId, reset]);

  const maxDate = selectedPeriod.endDate < today ? selectedPeriod.endDate : today;

  const categoryOptions: TransactionCategory[] =
    type === 'credit' ? [...INCOME_CATEGORIES] : [...BUDGET_CATEGORIES];
  const selectedCategoryMeta =
    type !== 'transfer' && category && category in CATEGORY_META
      ? CATEGORY_META[category as TransactionCategory]
      : null;

  const handleTypeChange = (nextType: TransactionFormValues['type']) => {
    if (nextType === 'transfer' && !isCurrentPeriod) return;
    setValue('type', nextType, { shouldValidate: false });
    setValue('category', '');
    clearErrors();
    if (nextType === 'transfer') {
      setValue('destination', 'big');
      setValue('goalId', defaultGoalId);
    }
  };

  const onSubmit = async (values: TransactionFormValues) => {
    const amountPaise = parseAmountToPaise(values.amount);
    if (amountPaise === null) return;

    // One key per dialog submission session; retries reuse it so the backend
    // can safely replay instead of creating a duplicate entry.
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = createIdempotencyKey();
    }
    const options = { idempotencyKey: idempotencyKeyRef.current };

    let result;
    if (values.type === 'transfer') {
      result = await addTransaction(
        {
          type: 'transfer',
          amountPaise,
          destination: (values.destination ?? 'big') as 'dream' | 'big' | 'emergency',
          goalId: values.destination === 'dream' ? values.goalId : undefined,
          description: values.description,
          date: values.date,
          periodId: selectedPeriod.id,
        },
        options,
      );
    } else {
      result = await addTransaction(
        {
          type: values.type,
          amountPaise,
          category: values.category as TransactionCategory,
          description: values.description,
          counterparty: values.counterparty ?? '',
          date: values.date,
          periodId: selectedPeriod.id,
        },
        options,
      );
    }

    if (!result.ok) {
      const message = result.error ?? 'That transaction could not be added.';
      const fieldErrors = result.fieldErrors ?? {};
      let matchedField = false;
      for (const field of ['amount', 'category', 'description', 'counterparty', 'date', 'destination', 'goalId'] as const) {
        if (fieldErrors[field]) {
          setError(field, { type: 'server', message: fieldErrors[field] });
          matchedField = true;
        }
      }
      if (!matchedField) {
        const lower = message.toLowerCase();
        if (lower.includes('bank balance') || lower.includes('more than') || lower.includes('fully funded')) {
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

  const submitLabel =
    type === 'credit' ? 'Add credit' : type === 'debit' ? 'Add debit' : 'Move to savings';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Add a transaction</DialogTitle>
          <DialogDescription>
            Record a credit or debit for {selectedPeriod.label}, or move money into savings
            without counting it as spending.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          <div>
            <div
              role="group"
              aria-label="Transaction type"
              className="grid grid-cols-3 gap-2"
            >
              {TYPE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active = type === option.value;
                const disabled = option.value === 'transfer' && !isCurrentPeriod;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    disabled={disabled}
                    title={
                      disabled
                        ? 'Savings transfers can only be recorded in the current period'
                        : undefined
                    }
                    onClick={() => handleTypeChange(option.value)}
                    className={cn(
                      'inline-flex h-11 items-center justify-center gap-2 rounded-[14px] border text-[13px] font-semibold transition-[background-color,border-color,color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35 disabled:cursor-not-allowed disabled:opacity-40',
                      !active && 'border-[#E5DFD5] bg-white text-[#5C5954] hover:bg-[#FBF9F6]',
                      active &&
                        option.value === 'debit' &&
                        'border-[#E1A9A6] bg-[#FDECEA] text-[#A52A22] shadow-[inset_0_0_0_1px_rgba(196,60,60,0.08)]',
                      active &&
                        option.value === 'credit' &&
                        'border-[#A9D2BF] bg-[#E9F6EF] text-[#176A4B] shadow-[inset_0_0_0_1px_rgba(27,122,87,0.08)]',
                      active &&
                        option.value === 'transfer' &&
                        'border-[#EBC4A9] bg-[#FFF1E8] text-[#963B0F] shadow-[inset_0_0_0_1px_rgba(201,79,22,0.08)]',
                    )}
                  >
                    <Icon className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    {option.label}
                  </button>
                );
              })}
            </div>
            {!isCurrentPeriod ? (
              <p className="mt-2 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[#77736D]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B54311]" aria-hidden="true" />
                Transfers to savings can only be recorded in the current period so historical
                snapshots stay intact.
              </p>
            ) : null}
          </div>

          <div>
            <Label htmlFor="tx-amount">Amount</Label>
            <div className="relative mt-2">
              <span
                className="font-display pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[24px] font-semibold text-[#B54311]"
                aria-hidden="true"
              >
                ₹
              </span>
              <Input
                id="tx-amount"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={errors.amount ? 'tx-amount-error' : 'tx-amount-hint'}
                className="font-numeric h-16 rounded-[18px] border-[#E4DCD1] bg-[#FCFBF9] pr-4 pl-9 font-display text-[28px] font-bold tracking-[-0.03em] placeholder:text-[#B8B1A8] focus-visible:bg-white"
                {...register('amount')}
              />
            </div>
            {errors.amount ? (
              <div className="mt-2">
                <FieldError id="tx-amount-error" message={errors.amount.message} />
              </div>
            ) : (
              <div className="mt-2">
                <FieldHint id="tx-amount-hint">
                  Whole rupees or up to 2 decimal places. Stored as integer paise.
                </FieldHint>
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              {type === 'transfer' ? (
                <>
                  <Label htmlFor="tx-destination">Move to</Label>
                  <Controller
                    control={control}
                    name="destination"
                    render={({ field }) => (
                      <Select value={field.value ?? ''} onValueChange={field.onChange}>
                        <SelectTrigger
                          id="tx-destination"
                          className="mt-2"
                          aria-invalid={Boolean(errors.destination)}
                          aria-describedby={
                            errors.destination ? 'tx-destination-error' : undefined
                          }
                        >
                          <SelectValue placeholder="Choose a bucket" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="big">Big Savings</SelectItem>
                          <SelectItem value="dream">Dream Savings</SelectItem>
                          <SelectItem value="emergency">Emergency Fund</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  <div className="mt-2">
                    <FieldError id="tx-destination-error" message={errors.destination?.message} />
                  </div>
                </>
              ) : (
                <>
                  <Label htmlFor="tx-category">Category</Label>
                  <Controller
                    control={control}
                    name="category"
                    render={({ field }) => (
                      <Select value={field.value ?? ''} onValueChange={field.onChange}>
                        <SelectTrigger
                          id="tx-category"
                          className="mt-2"
                          aria-invalid={Boolean(errors.category)}
                          aria-describedby={errors.category ? 'tx-category-error' : undefined}
                        >
                          <SelectValue placeholder="Choose a category" />
                        </SelectTrigger>
                        <SelectContent>
                          {categoryOptions.map((option) => {
                            const meta = CATEGORY_META[option];
                            return (
                              <SelectItem key={option} value={option}>
                                <span className="flex items-center gap-2">
                                  <span
                                    className="h-2 w-2 shrink-0 rounded-full"
                                    style={{ backgroundColor: meta.color }}
                                    aria-hidden="true"
                                  />
                                  {meta.label}
                                </span>
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  <div className="mt-2">
                    {errors.category ? (
                      <FieldError id="tx-category-error" message={errors.category.message} />
                    ) : selectedCategoryMeta ? (
                      <FieldHint id="tx-category-hint">{selectedCategoryMeta.hint}</FieldHint>
                    ) : (
                      <FieldHint id="tx-category-hint">
                        {type === 'debit'
                          ? 'Debits count toward this category’s budget.'
                          : 'Credits never count as spending.'}
                      </FieldHint>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="min-w-0">
              <Label htmlFor="tx-date">Date</Label>
              <Input
                id="tx-date"
                type="date"
                min={selectedPeriod.startDate}
                max={maxDate}
                aria-invalid={Boolean(errors.date)}
                aria-describedby={errors.date ? 'tx-date-error' : 'tx-date-hint'}
                className="mt-2"
                {...register('date')}
              />
              <div className="mt-2">
                {errors.date ? (
                  <FieldError id="tx-date-error" message={errors.date.message} />
                ) : (
                  <FieldHint id="tx-date-hint">
                    Inside {selectedPeriod.label}: {selectedPeriod.rangeLabel}.
                  </FieldHint>
                )}
              </div>
            </div>
          </div>

          {type === 'transfer' && destination === 'dream' ? (
            <div>
              <Label htmlFor="tx-goal">Which dream?</Label>
              <Controller
                control={control}
                name="goalId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? ''}
                    onValueChange={field.onChange}
                    disabled={activeDreams.length === 0}
                  >
                    <SelectTrigger
                      id="tx-goal"
                      className="mt-2"
                      aria-invalid={Boolean(errors.goalId)}
                      aria-describedby={errors.goalId ? 'tx-goal-error' : undefined}
                    >
                      <SelectValue
                        placeholder={
                          activeDreams.length === 0
                            ? 'No dreams accepting contributions'
                            : 'Choose a dream'
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {activeDreams.map((dream) => (
                        <SelectItem key={dream.id} value={dream.id}>
                          {dream.name} · {formatINR(dream.pricePaise - dream.savedPaise)} left
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <div className="mt-2">
                <FieldError id="tx-goal-error" message={errors.goalId?.message} />
              </div>
            </div>
          ) : null}

          <div>
            <Label htmlFor="tx-description">
              {type === 'transfer' ? 'Note' : 'Description'}
            </Label>
            <Input
              id="tx-description"
              autoComplete="off"
              placeholder={
                type === 'transfer'
                  ? 'e.g. Start-of-cycle top-up'
                  : type === 'credit'
                    ? 'e.g. Monthly allowance'
                    : 'e.g. Dinner with hostel friends'
              }
              aria-invalid={Boolean(errors.description)}
              aria-describedby={errors.description ? 'tx-description-error' : undefined}
              className="mt-2"
              {...register('description')}
            />
            <div className="mt-2">
              <FieldError id="tx-description-error" message={errors.description?.message} />
            </div>
          </div>

          {type !== 'transfer' ? (
            <div>
              <Label htmlFor="tx-counterparty">
                {type === 'credit' ? 'Received from' : 'Paid to'}
              </Label>
              <Input
                id="tx-counterparty"
                autoComplete="off"
                placeholder={
                  type === 'credit' ? 'e.g. Papa, Studio Nine' : 'e.g. Zomato, Campus canteen'
                }
                aria-invalid={Boolean(errors.counterparty)}
                aria-describedby={errors.counterparty ? 'tx-counterparty-error' : undefined}
                className="mt-2"
                {...register('counterparty')}
              />
              <div className="mt-2">
                <FieldError id="tx-counterparty-error" message={errors.counterparty?.message} />
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-[16px] border border-[#F1E0D3] bg-[#FFF8F2] px-3.5 py-3 text-[12px] leading-relaxed text-[#6E4A34]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#B54311]" aria-hidden="true" />
              <p>
                This moves money from your bank balance into a savings bucket. It updates your
                savings balance, but it is <strong>never</strong> counted as a debit or expense.
              </p>
            </div>
          )}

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
                ? 'Changes stay in this tab and reset on refresh. Nothing is saved to a database yet — this is a frontend preview.'
                : 'Saved to your local Financer database through the backend. Retries reuse the same idempotency key so a slow response never creates a duplicate entry.'}
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
              <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              {isSubmitting ? 'Saving…' : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
