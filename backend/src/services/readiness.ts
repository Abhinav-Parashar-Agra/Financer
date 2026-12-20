import type { PrismaClient } from '../generated/prisma/client.js';

export interface ReadinessResult {
  ready: boolean;
  database: 'up' | 'down' | 'schema_missing';
  latencyMs: number;
}

function errorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code ?? '');
  }
  return '';
}

/**
 * Bounded readiness check: verifies PostgreSQL is reachable AND the expected
 * schema exists. A running Express process alone is never reported as ready.
 */
export async function checkReadiness(
  prisma: PrismaClient,
  timeoutMs: number,
): Promise<ReadinessResult> {
  const startedAt = Date.now();
  let timer: NodeJS.Timeout | undefined;
  try {
    const query = prisma.$queryRaw`SELECT 1 FROM "users" LIMIT 1`;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(Object.assign(new Error('Readiness check timed out'), { code: 'READINESS_TIMEOUT' }));
      }, timeoutMs);
    });
    await Promise.race([query, timeout]);
    return { ready: true, database: 'up', latencyMs: Date.now() - startedAt };
  } catch (error) {
    const code = errorCode(error);
    const message = error instanceof Error ? error.message : '';
    const schemaMissing =
      code === '42P01' ||
      code === '42703' ||
      code === 'P2021' ||
      code === 'P2022' ||
      /relation "users" does not exist|table .*users.* does not exist/i.test(message);
    return {
      ready: false,
      database: schemaMissing ? 'schema_missing' : 'down',
      latencyMs: Date.now() - startedAt,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
