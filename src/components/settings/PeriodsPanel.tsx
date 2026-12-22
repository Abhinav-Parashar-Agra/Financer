import { CalendarPlus, CalendarRange, CircleAlert, Lock, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';

import { PanelHeading } from '@/components/settings/PanelHeading';
import { Badge } from '@/components/ui/badge';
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
import type { FinancialPeriod } from '@/types/finance';
import { buildFinancialPeriod, periodIdForDateString, shiftPeriodId } from '@/utils/financialPeriods';
import {
  formatEditableAmount,
  formatINR,
  MAX_AMOUNT_PAISE,
  parseAmountToPaise,
} from '@/utils/format';

function describeDefaults(periods: FinancialPeriod[], today: string) {
  const latest = [...periods].sort((a, b) => b.id.localeCompare(a.id))[0];
  if (!latest) {
    const currentKey = periodIdForDateString(today);
    return { periodKey: currentKey, openingBalance: '0' };
  }
  return {
    periodKey: shiftPeriodId(latest.id, 1),
    openingBalance: latest.closingBankPaise !== undefined
      ? formatEditableAmount(Math.max(0, latest.closingBankPaise))
      : '0',
  };
}

export function PeriodsPanel() {
  const {
    state,
    selectedPeriod,
    currentPeriod,
    today,
    mode,
    createPeriod,
    closePeriod,
  } = useFinance();

  const periods = useMemo(
    () => [...state.periods].sort((a, b) => b.id.localeCompare(a.id)),
    [state.periods],
  );
  const latestPeriodId = periods[0]?.id ?? '';
  const initial = useMemo(() => describeDefaults(periods, today), [latestPeriodId]); // eslint-disable-line react-hooks/exhaustive-deps

  const [periodKey, setPeriodKey] = useState(initial.periodKey);
  const [openingBalance, setOpeningBalance] = useState(initial.openingBalance);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [rootError, setRootError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [pendingClose, setPendingClose] = useState<FinancialPeriod | null>(null);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [isClosing, setIsClosing] = useState(false);

  const keyPreview = /^\d{4}-(0[1-9]|1[0-2])$/.test(periodKey)
    ? buildFinancialPeriod(periodKey)
    : null;
  const keyExists = periods.some((period) => period.id === periodKey);

  const handleCreate = async () => {
    if (isCreating) return;
    setRootError(null);
    setFieldErrors({});
    const errors: Record<string, string> = {};
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodKey)) {
      errors.periodKey = 'Choose a valid month (YYYY-MM).';
    } else if (keyExists) {
      errors.periodKey = 'That financial period already exists.';
    }
    const openingPaise = parseAmountToPaise(openingBalance);
    if (openingPaise === null) {
      errors.openingBalance = 'Enter a valid non-negative amount with up to 2 decimal places.';
    } else if (openingPaise > MAX_AMOUNT_PAISE) {
      errors.openingBalance = 'That amount is larger than ₹1,00,00,000.';
    }
    if (Object.keys(errors).length > 0 || openingPaise === null) {
      setFieldErrors(errors);
      setRootError('Check the highlighted fields.');
      return;
    }

    setIsCreating(true);
    try {
      const result = await createPeriod(periodKey, openingPaise);
      if (!result.ok) {
        setRootError(result.error ?? 'That financial period could not be opened.');
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }
      setPeriodKey(shiftPeriodId(periodKey, 1));
      setOpeningBalance(formatEditableAmount(openingPaise));
    } finally {
      setIsCreating(false);
    }
  };

  const handleConfirmClose = async () => {
    if (!pendingClose?.backendId || isClosing) return;
    setIsClosing(true);
    setCloseError(null);
    try {
      const result = await closePeriod(pendingClose.backendId);
      if (!result.ok) {
        setCloseError(result.error ?? 'That financial period could not be closed.');
        return;
      }
      setPendingClose(null);
    } finally {
      setIsClosing(false);
    }
  };

  return (
    <div>
      <PanelHeading
        title="Financial periods"
        description="Every period runs from the 4th of one month to the 3rd of the next. Open a period with its opening bank balance, track closing balances, and close a period when it is finished. Closed periods reject new entries but still allow audited corrections and reversals."
      />

      {mode === 'demo' ? (
        <div className="mt-5 rounded-[18px] border border-[#F1E3D6] bg-[#FFF8F2] px-4 py-3 text-[12.5px] leading-relaxed text-[#6E4A34]">
          Demo periods are fixed sample data. Switch to Live API to open or close real financial
          periods stored in PostgreSQL.
        </div>
      ) : null}

      <section aria-labelledby="open-period-heading" className="mt-6 rounded-[20px] border border-[#EFE9E1] bg-[#FCFBF9] p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[#FFF1E8] text-[#B54311] ring-1 ring-[#F1E3D6]">
            <CalendarPlus className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div>
            <h3 id="open-period-heading" className="text-[13px] font-bold text-[#3A2317]">
              Open a financial period
            </h3>
            <p className="mt-1 text-[12px] leading-relaxed text-[#6B6B67]">
              Choose the period month and its fixed opening bank balance snapshot. The next period
              is prefilled from the latest period&apos;s closing bank balance.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="period-key">Period month</Label>
            <Input
              id="period-key"
              type="month"
              value={periodKey}
              onChange={(event) => setPeriodKey(event.target.value)}
              disabled={mode !== 'live' || isCreating}
              aria-invalid={Boolean(fieldErrors.periodKey)}
              aria-describedby="period-key-hint"
              className="mt-2"
            />
            <div className="mt-2">
              {fieldErrors.periodKey ? (
                <FieldError id="period-key-error" message={fieldErrors.periodKey} />
              ) : keyPreview ? (
                <FieldHint id="period-key-hint">
                  {keyPreview.rangeLabel} · {keyPreview.label}
                </FieldHint>
              ) : (
                <FieldHint id="period-key-hint">Format: YYYY-MM, e.g. 2027-01.</FieldHint>
              )}
            </div>
          </div>
          <div>
            <Label htmlFor="period-opening">Opening bank balance</Label>
            <div className="relative mt-2">
              <span
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[15px] font-semibold text-[#B54311]"
                aria-hidden="true"
              >
                ₹
              </span>
              <Input
                id="period-opening"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={openingBalance}
                onChange={(event) => setOpeningBalance(event.target.value)}
                disabled={mode !== 'live' || isCreating}
                aria-invalid={Boolean(fieldErrors.openingBalance)}
                aria-describedby="period-opening-hint"
                className="font-numeric pl-8"
              />
            </div>
            <div className="mt-2">
              {fieldErrors.openingBalance ? (
                <FieldError id="period-opening-error" message={fieldErrors.openingBalance} />
              ) : (
                <FieldHint id="period-opening-hint">
                  Fixed snapshot at the start of the period, not derived later.
                </FieldHint>
              )}
            </div>
          </div>
        </div>

        {keyExists && mode === 'live' ? (
          <p className="mt-3 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[#9E2A21]">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {periodKey} already exists. Choose a different month.
          </p>
        ) : null}

        {rootError ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-[16px] border border-[#F3CBC7] bg-[#FFF7F6] px-3.5 py-3 text-[12.5px] leading-relaxed font-medium text-[#9E2A21]"
          >
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            <p>{rootError}</p>
          </div>
        ) : null}

        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            onClick={() => void handleCreate()}
            disabled={mode !== 'live' || isCreating}
            aria-busy={isCreating}
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
            {isCreating ? 'Opening…' : 'Open period'}
          </Button>
        </div>
      </section>

      <section aria-labelledby="period-list-heading" className="mt-6">
        <div className="flex items-center justify-between gap-2">
          <h3 id="period-list-heading" className="text-[13px] font-bold text-[#2F2C29]">
            All financial periods
          </h3>
          <Badge variant="outline">{periods.length} total</Badge>
        </div>

        {periods.length === 0 ? (
          <p className="mt-3 rounded-[18px] border border-[#EFE9E1] bg-[#FCFBF9] p-4 text-[12.5px] text-[#6B6B67]">
            No financial periods exist yet. Open the current period above to start using live mode.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {periods.map((period) => {
              const isClosed = period.status === 'closed';
              const isSelected = period.id === selectedPeriod.id;
              const isCurrent = period.id === currentPeriod.id;
              return (
                <li
                  key={period.id}
                  className="rounded-[18px] border border-[#EFE9E1] bg-white p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#FFF1E8] text-[#B54311]">
                          <CalendarRange className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                        </span>
                        <p className="font-display text-[16px] font-semibold tracking-[-0.02em] text-[#242424]">
                          {period.label}
                        </p>
                        {isCurrent ? (
                          <Badge variant="orange" size="sm">
                            Current
                          </Badge>
                        ) : null}
                        {isSelected ? (
                          <Badge variant="outline" size="sm">
                            Viewing
                          </Badge>
                        ) : null}
                        <Badge variant={isClosed ? 'neutral' : 'green'} size="sm">
                          {isClosed ? 'Closed' : 'Open'}
                        </Badge>
                      </div>
                      <p className="mt-1.5 text-[12px] text-[#77736D]">{period.rangeLabel}</p>
                    </div>

                    {mode === 'live' && !isClosed && period.backendId ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setCloseError(null);
                          setPendingClose(period);
                        }}
                        className="self-start"
                      >
                        <Lock className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                        Close period
                      </Button>
                    ) : null}
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[#F3EFE9] pt-3 sm:grid-cols-4">
                    <div>
                      <dt className="text-[11px] font-semibold text-[#8A857E]">Opening bank</dt>
                      <dd className="font-numeric mt-1 text-[12.5px] font-semibold text-[#3C3935]">
                        {period.openingBankPaise !== undefined
                          ? formatINR(period.openingBankPaise)
                          : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-semibold text-[#8A857E]">Closing bank</dt>
                      <dd className="font-numeric mt-1 text-[12.5px] font-semibold text-[#3C3935]">
                        {period.closingBankPaise !== undefined
                          ? formatINR(period.closingBankPaise)
                          : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-semibold text-[#8A857E]">Net transfers</dt>
                      <dd className="font-numeric mt-1 text-[12.5px] font-semibold text-[#3C3935]">
                        {period.netTransfersPaise !== undefined
                          ? formatINR(period.netTransfersPaise)
                          : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-semibold text-[#8A857E]">Status</dt>
                      <dd className="mt-1 text-[12.5px] font-semibold text-[#3C3935]">
                        {isClosed ? 'Read-only for new entries' : 'Accepts entries'}
                      </dd>
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Dialog
        open={pendingClose !== null}
        onOpenChange={(open) => {
          if (!open && !isClosing) setPendingClose(null);
        }}
      >
        <DialogContent className="max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Close {pendingClose?.label}?</DialogTitle>
            <DialogDescription>
              Closed periods cannot accept new transactions, budgets, savings movements or profile
              allocation changes. You can still reverse or correct posted transactions with an
              audit trail.
            </DialogDescription>
          </DialogHeader>
          {closeError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[16px] border border-[#F3CBC7] bg-[#FFF7F6] px-3.5 py-3 text-[12.5px] leading-relaxed font-medium text-[#9E2A21]"
            >
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
              <p>{closeError}</p>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setPendingClose(null)}
              disabled={isClosing}
            >
              Keep open
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleConfirmClose()}
              disabled={isClosing}
              aria-busy={isClosing}
            >
              <Lock className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              {isClosing ? 'Closing…' : 'Close period'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
