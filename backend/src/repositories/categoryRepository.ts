import type { TransactionCategory } from '../generated/prisma/client.js';
import { SYSTEM_CATEGORIES } from '../domain/categories.js';
import type { Db } from './types.js';

export async function listCategoriesByUser(db: Db, userId: string): Promise<TransactionCategory[]> {
  return db.transactionCategory.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
}

export async function findCategoryBySlug(
  db: Db,
  userId: string,
  slug: string,
): Promise<TransactionCategory | null> {
  return db.transactionCategory.findUnique({
    where: { userId_slug: { userId, slug } },
  });
}

export async function findCategoryById(
  db: Db,
  userId: string,
  id: string,
): Promise<TransactionCategory | null> {
  return db.transactionCategory.findFirst({ where: { id, userId } });
}

/** Seed the per-user system categories. Idempotent within a fresh user bootstrap. */
export async function createSystemCategories(db: Db, userId: string): Promise<void> {
  await db.transactionCategory.createMany({
    data: SYSTEM_CATEGORIES.map((category) => ({
      userId,
      slug: category.slug,
      name: category.name,
      kind: category.kind,
      isSystem: true,
    })),
  });
}
