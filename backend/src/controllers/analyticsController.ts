import type { Request, Response } from 'express';
import { getAuth } from '../middleware/auth.js';
import { getMonthlyAnalytics } from '../services/analyticsService.js';
import type { ServiceContext } from '../services/context.js';
import { getSchemas, parseOrThrow } from '../validators/schemas.js';
import { sendSuccess } from './http.js';

export function createAnalyticsController(ctx: ServiceContext) {
  const schemas = getSchemas(ctx.config.maxAmountPaise);
  return {
    async monthly(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const query = parseOrThrow(schemas.analyticsQuery, req.query);
      sendSuccess(req, res, 200, await getMonthlyAnalytics(ctx, userId, query));
    },
  };
}
