import { createContext, useContext } from 'react';

import type {
  ActionResult,
  AddTransactionResult,
  ContributionInput,
  DreamDraft,
  FinanceState,
  FinancialPeriod,
  NewTransactionInput,
  User,
  UserPreferences,
  WithdrawalInput,
} from '@/types/finance';

export interface FinanceContextValue {
  state: FinanceState;
  selectedPeriod: FinancialPeriod;
  currentPeriod: FinancialPeriod;
  setSelectedPeriod: (periodId: string) => void;
  addTransaction: (input: NewTransactionInput) => AddTransactionResult;
  addContribution: (input: ContributionInput) => ActionResult;
  withdrawEmergency: (input: WithdrawalInput) => ActionResult;
  addDream: (draft: DreamDraft) => ActionResult;
  updateDream: (id: string, draft: DreamDraft) => ActionResult;
  removeDream: (id: string) => ActionResult;
  updateBigTarget: (targetPaise: number) => ActionResult;
  updateBudgetLimit: (budgetId: string, limitPaise: number) => ActionResult;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  updateProfile: (patch: Pick<User, 'fullName' | 'email' | 'college' | 'course'>) => ActionResult;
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
