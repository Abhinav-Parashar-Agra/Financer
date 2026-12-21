import { CircleAlert, Info, RotateCcw, Save, SlidersHorizontal } from 'lucide-react';
import { useRef, useState } from 'react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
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
import { BUDGET_CATEGORIES, CATEGORY_META, INCOME_CATEGORIES } from '@/data/demo/categories';
import { createIdempotencyKey } from '@/lib/api-client';
import type {
  Transaction,
  TransactionCategory,
  TransactionCorrectInput,
  TransactionMetadataInput,
} from '@/types/finance';
import {
  formatEditableAmount,
  formatINR,
  MAX_AMOUNT_PAISE,
  parseAmountToPaise,
} from '@/utils/format';

export type TransactionActionKind = 'edit' | 'reverse' | 'correct';

export interface TransactionActionTarget {
  transaction: Transaction;
  action: TransactionActionKind;
}

const COPY: Record<
  TransactionActionKind,
  { title: string; description: string; submit: string }
> = {
  edit: {
    title: 'Edit transaction details',
    description:
      'Update the description, recipient/sender or category. Amount, date and type are changed through Correction so history stays auditable.',
    submit: 'Save details',
  },
  reverse: {
    title: 'Reverse this transaction',
    description:
      'The backend records an opposite reversal entry and keeps the original in the audit trail. Account, budget and savings balances are recalculated atomically.',
    submit: 'Reverse transaction',
  },
  correct: {
    title: 'Correct this transaction',
    description:
      'The backend reverses the original entry and records a corrected replacement in one atomic transaction. Use this to change amount, date, category, description or counterparty.',
    submit: 'Save correction',
  },
};

