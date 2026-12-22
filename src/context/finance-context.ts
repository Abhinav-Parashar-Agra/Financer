import { createContext, useContext } from 'react';

import type {
  ActionResult,
  AddTransactionResult,
  BudgetCategory,
  ContributionInput,
  DreamDraft,
  FinanceDataSource,
  FinanceState,
  FinancialPeriod,
  MutationOptions,
  NewTransactionInput,
  SetupInitializeInput,
  TransactionCorrectInput,
  TransactionMetadataInput,
  User,
  UserPreferences,
  WithdrawalInput,
} from '@/types/finance';

export type FinanceMode = FinanceDataSource;

export type LiveDataStatus =
  | 'idle'
  | 'connecting'
  | 'ready'
  | 'unauthorized'
  | 'empty'
  | 'unavailable'
  | 'offline'
  | 'error';

export interface FinanceContextValue {
  state: FinanceState;
  selectedPeriod: FinancialPeriod;
  currentPeriod: FinancialPeriod;
  /** Today in the active data source's timezone. */
  today: string;
  /** Active data source: in-memory demo sample or backend-confirmed live API. */
  mode: FinanceMode;
  liveStatus: LiveDataStatus;
  liveError: string | null;
  liveErrorCode: string | null;
  /** Local owner profile for the empty workspace setup screen (live only). */
  setupOwner: User | null;
  /** ISO timestamp of the last fully confirmed live snapshot. */
  lastSyncedAt: string | null;
  /** True when the last live refresh failed and displayed live data is not confirmed current. */
  isStale: boolean;
  /** True only when live mode has a loaded backend snapshot to display. */
  hasLiveSnapshot: boolean;
  /** True while a live refresh is in flight (initial connect or manual/after-write refresh). */
  isRefreshing: boolean;
  setMode: (mode: FinanceMode) => void;
  refreshLive: () => Promise<boolean>;
  setSelectedPeriod: (periodId: string) => void;
  addTransaction: (input: NewTransactionInput, options?: MutationOptions) => Promise<AddTransactionResult>;
  updateTransaction: (
    id: string,
    patch: TransactionMetadataInput,
  ) => Promise<ActionResult>;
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
    patch: Pick<User, 'fullName' | 'email' | 'college' | 'course'>,
  ) => Promise<ActionResult>;
  resetDemo: () => void;
}

export const FinanceContext = createContext<FinanceContextValue | null>(null);

export function useFinance(): FinanceContextValue {
  const context = useContext(FinanceContext);
  if (!context) {
    throw new Error('useFinance must be used inside <FinanceProvider>.');
  }
  return context;
}
