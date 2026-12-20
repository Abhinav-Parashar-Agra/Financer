/**
 * API serializers. Every BigInt is formatted to a decimal string here; no
 * Prisma row or BigInt ever reaches `res.json` directly.
 */
import type {
  AuditEvent,
  FinancialAccount,
  FinancialPeriod,
  SavingsContribution,
  TransactionCategory,
  User,
} from '../generated/prisma/client.js';
import type { BudgetWithCategory } from '../repositories/budgetRepository.js';
import type { GoalWithWishlist, TransferWithRelations } from '../repositories/savingsRepository.js';
import type { TransactionWithRelations } from '../repositories/transactionRepository.js';
import type { WishlistWithGoal } from '../repositories/wishlistRepository.js';
import type { BudgetState } from '../utils/budget.js';
import { fromDateOnly, periodLabel, periodRangeLabel } from '../utils/dates.js';
import { formatPaise } from '../utils/money.js';

export function toUserDto(user: User) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    college: user.college,
    course: user.course,
    currency: user.currency,
    timezone: user.timezone,
    preferences: {
      budgetAlerts: user.budgetAlerts,
      goalMilestones: user.goalMilestones,
      reduceMotion: user.reduceMotion,
    },
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export function toCategoryDto(category: TransactionCategory) {
  return {
    id: category.id,
    slug: category.slug,
    name: category.name,
    kind: category.kind.toLowerCase() as 'expense' | 'income' | 'transfer',
    isSystem: category.isSystem,
  };
}

export function toPeriodDto(period: FinancialPeriod) {
  return {
    id: period.id,
    periodKey: period.periodKey,
    label: periodLabel(period.periodKey),
    rangeLabel: periodRangeLabel(period.periodKey),
    startDate: fromDateOnly(period.startDate),
    endDate: fromDateOnly(period.endDate),
    openingBankBalance: formatPaise(period.openingBankBalancePaise),
    status: period.status.toLowerCase() as 'open' | 'closed',
    closedAt: period.closedAt ? period.closedAt.toISOString() : null,
    createdAt: period.createdAt.toISOString(),
    updatedAt: period.updatedAt.toISOString(),
  };
}

export interface PeriodTotalsPaise {
  creditsPaise: bigint;
  debitsPaise: bigint;
  transfersToSavingsPaise: bigint;
  transfersFromSavingsPaise: bigint;
}

export interface BankStatePaise {
  totals: PeriodTotalsPaise & { netTransfersPaise: bigint };
  balancePaise: bigint;
  isNegative: boolean;
}

export function toBankBalanceDto(
  period: Pick<FinancialPeriod, 'id' | 'periodKey' | 'openingBankBalancePaise'>,
  state: BankStatePaise,
) {
  return {
    periodId: period.id,
    periodKey: period.periodKey,
    openingBalance: formatPaise(period.openingBankBalancePaise),
    credits: formatPaise(state.totals.creditsPaise),
    debits: formatPaise(state.totals.debitsPaise),
    transfersToSavings: formatPaise(state.totals.transfersToSavingsPaise),
    transfersFromSavings: formatPaise(state.totals.transfersFromSavingsPaise),
    netTransfers: formatPaise(state.totals.netTransfersPaise),
    balance: formatPaise(state.balancePaise),
    isNegative: state.isNegative,
  };
}

export function toTransactionDto(tx: TransactionWithRelations) {
  const transfer =
    tx.type === 'TRANSFER' && tx.internalTransfer
      ? {
          id: tx.internalTransfer.id,
          bucket: tx.internalTransfer.goal.bucket.toLowerCase() as 'dream' | 'big' | 'emergency',
          direction:
            tx.transferDirection === 'FROM_SAVINGS'
              ? ('from-savings' as const)
              : ('to-savings' as const),
          goalId: tx.internalTransfer.goalId,
          fromAccountId: tx.internalTransfer.fromAccountId,
          toAccountId: tx.internalTransfer.toAccountId,
        }
      : null;

  return {
    id: tx.id,
    type: tx.type.toLowerCase() as 'credit' | 'debit' | 'transfer',
    status: tx.status.toLowerCase() as 'posted' | 'reversed' | 'reversal',
    amount: formatPaise(tx.amountPaise),
    category: tx.category.slug,
    categoryId: tx.categoryId,
    categoryLabel: tx.category.name,
    description: tx.description,
    counterparty: tx.counterparty,
    date: fromDateOnly(tx.transactionDate),
    periodId: tx.periodId,
    periodKey: tx.period.periodKey,
    periodLabel: periodLabel(tx.period.periodKey),
    accountId: tx.accountId,
    transfer,
    reversalOfId: tx.reversalOfId,
    reversedByTransactionId: tx.reversal?.id ?? null,
    correctsTransactionId: tx.correctsTransactionId,
    correctedByTransactionId: tx.correctedTransaction?.id ?? null,
    idempotencyKey: tx.idempotencyKey,
    createdAt: tx.createdAt.toISOString(),
    updatedAt: tx.updatedAt.toISOString(),
  };
}

export function toBudgetDto(budget: BudgetWithCategory, state: BudgetState) {
  return {
    id: budget.id,
    periodId: budget.periodId,
    category: budget.category.slug,
    categoryId: budget.categoryId,
    categoryLabel: budget.category.name,
    limit: formatPaise(budget.limitPaise),
    spent: formatPaise(state.spentPaise),
    remaining: formatPaise(state.remainingPaise),
    percentageUsed: state.percentageUsed,
    ratio: state.ratio,
    status: state.status,
    warningLevel: state.warningLevel,
    overspentBy: formatPaise(state.overspentByPaise),
    warning: state.warning,
    createdAt: budget.createdAt.toISOString(),
    updatedAt: budget.updatedAt.toISOString(),
  };
}

