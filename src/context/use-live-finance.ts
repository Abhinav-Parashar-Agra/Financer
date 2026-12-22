import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { describeApiError } from '@/lib/api-errors';
import {
  ApiError,
  createApiClient,
  createIdempotencyKey,
} from '@/lib/api-client';
import { mapUser } from '@/lib/live-adapters';
import { EmptyWorkspaceError, loadLiveSnapshot } from '@/lib/live-snapshot';
import { paiseToDecimalString, parseMoneyToPaise } from '@/lib/money';
import { CATEGORY_META } from '@/data/demo/categories';
import { useNotifications } from '@/context/notification-context';
import type { FinanceMode, LiveDataStatus } from '@/context/finance-context';
import type {
  ActionResult,
  AddTransactionResult,
  BudgetCategory,
  ContributionInput,
  DreamDraft,
  FinanceState,
  MutationOptions,
  NewTransactionInput,
  SetupInitializeInput,
  TransactionCorrectInput,
  TransactionMetadataInput,
  User,
  UserPreferences,
  WithdrawalInput,
} from '@/types/finance';
import { getBudgetProgressForCategory } from '@/utils/finance';
import { periodIdForDateString } from '@/utils/financialPeriods';
import { formatINR } from '@/utils/format';

const STATUS_RANK: Record<string, number> = {
  normal: 0,
  approaching: 1,
  exhausted: 2,
  overspent: 3,
};

function errorResult(error: unknown): ActionResult {
  const described = describeApiError(error);
  return {
    ok: false,
    error: described.message,
    code: described.code,
    fieldErrors: described.fieldErrors,
    retryable: described.retryable,
  };
}

export interface LiveFinanceController {
  mode: FinanceMode;
  state: FinanceState | null;
  liveStatus: LiveDataStatus;
  liveError: string | null;
  liveErrorCode: string | null;
  setupOwner: User | null;
  lastSyncedAt: string | null;
  isStale: boolean;
  isRefreshing: boolean;
  setMode: (mode: FinanceMode) => void;
  refreshLive: () => Promise<boolean>;
  setSelectedPeriod: (periodId: string) => void;
  addTransaction: (input: NewTransactionInput, options?: MutationOptions) => Promise<AddTransactionResult>;
  updateTransaction: (id: string, patch: TransactionMetadataInput) => Promise<ActionResult>;
  reverseTransaction: (
    id: string,
    reason: string,
    options?: MutationOptions,
  ) => Promise<ActionResult>;
  correctTransaction: (
    id: string,
    input: TransactionCorrectInput,
    options?: MutationOptions,
  ) => Promise<ActionResult>;
  addContribution: (input: ContributionInput, options?: MutationOptions) => Promise<ActionResult>;
  withdrawEmergency: (input: WithdrawalInput, options?: MutationOptions) => Promise<ActionResult>;
  addDream: (draft: DreamDraft) => Promise<ActionResult>;
  updateDream: (id: string, draft: DreamDraft) => Promise<ActionResult>;
  removeDream: (id: string, options?: MutationOptions) => Promise<ActionResult>;
  updateBigTarget: (targetPaise: number) => Promise<ActionResult>;
  addBudget: (category: BudgetCategory, limitPaise: number) => Promise<ActionResult>;
  updateBudgetLimit: (budgetId: string, limitPaise: number) => Promise<ActionResult>;
  createSavingsGoal: (
    bucket: 'big' | 'emergency',
    targetPaise?: number | null,
  ) => Promise<ActionResult>;
  completeSetup: (input: SetupInitializeInput, options?: MutationOptions) => Promise<ActionResult>;
  createPeriod: (periodKey: string, openingBalancePaise: number) => Promise<ActionResult>;
  closePeriod: (periodId: string) => Promise<ActionResult>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<ActionResult>;
  updateProfile: (
    patch: Pick<FinanceState['user'], 'fullName' | 'email' | 'college' | 'course'>,
  ) => Promise<ActionResult>;
}

