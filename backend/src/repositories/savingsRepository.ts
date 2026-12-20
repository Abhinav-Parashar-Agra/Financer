import {
  Prisma,
  type FinancialAccount,
  type SavingsGoal,
  type SavingsGoalStatus,
  type WishlistItem,
} from '../generated/prisma/client.js';
import type { Db } from './types.js';

export type GoalWithAccount = SavingsGoal & { account: FinancialAccount };
export type GoalWithWishlist = GoalWithAccount & { wishlistItem: WishlistItem | null };

export async function listGoalsByUser(db: Db, userId: string): Promise<GoalWithWishlist[]> {
  return db.savingsGoal.findMany({
    where: { userId },
    include: { account: true, wishlistItem: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
}

export async function findGoalById(
  db: Db,
  userId: string,
  id: string,
): Promise<GoalWithWishlist | null> {
  return db.savingsGoal.findFirst({
    where: { id, userId },
    include: { account: true, wishlistItem: true },
  });
}

export async function findGoalByBucket(
  db: Db,
  userId: string,
  bucket: 'BIG' | 'EMERGENCY',
): Promise<GoalWithWishlist | null> {
  return db.savingsGoal.findFirst({
    where: { userId, bucket },
    include: { account: true, wishlistItem: true },
  });
}

export async function lockGoal(
  tx: Prisma.TransactionClient,
  userId: string,
  goalId: string,
): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM savings_goals
    WHERE id = ${goalId}::uuid AND user_id = ${userId}::uuid
    FOR UPDATE
  `;
  return rows.length > 0;
}

export async function updateGoal(
  db: Db,
  userId: string,
  id: string,
  data: { title?: string; targetAmountPaise?: bigint | null; status?: SavingsGoalStatus },
): Promise<GoalWithWishlist> {
  const existing = await db.savingsGoal.findFirst({ where: { id, userId }, select: { id: true } });
  if (!existing) throw new Error('Savings goal not found for update');
  return db.savingsGoal.update({
    where: { id },
    data,
    include: { account: true, wishlistItem: true },
  });
}

export interface CreateContributionData {
  userId: string;
  accountId: string;
  goalId: string;
  periodId: string;
  transactionId: string;
  kind: 'CONTRIBUTION' | 'WITHDRAWAL';
  amountPaise: bigint;
  contributionDate: Date;
  note: string;
}

export async function createContribution(db: Db, data: CreateContributionData) {
  return db.savingsContribution.create({ data });
}

export interface CreateTransferData {
  userId: string;
  transactionId: string;
  contributionId: string;
  periodId: string;
  goalId: string;
  fromAccountId: string;
  toAccountId: string;
  amountPaise: bigint;
  transferDate: Date;
  reversalOfTransferId?: string | null;
}

export async function createTransfer(db: Db, data: CreateTransferData) {
  return db.internalTransfer.create({ data });
}

export const transferInclude = {
  goal: true,
  fromAccount: true,
  toAccount: true,
  contribution: true,
  transaction: { include: { category: true, period: true } },
  reversalOfTransfer: { select: { id: true } },
} satisfies Prisma.InternalTransferInclude;

export type TransferWithRelations = Prisma.InternalTransferGetPayload<{
  include: typeof transferInclude;
}>;

export async function findTransferById(
  db: Db,
  userId: string,
  id: string,
): Promise<TransferWithRelations | null> {
  return db.internalTransfer.findFirst({
    where: { id, userId },
    include: transferInclude,
  });
}

export interface TransferListFilters {
  bucket?: 'DREAM' | 'BIG' | 'EMERGENCY';
  direction?: 'TO_SAVINGS' | 'FROM_SAVINGS';
  goalId?: string;
  periodId?: string;
  limit?: number;
  offset?: number;
}

export async function listTransfers(
  db: Db,
  userId: string,
  filters: TransferListFilters,
): Promise<{ items: TransferWithRelations[]; total: number }> {
  const where: Prisma.InternalTransferWhereInput = { userId };
  if (filters.bucket) where.goal = { bucket: filters.bucket };
  if (filters.goalId) where.goalId = filters.goalId;
  if (filters.periodId) where.periodId = filters.periodId;
  if (filters.direction) where.transaction = { transferDirection: filters.direction };

  const [items, total] = await Promise.all([
    db.internalTransfer.findMany({
      where,
      include: transferInclude,
      orderBy: [{ transferDate: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      take: filters.limit ?? 50,
      skip: filters.offset ?? 0,
    }),
    db.internalTransfer.count({ where }),
  ]);
  return { items, total };
}

/** Net savings balance (contributions − withdrawals) for one savings account. */
export async function getAccountSavingsBalance(
  db: Db,
  userId: string,
  accountId: string,
): Promise<bigint> {
  const groups = await db.savingsContribution.groupBy({
    by: ['kind'],
    where: { userId, accountId },
    _sum: { amountPaise: true },
  });
  let net = 0n;
  for (const group of groups) {
    const sum = group._sum.amountPaise ?? 0n;
    net += group.kind === 'CONTRIBUTION' ? sum : -sum;
  }
  return net;
}

/** Net savings balance (contributions − withdrawals) for one goal. */
export async function getGoalSavingsBalance(
  db: Db,
  userId: string,
  goalId: string,
): Promise<bigint> {
  const groups = await db.savingsContribution.groupBy({
    by: ['kind'],
    where: { userId, goalId },
    _sum: { amountPaise: true },
  });
  let net = 0n;
  for (const group of groups) {
    const sum = group._sum.amountPaise ?? 0n;
    net += group.kind === 'CONTRIBUTION' ? sum : -sum;
  }
  return net;
}

export interface SavingsBucketBalancesPaise {
  dreamPaise: bigint;
  bigPaise: bigint;
  emergencyPaise: bigint;
  totalPaise: bigint;
}

/** Independent balances of the three savings buckets, derived from contribution records. */
export async function getBucketBalances(db: Db, userId: string): Promise<SavingsBucketBalancesPaise> {
  const [goals, groups] = await Promise.all([
    db.savingsGoal.findMany({ where: { userId }, select: { id: true, bucket: true } }),
    db.savingsContribution.groupBy({
      by: ['goalId', 'kind'],
      where: { userId },
      _sum: { amountPaise: true },
    }),
  ]);

  const bucketByGoal = new Map(goals.map((goal) => [goal.id, goal.bucket]));
  let dreamPaise = 0n;
  let bigPaise = 0n;
  let emergencyPaise = 0n;

  for (const group of groups) {
    const bucket = bucketByGoal.get(group.goalId);
    if (!bucket) continue;
    const sum = group._sum.amountPaise ?? 0n;
    const signed = group.kind === 'CONTRIBUTION' ? sum : -sum;
    if (bucket === 'DREAM') dreamPaise += signed;
    else if (bucket === 'BIG') bigPaise += signed;
    else emergencyPaise += signed;
  }

  return {
    dreamPaise,
    bigPaise,
    emergencyPaise,
    totalPaise: dreamPaise + bigPaise + emergencyPaise,
  };
}
