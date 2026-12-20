import type { Request, Response } from 'express';
import { getAuth } from '../middleware/auth.js';
import { getSchemas, parseOrThrow } from '../validators/schemas.js';
import type { ServiceContext } from '../services/context.js';
import { getProfile, updateProfile } from '../services/userService.js';
import { sendSuccess } from './http.js';

export function createMeController(ctx: ServiceContext) {
  const schemas = getSchemas(ctx.config.maxAmountPaise);
  return {
    async get(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      sendSuccess(req, res, 200, await getProfile(ctx, userId));
    },

    async update(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const body = parseOrThrow(schemas.meUpdateBody, req.body);
      sendSuccess(req, res, 200, await updateProfile(ctx, userId, body, req.requestId));
    },
  };
}
