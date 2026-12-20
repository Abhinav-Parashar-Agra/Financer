import type { Request, Response } from 'express';
import { getAuth } from '../middleware/auth.js';
import { getDashboardSummary } from '../services/dashboardService.js';
import type { ServiceContext } from '../services/context.js';
import { getSchemas, parseOrThrow } from '../validators/schemas.js';
import { sendSuccess } from './http.js';

export function createDashboardController(ctx: ServiceContext) {
  const schemas = getSchemas(ctx.config.maxAmountPaise);
  return {
    async summary(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const query = parseOrThrow(schemas.periodQuery, req.query);
      sendSuccess(req, res, 200, await getDashboardSummary(ctx, userId, query));
    },
  };
}
