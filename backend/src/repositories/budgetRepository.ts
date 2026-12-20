import type { Budget, Prisma, TransactionCategory } from '../generated/prisma/client.js';
import type { Db } from './types.js';

export type BudgetWithCategory = Budget & { category: TransactionCategory };

export async function listBudgetsByPeriod(
  db: Db,
  userId: string,
  periodId: string,
): Promise<BudgetWithCategory[]> {
  return db.budget.findMany({
    where: { userId, periodId },
    include: { category: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
}

export async function findBudgetById(
  db: Db,
  userId: string,
  id: string,
): Promise<BudgetWithCategory | null> {
  return db.budget.findFirst({
    where: { id, userId },
    include: { category: true },
  });
}

export async function findBudgetForCategory(
  db: Db,
  userId: string,
  periodId: string,
  categoryId: string,
): Promise<BudgetWithCategory | null> {
  return db.budget.findUnique({
    where: { userId_periodId_categoryId: { userId, periodId, categoryId } },
    include: { category: true },
  });
}

export interface CreateBudgetData {
  userId: string;
  periodId: string;
  categoryId: string;
  limitPaise: bigint;
}

export async function createBudget(db: Db, data: CreateBudgetData): Promise<BudgetWithCategory> {
  return db.budget.create({ data, include: { category: true } });
}

export async function updateBudgetLimit(
  db: Db,
  userId: string,
  id: string,
  limitPaise: bigint,
): Promise<BudgetWithCategory> {
  const existing = await db.budget.findFirst({ where: { id, userId }, select: { id: true } });
  if (!existing) throw new Error('Budget not found for update');
  return db.budget.update({
    where: { id },
    data: { limitPaise },
    include: { category: true },
  });
}

/** Lock a specific budget row for the rest of the transaction. */
export async function lockBudgetByPeriodCategory(
  tx: Prisma.TransactionClient,
  userId: string,
  periodId: string,
  categoryId: string,
): Promise<string | null> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM budgets
    WHERE user_id = ${userId}::uuid
      AND period_id = ${periodId}::uuid
      AND category_id = ${categoryId}::uuid
    FOR UPDATE
  `;
  return rows[0]?.id ?? null;
}

/** Lock several budgets in deterministic order (used by transaction correction). */
export async function lockBudgetsByIds(
  tx: Prisma.TransactionClient,
  userId: string,
  budgetIds: readonly string[],
): Promise<void> {
  const ordered = [...new Set(budgetIds)].sort();
  for (const id of ordered) {
    await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM budgets
      WHERE id = ${id}::uuid AND user_id = ${userId}::uuid
      FOR UPDATE
    `;
  }
}
