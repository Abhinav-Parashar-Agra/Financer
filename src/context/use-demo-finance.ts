import { useCallback, useReducer } from 'react';

import { useNotifications } from '@/context/notification-context';
import {
  BUDGET_APPROACHING_THRESHOLD,
  CATEGORY_META,
  isBudgetCategory,
  isIncomeCategory,
} from '@/data/demo/categories';
import { createInitialFinanceState, DEMO_TODAY } from '@/data/demo/finance';
import type {
  ActionResult,
  AddTransactionResult,
  BudgetCategory,
  ContributionInput,
  DreamDraft,
  FinanceState,
  FinancialPeriod,
  NewTransactionInput,
  SavingsBucketId,
  SavingsContribution,
  Transaction,
  Transfer,
  User,
  UserPreferences,
  WithdrawalInput,
} from '@/types/finance';
import {
  BUCKET_LABELS,
  getBucketBalances,
  getBucketGoal,
  getBudgetProgressForCategory,
  getCurrentBankBalance,
  getCurrentPeriod,
  getPeriodById,
} from '@/utils/finance';
import { periodIdForDateString } from '@/utils/financialPeriods';
import {
  formatINR,
  formatPercent,
  MAX_AMOUNT_PAISE,
  occurredAtFromDateInput,
} from '@/utils/format';

/* ── Reducer ─────────────────────────────────────────────────────────────── */

type FinanceAction =
  | { type: 'SET_PERIOD'; periodId: string }
  | { type: 'ADD_TRANSACTION'; transaction: Transaction }
  | {
      type: 'RECORD_CONTRIBUTION';
      contribution: SavingsContribution;
      transfer: Transfer;
      transaction: Transaction;
      dreamUpdate?: { goalId: string; savedPaise: number; purchaseStatus: 'saving' | 'ready' };
    }
  | {
      type: 'RECORD_WITHDRAWAL';
      contribution: SavingsContribution;
      transfer: Transfer;
      transaction: Transaction;
    }
  | {
      type: 'REMOVE_DREAM';
      id: string;
      contribution?: SavingsContribution;
      transfer?: Transfer;
      transaction?: Transaction;
    }
  | { type: 'ADD_DREAM'; item: FinanceState['wishlist'][number] }
  | { type: 'UPDATE_DREAM'; id: string; patch: Partial<FinanceState['wishlist'][number]> }
  | { type: 'UPDATE_BIG_TARGET'; targetPaise: number }
  | { type: 'UPDATE_BUDGET'; budgetId: string; limitPaise: number }
  | { type: 'UPDATE_PREFERENCES'; patch: Partial<UserPreferences> }
  | { type: 'UPDATE_PROFILE'; patch: Pick<User, 'fullName' | 'email' | 'college' | 'course'> }
  | { type: 'RESET' };