/** Display-only progress in basis points, clamped to 100%. */
function clampedProgressPercentage(part: bigint, whole: bigint): number {
  if (whole <= 0n || part <= 0n) return 0;
  const basisPoints = (part * 10000n) / whole;
  const clamped = basisPoints > 10000n ? 10000n : basisPoints;
  return Number(clamped) / 100;
}

export function toGoalDto(goal: GoalWithWishlist, balancePaise: bigint) {
  const target = goal.targetAmountPaise;
  const remainingToTarget = target === null ? null : target > balancePaise ? target - balancePaise : 0n;
  return {
    id: goal.id,
    accountId: goal.accountId,
    bucket: goal.bucket.toLowerCase() as 'dream' | 'big' | 'emergency',
    title: goal.title,
    status: goal.status.toLowerCase() as 'active' | 'achieved' | 'archived',
    target: target === null ? null : formatPaise(target),
    balance: formatPaise(balancePaise),
    remainingToTarget: remainingToTarget === null ? null : formatPaise(remainingToTarget),
    progressPercentage: target === null ? null : clampedProgressPercentage(balancePaise, target),
    isFullyFunded: target !== null && balancePaise >= target,
    wishlistItemId: goal.wishlistItem?.id ?? null,
    accountStatus: goal.account.status.toLowerCase() as 'active' | 'archived',
    createdAt: goal.createdAt.toISOString(),
    updatedAt: goal.updatedAt.toISOString(),
  };
}

export function toWishlistDto(item: WishlistWithGoal, savedPaise: bigint) {
  const remaining = item.pricePaise > savedPaise ? item.pricePaise - savedPaise : 0n;
  return {
    id: item.id,
    goalId: item.goalId,
    accountId: item.goal.accountId,
    name: item.name,
    price: formatPaise(item.pricePaise),
    saved: formatPaise(savedPaise),
    remaining: formatPaise(remaining),
    progressPercentage: clampedProgressPercentage(savedPaise, item.pricePaise),
    productUrl: item.productUrl,
    artwork: item.artwork.toLowerCase(),
    purchaseStatus: item.purchaseStatus.toLowerCase() as 'saving' | 'ready' | 'purchased',
    goalStatus: item.goal.status.toLowerCase() as 'active' | 'achieved' | 'archived',
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    purchasedAt: item.purchasedAt ? item.purchasedAt.toISOString() : null,
  };
}

export function toAccountDto(
  account: FinancialAccount,
  balancePaise: bigint,
  asOf?: { periodId: string; periodKey: string } | null,
) {
  return {
    id: account.id,
    name: account.name,
    type: account.type.toLowerCase() as
      | 'bank'
      | 'savings_dream'
      | 'savings_big'
      | 'savings_emergency',
    status: account.status.toLowerCase() as 'active' | 'archived',
    currency: account.currency,
    institutionLabel: account.institutionLabel,
    balance: formatPaise(balancePaise),
    isNegative: balancePaise < 0n,
    asOfPeriodId: asOf?.periodId ?? null,
    asOfPeriodKey: asOf?.periodKey ?? null,
    createdAt: account.createdAt.toISOString(),
    updatedAt: account.updatedAt.toISOString(),
  };
}

export function toContributionDto(contribution: SavingsContribution) {
  return {
    id: contribution.id,
    accountId: contribution.accountId,
    goalId: contribution.goalId,
    periodId: contribution.periodId,
    transactionId: contribution.transactionId,
    kind: contribution.kind.toLowerCase() as 'contribution' | 'withdrawal',
    amount: formatPaise(contribution.amountPaise),
    date: fromDateOnly(contribution.contributionDate),
    note: contribution.note,
    createdAt: contribution.createdAt.toISOString(),
  };
}

export function toTransferDto(transfer: TransferWithRelations) {
  return {
    id: transfer.id,
    transactionId: transfer.transactionId,
    contributionId: transfer.contributionId,
    periodId: transfer.periodId,
    goalId: transfer.goalId,
    bucket: transfer.goal.bucket.toLowerCase() as 'dream' | 'big' | 'emergency',
    direction:
      transfer.transaction.transferDirection === 'FROM_SAVINGS'
        ? ('from-savings' as const)
        : ('to-savings' as const),
    amount: formatPaise(transfer.amountPaise),
    date: fromDateOnly(transfer.transferDate),
    note: transfer.contribution.note,
    transactionStatus: transfer.transaction.status.toLowerCase() as 'posted' | 'reversed' | 'reversal',
    fromAccount: {
      id: transfer.fromAccount.id,
      name: transfer.fromAccount.name,
      type: transfer.fromAccount.type.toLowerCase(),
    },
    toAccount: {
      id: transfer.toAccount.id,
      name: transfer.toAccount.name,
      type: transfer.toAccount.type.toLowerCase(),
    },
    reversalOfTransferId: transfer.reversalOfTransferId,
    createdAt: transfer.createdAt.toISOString(),
  };
}

export function toAuditEventDto(event: AuditEvent) {
  return {
    id: event.id,
    action: event.action,
    entityType: event.entityType,
    entityId: event.entityId,
    metadata: event.metadata,
    requestId: event.requestId,
    createdAt: event.createdAt.toISOString(),
  };
}

export function toBucketBalancesDto(balances: {
  dreamPaise: bigint;
  bigPaise: bigint;
  emergencyPaise: bigint;
  totalPaise: bigint;
}) {
  return {
    dream: formatPaise(balances.dreamPaise),
    big: formatPaise(balances.bigPaise),
    emergency: formatPaise(balances.emergencyPaise),
    total: formatPaise(balances.totalPaise),
  };
}
