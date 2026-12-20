import { Prisma } from '../generated/prisma/client.js';
import { ErrorCodes, AppError, conflict, notFound } from '../errors/AppError.js';
import { createAuditEvent } from '../repositories/auditRepository.js';
import {
  createBudget as createBudgetRow,
  findBudgetById,
  findBudgetForCategory,
  lockBudgetByPeriodCategory,
  lockBudgetsByIds,
  updateBudgetLimit,
} from '../repositories/budgetRepository.js';
import { findCategoryBySlug } from '../repositories/categoryRepository.js';
import { findPeriodById, lockPeriod } from '../repositories/periodRepository.js';
import { evaluateBudget } from '../utils/budget.js';
import type { ServiceContext } from './context.js';
import { toBudgetDto, toPeriodDto } from './dto.js';
import {
  getBudgetProgressForCategory,
  getBudgetProgressList,
  getSpentForCategory,
  resolvePeriod,
} from './ledger.js';

export async function listBudgets(
  ctx: ServiceContext,
  userId: string,
  query: { periodId?: string; periodKey?: string },
) {
  const { period } = await resolvePeriod(ctx, ctx.prisma, userId, query);
  const entries = await getBudgetProgressList(ctx.prisma, userId, period.id);
  return {
    period: toPeriodDto(period),
    items: entries.map((entry) => toBudgetDto(entry.budget, entry.state)),
  };
}

export async function getBudget(ctx: ServiceContext, userId: string, budgetId: string) {
  const budget = await findBudgetById(ctx.prisma, userId, budgetId);
  if (!budget) throw notFound(ErrorCodes.BUDGET_NOT_FOUND, 'Budget not found.');
  const spent = await getSpentForCategory(ctx.prisma, userId, budget.periodId, budget.categoryId);
  return toBudgetDto(budget, evaluateBudget(budget.limitPaise, spent, budget.category.name));
}

export async function createBudget(
  ctx: ServiceContext,
  userId: string,
  input: { periodId: string; category: string; limitPaise: bigint },
  requestId: string,
) {
  try {
    return await ctx.prisma.$transaction(async (tx) => {
      const locked = await lockPeriod(tx, userId, input.periodId);
      if (!locked) throw notFound(ErrorCodes.FINANCIAL_PERIOD_NOT_FOUND, 'Financial period not found.');
      const period = await findPeriodById(tx, userId, input.periodId);
      if (!period) throw notFound(ErrorCodes.FINANCIAL_PERIOD_NOT_FOUND, 'Financial period not found.');
      if (period.status === 'CLOSED') {
        throw conflict(ErrorCodes.PERIOD_CLOSED, 'Closed financial periods cannot accept new budgets.');
      }

      const category = await findCategoryBySlug(tx, userId, input.category);
      if (!category || category.kind !== 'EXPENSE') {
        throw new AppError(
          400,
          ErrorCodes.BUDGET_INVALID_CATEGORY,
          'Choose a valid spending category for a budget.',
        );
      }

      const existing = await findBudgetForCategory(tx, userId, period.id, category.id);
      if (existing) {
        throw conflict(
          ErrorCodes.BUDGET_ALREADY_EXISTS,
          `A budget for ${category.name} already exists for this period.`,
        );
      }

      const created = await createBudgetRow(tx, {
        userId,
        periodId: period.id,
        categoryId: category.id,
        limitPaise: input.limitPaise,
      });
      const spent = await getSpentForCategory(tx, userId, period.id, category.id);
      const state = evaluateBudget(created.limitPaise, spent, created.category.name);

      await createAuditEvent(tx, {
        userId,
        action: 'BUDGET_CREATED',
        entityType: 'BUDGET',
        entityId: created.id,
        metadata: {
          periodId: period.id,
          categoryId: category.id,
          limitPaise: created.limitPaise.toString(),
        },
        requestId,
      });

      return toBudgetDto(created, state);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw conflict(
        ErrorCodes.BUDGET_ALREADY_EXISTS,
        'A budget for this category already exists for this period.',
      );
    }
    throw error;
  }
}

export async function updateBudget(
  ctx: ServiceContext,
  userId: string,
  budgetId: string,
  input: { limitPaise: bigint },
  requestId: string,
) {
  return ctx.prisma.$transaction(async (tx) => {
    const lookup = await findBudgetById(tx, userId, budgetId);
    if (!lookup) throw notFound(ErrorCodes.BUDGET_NOT_FOUND, 'Budget not found.');

    // Lock order is always period → budget (same as transaction posting) to avoid deadlocks.
    await lockPeriod(tx, userId, lookup.periodId);
    const period = await findPeriodById(tx, userId, lookup.periodId);
    if (!period) throw notFound(ErrorCodes.FINANCIAL_PERIOD_NOT_FOUND, 'Financial period not found.');
    if (period.status === 'CLOSED') {
      throw conflict(ErrorCodes.PERIOD_CLOSED, 'Closed financial periods cannot have their budgets changed.');
    }
    await lockBudgetsByIds(tx, userId, [budgetId]);
    const existing = await findBudgetById(tx, userId, budgetId);
    if (!existing) throw notFound(ErrorCodes.BUDGET_NOT_FOUND, 'Budget not found.');

    const updated = await updateBudgetLimit(tx, userId, budgetId, input.limitPaise);
    const spent = await getSpentForCategory(tx, userId, updated.periodId, updated.categoryId);
    const state = evaluateBudget(updated.limitPaise, spent, updated.category.name);

    await createAuditEvent(tx, {
      userId,
      action: 'BUDGET_UPDATED',
      entityType: 'BUDGET',
      entityId: updated.id,
      metadata: {
        previousLimitPaise: existing.limitPaise.toString(),
        newLimitPaise: updated.limitPaise.toString(),
      },
      requestId,
    });

    return toBudgetDto(updated, state);
  });
}

/** Re-export for controllers that need budget state inside a completed transaction. */
export { getBudgetProgressForCategory, lockBudgetByPeriodCategory };
