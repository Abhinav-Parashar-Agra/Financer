import type { IdempotencyRecord, Prisma } from '../generated/prisma/client.js';

/**
 * Attempt to claim an idempotency key for (user, scope).
 *
 * `INSERT ... ON CONFLICT DO NOTHING` participates in the surrounding database
 * transaction: if the first request rolls back, the claim disappears with it;
 * if it commits, a concurrent duplicate blocks here until commit and then
 * receives 0 rows so it can replay the stored response instead of repeating
 * the financial mutation.
 */
export async function tryClaimIdempotencyKey(
  tx: Prisma.TransactionClient,
  data: { id: string; userId: string; scope: string; key: string; requestHash: string; createdAt: Date },
): Promise<boolean> {
  const inserted = await tx.$executeRaw`
    INSERT INTO idempotency_records
      (id, user_id, scope, key, request_hash, status, created_at)
    VALUES
      (${data.id}::uuid, ${data.userId}::uuid, ${data.scope}, ${data.key}, ${data.requestHash}, 'IN_PROGRESS', ${data.createdAt})
    ON CONFLICT (user_id, scope, key) DO NOTHING
  `;
  return inserted === 1;
}

export async function findIdempotencyRecord(
  tx: Prisma.TransactionClient,
  userId: string,
  scope: string,
  key: string,
): Promise<IdempotencyRecord | null> {
  return tx.idempotencyRecord.findUnique({
    where: { userId_scope_key: { userId, scope, key } },
  });
}

export async function completeIdempotencyRecord(
  tx: Prisma.TransactionClient,
  id: string,
  data: {
    responseStatus: number;
    responseBody: Prisma.InputJsonValue;
    resourceId?: string | null;
    completedAt: Date;
  },
): Promise<void> {
  await tx.idempotencyRecord.update({
    where: { id },
    data: {
      status: 'COMPLETED',
      responseStatus: data.responseStatus,
      responseBody: data.responseBody,
      resourceId: data.resourceId ?? null,
      completedAt: data.completedAt,
    },
  });
}
