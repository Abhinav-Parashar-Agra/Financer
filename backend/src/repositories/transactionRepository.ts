import {
  Prisma,
  type TransactionStatus,
  type TransactionType,
  type TransferDirection,
} from '../generated/prisma/client.js';
import { toDateOnly } from '../utils/dates.js';
import type { Db } from './types.js';

export const transactionInclude = {
  category: true,
  period: true,
  internalTransfer: {
    include: {
      goal: true,
      fromAccount: true,
      toAccount: true,
    },
  },
  reversal: { select: { id: true } },
  correctedTransaction: { select: { id: true } },
} satisfies Prisma.TransactionInclude;

export type TransactionWithRelations = Prisma.TransactionGetPayload<{
  include: typeof transactionInclude;
}>;

export type TransactionStatusFilter = 'posted' | 'reversed' | 'reversal' | 'all';

export interface TransactionFilters {
  periodId?: string;
  type?: TransactionType;
  categoryId?: string;
  status: TransactionStatusFilter;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface TransactionSort {
  field: 'date' | 'amount';
  direction: 'asc' | 'desc';
}

export interface TransactionPageRequest {
  page: number;
  pageSize: number;
  sort: TransactionSort;
}

const STATUS_MAP: Record<Exclude<TransactionStatusFilter, 'all'>, TransactionStatus> = {
  posted: 'POSTED',
  reversed: 'REVERSED',
  reversal: 'REVERSAL',
};

/** Escape LIKE wildcards so user search text is treated literally. */
export function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

export function buildTransactionWhere(
  userId: string,
  filters: TransactionFilters,
): Prisma.TransactionWhereInput {
  const where: Prisma.TransactionWhereInput = { userId };
  if (filters.periodId) where.periodId = filters.periodId;
  if (filters.type) where.type = filters.type;
  if (filters.categoryId) where.categoryId = filters.categoryId;
  if (filters.status !== 'all') where.status = STATUS_MAP[filters.status];

  if (filters.dateFrom || filters.dateTo) {
    const dateFilter: Prisma.DateTimeFilter = {};
    if (filters.dateFrom) dateFilter.gte = toDateOnly(filters.dateFrom);
    if (filters.dateTo) dateFilter.lte = toDateOnly(filters.dateTo);
    where.transactionDate = dateFilter;
  }

  if (filters.search) {
    const term = escapeLikePattern(filters.search);
    where.OR = [
      { description: { contains: term, mode: 'insensitive' } },
      { counterparty: { contains: term, mode: 'insensitive' } },
    ];
  }

  return where;
}

function orderByFor(sort: TransactionSort): Prisma.TransactionOrderByWithRelationInput[] {
  const direction = sort.direction;
  if (sort.field === 'amount') {
    return [{ amountPaise: direction }, { createdAt: 'desc' }, { id: 'desc' }];
  }
  return [{ transactionDate: direction }, { createdAt: direction }, { id: direction }];
}

export async function createTransaction(
  db: Db,
  data: Prisma.TransactionUncheckedCreateInput,
): Promise<TransactionWithRelations> {
  return db.transaction.create({ data, include: transactionInclude });
}

export async function findTransactionById(
  db: Db,
  userId: string,
  id: string,
): Promise<TransactionWithRelations | null> {
  return db.transaction.findFirst({
    where: { id, userId },
    include: transactionInclude,
  });
}

export async function lockTransaction(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM transactions
    WHERE id = ${id}::uuid AND user_id = ${userId}::uuid
    FOR UPDATE
  `;
  return rows.length > 0;
}

export async function updateTransaction(
  db: Db,
  userId: string,
  id: string,
  data: Prisma.TransactionUncheckedUpdateInput,
): Promise<TransactionWithRelations> {
  const existing = await db.transaction.findFirst({ where: { id, userId }, select: { id: true } });
  if (!existing) throw new Error('Transaction not found for update');
  return db.transaction.update({ where: { id }, data, include: transactionInclude });
}

export async function listTransactionsPage(
  db: Db,
  userId: string,
  filters: TransactionFilters,
  pageRequest: TransactionPageRequest,
): Promise<{ items: TransactionWithRelations[]; total: number }> {
  const where = buildTransactionWhere(userId, filters);
  const skip = (pageRequest.page - 1) * pageRequest.pageSize;
  const [items, total] = await Promise.all([
    db.transaction.findMany({
      where,
      include: transactionInclude,
      orderBy: orderByFor(pageRequest.sort),
      skip,
      take: pageRequest.pageSize,
    }),
    db.transaction.count({ where }),
  ]);
  return { items, total };
}

export interface FilteredTotalsPaise {
  creditsPaise: bigint;
  debitsPaise: bigint;
  transfersToSavingsPaise: bigint;
  transfersFromSavingsPaise: bigint;
}

export async function aggregateTransactions(
  db: Db,
  userId: string,
  filters: TransactionFilters,
): Promise<FilteredTotalsPaise> {
  const where = buildTransactionWhere(userId, filters);
  const groups = await db.transaction.groupBy({
    by: ['type', 'transferDirection'],
    where,
    _sum: { amountPaise: true },
  });

  let creditsPaise = 0n;
  let debitsPaise = 0n;
  let transfersToSavingsPaise = 0n;
  let transfersFromSavingsPaise = 0n;

  for (const group of groups) {
    const sum = group._sum.amountPaise ?? 0n;
    if (group.type === 'CREDIT') creditsPaise += sum;
    else if (group.type === 'DEBIT') debitsPaise += sum;
    else if (group.transferDirection === 'FROM_SAVINGS') transfersFromSavingsPaise += sum;
    else transfersToSavingsPaise += sum;
  }

  return { creditsPaise, debitsPaise, transfersToSavingsPaise, transfersFromSavingsPaise };
}

export async function countPostedByPeriod(
  db: Db,
  userId: string,
  periodId: string,
): Promise<number> {
  return db.transaction.count({ where: { userId, periodId, status: 'POSTED' } });
}

export type { TransferDirection, TransactionType };
