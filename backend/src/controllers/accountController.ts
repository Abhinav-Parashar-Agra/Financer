import type { Request, Response } from 'express';
import { getAuth } from '../middleware/auth.js';
import { getAccount, listAccounts } from '../services/accountService.js';
import type { ServiceContext } from '../services/context.js';
import { getSchemas, parseOrThrow } from '../validators/schemas.js';
import { sendSuccess } from './http.js';

export function createAccountController(ctx: ServiceContext) {
  const schemas = getSchemas(ctx.config.maxAmountPaise);
  return {
    async list(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      parseOrThrow(schemas.emptyQuery, req.query);
      sendSuccess(req, res, 200, await listAccounts(ctx, userId));
    },

    async get(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const { id } = parseOrThrow(schemas.idParams, req.params);
      sendSuccess(req, res, 200, await getAccount(ctx, userId, id));
    },
  };
}
