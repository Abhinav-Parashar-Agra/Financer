import { useCallback, useMemo, type ReactNode } from 'react';

import { FinanceContext, type FinanceContextValue } from '@/context/finance-context';
import { useDemoFinance } from '@/context/use-demo-finance';
import { useLiveFinance } from '@/context/use-live-finance';
import { DEMO_TODAY } from '@/data/demo/finance';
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
import { getCurrentPeriod, getPeriodById } from '@/utils/finance';

export function FinanceProvider({ children }: { children: ReactNode }) {
  const demo = useDemoFinance();
  const live = useLiveFinance();

  const mode = live.mode;
  const liveReady = mode === 'live' && live.state !== null;
  const state: FinanceState = liveReady && live.state ? live.state : demo.state;

  const selectedPeriod = liveReady
    ? getPeriodById(state, state.selectedPeriodId) ?? getCurrentPeriod(state)
    : demo.selectedPeriod;
  const currentPeriod = liveReady ? getCurrentPeriod(state) : demo.currentPeriod;
  const today = liveReady && state.today ? state.today : DEMO_TODAY;

  const setSelectedPeriod = useCallback(
    (periodId: string) => {
      if (mode === 'live') live.setSelectedPeriod(periodId);
      else demo.setSelectedPeriod(periodId);
    },
    [demo, live, mode],
  );

  const addTransaction = useCallback(
    (input: NewTransactionInput, options?: MutationOptions): Promise<AddTransactionResult> => {
      if (mode === 'live') return live.addTransaction(input, options);
      return Promise.resolve(demo.addTransaction(input));
    },
    [demo, live, mode],
  );

  const updateTransaction = useCallback(
    (id: string, patch: TransactionMetadataInput): Promise<ActionResult> => {
      if (mode === 'live') return live.updateTransaction(id, patch);
      return Promise.resolve({
        ok: false,
        error: 'Editing transaction details is available in live mode only.',
      });
    },
    [live, mode],
  );

  const reverseTransaction = useCallback(
    (id: string, reason: string, options?: MutationOptions): Promise<ActionResult> => {
      if (mode === 'live') return live.reverseTransaction(id, reason, options);
      return Promise.resolve({
        ok: false,
        error: 'Reversing transactions is available in live mode only.',
      });
    },
    [live, mode],
  );

  const correctTransaction = useCallback(
    (
      id: string,
      input: TransactionCorrectInput,
      options?: MutationOptions,
    ): Promise<ActionResult> => {
      if (mode === 'live') return live.correctTransaction(id, input, options);
      return Promise.resolve({
        ok: false,
        error: 'Correcting transactions is available in live mode only.',
      });
    },
    [live, mode],
  );

  const addContribution = useCallback(
    (input: ContributionInput, options?: MutationOptions): Promise<ActionResult> => {
      if (mode === 'live') return live.addContribution(input, options);
      return Promise.resolve(demo.addContribution(input));
    },
    [demo, live, mode],
  );

  const withdrawEmergency = useCallback(
    (input: WithdrawalInput, options?: MutationOptions): Promise<ActionResult> => {
      if (mode === 'live') return live.withdrawEmergency(input, options);
      return Promise.resolve(demo.withdrawEmergency(input));
    },
    [demo, live, mode],
  );

  const addDream = useCallback(
    (draft: DreamDraft): Promise<ActionResult> => {
      if (mode === 'live') return live.addDream(draft);
      return Promise.resolve(demo.addDream(draft));
    },
    [demo, live, mode],
  );

  const updateDream = useCallback(
    (id: string, draft: DreamDraft): Promise<ActionResult> => {
      if (mode === 'live') return live.updateDream(id, draft);
      return Promise.resolve(demo.updateDream(id, draft));
    },
    [demo, live, mode],
  );

  const removeDream = useCallback(
    (id: string, options?: MutationOptions): Promise<ActionResult> => {
      if (mode === 'live') return live.removeDream(id, options);
      return Promise.resolve(demo.removeDream(id));
    },
    [demo, live, mode],
  );

  const updateBigTarget = useCallback(
    (targetPaise: number): Promise<ActionResult> => {
      if (mode === 'live') return live.updateBigTarget(targetPaise);
      return Promise.resolve(demo.updateBigTarget(targetPaise));
    },
    [demo, live, mode],
  );

  const addBudget = useCallback(
    (category: BudgetCategory, limitPaise: number): Promise<ActionResult> => {
      if (mode === 'live') return live.addBudget(category, limitPaise);
      return Promise.resolve({
        ok: false,
        error: 'Creating budgets is available in live mode only.',
      });
    },
    [live, mode],
  );

  const updateBudgetLimit = useCallback(
    (budgetId: string, limitPaise: number): Promise<ActionResult> => {
      if (mode === 'live') return live.updateBudgetLimit(budgetId, limitPaise);
      return Promise.resolve(demo.updateBudgetLimit(budgetId, limitPaise));
    },
    [demo, live, mode],
  );

  const createSavingsGoal = useCallback(
    (bucket: 'big' | 'emergency', targetPaise?: number | null): Promise<ActionResult> => {
      if (mode === 'live') return live.createSavingsGoal(bucket, targetPaise);
      return Promise.resolve({
        ok: false,
        error: 'Creating savings goals is available in live mode only.',
      });
    },
    [live, mode],
  );

  const completeSetup = useCallback(
    (input: SetupInitializeInput, options?: MutationOptions): Promise<ActionResult> => {
      if (mode === 'live') return live.completeSetup(input, options);
      return Promise.resolve({
        ok: false,
        error: 'First-use setup is available in live mode only.',
      });
    },
    [live, mode],
  );

  const createPeriod = useCallback(
    (periodKey: string, openingBalancePaise: number): Promise<ActionResult> => {
      if (mode === 'live') return live.createPeriod(periodKey, openingBalancePaise);
      return Promise.resolve({
        ok: false,
        error: 'Opening financial periods is available in live mode only.',
      });
    },
    [live, mode],
  );

  const closePeriod = useCallback(
    (periodId: string): Promise<ActionResult> => {
      if (mode === 'live') return live.closePeriod(periodId);
      return Promise.resolve({
        ok: false,
        error: 'Closing financial periods is available in live mode only.',
      });
    },
    [live, mode],
  );

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>): Promise<ActionResult> => {
      if (mode === 'live') return live.updatePreferences(patch);
      demo.updatePreferences(patch);
      return Promise.resolve({ ok: true });
    },
    [demo, live, mode],
  );

  const updateProfile = useCallback(
    (patch: Pick<User, 'fullName' | 'email' | 'college' | 'course'>): Promise<ActionResult> => {
      if (mode === 'live') return live.updateProfile(patch);
      return Promise.resolve(demo.updateProfile(patch));
    },
    [demo, live, mode],
  );

  const resetDemo = useCallback(() => {
    if (mode === 'live') live.setMode('demo');
    demo.resetDemo();
  }, [demo, live, mode]);

  const value = useMemo<FinanceContextValue>(
    () => ({
      state,
      selectedPeriod,
      currentPeriod,
      today,
      mode,
      liveStatus: live.liveStatus,
      liveError: live.liveError,
      liveErrorCode: live.liveErrorCode,
      setupOwner: live.setupOwner,
      lastSyncedAt: live.lastSyncedAt,
      isStale: live.isStale,
      hasLiveSnapshot: live.state !== null,
      isRefreshing: live.isRefreshing,
      setMode: live.setMode,
      refreshLive: live.refreshLive,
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
      resetDemo,
    }),
    [
      state,
      selectedPeriod,
      currentPeriod,
      today,
      mode,
      live.liveStatus,
      live.liveError,
      live.liveErrorCode,
      live.setupOwner,
      live.lastSyncedAt,
      live.isStale,
      live.state,
      live.isRefreshing,
      live.setMode,
      live.refreshLive,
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
      resetDemo,
    ],
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}