function financeReducer(state: FinanceState, action: FinanceAction): FinanceState {
  switch (action.type) {
    case 'SET_PERIOD':
      return { ...state, selectedPeriodId: action.periodId };
    case 'ADD_TRANSACTION':
      return { ...state, transactions: [...state.transactions, action.transaction] };
    case 'RECORD_CONTRIBUTION':
      return {
        ...state,
        transactions: [...state.transactions, action.transaction],
        contributions: [...state.contributions, action.contribution],
        transfers: [...state.transfers, action.transfer],
        wishlist: action.dreamUpdate
          ? state.wishlist.map((item) =>
              item.id === action.dreamUpdate?.goalId
                ? {
                    ...item,
                    savedPaise: action.dreamUpdate.savedPaise,
                    purchaseStatus: action.dreamUpdate.purchaseStatus,
                  }
                : item,
            )
          : state.wishlist,
      };
    case 'RECORD_WITHDRAWAL':
      return {
        ...state,
        transactions: [...state.transactions, action.transaction],
        contributions: [...state.contributions, action.contribution],
        transfers: [...state.transfers, action.transfer],
      };
    case 'REMOVE_DREAM':
      return {
        ...state,
        wishlist: state.wishlist.filter((item) => item.id !== action.id),
        transactions: action.transaction
          ? [...state.transactions, action.transaction]
          : state.transactions,
        contributions: action.contribution
          ? [...state.contributions, action.contribution]
          : state.contributions,
        transfers: action.transfer ? [...state.transfers, action.transfer] : state.transfers,
      };
    case 'ADD_DREAM':
      return { ...state, wishlist: [...state.wishlist, action.item] };
    case 'UPDATE_DREAM':
      return {
        ...state,
        wishlist: state.wishlist.map((item) =>
          item.id === action.id ? { ...item, ...action.patch } : item,
        ),
      };
    case 'UPDATE_BIG_TARGET':
      return {
        ...state,
        goals: state.goals.map((goal) =>
          goal.bucket === 'big' ? { ...goal, targetPaise: action.targetPaise } : goal,
        ),
      };
    case 'UPDATE_BUDGET':
      return {
        ...state,
        budgets: state.budgets.map((budget) =>
          budget.id === action.budgetId ? { ...budget, limitPaise: action.limitPaise } : budget,
        ),
      };
    case 'UPDATE_PREFERENCES':
      return { ...state, preferences: { ...state.preferences, ...action.patch } };
    case 'UPDATE_PROFILE':
      return { ...state, user: { ...state.user, ...action.patch } };
    case 'RESET':
      return createInitialFinanceState();
    default:
      return state;
  }
}

/* ── Helpers ─────────────────────────────────────────────────────────────── */

let idSequence = 0;
function nextId(prefix: string): string {
  idSequence += 1;
  return `${prefix}-${Date.now().toString(36)}-${idSequence}`;
}

function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isValidHttpUrl(value: string): boolean {
  if (value.length > 2048) return false;
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.hostname.length > 0 &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

function validateAmount(amountPaise: number): string | null {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    return 'Enter an amount greater than zero.';
  }
  if (amountPaise > MAX_AMOUNT_PAISE) {
    return 'That amount is larger than this demo allows (₹1,00,00,000 max).';
  }
  return null;
}

const STATUS_RANK: Record<string, number> = {
  normal: 0,
  approaching: 1,
  exhausted: 2,
  overspent: 3,
};

function validationCategoryError(type: 'credit' | 'debit', category: string): string | null {
  if (type === 'debit' && !isBudgetCategory(category)) {
    return 'Choose a spending category for this debit.';
  }
  if (type === 'credit' && !isIncomeCategory(category)) {
    return 'Choose an income category for this credit.';
  }
  return null;
}

