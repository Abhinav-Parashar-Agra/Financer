import type { FinancialAccount, Prisma, SavingsGoal, WishlistArtwork, WishlistItem } from '../generated/prisma/client.js';
import type { Db } from './types.js';

export type WishlistWithGoal = WishlistItem & {
  goal: SavingsGoal & { account: FinancialAccount };
};

export const wishlistInclude = {
  goal: { include: { account: true } },
} satisfies Prisma.WishlistItemInclude;

export async function listActiveWishlist(
  db: Db,
  userId: string,
): Promise<WishlistWithGoal[]> {
  return db.wishlistItem.findMany({
    where: { userId, archivedAt: null },
    include: wishlistInclude,
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
}

export async function findActiveWishlistById(
  db: Db,
  userId: string,
  id: string,
): Promise<WishlistWithGoal | null> {
  return db.wishlistItem.findFirst({
    where: { id, userId, archivedAt: null },
    include: wishlistInclude,
  });
}

export async function findActiveWishlistByName(
  db: Db,
  userId: string,
  name: string,
  excludeId?: string,
): Promise<WishlistItem | null> {
  return db.wishlistItem.findFirst({
    where: {
      userId,
      archivedAt: null,
      name: { equals: name, mode: 'insensitive' },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  });
}

export interface CreateWishlistData {
  id: string;
  userId: string;
  goalId: string;
  name: string;
  pricePaise: bigint;
  productUrl: string | null;
  artwork: WishlistArtwork;
}

export async function createWishlistItem(db: Db, data: CreateWishlistData): Promise<WishlistWithGoal> {
  return db.wishlistItem.create({ data, include: wishlistInclude });
}

export interface UpdateWishlistData {
  name?: string;
  pricePaise?: bigint;
  productUrl?: string | null;
  artwork?: WishlistArtwork;
  purchaseStatus?: 'SAVING' | 'READY' | 'PURCHASED';
}

export async function updateWishlistItem(
  db: Db,
  userId: string,
  id: string,
  data: UpdateWishlistData,
): Promise<WishlistWithGoal> {
  const existing = await db.wishlistItem.findFirst({
    where: { id, userId, archivedAt: null },
    select: { id: true },
  });
  if (!existing) throw new Error('Wishlist item not found for update');
  return db.wishlistItem.update({ where: { id }, data, include: wishlistInclude });
}

export async function lockActiveWishlistItem(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM wishlist_items
    WHERE id = ${id}::uuid AND user_id = ${userId}::uuid AND archived_at IS NULL
    FOR UPDATE
  `;
  return rows.length > 0;
}

/** Archive the wishlist item, its savings goal and its savings account atomically. */
export async function archiveDream(
  db: Db,
  userId: string,
  ids: { wishlistId: string; goalId: string; accountId: string },
  archivedAt: Date,
): Promise<void> {
  await db.wishlistItem.updateMany({
    where: { id: ids.wishlistId, userId, archivedAt: null },
    data: { archivedAt },
  });
  await db.savingsGoal.updateMany({
    where: { id: ids.goalId, userId },
    data: { status: 'ARCHIVED' },
  });
  await db.financialAccount.updateMany({
    where: { id: ids.accountId, userId },
    data: { status: 'ARCHIVED' },
  });
}