export function TransactionActionDialog({
  target,
  onClose,
}: {
  target: TransactionActionTarget | null;
  onClose: () => void;
}) {
  const { updateTransaction, reverseTransaction, correctTransaction, today } = useFinance();
  const transaction = target?.transaction ?? null;
  const action = target?.action ?? 'edit';
  const copy = COPY[action];

  const originalDate = transaction ? transaction.occurredAt.slice(0, 10) : today;
  const initialCategory =
    transaction && transaction.type !== 'transfer' ? transaction.category : '';

  const [description, setDescription] = useState(transaction?.description ?? '');
  const [counterparty, setCounterparty] = useState(transaction?.counterparty ?? '');
  const [category, setCategory] = useState<string>(initialCategory);
  const [amount, setAmount] = useState(
    transaction ? formatEditableAmount(transaction.amountPaise) : '',
  );
  const [date, setDate] = useState(originalDate);
  const [reason, setReason] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [rootError, setRootError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  if (!transaction) return null;

  const isTransfer = transaction.type === 'transfer';
  const categoryOptions: TransactionCategory[] =
    transaction.type === 'credit' ? [...INCOME_CATEGORIES] : [...BUDGET_CATEGORIES];
  const maxDate = today;

  const applyResultError = (message: string, errors?: Record<string, string>) => {
    setFieldErrors(errors ?? {});
    setRootError(message);
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setRootError(null);
    setFieldErrors({});

    if (action === 'edit') {
      const nextDescription = description.trim();
      const nextCounterparty = counterparty.trim();
      const errors: Record<string, string> = {};
      if (nextDescription.length < 2) {
        errors.description = 'Add a short description (at least 2 characters).';
      } else if (nextDescription.length > 200) {
        errors.description = 'Keep the description under 200 characters.';
      }
      if (nextCounterparty.length < 2) {
        errors.counterparty = 'Add who sent or received this money (at least 2 characters).';
      } else if (nextCounterparty.length > 100) {
        errors.counterparty = 'Keep this under 100 characters.';
      }
      if (isTransfer) {
        errors.root = 'Transfers cannot be edited in place. Reverse and record a new transfer instead.';
      }
      if (!isTransfer && !category) {
        errors.category = 'Choose a category.';
      }
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        setRootError(errors.root ?? 'Check the highlighted fields.');
        return;
      }

      const patch: TransactionMetadataInput = {};
      if (nextDescription !== transaction.description) patch.description = nextDescription;
      if (nextCounterparty !== transaction.counterparty) patch.counterparty = nextCounterparty;
      if (category !== transaction.category) patch.category = category as TransactionCategory;
      if (Object.keys(patch).length === 0) {
        setRootError('Change at least one field before saving.');
        return;
      }

      setIsSubmitting(true);
      try {
        const result = await updateTransaction(transaction.id, patch);
        if (!result.ok) {
          applyResultError(result.error ?? 'That transaction could not be updated.', result.fieldErrors);
          return;
        }
        onClose();
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (action === 'reverse') {
      const nextReason = reason.trim();
      if (nextReason.length < 3 || nextReason.length > 300) {
        setFieldErrors({ reason: 'Add a short reason (3–300 characters).' });
        setRootError('Add a short reason for this reversal.');
        return;
      }
      if (!idempotencyKeyRef.current) idempotencyKeyRef.current = createIdempotencyKey();
      setIsSubmitting(true);
      try {
        const result = await reverseTransaction(transaction.id, nextReason, {
          idempotencyKey: idempotencyKeyRef.current,
        });
        if (!result.ok) {
          applyResultError(result.error ?? 'That transaction could not be reversed.', result.fieldErrors);
          return;
        }
        idempotencyKeyRef.current = null;
        onClose();
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Correction workflow (reverse + replacement)
    const nextReason = reason.trim();
    const errors: Record<string, string> = {};
    if (nextReason.length < 3 || nextReason.length > 300) {
      errors.reason = 'Add a short reason (3–300 characters).';
    }
    const parsedAmount = parseAmountToPaise(amount);
    if (parsedAmount === null || parsedAmount <= 0) {
      errors.amount = 'Enter a valid amount greater than zero with up to 2 decimal places.';
    } else if (parsedAmount > MAX_AMOUNT_PAISE) {
      errors.amount = 'That amount is larger than ₹1,00,00,000.';
    }
    const nextDescription = description.trim();
    if (nextDescription.length < 2) {
      errors.description = 'Add a short description (at least 2 characters).';
    } else if (nextDescription.length > 200) {
      errors.description = 'Keep the description under 200 characters.';
    }
    const nextCounterparty = counterparty.trim();
    if (nextCounterparty.length < 2) {
      errors.counterparty = 'Add who sent or received this money (at least 2 characters).';
    } else if (nextCounterparty.length > 100) {
      errors.counterparty = 'Keep this under 100 characters.';
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      errors.date = 'Choose a valid date.';
    }
    if (isTransfer) {
      errors.root = 'Transfers cannot be corrected in place. Reverse the transfer and record a new one.';
    }
    if (Object.keys(errors).length > 0 || parsedAmount === null) {
      setFieldErrors(errors);
      setRootError(errors.root ?? 'Check the highlighted fields.');
      return;
    }

    const input: TransactionCorrectInput = { reason: nextReason };
    let changed = false;
    if (parsedAmount !== transaction.amountPaise) {
      input.amountPaise = parsedAmount;
      changed = true;
    }
    if (nextDescription !== transaction.description) {
      input.description = nextDescription;
      changed = true;
    }
    if (nextCounterparty !== transaction.counterparty) {
      input.counterparty = nextCounterparty;
      changed = true;
    }
    if (category !== transaction.category) {
      input.category = category as TransactionCategory;
      changed = true;
    }
    if (date !== originalDate) {
      input.date = date;
      changed = true;
    }
    if (!changed) {
      setRootError('Change at least one amount, date, category, description or counterparty field.');
      return;
    }
    if (!idempotencyKeyRef.current) idempotencyKeyRef.current = createIdempotencyKey();
    setIsSubmitting(true);
    try {
      const result = await correctTransaction(transaction.id, input, {
        idempotencyKey: idempotencyKeyRef.current,
      });
      if (!result.ok) {
        applyResultError(result.error ?? 'That transaction could not be corrected.', result.fieldErrors);
        return;
      }
      idempotencyKeyRef.current = null;
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={true}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <DialogContent className="max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2 rounded-[16px] border border-[#EEE8DF] bg-[#FCFBF9] px-3.5 py-3 text-[12.5px]">
          <span className="font-semibold text-[#2B2926]">{transaction.description}</span>
          <span className="text-[#8A857E]">·</span>
          <span className="text-[#6B6B67]">{transaction.counterparty}</span>
          <span className="ml-auto font-numeric font-bold text-[#2B2926]">
            {transaction.type === 'credit' ? '+' : transaction.type === 'debit' ? '−' : ''}
            {formatINR(transaction.amountPaise)}
          </span>
        </div>

        <form
          noValidate
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSubmit();
          }}
        >
          {action !== 'reverse' ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <Label htmlFor="tx-action-description">Description</Label>
                  <Input
                    id="tx-action-description"
                    autoComplete="off"
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.description)}
                    aria-describedby={
                      fieldErrors.description ? 'tx-action-description-error' : undefined
                    }
                    className="mt-2"
                    maxLength={200}
                  />
                  <div className="mt-2">
                    <FieldError
                      id="tx-action-description-error"
                      message={fieldErrors.description}
                    />
                  </div>
                </div>
                <div className="min-w-0">
                  <Label htmlFor="tx-action-counterparty">
                    {transaction.type === 'credit' ? 'Received from' : 'Paid to'}
                  </Label>
                  <Input
                    id="tx-action-counterparty"
                    autoComplete="off"
                    value={counterparty}
                    onChange={(event) => setCounterparty(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.counterparty)}
                    aria-describedby={
                      fieldErrors.counterparty ? 'tx-action-counterparty-error' : undefined
                    }
                    className="mt-2"
                    maxLength={100}
                  />
                  <div className="mt-2">
                    <FieldError
                      id="tx-action-counterparty-error"
                      message={fieldErrors.counterparty}
                    />
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <Label htmlFor="tx-action-category">Category</Label>
                  <Select value={category} onValueChange={setCategory} disabled={isTransfer}>
                    <SelectTrigger
                      id="tx-action-category"
                      className="mt-2"
                      aria-invalid={Boolean(fieldErrors.category)}
                    >
                      <SelectValue placeholder="Choose a category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categoryOptions.map((option) => (
                        <SelectItem key={option} value={option}>
                          {CATEGORY_META[option].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="mt-2">
                    <FieldError id="tx-action-category-error" message={fieldErrors.category} />
                  </div>
                </div>
                {action === 'correct' ? (
                  <div className="min-w-0">
                    <Label htmlFor="tx-action-date">Date</Label>
                    <Input
                      id="tx-action-date"
                      type="date"
                      max={maxDate}
                      value={date}
                      onChange={(event) => setDate(event.target.value)}
                      aria-invalid={Boolean(fieldErrors.date)}
                      aria-describedby={fieldErrors.date ? 'tx-action-date-error' : undefined}
                      className="mt-2"
                    />
                    <div className="mt-2">
                      <FieldError id="tx-action-date-error" message={fieldErrors.date} />
                    </div>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <Label htmlFor="tx-action-date-readonly">Date</Label>
                    <Input
                      id="tx-action-date-readonly"
                      value={originalDate}
                      readOnly
                      disabled
                      className="mt-2"
                    />
                    <div className="mt-2">
                      <FieldHint id="tx-action-date-hint">
                        Use Correct transaction to change the date.
                      </FieldHint>
                    </div>
                  </div>
                )}
              </div>

              {action === 'correct' ? (
                <div>
                  <Label htmlFor="tx-action-amount">Amount</Label>
                  <div className="relative mt-2">
                    <span
                      className="font-display pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[20px] font-semibold text-[#B54311]"
                      aria-hidden="true"
                    >
                      ₹
                    </span>
                    <Input
                      id="tx-action-amount"
                      inputMode="decimal"
                      autoComplete="off"
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                      aria-invalid={Boolean(fieldErrors.amount)}
                      aria-describedby={fieldErrors.amount ? 'tx-action-amount-error' : undefined}
                      className="font-numeric pl-9 font-semibold"
                    />
                  </div>
                  <div className="mt-2">
                    <FieldError id="tx-action-amount-error" message={fieldErrors.amount} />
                  </div>
                </div>
              ) : null}
            </>
          ) : null}

          {action !== 'edit' ? (
            <div>
              <Label htmlFor="tx-action-reason">
                Reason <span className="font-medium text-[#8C8881]">(recorded in the audit log)</span>
              </Label>
              <Input
                id="tx-action-reason"
                autoComplete="off"
                placeholder={
                  action === 'reverse'
                    ? 'e.g. Duplicate entry'
                    : 'e.g. Wrong amount entered'
                }
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                aria-invalid={Boolean(fieldErrors.reason)}
                aria-describedby={fieldErrors.reason ? 'tx-action-reason-error' : undefined}
                className="mt-2"
                maxLength={300}
              />
              <div className="mt-2">
                <FieldError id="tx-action-reason-error" message={fieldErrors.reason} />
              </div>
            </div>
          ) : null}

          <div className="flex items-start gap-2.5 rounded-[16px] border border-[#F1E3D6] bg-[#FFF8F2] px-3.5 py-3 text-[12px] leading-relaxed text-[#6E4A34]">
            {action === 'edit' ? (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#B54311]" aria-hidden="true" />
            ) : action === 'reverse' ? (
              <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-[#B54311]" aria-hidden="true" />
            ) : (
              <SlidersHorizontal className="mt-0.5 h-4 w-4 shrink-0 text-[#B54311]" aria-hidden="true" />
            )}
            <p>
              {action === 'edit'
                ? 'Only posted credit and debit entries in an open period can have their details edited. The backend validates categories and recomputes affected budgets.'
                : action === 'reverse'
                  ? 'Reversal keeps history intact: the original is marked reversed and an opposite entry is posted. It works in closed periods too and is idempotent on retry.'
                  : 'Correction is one atomic backend operation: reverse + replacement. Moving a transaction into a closed period is rejected by the backend.'}
            </p>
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
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={action === 'reverse' ? 'destructive' : 'primary'}
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              {action === 'reverse' ? (
                <RotateCcw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              ) : action === 'correct' ? (
                <SlidersHorizontal className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              )}
              {isSubmitting ? 'Saving…' : copy.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