export interface DemoFinanceValue {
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

export function useDemoFinance(): DemoFinanceValue {
  const [state, dispatch] = useReducer(financeReducer, undefined, createInitialFinanceState);
  const { pushToast, notify, resetNotifications } = useNotifications();

  const selectedPeriod = getPeriodById(state, state.selectedPeriodId) ?? getCurrentPeriod(state);
  const currentPeriod = getCurrentPeriod(state);

  const setSelectedPeriod = useCallback(
    (periodId: string) => {
      if (state.periods.some((period) => period.id === periodId)) {
        dispatch({ type: 'SET_PERIOD', periodId });
      }
    },
    [state.periods],
  );

  /** Current-period only: internal transfers must never alter historical snapshots. */
  const validateCurrentPeriodDate = useCallback(
    (date: string): { ok: true; periodId: string } | { ok: false; error: string } => {
      if (!isValidDateString(date)) {
        return { ok: false, error: 'Choose a valid date.' };
      }
      if (date > DEMO_TODAY) {
        return { ok: false, error: 'Date cannot be in the future for this demo.' };
      }
      const periodId = periodIdForDateString(date);
      if (periodId !== currentPeriod.id) {
        return {
          ok: false,
          error: `Savings movements can only be recorded in the current period (${currentPeriod.rangeLabel}).`,
        };
      }
      return { ok: true, periodId };
    },
    [currentPeriod],
  );

  const addContribution = useCallback(
    (input: ContributionInput): ActionResult => {
      const amountError = validateAmount(input.amountPaise);
      if (amountError) return { ok: false, error: amountError };

      const dateCheck = validateCurrentPeriodDate(input.date);
      if (!dateCheck.ok) return dateCheck;

      const bankBalance = getCurrentBankBalance(state);
      if (input.amountPaise > bankBalance) {
        return {
          ok: false,
          error: `Not enough bank balance. You have ${formatINR(bankBalance)} available.`,
        };
      }

      const buckets = getBucketBalances(state);
      const bucket: SavingsBucketId = input.bucket;
      let targetLabel: string = BUCKET_LABELS[bucket];
      let dreamUpdate:
        | { goalId: string; savedPaise: number; purchaseStatus: 'saving' | 'ready' }
        | undefined;
      let justFundedDreamName: string | null = null;

      if (bucket === 'big') {
        const goal = getBucketGoal(state, 'big');
        const target = goal.targetPaise ?? 0;
        const remaining = target - buckets.big;
        if (remaining <= 0) {
          return { ok: false, error: 'Big Savings is already fully funded.' };
        }
        if (input.amountPaise > remaining) {
          return {
            ok: false,
            error: `That's more than the ${formatINR(remaining)} left to fully fund Big Savings.`,
          };
        }
        targetLabel = 'Big Savings';
      } else if (bucket === 'dream') {
        const item = state.wishlist.find((dream) => dream.id === input.goalId);
        if (!item) {
          return { ok: false, error: 'Choose a dream to contribute to.' };
        }
        const remaining = item.pricePaise - item.savedPaise;
        if (remaining <= 0 || item.purchaseStatus === 'purchased') {
          return { ok: false, error: `${item.name} is already fully funded.` };
        }
        if (input.amountPaise > remaining) {
          return {
            ok: false,
            error: `That's more than the ${formatINR(remaining)} remaining for ${item.name}.`,
          };
        }
        targetLabel = item.name;
        const newSaved = item.savedPaise + input.amountPaise;
        const newStatus = newSaved >= item.pricePaise ? 'ready' : 'saving';
        dreamUpdate = { goalId: item.id, savedPaise: newSaved, purchaseStatus: newStatus };
        if (newStatus === 'ready' && item.purchaseStatus !== 'ready') {
          justFundedDreamName = item.name;
        }
      }

      const note = input.note.trim() || 'Savings contribution';
      const occurredAt = occurredAtFromDateInput(input.date, '12:00');
      const contribution: SavingsContribution = {
        id: nextId('con'),
        bucket,
        goalId: bucket === 'dream' ? input.goalId : undefined,
        amountPaise: input.amountPaise,
        kind: 'contribution',
        occurredAt,
        periodId: dateCheck.periodId,
        note,
      };
      const transactionId = nextId('tx');
      const transfer: Transfer = {
        id: nextId('tr'),
        transactionId,
        contributionId: contribution.id,
        from: 'bank',
        to: bucket,
        amountPaise: input.amountPaise,
        occurredAt,
        periodId: dateCheck.periodId,
        goalId: bucket === 'dream' ? input.goalId : undefined,
      };
      const transaction: Transaction = {
        id: transactionId,
        type: 'transfer',
        amountPaise: input.amountPaise,
        category: 'internal-transfer',
        description: bucket === 'dream' ? targetLabel : `${BUCKET_LABELS[bucket]} top-up`,
        counterparty: BUCKET_LABELS[bucket],
        occurredAt,
        periodId: dateCheck.periodId,
        accountId: state.account.id,
        transfer: {
          bucket,
          direction: 'to-savings',
          goalId: bucket === 'dream' ? input.goalId : undefined,
        },
        createdAt: occurredAt,
      };

      dispatch({
        type: 'RECORD_CONTRIBUTION',
        contribution,
        transfer,
        transaction,
        dreamUpdate,
      });

      if (justFundedDreamName && state.preferences.goalMilestones) {
        notify({
          kind: 'goal',
          title: `${justFundedDreamName} is fully funded`,
          message: `You've saved the full amount. It's ready whenever you decide to buy.`,
          href: '/dream-board',
        });
        pushToast({
          tone: 'success',
          title: 'Dream fully funded',
          message: `${justFundedDreamName} is ready when you are.`,
        });
      } else {
        pushToast({
          tone: 'success',
          title: 'Money moved to savings',
          message: `${formatINR(input.amountPaise)} added to ${targetLabel}.`,
        });
      }

      return { ok: true };
    },
    [notify, pushToast, state, validateCurrentPeriodDate],
  );

  const withdrawEmergency = useCallback(
    (input: WithdrawalInput): ActionResult => {
      const amountError = validateAmount(input.amountPaise);
      if (amountError) return { ok: false, error: amountError };

      const dateCheck = validateCurrentPeriodDate(input.date);
      if (!dateCheck.ok) return dateCheck;

      const note = input.note.trim();
      if (note.length < 3) {
        return { ok: false, error: 'Add a short reason for this withdrawal.' };
      }

      const buckets = getBucketBalances(state);
      if (input.amountPaise > buckets.emergency) {
        return {
          ok: false,
          error: `You can withdraw up to ${formatINR(buckets.emergency)} from Emergency Fund.`,
        };
      }

      const occurredAt = occurredAtFromDateInput(input.date, '12:00');
      const contribution: SavingsContribution = {
        id: nextId('con'),
        bucket: 'emergency',
        amountPaise: input.amountPaise,
        kind: 'withdrawal',
        occurredAt,
        periodId: dateCheck.periodId,
        note,
      };
      const transactionId = nextId('tx');
      const transfer: Transfer = {
        id: nextId('tr'),
        transactionId,
        contributionId: contribution.id,
        from: 'emergency',
        to: 'bank',
        amountPaise: input.amountPaise,
        occurredAt,
        periodId: dateCheck.periodId,
      };
      const transaction: Transaction = {
        id: transactionId,
        type: 'transfer',
        amountPaise: input.amountPaise,
        category: 'internal-transfer',
        description: 'Withdrawal from Emergency Fund',
        counterparty: state.account.name,
        occurredAt,
        periodId: dateCheck.periodId,
        accountId: state.account.id,
        transfer: { bucket: 'emergency', direction: 'from-savings' },
        createdAt: occurredAt,
      };

      dispatch({ type: 'RECORD_WITHDRAWAL', contribution, transfer, transaction });
      pushToast({
        tone: 'success',
        title: 'Withdrawal recorded',
        message: `${formatINR(input.amountPaise)} moved back to your bank account.`,
      });
      return { ok: true };
    },
    [pushToast, state, validateCurrentPeriodDate],
  );

  const addTransaction = useCallback(
    (input: NewTransactionInput): AddTransactionResult => {
      const period = getPeriodById(state, input.periodId);
      if (!period) {
        return { ok: false, error: 'That financial period is not available in this demo.' };
      }
      if (!isValidDateString(input.date)) {
        return { ok: false, error: 'Choose a valid date.' };
      }
      if (input.date < period.startDate || input.date > period.endDate) {
        return {
          ok: false,
          error: `Choose a date inside the selected period (${period.rangeLabel}).`,
        };
      }
      if (input.date > DEMO_TODAY) {
        return { ok: false, error: 'Date cannot be in the future for this demo.' };
      }

      if (input.type === 'transfer') {
        if (input.periodId !== currentPeriod.id || periodIdForDateString(input.date) !== currentPeriod.id) {
          return {
            ok: false,
            error: `Transfers to savings can only be recorded in the current period (${currentPeriod.rangeLabel}).`,
          };
        }
        const description = input.description.trim();
        if (description.length < 2) {
          return { ok: false, error: 'Add a short note for this transfer.' };
        }
        const result = addContribution({
          bucket: input.destination,
          goalId: input.destination === 'dream' ? input.goalId : undefined,
          amountPaise: input.amountPaise,
          date: input.date,
          note: description,
        });
        return { ...result, warnings: [] };
      }

      const amountError = validateAmount(input.amountPaise);
      if (amountError) return { ok: false, error: amountError };

      const categoryError = validationCategoryError(input.type, input.category);
      if (categoryError) return { ok: false, error: categoryError };

      const description = input.description.trim();
      if (description.length < 2) {
        return { ok: false, error: 'Add a short description (at least 2 characters).' };
      }
      const counterparty = input.counterparty.trim();
      if (counterparty.length < 2) {
        return {
          ok: false,
          error:
            input.type === 'credit'
              ? 'Add who sent this money.'
              : 'Add who received this payment.',
        };
      }

      const occurredAt = occurredAtFromDateInput(input.date, '12:00');
      const transaction: Transaction = {
        id: nextId('tx'),
        type: input.type,
        amountPaise: input.amountPaise,
        category: input.category,
        description,
        counterparty,
        occurredAt,
        periodId: input.periodId,
        accountId: state.account.id,
        createdAt: occurredAt,
      };

      const warnings: Array<{ title: string; message: string }> = [];

      if (input.type === 'debit' && isBudgetCategory(input.category)) {
        const category = input.category as BudgetCategory;
        const before = getBudgetProgressForCategory(state, input.periodId, category);
        if (before) {
          const afterSpent = before.spentPaise + input.amountPaise;
          const afterRatio =
            before.budget.limitPaise > 0 ? afterSpent / before.budget.limitPaise : 1;
          const afterStatus =
            afterSpent > before.budget.limitPaise
              ? 'overspent'
              : afterSpent === before.budget.limitPaise
                ? 'exhausted'
                : afterRatio >= BUDGET_APPROACHING_THRESHOLD
                  ? 'approaching'
                  : 'normal';

          const crossed =
            afterStatus !== 'normal' &&
            STATUS_RANK[afterStatus] > STATUS_RANK[before.status];

          if (crossed) {
            const label = CATEGORY_META[category].label;
            const limit = before.budget.limitPaise;
            let title = '';
            let message = '';
            if (afterStatus === 'approaching') {
              title = `${label} is nearing its limit`;
              message = `You've used ${formatPercent(afterRatio)} of your ${formatINR(limit)} budget. ${formatINR(limit - afterSpent)} is left for this period.`;
            } else if (afterStatus === 'exhausted') {
              title = `${label} budget is fully used`;
              message = `You've reached the ${formatINR(limit)} limit. New spending will still be recorded, but it will show as over budget.`;
            } else {
              title = `${label} is over budget`;
              message = `You're ${formatINR(afterSpent - limit)} over the ${formatINR(limit)} limit. The transaction was still accepted — Financer never blocks spending.`;
            }
            warnings.push({ title, message });
          }
        }
      }

      dispatch({ type: 'ADD_TRANSACTION', transaction });

      pushToast({
        tone: 'success',
        title: input.type === 'credit' ? 'Credit added' : 'Debit added',
        message: `${formatINR(input.amountPaise)} · ${description}`,
      });

      if (warnings.length > 0 && state.preferences.budgetAlerts) {
        for (const warning of warnings) {
          notify({ kind: 'budget', title: warning.title, message: warning.message, href: '/budgets' });
          pushToast({ tone: 'warning', title: warning.title, message: warning.message });
        }
      }

      return { ok: true, warnings };
    },
    [addContribution, currentPeriod.id, currentPeriod.rangeLabel, notify, pushToast, state],
  );

  const addDream = useCallback(
    (draft: DreamDraft): ActionResult => {
      const name = draft.name.trim();
      if (name.length < 2) return { ok: false, error: 'Give your dream a name.' };
      const priceError = validateAmount(draft.pricePaise);
      if (priceError) return { ok: false, error: priceError };
      const url = draft.productUrl?.trim();
      if (url && !isValidHttpUrl(url)) {
        return { ok: false, error: 'Product link must start with http:// or https://.' };
      }
      if (state.wishlist.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
        return { ok: false, error: 'You already have a dream with that name.' };
      }

      const item = {
        id: nextId('dream'),
        name,
        pricePaise: draft.pricePaise,
        savedPaise: 0,
        productUrl: url || undefined,
        artwork: draft.artwork,
        purchaseStatus: 'saving' as const,
        createdAt: new Date().toISOString(),
      };
      dispatch({ type: 'ADD_DREAM', item });
      pushToast({
        tone: 'success',
        title: 'Dream added',
        message: `Start saving for ${name} whenever you're ready.`,
      });
      return { ok: true };
    },
    [pushToast, state.wishlist],
  );

  const updateDream = useCallback(
    (id: string, draft: DreamDraft): ActionResult => {
      const existing = state.wishlist.find((item) => item.id === id);
      if (!existing) return { ok: false, error: 'That dream could not be found.' };
      const name = draft.name.trim();
      if (name.length < 2) return { ok: false, error: 'Give your dream a name.' };
      const priceError = validateAmount(draft.pricePaise);
      if (priceError) return { ok: false, error: priceError };
      const url = draft.productUrl?.trim();
      if (url && !isValidHttpUrl(url)) {
        return { ok: false, error: 'Product link must start with http:// or https://.' };
      }
      if (
        state.wishlist.some(
          (item) => item.id !== id && item.name.toLowerCase() === name.toLowerCase(),
        )
      ) {
        return { ok: false, error: 'You already have a dream with that name.' };
      }

      const purchaseStatus =
        existing.purchaseStatus === 'purchased'
          ? 'purchased'
          : existing.savedPaise >= draft.pricePaise
            ? 'ready'
            : 'saving';

      dispatch({
        type: 'UPDATE_DREAM',
        id,
        patch: {
          name,
          pricePaise: draft.pricePaise,
          productUrl: url || undefined,
          artwork: draft.artwork,
          purchaseStatus,
        },
      });
      pushToast({ tone: 'success', title: 'Dream updated', message: `${name} was saved in this tab.` });
      return { ok: true };
    },
    [pushToast, state.wishlist],
  );

  const removeDream = useCallback(
    (id: string): ActionResult => {
      const existing = state.wishlist.find((item) => item.id === id);
      if (!existing) return { ok: false, error: 'That dream could not be found.' };

      if (existing.savedPaise <= 0) {
        dispatch({ type: 'REMOVE_DREAM', id });
        pushToast({
          tone: 'info',
          title: 'Dream removed',
          message: `${existing.name} was removed from your board.`,
        });
        return { ok: true };
      }

      const dateCheck = validateCurrentPeriodDate(DEMO_TODAY);
      if (!dateCheck.ok) return dateCheck;

      const occurredAt = occurredAtFromDateInput(DEMO_TODAY, '12:00');
      const contribution: SavingsContribution = {
        id: nextId('con'),
        bucket: 'dream',
        goalId: id,
        amountPaise: existing.savedPaise,
        kind: 'withdrawal',
        occurredAt,
        periodId: dateCheck.periodId,
        note: 'Dream removed — savings returned to bank',
      };
      const transactionId = nextId('tx');
      const transfer: Transfer = {
        id: nextId('tr'),
        transactionId,
        contributionId: contribution.id,
        from: 'dream',
        to: 'bank',
        amountPaise: existing.savedPaise,
        occurredAt,
        periodId: dateCheck.periodId,
        goalId: id,
      };
      const transaction: Transaction = {
        id: transactionId,
        type: 'transfer',
        amountPaise: existing.savedPaise,
        category: 'internal-transfer',
        description: 'Withdrawal from Dream Savings',
        counterparty: state.account.name,
        occurredAt,
        periodId: dateCheck.periodId,
        accountId: state.account.id,
        transfer: { bucket: 'dream', direction: 'from-savings', goalId: id },
        createdAt: occurredAt,
      };

      dispatch({ type: 'REMOVE_DREAM', id, contribution, transfer, transaction });
      pushToast({
        tone: 'success',
        title: 'Dream removed',
        message: `${formatINR(existing.savedPaise)} returned to your bank account.`,
      });
      return { ok: true };
    },
    [pushToast, state.account.id, state.account.name, state.wishlist, validateCurrentPeriodDate],
  );

  const updateBigTarget = useCallback(
    (targetPaise: number): ActionResult => {
      const amountError = validateAmount(targetPaise);
      if (amountError) return { ok: false, error: amountError };
      const current = getBucketBalances(state).big;
      if (targetPaise <= current) {
        return {
          ok: false,
          error: `Set a target above the ${formatINR(current)} you've already saved.`,
        };
      }
      dispatch({ type: 'UPDATE_BIG_TARGET', targetPaise });
      pushToast({
        tone: 'success',
        title: 'Big Savings target updated',
        message: `New target: ${formatINR(targetPaise)}.`,
      });
      return { ok: true };
    },
    [pushToast, state],
  );

  const updateBudgetLimit = useCallback(
    (budgetId: string, limitPaise: number): ActionResult => {
      const existing = state.budgets.find((budget) => budget.id === budgetId);
      if (!existing) return { ok: false, error: 'That budget could not be found.' };
      const amountError = validateAmount(limitPaise);
      if (amountError) return { ok: false, error: amountError };
      dispatch({ type: 'UPDATE_BUDGET', budgetId, limitPaise });
      pushToast({
        tone: 'success',
        title: 'Budget updated',
        message: `${CATEGORY_META[existing.category].label} limit is now ${formatINR(limitPaise)}.`,
      });
      return { ok: true };
    },
    [pushToast, state.budgets],
  );

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    dispatch({ type: 'UPDATE_PREFERENCES', patch });
  }, []);

  const updateProfile = useCallback(
    (patch: Pick<User, 'fullName' | 'email' | 'college' | 'course'>): ActionResult => {
      const fullName = patch.fullName.trim();
      const email = patch.email.trim().toLowerCase();
      if (fullName.length < 2) return { ok: false, error: 'Enter your display name.' };
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { ok: false, error: 'Enter a valid email address.' };
      }
      dispatch({
        type: 'UPDATE_PROFILE',
        patch: {
          fullName,
          email,
          college: patch.college.trim(),
          course: patch.course.trim(),
        },
      });
      pushToast({
        tone: 'success',
        title: 'Profile updated',
        message: 'Changes stay in this tab until you refresh.',
      });
      return { ok: true };
    },
    [pushToast],
  );

  const resetDemo = useCallback(() => {
    dispatch({ type: 'RESET' });
    resetNotifications();
    pushToast({
      tone: 'success',
      title: 'Demo data reset',
      message: 'Everything is back to the original fictional sample.',
    });
  }, [pushToast, resetNotifications]);

  return {
    state,
    selectedPeriod,
    currentPeriod,
    setSelectedPeriod,
    addTransaction,
    addContribution,
    withdrawEmergency,
    addDream,
    updateDream,
    removeDream,
    updateBigTarget,
    updateBudgetLimit,
    updatePreferences,
    updateProfile,
    resetDemo,
  };
}
