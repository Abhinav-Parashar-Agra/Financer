import {
  CalendarRange,
  Check,
  CircleAlert,
  PiggyBank,
  Plus,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import { BrandMark, BrandWordmark } from '@/components/layout/BrandMark';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FieldError, FieldHint, Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useFinance } from '@/context/finance-context';
import { BUDGET_CATEGORIES, CATEGORY_META } from '@/data/demo/categories';
import { createIdempotencyKey } from '@/lib/api-client';
import type { BudgetCategory, SetupInitializeInput } from '@/types/finance';
import { buildFinancialPeriod, periodIdForDateString } from '@/utils/financialPeriods';
import {
  formatINR,
  MAX_AMOUNT_PAISE,
  parseAmountToPaise,
} from '@/utils/format';

function localTodayString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const EMPTY_BUDGETS: Record<BudgetCategory, string> = {
  zomato: '',
  canteen: '',
  shopping: '',
  travel: '',
  entertainment: '',
  miscellaneous: '',
};

export function FirstRunSetup() {
  const { setupOwner, completeSetup } = useFinance();
  const todayLocal = localTodayString();
  const defaultPeriodKey = useMemo(() => periodIdForDateString(todayLocal), [todayLocal]);

  const [periodKey, setPeriodKey] = useState(defaultPeriodKey);
  const [openingBalance, setOpeningBalance] = useState('0');
  const [budgetInputs, setBudgetInputs] = useState<Record<BudgetCategory, string>>({
    ...EMPTY_BUDGETS,
  });
  const [bigEnabled, setBigEnabled] = useState(false);
  const [bigTarget, setBigTarget] = useState('');
  const [emergencyEnabled, setEmergencyEnabled] = useState(false);
  const [wishlist, setWishlist] = useState<Array<{ name: string; price: string }>>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [rootError, setRootError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  const markChanged = () => {
    idempotencyKeyRef.current = null;
  };

  const validPeriodKey = /^\d{4}-(0[1-9]|1[0-2])$/.test(periodKey);
  const periodPreview = validPeriodKey ? buildFinancialPeriod(periodKey) : null;
  const openingPaise = parseAmountToPaise(openingBalance);

  const updateBudget = (category: BudgetCategory, value: string) => {
    markChanged();
    setBudgetInputs((previous) => ({ ...previous, [category]: value }));
  };

  const addWishlistRow = () => {
    markChanged();
    setWishlist((previous) => [...previous, { name: '', price: '' }]);
  };

  const updateWishlistRow = (index: number, patch: Partial<{ name: string; price: string }>) => {
    markChanged();
    setWishlist((previous) =>
      previous.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
  };

  const removeWishlistRow = (index: number) => {
    markChanged();
    setWishlist((previous) => previous.filter((_, itemIndex) => itemIndex !== index));
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setRootError(null);
    const errors: Record<string, string> = {};

    if (!validPeriodKey) {
      errors.periodKey = 'Choose a valid month for your opening financial period.';
    }
    if (openingPaise === null) {
      errors.openingBalance = 'Enter a valid starting balance of ₹0 or more (up to 2 decimals).';
    } else if (openingPaise > MAX_AMOUNT_PAISE) {
      errors.openingBalance = 'That amount is larger than ₹1,00,00,000.';
    }

    const budgets: SetupInitializeInput['budgets'] = [];
    for (const category of BUDGET_CATEGORIES) {
      const raw = budgetInputs[category].trim();
      if (!raw) continue;
      const paise = parseAmountToPaise(raw);
      if (paise === null || paise <= 0) {
        errors[`budget:${category}`] = 'Leave blank to skip or enter an amount above zero.';
      } else if (paise > MAX_AMOUNT_PAISE) {
        errors[`budget:${category}`] = 'That limit is larger than ₹1,00,00,000.';
      } else {
        budgets.push({ category, limitPaise: paise });
      }
    }

    let bigSavingsTargetPaise: number | null = null;
    if (bigEnabled) {
      const paise = parseAmountToPaise(bigTarget);
      if (paise === null || paise <= 0) {
        errors.bigTarget = 'Enter a Big Savings target above zero, or untick the option.';
      } else if (paise > MAX_AMOUNT_PAISE) {
        errors.bigTarget = 'That target is larger than ₹1,00,00,000.';
      } else {
        bigSavingsTargetPaise = paise;
      }
    }

    const wishlistItems: SetupInitializeInput['wishlist'] = [];
    const seenNames = new Set<string>();
    wishlist.forEach((item, index) => {
      const name = item.name.trim();
      const price = parseAmountToPaise(item.price);
      if (name.length < 2 || name.length > 52) {
        errors[`wishlistName:${index}`] = 'Enter a dream name between 2 and 52 characters.';
      } else if (seenNames.has(name.toLowerCase())) {
        errors[`wishlistName:${index}`] = 'Each dream needs a unique name.';
      } else {
        seenNames.add(name.toLowerCase());
      }
      if (price === null || price <= 0) {
        errors[`wishlistPrice:${index}`] = 'Enter a price above zero.';
      } else if (price > MAX_AMOUNT_PAISE) {
        errors[`wishlistPrice:${index}`] = 'That price is larger than ₹1,00,00,000.';
      }
      if (
        name.length >= 2 &&
        name.length <= 52 &&
        price !== null &&
        price > 0 &&
        price <= MAX_AMOUNT_PAISE
      ) {
        wishlistItems.push({ name, pricePaise: price, artwork: 'generic' });
      }
    });

    if (Object.keys(errors).length > 0 || openingPaise === null) {
      setFieldErrors(errors);
      setRootError('Check the highlighted fields before creating your workspace.');
      return;
    }

    setFieldErrors({});
    if (!idempotencyKeyRef.current) idempotencyKeyRef.current = createIdempotencyKey();
    setIsSubmitting(true);
    try {
      const result = await completeSetup(
        {
          periodKey,
          openingBalancePaise: openingPaise,
          budgets,
          bigSavingsTargetPaise,
          emergencyFund: emergencyEnabled,
          wishlist: wishlistItems,
        },
        { idempotencyKey: idempotencyKeyRef.current },
      );
      if (!result.ok) {
        const serverErrors = result.fieldErrors ?? {};
        const mapped: Record<string, string> = {};
        if (serverErrors.periodKey) mapped.periodKey = serverErrors.periodKey;
        if (serverErrors.openingBalance) mapped.openingBalance = serverErrors.openingBalance;
        setFieldErrors(mapped);
        setRootError(result.error ?? 'Your workspace could not be created.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="app-canvas min-h-dvh px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto w-full max-w-[940px]">
        <div className="flex flex-wrap items-center gap-3">
          <BrandMark />
          <BrandWordmark />
          <span className="ml-auto">
            <Badge variant="orange">First-time setup</Badge>
          </span>
        </div>

        <div className="mt-6">
          <p className="text-[11px] font-bold tracking-wide text-[#8A857E] uppercase">
            Local single-owner workspace
          </p>
          <h1 className="mt-1 font-display text-[30px] leading-tight font-semibold tracking-[-0.04em] text-[#242424] sm:text-[36px]">
            Set up your Financer workspace
          </h1>
          <p className="mt-3 max-w-[70ch] text-[13.5px] leading-relaxed text-[#6B6B67]">
            Your account starts genuinely empty: ₹0 balance, no transactions, budgets, savings or
            wishlist. Open your first financial period below. Only the period and starting balance
            are required — everything else is optional and can be added later.
          </p>
          {setupOwner ? (
            <p className="mt-2 text-[12.5px] text-[#77736D]">
              Local owner:{' '}
              <span className="font-semibold text-[#3C3935]">{setupOwner.fullName}</span> ·{' '}
              {setupOwner.email}
            </p>
          ) : null}
        </div>

        <div className="mt-6 space-y-4">
          <Card className="p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[#FFF1E8] text-[#B54311]">
                <CalendarRange className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-[19px] font-semibold tracking-[-0.025em] text-[#242424]">
                  1. Opening period &amp; starting balance
                </h2>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#6B6B67]">
                  Periods run from the 4th to the 3rd. Your starting balance is saved as this
                  period&apos;s opening bank balance, never as income.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="setup-period-key">Opening financial period</Label>
                <Input
                  id="setup-period-key"
                  type="month"
                  value={periodKey}
                  onChange={(event) => {
                    markChanged();
                    setPeriodKey(event.target.value);
                  }}
                  aria-invalid={Boolean(fieldErrors.periodKey)}
                  aria-describedby="setup-period-key-hint"
                  className="mt-2"
                />
                <div className="mt-2">
                  {fieldErrors.periodKey ? (
                    <FieldError id="setup-period-key-error" message={fieldErrors.periodKey} />
                  ) : periodPreview ? (
                    <FieldHint id="setup-period-key-hint">
                      {periodPreview.label} · {periodPreview.rangeLabel}
                    </FieldHint>
                  ) : (
                    <FieldHint id="setup-period-key-hint">Choose a month (YYYY-MM).</FieldHint>
                  )}
                </div>
              </div>
              <div>
                <Label htmlFor="setup-opening-balance">Starting bank balance</Label>
                <div className="relative mt-2">
                  <span
                    className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[15px] font-semibold text-[#B54311]"
                    aria-hidden="true"
                  >
                    ₹
                  </span>
                  <Input
                    id="setup-opening-balance"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    value={openingBalance}
                    onChange={(event) => {
                      markChanged();
                      setOpeningBalance(event.target.value);
                    }}
                    aria-invalid={Boolean(fieldErrors.openingBalance)}
                    aria-describedby="setup-opening-balance-hint"
                    className="font-numeric pl-8"
                  />
                </div>
                <div className="mt-2">
                  {fieldErrors.openingBalance ? (
                    <FieldError
                      id="setup-opening-balance-error"
                      message={fieldErrors.openingBalance}
                    />
                  ) : (
                    <FieldHint id="setup-opening-balance-hint">
                      Enter ₹0 to keep the balance empty. Credit and debit totals stay ₹0.
                    </FieldHint>
                  )}
                </div>
              </div>
            </div>

            {openingPaise !== null && openingPaise >= 0 && !fieldErrors.openingBalance ? (
              <div className="mt-4 flex items-center gap-2 rounded-[14px] bg-[#FCFBF9] px-3.5 py-2.5 text-[12.5px] text-[#5C5954] ring-1 ring-[#EFE9E1]">
                <Wallet className="h-4 w-4 text-[#B54311]" strokeWidth={1.9} aria-hidden="true" />
                Opening bank balance will be{' '}
                <span className="font-numeric font-bold text-[#242424]">
                  {formatINR(openingPaise, { decimals: true })}
                </span>
                {' '}with ₹0 income and ₹0 expenses.
              </div>
            ) : null}
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[#FFF4D9] text-[#946200]">
                <Wallet className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-[19px] font-semibold tracking-[-0.025em] text-[#242424]">
                  2. Initial budgets{' '}
                  <span className="font-sans text-[12px] font-medium text-[#8A857E]">
                    optional
                  </span>
                </h2>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#6B6B67]">
                  Set monthly limits for your opening period. Leave any category blank to skip it.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {BUDGET_CATEGORIES.map((category) => {
                const meta = CATEGORY_META[category];
                const error = fieldErrors[`budget:${category}`];
                return (
                  <div key={category}>
                    <Label htmlFor={`setup-budget-${category}`}>{meta.label}</Label>
                    <div className="relative mt-2">
                      <span
                        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[13px] font-semibold text-[#B54311]"
                        aria-hidden="true"
                      >
                        ₹
                      </span>
                      <Input
                        id={`setup-budget-${category}`}
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="Skip"
                        value={budgetInputs[category]}
                        onChange={(event) => updateBudget(category, event.target.value)}
                        aria-invalid={Boolean(error)}
                        className="font-numeric pl-7"
                      />
                    </div>
                    {error ? (
                      <div className="mt-1.5">
                        <FieldError id={`setup-budget-${category}-error`} message={error} />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[#E9F6EF] text-[#1B7451]">
                <PiggyBank className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-[19px] font-semibold tracking-[-0.025em] text-[#242424]">
                  3. Savings goals{' '}
                  <span className="font-sans text-[12px] font-medium text-[#8A857E]">
                    optional
                  </span>
                </h2>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#6B6B67]">
                  Enable only the buckets you want now. You can create them later from the Savings
                  pages.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <div className="rounded-[18px] border border-[#EFE9E1] bg-[#FCFBF9] p-4">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    id="setup-big-enabled"
                    type="checkbox"
                    checked={bigEnabled}
                    onChange={(event) => {
                      markChanged();
                      setBigEnabled(event.target.checked);
                    }}
                    className="mt-0.5 h-4 w-4 accent-[#C94F16]"
                  />
                  <span>
                    <span className="block text-[13px] font-bold text-[#2F2C29]">
                      Big Savings goal
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-relaxed text-[#77736D]">
                      One target for something bigger. No auto-debits.
                    </span>
                  </span>
                </label>
                {bigEnabled ? (
                  <div className="mt-3">
                    <Label htmlFor="setup-big-target">Target amount</Label>
                    <div className="relative mt-2">
                      <span
                        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[13px] font-semibold text-[#B54311]"
                        aria-hidden="true"
                      >
                        ₹
                      </span>
                      <Input
                        id="setup-big-target"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="e.g. 60000"
                        value={bigTarget}
                        onChange={(event) => {
                          markChanged();
                          setBigTarget(event.target.value);
                        }}
                        aria-invalid={Boolean(fieldErrors.bigTarget)}
                        className="font-numeric pl-7"
                      />
                    </div>
                    {fieldErrors.bigTarget ? (
                      <div className="mt-1.5">
                        <FieldError id="setup-big-target-error" message={fieldErrors.bigTarget} />
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="rounded-[18px] border border-[#EFE9E1] bg-[#FCFBF9] p-4">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    id="setup-emergency-enabled"
                    type="checkbox"
                    checked={emergencyEnabled}
                    onChange={(event) => {
                      markChanged();
                      setEmergencyEnabled(event.target.checked);
                    }}
                    className="mt-0.5 h-4 w-4 accent-[#C94F16]"
                  />
                  <span>
                    <span className="block text-[13px] font-bold text-[#2F2C29]">
                      Emergency Fund
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-relaxed text-[#77736D]">
                      A flexible cushion with no target and no deadline.
                    </span>
                  </span>
                </label>
              </div>
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[#FFF1E8] text-[#B54311]">
                <Sparkles className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-[19px] font-semibold tracking-[-0.025em] text-[#242424]">
                  4. Wishlist dreams{' '}
                  <span className="font-sans text-[12px] font-medium text-[#8A857E]">
                    optional
                  </span>
                </h2>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#6B6B67]">
                  Add things you want to save for. Each dream gets its own Dream Savings goal.
                </p>
              </div>
            </div>

            {wishlist.length > 0 ? (
              <ul className="mt-5 space-y-3">
                {wishlist.map((item, index) => (
                  <li
                    key={index}
                    className="grid gap-3 rounded-[16px] border border-[#EFE9E1] bg-[#FCFBF9] p-3 sm:grid-cols-[1fr_180px_auto] sm:items-start"
                  >
                    <div>
                      <Label htmlFor={`setup-wishlist-name-${index}`}>Dream name</Label>
                      <Input
                        id={`setup-wishlist-name-${index}`}
                        autoComplete="off"
                        placeholder="e.g. Headphones"
                        value={item.name}
                        onChange={(event) =>
                          updateWishlistRow(index, { name: event.target.value })
                        }
                        aria-invalid={Boolean(fieldErrors[`wishlistName:${index}`])}
                        className="mt-1.5"
                      />
                      {fieldErrors[`wishlistName:${index}`] ? (
                        <div className="mt-1.5">
                          <FieldError
                            id={`setup-wishlist-name-${index}-error`}
                            message={fieldErrors[`wishlistName:${index}`]}
                          />
                        </div>
                      ) : null}
                    </div>
                    <div>
                      <Label htmlFor={`setup-wishlist-price-${index}`}>Price</Label>
                      <div className="relative mt-1.5">
                        <span
                          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[13px] font-semibold text-[#B54311]"
                          aria-hidden="true"
                        >
                          ₹
                        </span>
                        <Input
                          id={`setup-wishlist-price-${index}`}
                          inputMode="decimal"
                          autoComplete="off"
                          placeholder="0.00"
                          value={item.price}
                          onChange={(event) =>
                            updateWishlistRow(index, { price: event.target.value })
                          }
                          aria-invalid={Boolean(fieldErrors[`wishlistPrice:${index}`])}
                          className="font-numeric pl-7"
                        />
                      </div>
                      {fieldErrors[`wishlistPrice:${index}`] ? (
                        <div className="mt-1.5">
                          <FieldError
                            id={`setup-wishlist-price-${index}-error`}
                            message={fieldErrors[`wishlistPrice:${index}`]}
                          />
                        </div>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={`Remove wishlist item ${index + 1}`}
                      title="Remove dream"
                      onClick={() => removeWishlistRow(index)}
                      className="mt-6 sm:mt-7"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addWishlistRow}
              className="mt-4"
            >
              <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              Add wishlist dream
            </Button>
          </Card>

          {rootError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[16px] border border-[#F3CBC7] bg-[#FFF7F6] px-4 py-3 text-[12.5px] leading-relaxed font-medium text-[#9E2A21]"
            >
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
              <p>{rootError}</p>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 rounded-[20px] border border-[#EFE9E1] bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <p className="max-w-[56ch] text-[12px] leading-relaxed text-[#6B6B67]">
              Everything is saved atomically to your local PostgreSQL database. After this step,
              your Dashboard will start at{' '}
              <span className="font-semibold text-[#3C3935]">
                {openingPaise !== null && openingPaise >= 0
                  ? formatINR(openingPaise, { decimals: true })
                  : '₹0.00'}
              </span>{' '}
              with no fabricated income or expenses.
            </p>
            <Button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={isSubmitting}
              aria-busy={isSubmitting}
              className="shrink-0"
            >
              <Check className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              {isSubmitting ? 'Creating workspace…' : 'Create my workspace'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