export function useLiveFinance(): LiveFinanceController {
  const { pushToast, notify, resetNotifications } = useNotifications();
  const client = useMemo(() => createApiClient(), []);

  const [mode, setModeState] = useState<FinanceMode>('live');
  const [liveState, setLiveState] = useState<FinanceState | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveDataStatus>('idle');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveErrorCode, setLiveErrorCode] = useState<string | null>(null);
  const [setupOwner, setSetupOwner] = useState<User | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isStale, setIsStale] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const modeRef = useRef<FinanceMode>('live');
  const liveStateRef = useRef<FinanceState | null>(null);
  const statusRef = useRef<LiveDataStatus>('idle');
  const staleRef = useRef(false);
  const refreshSeqRef = useRef(0);
  const aliveRef = useRef(true);
  const inFlightRef = useRef<Map<string, Promise<ActionResult>>>(new Map());
  const toastRef = useRef(pushToast);
  const notifyRef = useRef(notify);

  useEffect(() => {
    toastRef.current = pushToast;
    notifyRef.current = notify;
  }, [pushToast, notify]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      refreshSeqRef.current += 1;
    };
  }, []);

  const applyLiveState = useCallback((next: FinanceState | null) => {
    liveStateRef.current = next;
    if (aliveRef.current) setLiveState(next);
  }, []);

  const applyStatus = useCallback((next: LiveDataStatus) => {
    statusRef.current = next;
    if (aliveRef.current) setLiveStatus(next);
  }, []);

  const applyStale = useCallback((next: boolean) => {
    staleRef.current = next;
    if (aliveRef.current) setIsStale(next);
  }, []);

  const handleUnauthorized = useCallback(() => {
    refreshSeqRef.current += 1;
    applyLiveState(null);
    applyStatus('unauthorized');
    applyStale(false);
    if (aliveRef.current) setSetupOwner(null);
    if (aliveRef.current) {
      setLiveError(
        'The local Financer owner profile is unavailable. Check that PostgreSQL and the local backend are running, then retry.',
      );
      setLiveErrorCode('UNAUTHENTICATED');
      setIsRefreshing(false);
    }
  }, [applyLiveState, applyStale, applyStatus]);

  const runRefresh = useCallback(
    async (options: { periodKey?: string; silent?: boolean } = {}): Promise<boolean> => {
      if (modeRef.current !== 'live') return false;
      refreshSeqRef.current += 1;
      const seq = refreshSeqRef.current;
      const hadState = liveStateRef.current !== null;

      if (aliveRef.current) {
        if (!hadState) applyStatus('connecting');
        setIsRefreshing(true);
      }

      try {
        const snapshot = await loadLiveSnapshot(client, {
          periodKey: options.periodKey ?? liveStateRef.current?.selectedPeriodId,
        });
        if (seq !== refreshSeqRef.current || modeRef.current !== 'live' || !aliveRef.current) {
          return false;
        }
        applyLiveState(snapshot);
        applyStatus('ready');
        applyStale(false);
        setSetupOwner(null);
        setLiveError(null);
        setLiveErrorCode(null);
        setLastSyncedAt(new Date().toISOString());
        setIsRefreshing(false);
        return true;
      } catch (error) {
        if (seq !== refreshSeqRef.current || modeRef.current !== 'live' || !aliveRef.current) {
          return false;
        }
        setIsRefreshing(false);

        if (error instanceof EmptyWorkspaceError) {
          applyLiveState(null);
          applyStatus('empty');
          applyStale(false);
          setSetupOwner(error.owner ? mapUser(error.owner).user : null);
          setLiveError(null);
          setLiveErrorCode('NO_PERIODS');
          return false;
        }

        const described = describeApiError(error);
        if (described.status === 401) {
          handleUnauthorized();
          return false;
        }

        setLiveError(described.message);
        setLiveErrorCode(described.code);

        if (liveStateRef.current) {
          applyStale(true);
          if (described.status === 503) applyStatus('unavailable');
          else if (described.kind === 'offline' || described.kind === 'network') {
            applyStatus('offline');
          } else applyStatus('error');
        } else {
          applyStale(false);
          if (described.status === 503) applyStatus('unavailable');
          else if (described.kind === 'offline' || described.kind === 'network') {
            applyStatus('offline');
          } else applyStatus('error');
        }
        return false;
      }
    },
    [applyLiveState, applyStale, applyStatus, client, handleUnauthorized],
  );

  // Live mode is the default for the completed single-user app: load the
  // confirmed local PostgreSQL snapshot on first mount.
  useEffect(() => {
    if (modeRef.current !== 'live') return;
    applyStatus('connecting');
    void runRefresh({ silent: false });
  }, [applyStatus, runRefresh]);

  const refreshLive = useCallback(async (): Promise<boolean> => {
    return runRefresh({
      periodKey: liveStateRef.current?.selectedPeriodId,
      silent: liveStateRef.current !== null,
    });
  }, [runRefresh]);

  const setMode = useCallback(
    (next: FinanceMode) => {
      if (next === modeRef.current) return;
      refreshSeqRef.current += 1;
      modeRef.current = next;
      setModeState(next);

      if (next === 'demo') {
        applyLiveState(null);
        applyStatus('idle');
        applyStale(false);
        setSetupOwner(null);
        setLiveError(null);
        setLiveErrorCode(null);
        setLastSyncedAt(null);
        setIsRefreshing(false);
        resetNotifications();
        return;
      }

      applyLiveState(null);
      applyStatus('connecting');
      applyStale(false);
      setSetupOwner(null);
      setLiveError(null);
      setLiveErrorCode(null);
      setLastSyncedAt(null);
      resetNotifications([]);
      void runRefresh({ silent: false });
    },
    [applyLiveState, applyStale, applyStatus, resetNotifications, runRefresh],
  );

  useEffect(() => {
    const handleOffline = () => {
      if (modeRef.current !== 'live') return;
      const message =
        'You appear to be offline. Your input is still here — retry when the connection returns.';
      if (aliveRef.current) {
        setLiveError(message);
        setLiveErrorCode('OFFLINE');
      }
      applyStatus('offline');
      if (liveStateRef.current) applyStale(true);
    };
    const handleOnline = () => {
      if (modeRef.current !== 'live') return;
      if (liveStateRef.current !== null || statusRef.current === 'offline') {
        void runRefresh({
          periodKey: liveStateRef.current?.selectedPeriodId,
          silent: liveStateRef.current !== null,
        });
      }
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [applyStale, applyStatus, runRefresh]);

  const requireLiveState = useCallback((): FinanceState | null => {
    return modeRef.current === 'live' ? liveStateRef.current : null;
  }, []);

  const markStaleAfterFailure = useCallback(
    (error: unknown) => {
      if (!(error instanceof ApiError)) return;
      if (error.status === 401) {
        handleUnauthorized();
        return;
      }
      const uncertain =
        error.kind === 'network' ||
        error.kind === 'offline' ||
        error.kind === 'timeout' ||
        error.status === 503;
      if (uncertain && liveStateRef.current) {
        const described = describeApiError(error);
        applyStale(true);
        applyStatus(error.kind === 'offline' || error.kind === 'network' ? 'offline' : 'error');
        if (aliveRef.current) {
          setLiveError(described.message);
          setLiveErrorCode(described.code);
        }
      }
    },
    [applyStale, applyStatus, handleUnauthorized],
  );

  const refreshAfterWrite = useCallback(async (): Promise<void> => {
    const ok = await runRefresh({
      periodKey: liveStateRef.current?.selectedPeriodId,
      silent: true,
    });
    if (!ok && statusRef.current !== 'unauthorized') {
      const message =
        liveStateRef.current !== null
          ? 'Your change was accepted by the server, but the latest balances could not be confirmed. Refresh before trusting the displayed figures.'
          : 'Your change was accepted by the server, but the latest data could not be loaded. Retry the connection.';
      toastRef.current({
        tone: 'warning',
        title: 'Saved, but not yet confirmed',
        message,
      });
    }
  }, [runRefresh]);

  const withInFlight = useCallback(
    <T extends ActionResult>(key: string, run: () => Promise<T>): Promise<T> => {
      const existing = inFlightRef.current.get(key) as Promise<T> | undefined;
      if (existing) return existing;
      const promise = run().finally(() => {
        inFlightRef.current.delete(key);
      });
      inFlightRef.current.set(key, promise);
      return promise;
    },
    [],
  );

  const addTransaction = useCallback(
    (input: NewTransactionInput, options?: MutationOptions): Promise<AddTransactionResult> => {
      const key = options?.idempotencyKey ?? createIdempotencyKey();
      return withInFlight(`transaction:${key}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        try {
          const amount = paiseToDecimalString(input.amountPaise);
          if (input.type === 'transfer') {
            const body: Record<string, unknown> = {
              direction: 'to-savings',
              bucket: input.destination,
              amount,
              date: input.date,
            };
            if (input.destination === 'dream') {
              if (!input.goalId) return { ok: false, error: 'Choose a dream to contribute to.' };
              body.goalId = input.goalId;
            }
            const note = input.description.trim();
            if (note.length >= 2) body.note = note;

            const beforeItem = state.wishlist.find((item) => item.id === input.goalId);
            const response = await client.savings.transfers.create(body, key);
            await refreshAfterWrite();

            const warnings = response.data.warnings.map((warning) => ({
              title:
                warning.code === 'NEGATIVE_BANK_BALANCE'
                  ? 'Projected bank balance is negative'
                  : 'Transfer warning',
              message: warning.message,
            }));
            const updatedDream = response.data.savings.wishlistItem;
            const justFunded =
              updatedDream?.purchaseStatus === 'ready' &&
              beforeItem !== undefined &&
              beforeItem.purchaseStatus !== 'ready';
            if (justFunded && updatedDream) {
              if (state.preferences.goalMilestones) {
                notifyRef.current({
                  kind: 'goal',
                  title: `${updatedDream.name} is fully funded`,
                  message: "You've saved the full amount. It's ready whenever you decide to buy.",
                  href: '/dream-board',
                });
                toastRef.current({
                  tone: 'success',
                  title: 'Dream fully funded',
                  message: `${updatedDream.name} is ready when you are.`,
                });
              } else {
                toastRef.current({
                  tone: 'success',
                  title: 'Dream fully funded',
                  message: `${updatedDream.name} is ready when you are.`,
                });
              }
            } else {
              toastRef.current({
                tone: 'success',
                title: 'Money moved to savings',
                message: `${formatINR(input.amountPaise)} moved into savings.`,
              });
            }
            for (const warning of warnings) {
              toastRef.current({ tone: 'warning', title: warning.title, message: warning.message });
            }
            return { ok: true, warnings };
          }

          const periodKey = periodIdForDateString(input.date);
          const before =
            input.type === 'debit'
              ? getBudgetProgressForCategory(
                  state,
                  periodKey,
                  input.category as Parameters<typeof getBudgetProgressForCategory>[2],
                )
              : undefined;

          const response = await client.transactions.create(
            {
              type: input.type,
              amount,
              category: input.category,
              description: input.description.trim(),
              counterparty: input.counterparty.trim(),
              date: input.date,
            },
            key,
          );
          await refreshAfterWrite();

          const warnings: Array<{ title: string; message: string }> =
            response.data.warnings.map((warning) => ({
              title:
                warning.code === 'NEGATIVE_BANK_BALANCE'
                  ? 'Projected bank balance is negative'
                  : 'Transaction warning',
              message: warning.message,
            }));

          const budget = response.data.budget;
          if (input.type === 'debit' && budget && before) {
            const afterStatus = budget.status;
            if (
              afterStatus !== 'normal' &&
              STATUS_RANK[afterStatus] > STATUS_RANK[before.status] &&
              budget.warning
            ) {
              warnings.push({ title: budget.warning.title, message: budget.warning.message });
            }
          }

          toastRef.current({
            tone: 'success',
            title: input.type === 'credit' ? 'Credit added' : 'Debit added',
            message: `${formatINR(input.amountPaise)} · ${input.description.trim()}`,
          });

          if (warnings.length > 0) {
            for (const warning of warnings) {
              toastRef.current({
                tone: 'warning',
                title: warning.title,
                message: warning.message,
              });
            }
            if (state.preferences.budgetAlerts && input.type === 'debit') {
              for (const warning of warnings) {
                notifyRef.current({
                  kind: 'budget',
                  title: warning.title,
                  message: warning.message,
                  href: '/budgets',
                });
              }
            }
          }

          return { ok: true, warnings };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, refreshAfterWrite, requireLiveState, withInFlight],
  );

  const updateTransaction = useCallback(
    (id: string, patch: TransactionMetadataInput): Promise<ActionResult> => {
      return withInFlight(`transaction:patch:${id}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        try {
          const body: Record<string, unknown> = {};
          if (patch.description !== undefined) body.description = patch.description.trim();
          if (patch.counterparty !== undefined) body.counterparty = patch.counterparty.trim();
          if (patch.category !== undefined) body.category = patch.category;
          const response = await client.transactions.patch(id, body);
          await refreshAfterWrite();
          toastRef.current({
            tone: 'success',
            title: 'Transaction updated',
            message: `Saved details for “${response.data.transaction.description}”.`,
          });
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, refreshAfterWrite, requireLiveState, withInFlight],
  );

  const reverseTransaction = useCallback(
    (id: string, reason: string, options?: MutationOptions): Promise<ActionResult> => {
      const key = options?.idempotencyKey ?? createIdempotencyKey();
      return withInFlight(`transaction:reverse:${key}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        try {
          const response = await client.transactions.reverse(id, { reason: reason.trim() }, key);
          await refreshAfterWrite();
          toastRef.current({
            tone: 'success',
            title: 'Transaction reversed',
            message: 'A reversal entry was recorded and confirmed balances were refreshed.',
          });
          const warnings = response.data.warnings;
          if (Array.isArray(warnings)) {
            for (const warning of warnings) {
              if (typeof warning === 'object' && warning !== null && 'message' in warning) {
                toastRef.current({
                  tone: 'warning',
                  title: 'Reversal warning',
                  message: String((warning as { message: unknown }).message),
                });
              }
            }
          }
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, refreshAfterWrite, requireLiveState, withInFlight],
  );

  const correctTransaction = useCallback(
    (
      id: string,
      input: TransactionCorrectInput,
      options?: MutationOptions,
    ): Promise<ActionResult> => {
      const key = options?.idempotencyKey ?? createIdempotencyKey();
      return withInFlight(`transaction:correct:${key}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        try {
          const body: Record<string, unknown> = { reason: input.reason.trim() };
          if (input.amountPaise !== undefined) {
            body.amount = paiseToDecimalString(input.amountPaise);
          }
          if (input.category !== undefined) body.category = input.category;
          if (input.description !== undefined) body.description = input.description.trim();
          if (input.counterparty !== undefined) body.counterparty = input.counterparty.trim();
          if (input.date !== undefined) body.date = input.date;
          const response = await client.transactions.correct(id, body, key);
          await refreshAfterWrite();
          toastRef.current({
            tone: 'success',
            title: 'Transaction corrected',
            message: 'The original entry was reversed and a corrected replacement was recorded.',
          });
          const warnings = response.data.warnings;
          if (Array.isArray(warnings)) {
            for (const warning of warnings) {
              if (typeof warning === 'object' && warning !== null && 'message' in warning) {
                toastRef.current({
                  tone: 'warning',
                  title: 'Correction warning',
                  message: String((warning as { message: unknown }).message),
                });
              }
            }
          }
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, refreshAfterWrite, requireLiveState, withInFlight],
  );

  const addContribution = useCallback(
    (input: ContributionInput, options?: MutationOptions): Promise<ActionResult> => {
      const key = options?.idempotencyKey ?? createIdempotencyKey();
      return withInFlight(`contribution:${key}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        try {
          const body: Record<string, unknown> = {
            direction: 'to-savings',
            bucket: input.bucket,
            amount: paiseToDecimalString(input.amountPaise),
            date: input.date,
          };
          if (input.bucket === 'dream') {
            if (!input.goalId) return { ok: false, error: 'Choose a dream to contribute to.' };
            body.goalId = input.goalId;
          }
          const note = input.note.trim();
          if (note.length > 0) body.note = note;
          const beforeItem = input.goalId
            ? state.wishlist.find((item) => item.id === input.goalId)
            : undefined;

          const response = await client.savings.transfers.create(body, key);
          await refreshAfterWrite();

          const warnings = response.data.warnings.map((warning) => ({
            title:
              warning.code === 'NEGATIVE_BANK_BALANCE'
                ? 'Projected bank balance is negative'
                : 'Transfer warning',
            message: warning.message,
          }));
          const updatedDream = response.data.savings.wishlistItem;
          const justFunded =
            updatedDream?.purchaseStatus === 'ready' &&
            beforeItem !== undefined &&
            beforeItem.purchaseStatus !== 'ready';

          if (justFunded && updatedDream) {
            if (state.preferences.goalMilestones) {
              notifyRef.current({
                kind: 'goal',
                title: `${updatedDream.name} is fully funded`,
                message: "You've saved the full amount. It's ready whenever you decide to buy.",
                href: '/dream-board',
              });
              toastRef.current({
                tone: 'success',
                title: 'Dream fully funded',
                message: `${updatedDream.name} is ready when you are.`,
              });
            } else {
              toastRef.current({
                tone: 'success',
                title: 'Money moved to savings',
                message: `${formatINR(input.amountPaise)} added to ${updatedDream.name}.`,
              });
            }
          } else {
            const targetLabel =
              input.bucket === 'big'
                ? 'Big Savings'
                : input.bucket === 'emergency'
                  ? 'Emergency Fund'
                  : beforeItem?.name ?? 'Dream Savings';
            toastRef.current({
              tone: 'success',
              title: 'Money moved to savings',
              message: `${formatINR(input.amountPaise)} added to ${targetLabel}.`,
            });
          }
          for (const warning of warnings) {
            toastRef.current({ tone: 'warning', title: warning.title, message: warning.message });
          }
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, refreshAfterWrite, requireLiveState, withInFlight],
  );

  const withdrawEmergency = useCallback(
    (input: WithdrawalInput, options?: MutationOptions): Promise<ActionResult> => {
      const key = options?.idempotencyKey ?? createIdempotencyKey();
      return withInFlight(`withdrawal:${key}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        try {
          const response = await client.savings.transfers.create(
            {
              direction: 'from-savings',
              bucket: 'emergency',
              amount: paiseToDecimalString(input.amountPaise),
              date: input.date,
              note: input.note.trim(),
            },
            key,
          );
          await refreshAfterWrite();
          toastRef.current({
            tone: 'success',
            title: 'Withdrawal recorded',
            message: `${formatINR(input.amountPaise)} moved back to your bank account.`,
          });
          for (const warning of response.data.warnings) {
            toastRef.current({
              tone: 'warning',
              title: 'Withdrawal warning',
              message: warning.message,
            });
          }
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, refreshAfterWrite, requireLiveState, withInFlight],
  );

  const addDream = useCallback(
    (draft: DreamDraft): Promise<ActionResult> => {
      return withInFlight(`wishlist:create:${draft.name.toLowerCase()}:${draft.pricePaise}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        try {
          const body: Record<string, unknown> = {
            name: draft.name.trim(),
            price: paiseToDecimalString(draft.pricePaise),
            artwork: draft.artwork,
          };
          const url = draft.productUrl?.trim();
          if (url) body.productUrl = url;
          await client.wishlist.create(body);
          await refreshAfterWrite();
          toastRef.current({
            tone: 'success',
            title: 'Dream added',
            message: `Start saving for ${draft.name.trim()} whenever you're ready.`,
          });
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, refreshAfterWrite, requireLiveState, withInFlight],
  );

  const updateDream = useCallback(
    (id: string, draft: DreamDraft): Promise<ActionResult> => {
      return withInFlight(`wishlist:update:${id}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        try {
          const url = draft.productUrl?.trim();
          await client.wishlist.patch(id, {
            name: draft.name.trim(),
            price: paiseToDecimalString(draft.pricePaise),
            productUrl: url ? url : null,
            artwork: draft.artwork,
          });
          await refreshAfterWrite();
          toastRef.current({
            tone: 'success',
            title: 'Dream updated',
            message: `${draft.name.trim()} was saved to your local database.`,
          });
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, refreshAfterWrite, requireLiveState, withInFlight],
  );

  const removeDream = useCallback(
    (id: string, options?: MutationOptions): Promise<ActionResult> => {
      const key = options?.idempotencyKey ?? createIdempotencyKey();
      return withInFlight(`wishlist:remove:${key}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        try {
          const existing = state.wishlist.find((item) => item.id === id);
          const response = await client.wishlist.remove(
            id,
            key,
            state.today ? { date: state.today } : undefined,
          );
          await refreshAfterWrite();
          const refundedPaise = parseMoneyToPaise(response.data.refunded);
          toastRef.current({
            tone: 'success',
            title: 'Dream removed',
            message:
              refundedPaise > 0
                ? `${formatINR(refundedPaise)} returned to your bank account.`
                : `${existing?.name ?? 'Dream'} was removed from your board.`,
          });
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, refreshAfterWrite, requireLiveState, withInFlight],
  );

  const updateBigTarget = useCallback(
    (targetPaise: number): Promise<ActionResult> => {
      return withInFlight(`savings:goal:big:${targetPaise}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        const goal = state.goals.find((item) => item.bucket === 'big');
        if (!goal) return { ok: false, error: 'Big Savings goal could not be found.' };
        try {
          await client.savings.updateGoal(goal.id, {
            target: paiseToDecimalString(targetPaise),
          });
          await refreshAfterWrite();
          toastRef.current({
            tone: 'success',
            title: 'Big Savings target updated',
            message: `New target: ${formatINR(targetPaise)}.`,
          });
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, refreshAfterWrite, requireLiveState, withInFlight],
  );

  const addBudget = useCallback(
    (category: BudgetCategory, limitPaise: number): Promise<ActionResult> => {
      return withInFlight(`budget:create:${category}:${limitPaise}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        const selectedPeriod = state.periods.find(
          (period) => period.id === state.selectedPeriodId,
        );
        if (!selectedPeriod?.backendId) {
          return { ok: false, error: 'The selected financial period could not be identified.' };
        }
        try {
          await client.budgets.create({
            periodId: selectedPeriod.backendId,
            category,
            limit: paiseToDecimalString(limitPaise),
          });
          await refreshAfterWrite();
          toastRef.current({
            tone: 'success',
            title: 'Budget created',
            message: `${CATEGORY_META[category].label} limit is now ${formatINR(limitPaise)}.`,
          });
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, refreshAfterWrite, requireLiveState, withInFlight],
  );

  const updateBudgetLimit = useCallback(
    (budgetId: string, limitPaise: number): Promise<ActionResult> => {
      return withInFlight(`budget:${budgetId}:${limitPaise}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        const existing = state.budgets.find((budget) => budget.id === budgetId);
        try {
          await client.budgets.patch(budgetId, {
            limit: paiseToDecimalString(limitPaise),
          });
          await refreshAfterWrite();
          toastRef.current({
            tone: 'success',
            title: 'Budget updated',
            message: existing
              ? `${CATEGORY_META[existing.category].label} limit is now ${formatINR(limitPaise)}.`
              : `Budget limit is now ${formatINR(limitPaise)}.`,
          });
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, refreshAfterWrite, requireLiveState, withInFlight],
  );

  const createPeriod = useCallback(
    (periodKey: string, openingBalancePaise: number): Promise<ActionResult> => {
      return withInFlight(`period:create:${periodKey}`, async () => {
        if (modeRef.current !== 'live') {
          return { ok: false, error: 'Period management is available in live mode only.' };
        }
        try {
          await client.periods.create({
            periodKey,
            openingBalance: paiseToDecimalString(openingBalancePaise),
          });
          await runRefresh({ periodKey, silent: false });
          toastRef.current({
            tone: 'success',
            title: 'Financial period opened',
            message: `${periodKey} was created and is now selected.`,
          });
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, runRefresh, withInFlight],
  );

  const closePeriod = useCallback(
    (periodId: string): Promise<ActionResult> => {
      return withInFlight(`period:close:${periodId}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        const period = state.periods.find((item) => item.backendId === periodId);
        try {
          await client.periods.close(periodId);
          await runRefresh({
            periodKey: liveStateRef.current?.selectedPeriodId,
            silent: true,
          });
          toastRef.current({
            tone: 'success',
            title: 'Financial period closed',
            message: period
              ? `${period.label} is now closed. Reversals and corrections remain auditable.`
              : 'The financial period is now closed.',
          });
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, requireLiveState, runRefresh, withInFlight],
  );

  const createSavingsGoal = useCallback(
    (bucket: 'big' | 'emergency', targetPaise?: number | null): Promise<ActionResult> => {
      const key = createIdempotencyKey();
      return withInFlight(`savings:goal:create:${bucket}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        try {
          const body: { bucket: 'big' | 'emergency'; target?: string } = { bucket };
          if (targetPaise !== undefined && targetPaise !== null) {
            body.target = paiseToDecimalString(targetPaise);
          }
          await client.savings.createGoal(body, key);
          await refreshAfterWrite();
          toastRef.current({
            tone: 'success',
            title: bucket === 'big' ? 'Big Savings enabled' : 'Emergency Fund enabled',
            message:
              bucket === 'big'
                ? 'Set or edit a target whenever you are ready.'
                : 'Your no-target emergency cushion is ready for contributions.',
          });
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          const result = errorResult(error);
          toastRef.current({
            tone: 'error',
            title: 'Savings goal not created',
            message: result.error ?? 'That savings goal could not be created.',
          });
          return result;
        }
      });
    },
    [client, markStaleAfterFailure, refreshAfterWrite, requireLiveState, withInFlight],
  );

  const completeSetup = useCallback(
    (input: SetupInitializeInput, options?: MutationOptions): Promise<ActionResult> => {
      const key = options?.idempotencyKey ?? createIdempotencyKey();
      return withInFlight(`setup:${key}`, async () => {
        if (modeRef.current !== 'live') {
          return { ok: false, error: 'First-use setup is available in live mode only.' };
        }
        try {
          const savingsGoals: Record<string, unknown> = {};
          if (input.bigSavingsTargetPaise !== null) {
            savingsGoals.bigTarget = paiseToDecimalString(input.bigSavingsTargetPaise);
          }
          if (input.emergencyFund) savingsGoals.emergencyFund = true;
          const body: Record<string, unknown> = {
            periodKey: input.periodKey,
            openingBalance: paiseToDecimalString(input.openingBalancePaise),
            budgets: input.budgets.map((budget) => ({
              category: budget.category,
              limit: paiseToDecimalString(budget.limitPaise),
            })),
            savingsGoals,
            wishlist: input.wishlist.map((item) => ({
              name: item.name,
              price: paiseToDecimalString(item.pricePaise),
              ...(item.productUrl ? { productUrl: item.productUrl } : {}),
              artwork: item.artwork,
            })),
          };
          await client.setup.initialize(body, key);
          const refreshed = await runRefresh({ periodKey: input.periodKey, silent: false });
          if (!refreshed) {
            return {
              ok: false,
              error:
                'Your workspace was created, but the dashboard could not be loaded. Retry to refresh.',
            };
          }
          toastRef.current({
            tone: 'success',
            title: 'Workspace ready',
            message: 'Your opening period is set up. You can start tracking now.',
          });
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [client, markStaleAfterFailure, runRefresh, withInFlight],
  );

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>): Promise<ActionResult> => {
      return withInFlight(`me:preferences:${JSON.stringify(patch)}`, async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        try {
          const response = await client.me.update({ preferences: patch });
          const latest = liveStateRef.current;
          if (latest) {
            const mapped = mapUser(response.data);
            applyLiveState({
              ...latest,
              user: mapped.user,
              preferences: mapped.preferences,
            });
          }
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          const result = errorResult(error);
          toastRef.current({
            tone: 'error',
            title: 'Preference not saved',
            message: result.error ?? 'That preference could not be saved.',
          });
          return result;
        }
      });
    },
    [applyLiveState, client, markStaleAfterFailure, requireLiveState, withInFlight],
  );

  const updateProfile = useCallback(
    (
      patch: Pick<FinanceState['user'], 'fullName' | 'email' | 'college' | 'course'>,
    ): Promise<ActionResult> => {
      return withInFlight('me:profile', async () => {
        const state = requireLiveState();
        if (!state) return { ok: false, error: 'Live data is not ready yet.' };
        try {
          const response = await client.me.update({
            fullName: patch.fullName.trim(),
            email: patch.email.trim(),
            college: patch.college.trim(),
            course: patch.course.trim(),
          });
          const latest = liveStateRef.current;
          if (latest) {
            const mapped = mapUser(response.data);
            applyLiveState({
              ...latest,
              user: mapped.user,
              preferences: mapped.preferences,
            });
          }
          toastRef.current({
            tone: 'success',
            title: 'Profile updated',
            message: 'Saved to your local Financer database.',
          });
          return { ok: true };
        } catch (error) {
          markStaleAfterFailure(error);
          return errorResult(error);
        }
      });
    },
    [applyLiveState, client, markStaleAfterFailure, requireLiveState, withInFlight],
  );

  const setSelectedPeriod = useCallback(
    (periodId: string) => {
      const state = liveStateRef.current;
      if (!state || !state.periods.some((period) => period.id === periodId)) return;
      applyLiveState({ ...state, selectedPeriodId: periodId });
      // Revalidate the selected period's dashboard summary + analytics from the backend.
      void runRefresh({ periodKey: periodId, silent: true });
    },
    [applyLiveState, runRefresh],
  );

  return {
    mode,
    state: liveState,
    liveStatus,
    liveError,
    liveErrorCode,
    setupOwner,
    lastSyncedAt,
    isStale,
    isRefreshing,
    setMode,
    refreshLive,
    setSelectedPeriod,
    addTransaction,
    updateTransaction,
    reverseTransaction,
    correctTransaction,
    addContribution,
    withdrawEmergency,
    addDream,
    updateDream,
    removeDream,
    updateBigTarget,
    addBudget,
    updateBudgetLimit,
    createSavingsGoal,
    completeSetup,
    createPeriod,
    closePeriod,
    updatePreferences,
    updateProfile,
  };
}
