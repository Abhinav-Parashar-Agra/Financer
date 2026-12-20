import type { Request, Response } from 'express';
import { getAuth } from '../middleware/auth.js';
import { getIdempotencyKey } from '../middleware/idempotency.js';
import {
  correctTransaction,
  createTransaction,
  getTransaction,
  listTransactions,
  reverseTransaction,
  updateTransaction,
} from '../services/transactionService.js';
import type { ServiceContext } from '../services/context.js';
import { getSchemas, parseOrThrow } from '../validators/schemas.js';
import { sendIdempotent, sendSuccess } from './http.js';

export function createTransactionController(ctx: ServiceContext) {
  const schemas = getSchemas(ctx.config.maxAmountPaise);
  return {
    async create(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const body = parseOrThrow(schemas.transactionCreateBody, req.body);
      const result = await createTransaction(
        ctx,
        userId,
        {
          type: body.type,
          amountPaise: body.amount,
          category: body.category,
          description: body.description,
          counterparty: body.counterparty,
          date: body.date,
        },
        getIdempotencyKey(req),
        req.requestId,
      );
      sendIdempotent(req, res, result);
    },

    async list(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const query = parseOrThrow(schemas.transactionListQuery, req.query);
      const result = await listTransactions(ctx, userId, query);
      sendSuccess(
        req,
        res,
        200,
        { items: result.items, totals: result.totals },
        { pagination: result.pagination },
      );
    },

    async get(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const { id } = parseOrThrow(schemas.idParams, req.params);
      sendSuccess(req, res, 200, await getTransaction(ctx, userId, id));
    },

    async patch(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const { id } = parseOrThrow(schemas.idParams, req.params);
      const body = parseOrThrow(schemas.transactionPatchBody, req.body);
      sendSuccess(req, res, 200, await updateTransaction(ctx, userId, id, body, req.requestId));
    },

    async reverse(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const { id } = parseOrThrow(schemas.idParams, req.params);
      const body = parseOrThrow(schemas.transactionReverseBody, req.body);
      const result = await reverseTransaction(
        ctx,
        userId,
        id,
        { reason: body.reason },
        getIdempotencyKey(req),
        req.requestId,
      );
      sendIdempotent(req, res, result);
    },

    async correct(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const { id } = parseOrThrow(schemas.idParams, req.params);
      const body = parseOrThrow(schemas.transactionCorrectBody, req.body);
      const result = await correctTransaction(
        ctx,
        userId,
        id,
        {
          reason: body.reason,
          amountPaise: body.amount,
          category: body.category,
          description: body.description,
          counterparty: body.counterparty,
          date: body.date,
        },
        getIdempotencyKey(req),
        req.requestId,
      );
      sendIdempotent(req, res, result);
    },
  };
}
