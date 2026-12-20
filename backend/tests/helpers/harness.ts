/**
 * Test-only harness. The identity resolver below reads `x-test-user-id` and
 * exists ONLY in tests — it is never imported by production code.
 */
import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import { createApp } from '../../src/app.js';
import { createTestConfig, type AppConfig } from '../../src/config/env.js';
import { fixedClock, type Clock } from '../../src/lib/clock.js';
import { silentLogger, type Logger } from '../../src/lib/logger.js';
import { createPrismaClient } from '../../src/lib/prisma.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import type { IdentityResolver } from '../../src/middleware/auth.js';
import { createBudget } from '../../src/services/budgetService.js';
import type { ServiceContext } from '../../src/services/context.js';
import { openFinancialPeriod } from '../../src/services/periodService.js';
import { bootstrapUser, type BootstrapUserInput } from '../../src/services/userService.js';
import { parseMoneyString } from '../../src/utils/money.js';
import { getTestDatabaseUrl } from './test-env.js';

/** 2026-12-19 12:00 IST — matches the fictional demo anchor date. */
export const DEFAULT_TEST_NOW = '2026-12-19T12:00:00+05:30';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const testIdentityResolver: IdentityResolver = (req) => {
  const userId = req.get('x-test-user-id');
  if (userId && UUID_PATTERN.test(userId)) return { userId };
  return null;
};

export function testAuth(userId: string): Record<string, string> {
  return { 'x-test-user-id': userId };
}

export function newIdempotencyKey(): string {
  return `test-${randomUUID()}`;
}

/** Convert a decimal rupee string to integer paise for test fixtures. */
export function toPaise(amount: string): bigint {
  const parsed = parseMoneyString(amount, { allowZero: true, maxPaise: 100_000_000_000_000n });
  if (!parsed.ok) throw new Error(`Invalid test money amount "${amount}": ${parsed.message}`);
  return parsed.paise;
}

export function createTestPrisma(
  options: { poolMax?: number; connectTimeoutMs?: number; queryTimeoutMs?: number; databaseUrl?: string } = {},
): PrismaClient {
  return createPrismaClient({
    databaseUrl: options.databaseUrl ?? getTestDatabaseUrl(),
    poolMax: options.poolMax ?? 20,
    connectTimeoutMs: options.connectTimeoutMs ?? 3000,
    queryTimeoutMs: options.queryTimeoutMs ?? 10_000,
  });
}

export function createTestContext(
  prisma: PrismaClient,
  options: { clock?: Clock; config?: Partial<AppConfig>; logger?: Logger } = {},
): ServiceContext {
  return {
    prisma,
    config: createTestConfig({ databaseUrl: getTestDatabaseUrl(), ...options.config }),
    clock: options.clock ?? fixedClock(DEFAULT_TEST_NOW),
    logger: options.logger ?? silentLogger,
  };
}

export interface TestAppOptions {
  identityResolver?: IdentityResolver;
  logger?: Logger;
  clock?: Clock;
  config?: Partial<AppConfig>;
}

export function createTestApp(
  ctx: ServiceContext,
  options: TestAppOptions = {},
): { app: Express; ctx: ServiceContext } {
  const effectiveCtx: ServiceContext = {
    ...ctx,
    clock: options.clock ?? ctx.clock,
    logger: options.logger ?? ctx.logger,
    config: { ...ctx.config, ...options.config },
  };
  const { app } = createApp({
    config: effectiveCtx.config,
    prisma: effectiveCtx.prisma,
    clock: effectiveCtx.clock,
    logger: effectiveCtx.logger,
    identityResolver: options.identityResolver ?? testIdentityResolver,
  });
  return { app, ctx: effectiveCtx };
}

/** Guarded full reset of the isolated test database. */
export async function resetTestDatabase(prisma: PrismaClient): Promise<void> {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Refusing to reset a database outside NODE_ENV=test.');
  }
  getTestDatabaseUrl();
  const rows = await prisma.$queryRaw<Array<{ db: string }>>`SELECT current_database() AS db`;
  if (!/_test$/.test(rows[0]?.db ?? '')) {
    throw new Error(`Refusing to truncate non-test database "${rows[0]?.db ?? 'unknown'}".`);
  }
  // Every table references users directly or transitively, so CASCADE clears all.
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "users" CASCADE');
}

export async function createTestUser(
  ctx: ServiceContext,
  overrides: Partial<BootstrapUserInput> = {},
) {
  return bootstrapUser(ctx, {
    email: overrides.email ?? `user-${randomUUID()}@example.com`,
    fullName: overrides.fullName ?? 'Test User',
    college: overrides.college ?? 'Test College (fictional)',
    course: overrides.course ?? 'Test Course',
    timezone: overrides.timezone ?? 'Asia/Kolkata',
    ...overrides,
  });
}

export async function openPeriod(
  ctx: ServiceContext,
  userId: string,
  periodKey: string,
  openingBalance: string,
) {
  return openFinancialPeriod(
    ctx,
    userId,
    { periodKey, openingBalancePaise: toPaise(openingBalance) },
    'test-request',
  );
}

export async function addBudget(
  ctx: ServiceContext,
  userId: string,
  periodId: string,
  category: string,
  limit: string,
) {
  return createBudget(ctx, userId, { periodId, category, limitPaise: toPaise(limit) }, 'test-request');
}
