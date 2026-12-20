import type { Prisma } from '../generated/prisma/client.js';
import type { Db } from './types.js';

export interface CreateAuditEventData {
  userId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Prisma.InputJsonValue;
  requestId?: string | null;
}

export async function createAuditEvent(db: Db, data: CreateAuditEventData): Promise<void> {
  await db.auditEvent.create({
    data: {
      userId: data.userId,
      action: data.action,
      entityType: data.entityType,
      entityId: data.entityId,
      metadata: data.metadata,
      requestId: data.requestId ?? null,
    },
  });
}

export async function listAuditEvents(
  db: Db,
  userId: string,
  filters: { entityType?: string; entityId?: string; limit?: number; offset?: number },
) {
  const where: Prisma.AuditEventWhereInput = { userId };
  if (filters.entityType) where.entityType = filters.entityType;
  if (filters.entityId) where.entityId = filters.entityId;

  const [items, total] = await Promise.all([
    db.auditEvent.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: filters.limit ?? 50,
      skip: filters.offset ?? 0,
    }),
    db.auditEvent.count({ where }),
  ]);
  return { items, total };
}
