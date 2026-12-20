import type { Request, Response } from 'express';
import { getAuth } from '../middleware/auth.js';
import {
  closeFinancialPeriod,
  getCurrentFinancialPeriod,
  getFinancialPeriod,
  listFinancialPeriods,
  openFinancialPeriod,
} from '../services/periodService.js';
import type { ServiceContext } from '../services/context.js';
import { getSchemas, parseOrThrow } from '../validators/schemas.js';
import { sendSuccess } from './http.js';

export function createPeriodController(ctx: ServiceContext) {
  const schemas = getSchemas(ctx.config.maxAmountPaise);
  return {
    async list(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      parseOrThrow(schemas.emptyQuery, req.query);
      sendSuccess(req, res, 200, { items: await listFinancialPeriods(ctx, userId) });
    },

    async create(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const body = parseOrThrow(schemas.periodCreateBody, req.body);
      const period = await openFinancialPeriod(
        ctx,
        userId,
        { periodKey: body.periodKey, openingBalancePaise: body.openingBalance },
        req.requestId,
      );
      sendSuccess(req, res, 201, period);
    },

    async current(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      parseOrThrow(schemas.emptyQuery, req.query);
      sendSuccess(req, res, 200, await getCurrentFinancialPeriod(ctx, userId));
    },

    async get(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const { id } = parseOrThrow(schemas.idParams, req.params);
      sendSuccess(req, res, 200, await getFinancialPeriod(ctx, userId, id));
    },

    async close(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const { id } = parseOrThrow(schemas.idParams, req.params);
      sendSuccess(req, res, 200, await closeFinancialPeriod(ctx, userId, id, req.requestId));
    },
  };
}
