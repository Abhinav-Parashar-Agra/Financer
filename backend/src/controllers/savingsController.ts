import type { Request, Response } from 'express';
import { getAuth } from '../middleware/auth.js';
import { getIdempotencyKey } from '../middleware/idempotency.js';
import {
  createSavingsGoal,
  createSavingsTransfer,
  getSavingsOverview,
  getSavingsTransfer,
  listSavingsGoals,
  listSavingsTransfers,
  updateSavingsGoal,
} from '../services/savingsService.js';
import type { ServiceContext } from '../services/context.js';
import { getSchemas, parseOrThrow } from '../validators/schemas.js';
import { sendIdempotent, sendSuccess } from './http.js';

export function createSavingsController(ctx: ServiceContext) {
  const schemas = getSchemas(ctx.config.maxAmountPaise);
  return {
    async overview(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      parseOrThrow(schemas.emptyQuery, req.query);
      sendSuccess(req, res, 200, await getSavingsOverview(ctx, userId));
    },

    async listGoals(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const query = parseOrThrow(schemas.savingsGoalListQuery, req.query);
      sendSuccess(req, res, 200, await listSavingsGoals(ctx, userId, query));
    },

    async createGoal(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const body = parseOrThrow(schemas.savingsGoalCreateBody, req.body);
      const result = await createSavingsGoal(
        ctx,
        userId,
        {
          bucket: body.bucket,
          targetPaise: body.target ?? null,
        },
        getIdempotencyKey(req),
        req.requestId,
      );
      sendIdempotent(req, res, result);
    },

    async updateGoal(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const { id } = parseOrThrow(schemas.idParams, req.params);
      const body = parseOrThrow(schemas.savingsGoalUpdateBody, req.body);
      const goal = await updateSavingsGoal(
        ctx,
        userId,
        id,
        { targetPaise: body.target },
        req.requestId,
      );
      sendSuccess(req, res, 200, goal);
    },

    async createTransfer(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const body = parseOrThrow(schemas.savingsTransferCreateBody, req.body);
      const result = await createSavingsTransfer(
        ctx,
        userId,
        {
          direction: body.direction,
          bucket: body.bucket,
          goalId: body.goalId,
          amountPaise: body.amount,
          date: body.date,
          note: body.note,
        },
        getIdempotencyKey(req),
        req.requestId,
      );
      sendIdempotent(req, res, result);
    },

    async listTransfers(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const query = parseOrThrow(schemas.savingsTransferListQuery, req.query);
      const result = await listSavingsTransfers(ctx, userId, query);
      sendSuccess(req, res, 200, { items: result.items }, { pagination: result.pagination });
    },

    async getTransfer(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const { id } = parseOrThrow(schemas.idParams, req.params);
      sendSuccess(req, res, 200, await getSavingsTransfer(ctx, userId, id));
    },
  };
}
