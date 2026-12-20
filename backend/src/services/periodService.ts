import { Prisma } from '../generated/prisma/client.js';
import type { FinancialPeriod } from '../generated/prisma/client.js';
import { ErrorCodes, AppError, conflict, notFound } from '../errors/AppError.js';
import { createAuditEvent } from '../repositories/auditRepository.js';
import {
  createPeriod,
  findLatestPeriod,
  findOverlappingPeriod,
  findPeriodById,
  findPeriodByKey,
  listPeriodsByUser,
  lockPeriod,
  setPeriodClosed,
} from '../repositories/periodRepository.js';
import { countPostedByPeriod } from '../repositories/transactionRepository.js';
import type { Db } from '../repositories/types.js';
import { findUserById } from '../repositories/userRepository.js';
import { isValidPeriodKey, periodBounds, periodKeyForDate, todayInTimeZone, toDateOnly } from '../utils/dates.js';
import { formatPaise } from '../utils/money.js';
import type { ServiceContext } from './context.js';
import { toBankBalanceDto, toPeriodDto } from './dto.js';
import { getPeriodBankState, resolvePeriod } from './ledger.js';

async function buildPeriodSummary(db: Db, period: FinancialPeriod) {
  // Sequential on purpose: when called with a transaction client, pg expects one query at a time.
  const state = await getPeriodBankState(db, period);
  const transactionCount = await countPostedByPeriod(db, period.userId, period.id);
  return {
    ...toPeriodDto(period),
    bank: toBankBalanceDto(period, state),
    transactionCount,
  };
}

/** True when the database rejected a write because of the period overlap exclusion constraint. */
function isExclusionViolation(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === 'P2004' || String(error.message).includes('financial_periods_no_overlap');
  }
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '23P01'
  );
}

export async function openFinancialPeriod(
  ctx: ServiceContext,
  userId: string,
  input: { periodKey: string; openingBalancePaise: bigint },
  requestId: string,
) {
  const user = await findUserById(ctx.prisma, userId);
  if (!user) throw new AppError(401, ErrorCodes.USER_NOT_FOUND, 'Authenticated user no longer exists.');
  if (!isValidPeriodKey(input.periodKey)) {
    throw new AppError(400, ErrorCodes.VALIDATION_ERROR, 'Invalid financial period key.');
  }

  const bounds = periodBounds(input.periodKey);
  const startDate = toDateOnly(bounds.startDate);
  const endDate = toDateOnly(bounds.endDate);

  try {
    return await ctx.prisma.$transaction(async (tx) => {
      const existing = await findPeriodByKey(tx, userId, bounds.periodKey);
      if (existing) {
        throw conflict(
          ErrorCodes.FINANCIAL_PERIOD_ALREADY_EXISTS,
          `Financial period ${bounds.periodKey} already exists.`,
        );
      }
      const overlapping = await findOverlappingPeriod(tx, userId, startDate, endDate);
      if (overlapping) {
        throw conflict(
          ErrorCodes.FINANCIAL_PERIOD_OVERLAP,
          `Financial period ${bounds.periodKey} overlaps an existing period (${overlapping.periodKey}).`,
        );
      }

      const created = await createPeriod(tx, {
        userId,
        periodKey: bounds.periodKey,
        startDate,
        endDate,
        openingBankBalancePaise: input.openingBalancePaise,
      });

      await createAuditEvent(tx, {
        userId,
        action: 'FINANCIAL_PERIOD_OPENED',
        entityType: 'FINANCIAL_PERIOD',
        entityId: created.id,
        metadata: {
          periodKey: created.periodKey,
          openingBankBalancePaise: created.openingBankBalancePaise.toString(),
        },
        requestId,
      });

      return buildPeriodSummary(tx, created);
    });
  } catch (error) {
    if (isExclusionViolation(error)) {
      throw conflict(
        ErrorCodes.FINANCIAL_PERIOD_OVERLAP,
        `Financial period ${bounds.periodKey} overlaps an existing period.`,
      );
    }
    throw error;
  }
}

export async function listFinancialPeriods(ctx: ServiceContext, userId: string) {
  const periods = await listPeriodsByUser(ctx.prisma, userId);
  return Promise.all(periods.map((period) => buildPeriodSummary(ctx.prisma, period)));
}

export async function getFinancialPeriod(ctx: ServiceContext, userId: string, periodId: string) {
  const period = await findPeriodById(ctx.prisma, userId, periodId);
  if (!period) throw notFound(ErrorCodes.FINANCIAL_PERIOD_NOT_FOUND, 'Financial period not found.');
  return buildPeriodSummary(ctx.prisma, period);
}

export async function getCurrentFinancialPeriod(ctx: ServiceContext, userId: string) {
  const { period } = await resolvePeriod(ctx, ctx.prisma, userId, {});
  return buildPeriodSummary(ctx.prisma, period);
}

export async function closeFinancialPeriod(
  ctx: ServiceContext,
  userId: string,
  periodId: string,
  requestId: string,
) {
  return ctx.prisma.$transaction(async (tx) => {
    const locked = await lockPeriod(tx, userId, periodId);
    if (!locked) throw notFound(ErrorCodes.FINANCIAL_PERIOD_NOT_FOUND, 'Financial period not found.');
    const period = await findPeriodById(tx, userId, periodId);
    if (!period) throw notFound(ErrorCodes.FINANCIAL_PERIOD_NOT_FOUND, 'Financial period not found.');
    if (period.status === 'CLOSED') {
      throw conflict(ErrorCodes.PERIOD_ALREADY_CLOSED, 'Financial period is already closed.');
    }
    const updated = await setPeriodClosed(tx, userId, periodId, ctx.clock.now());
    await createAuditEvent(tx, {
      userId,
      action: 'FINANCIAL_PERIOD_CLOSED',
      entityType: 'FINANCIAL_PERIOD',
      entityId: updated.id,
      metadata: { periodKey: updated.periodKey },
      requestId,
    });
    return buildPeriodSummary(tx, updated);
  });
}

/** Small helper used by tests and diagnostics: current period key for a user's timezone. */
export async function currentPeriodKeyForUser(ctx: ServiceContext, userId: string): Promise<string> {
  const user = await findUserById(ctx.prisma, userId);
  if (!user) throw new AppError(401, ErrorCodes.USER_NOT_FOUND, 'Authenticated user no longer exists.');
  return periodKeyForDate(todayInTimeZone(ctx.clock.now(), user.timezone));
}

export function formatOpeningBalance(period: FinancialPeriod): string {
  return formatPaise(period.openingBankBalancePaise);
}

export { findLatestPeriod };
