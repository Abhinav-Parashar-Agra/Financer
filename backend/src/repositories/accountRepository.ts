import { Prisma, type AccountStatus, type AccountType, type FinancialAccount } from '../generated/prisma/client.js';
import type { Db } from './types.js';

export interface CreateAccountData {
  userId: string;
  name: string;
  type: AccountType;
  currency?: string;
  institutionLabel?: string | null;
}

export async function listAccountsByUser(db: Db, userId: string): Promise<FinancialAccount[]> {
  return db.financialAccount.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
}

export async function findAccountById(
  db: Db,
  userId: string,
  id: string,
): Promise<FinancialAccount | null> {
  return db.financialAccount.findFirst({ where: { id, userId } });
}

export async function findAccountByType(
  db: Db,
  userId: string,
  type: AccountType,
): Promise<FinancialAccount | null> {
  return db.financialAccount.findFirst({ where: { userId, type } });
}

export async function createAccount(db: Db, data: CreateAccountData): Promise<FinancialAccount> {
  return db.financialAccount.create({
    data: {
      userId: data.userId,
      name: data.name,
      type: data.type,
      currency: data.currency ?? 'INR',
      institutionLabel: data.institutionLabel ?? null,
    },
  });
}

export async function setAccountStatus(
  db: Db,
  userId: string,
  id: string,
  status: AccountStatus,
): Promise<FinancialAccount> {
  return db.financialAccount.update({ where: { id, userId }, data: { status } });
}

/**
 * Acquire row locks on the given accounts inside a transaction, always in a
 * deterministic (sorted UUID) order so concurrent financial operations cannot
 * deadlock each other.
 */
export async function lockAccounts(
  tx: Prisma.TransactionClient,
  userId: string,
  accountIds: readonly string[],
): Promise<string[]> {
  const ordered = [...new Set(accountIds)].sort();
  const locked: string[] = [];
  for (const id of ordered) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM financial_accounts
      WHERE id = ${id}::uuid AND user_id = ${userId}::uuid
      FOR UPDATE
    `;
    if (rows.length > 0) locked.push(id);
  }
  return locked;
}
