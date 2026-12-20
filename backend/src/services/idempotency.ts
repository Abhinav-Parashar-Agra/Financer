import { createHash, randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/client.js';
import { AppError, ErrorCodes } from '../errors/AppError.js';
import {
  completeIdempotencyRecord,
  findIdempotencyRecord,
  tryClaimIdempotencyKey,
} from '../repositories/idempotencyRepository.js';
import type { ServiceContext } from './context.js';

/** Deterministic JSON serialization for request hashing (object keys sorted). */
export function canonicalJson(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'bigint') return JSON.stringify(value.toString());
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item === undefined ? null : item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort();
    return `{${keys
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(',')}}`;
  }
  return 'null';
}

export function hashRequest(scope: string, request: unknown): string {
  return createHash('sha256').update(canonicalJson({ scope, request })).digest('hex');
}

export interface IdempotentResult<T> {
  statusCode: number;
  data: T;
  replayed: boolean;
}

export interface IdempotentParams<T> {
  userId: string;
  scope: string;
  key: string;
  request: unknown;
  execute: (
    tx: Prisma.TransactionClient,
  ) => Promise<{ statusCode: number; data: T; resourceId?: string }>;
}

/**
 * Run a financial write inside a database transaction guarded by an
 * Idempotency-Key. The idempotency claim, the financial mutation, the audit
 * event and the stored response commit or roll back together.
 *
 * - First request with a key: claims the key, executes, stores the response.
 * - Duplicate request (even arriving concurrently): waits for the first
 *   transaction, then replays the stored response without re-executing.
 * - Same key with a different payload: 409 IDEMPOTENCY_KEY_REUSED.
 */
export async function runIdempotent<T>(
  ctx: ServiceContext,
  params: IdempotentParams<T>,
): Promise<IdempotentResult<T>> {
  const requestHash = hashRequest(params.scope, params.request);
  const recordId = randomUUID();
  const startedAt = ctx.clock.now();

  return ctx.prisma.$transaction(
    async (tx): Promise<IdempotentResult<T>> => {
      const claimed = await tryClaimIdempotencyKey(tx, {
        id: recordId,
        userId: params.userId,
        scope: params.scope,
        key: params.key,
        requestHash,
        createdAt: startedAt,
      });

      if (!claimed) {
        const existing = await findIdempotencyRecord(tx, params.userId, params.scope, params.key);
        if (!existing) {
          throw new AppError(
            409,
            ErrorCodes.IDEMPOTENCY_REQUEST_IN_PROGRESS,
            'A request with this Idempotency-Key is still being processed. Retry shortly.',
          );
        }
        if (existing.requestHash !== requestHash) {
          throw new AppError(
            409,
            ErrorCodes.IDEMPOTENCY_KEY_REUSED,
            'This Idempotency-Key was already used with a different request payload.',
          );
        }
        if (
          existing.status !== 'COMPLETED' ||
          existing.responseStatus === null ||
          existing.responseBody === null
        ) {
          throw new AppError(
            409,
            ErrorCodes.IDEMPOTENCY_REQUEST_IN_PROGRESS,
            'A request with this Idempotency-Key is still being processed. Retry shortly.',
          );
        }
        return {
          statusCode: existing.responseStatus,
          data: existing.responseBody as unknown as T,
          replayed: true,
        };
      }

      const result = await params.execute(tx);

      // Ensure the response is JSON-serializable before committing. A BigInt left
      // in a response would throw here and roll the whole financial write back.
      let responseBody: Prisma.InputJsonValue;
      try {
        responseBody = JSON.parse(JSON.stringify(result.data)) as Prisma.InputJsonValue;
      } catch {
        throw new Error('Idempotent response payload is not JSON-serializable');
      }

      await completeIdempotencyRecord(tx, recordId, {
        responseStatus: result.statusCode,
        responseBody,
        resourceId: result.resourceId ?? null,
        completedAt: ctx.clock.now(),
      });

      // Return the freshly serialized copy so the first response and replays are identical.
      return { statusCode: result.statusCode, data: responseBody as unknown as T, replayed: false };
    },
    { timeout: 20_000, maxWait: 10_000 },
  );
}
