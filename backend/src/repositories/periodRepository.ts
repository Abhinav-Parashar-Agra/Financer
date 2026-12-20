import type { FinancialPeriod, Prisma } from '../generated/prisma/client.js';
import type { Db } from './types.js';

export async function listPeriodsByUser(db: Db, userId: string): Promise<FinancialPeriod[]> {
  return db.financialPeriod.findMany({
    where: { userId },
    orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
  });
}

export async function findPeriodById(
  db: Db,
  userId: string,
  id: string,
): Promise<FinancialPeriod | null> {
  return db.financialPeriod.findFirst({ where: { id, userId } });
}

export async function findPeriodByKey(
  db: Db,
  userId: string,
  periodKey: string,
): Promise<FinancialPeriod | null> {
  return db.financialPeriod.findUnique({ where: { userId_periodKey: { userId, periodKey } } });
}

export async function findLatestPeriod(db: Db, userId: string): Promise<FinancialPeriod | null> {
  return db.financialPeriod.findFirst({
    where: { userId },
    orderBy: [{ startDate: 'desc' }, { id: 'desc' }],
  });
}

export async function findOverlappingPeriod(
  db: Db,
  userId: string,
  startDate: Date,
  endDate: Date,
): Promise<FinancialPeriod | null> {
  return db.financialPeriod.findFirst({
    where: {
      userId,
      startDate: { lte: endDate },
      endDate: { gte: startDate },
    },
  });
}

export interface CreatePeriodData {
  userId: string;
  periodKey: string;
  startDate: Date;
  endDate: Date;
  openingBankBalancePaise: bigint;
}

export async function createPeriod(db: Db, data: CreatePeriodData): Promise<FinancialPeriod> {
  return db.financialPeriod.create({ data });
}

export async function setPeriodClosed(
  db: Db,
  userId: string,
  id: string,
  closedAt: Date,
): Promise<FinancialPeriod> {
  return db.financialPeriod.update({
    where: { id, userId },
    data: { status: 'CLOSED', closedAt },
  });
}

export async function lockPeriod(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM financial_periods
    WHERE id = ${id}::uuid AND user_id = ${userId}::uuid
    FOR UPDATE
  `;
  return rows.length > 0;
}

/** Lock several periods in deterministic order. */
export async function lockPeriods(
  tx: Prisma.TransactionClient,
  userId: string,
  ids: readonly string[],
): Promise<void> {
  const ordered = [...new Set(ids)].sort();
  for (const id of ordered) {
    await lockPeriod(tx, userId, id);
  }
}
