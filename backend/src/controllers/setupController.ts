import type { Request, Response } from 'express';
import { getAuth } from '../middleware/auth.js';
import { getIdempotencyKey } from '../middleware/idempotency.js';
import type { ServiceContext } from '../services/context.js';
import { initializeWorkspace } from '../services/setupService.js';
import { getSchemas, parseOrThrow } from '../validators/schemas.js';
import { sendIdempotent } from './http.js';

export function createSetupController(ctx: ServiceContext) {
  const schemas = getSchemas(ctx.config.maxAmountPaise);
  return {
    async initialize(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const body = parseOrThrow(schemas.setupInitializeBody, req.body);
      const idempotencyKey = getIdempotencyKey(req);
      const input = {
        periodKey: body.periodKey,
        openingBalancePaise: body.openingBalance,
        budgets: (body.budgets ?? []).map((entry) => ({
          category: entry.category,
          limitPaise: entry.limit,
        })),
        bigSavingsTargetPaise: body.savingsGoals?.bigTarget ?? null,
        emergencyFund: body.savingsGoals?.emergencyFund === true,
        wishlist: (body.wishlist ?? []).map((entry) => ({
          name: entry.name,
          pricePaise: entry.price,
          productUrl: entry.productUrl ?? null,
          artwork: entry.artwork ?? ('GENERIC' as const),
        })),
      };
      const result = await initializeWorkspace(
        ctx,
        userId,
        input,
        idempotencyKey,
        req.requestId,
      );
      sendIdempotent(req, res, result);
    },
  };
}
