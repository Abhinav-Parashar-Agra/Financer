import type { Request, Response } from 'express';
import { getAuth } from '../middleware/auth.js';
import { createBudget, getBudget, listBudgets, updateBudget } from '../services/budgetService.js';
import type { ServiceContext } from '../services/context.js';
import { getSchemas, parseOrThrow } from '../validators/schemas.js';
import { sendSuccess } from './http.js';

export function createBudgetController(ctx: ServiceContext) {
  const schemas = getSchemas(ctx.config.maxAmountPaise);
  return {
    async list(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const query = parseOrThrow(schemas.periodQuery, req.query);
      const result = await listBudgets(ctx, userId, query);
      sendSuccess(req, res, 200, { period: result.period, items: result.items });
    },

    async create(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const body = parseOrThrow(schemas.budgetCreateBody, req.body);
      const budget = await createBudget(
        ctx,
        userId,
        { periodId: body.periodId, category: body.category, limitPaise: body.limit },
        req.requestId,
      );
      sendSuccess(req, res, 201, budget);
    },

    async get(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const { id } = parseOrThrow(schemas.idParams, req.params);
      sendSuccess(req, res, 200, await getBudget(ctx, userId, id));
    },

    async patch(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const { id } = parseOrThrow(schemas.idParams, req.params);
      const body = parseOrThrow(schemas.budgetUpdateBody, req.body);
      const budget = await updateBudget(
        ctx,
        userId,
        id,
        { limitPaise: body.limit },
        req.requestId,
      );
      sendSuccess(req, res, 200, budget);
    },
  };
}
