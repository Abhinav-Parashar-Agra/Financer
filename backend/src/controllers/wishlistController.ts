import type { Request, Response } from 'express';
import { getAuth } from '../middleware/auth.js';
import { getIdempotencyKey } from '../middleware/idempotency.js';
import {
  createWishlistItem,
  deleteWishlistItem,
  getWishlistItem,
  listWishlist,
  updateWishlistItem,
} from '../services/wishlistService.js';
import type { ServiceContext } from '../services/context.js';
import { getSchemas, parseOrThrow } from '../validators/schemas.js';
import { sendIdempotent, sendSuccess } from './http.js';

export function createWishlistController(ctx: ServiceContext) {
  const schemas = getSchemas(ctx.config.maxAmountPaise);
  return {
    async list(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      parseOrThrow(schemas.emptyQuery, req.query);
      sendSuccess(req, res, 200, await listWishlist(ctx, userId));
    },

    async create(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const body = parseOrThrow(schemas.wishlistCreateBody, req.body);
      const item = await createWishlistItem(
        ctx,
        userId,
        {
          name: body.name,
          pricePaise: body.price,
          productUrl: body.productUrl ?? null,
          artwork: body.artwork ?? 'GENERIC',
        },
        req.requestId,
      );
      sendSuccess(req, res, 201, item);
    },

    async get(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const { id } = parseOrThrow(schemas.idParams, req.params);
      sendSuccess(req, res, 200, await getWishlistItem(ctx, userId, id));
    },

    async patch(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const { id } = parseOrThrow(schemas.idParams, req.params);
      const body = parseOrThrow(schemas.wishlistUpdateBody, req.body);
      const item = await updateWishlistItem(
        ctx,
        userId,
        id,
        {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.price !== undefined ? { pricePaise: body.price } : {}),
          ...(body.productUrl !== undefined ? { productUrl: body.productUrl } : {}),
          ...(body.artwork !== undefined ? { artwork: body.artwork } : {}),
        },
        req.requestId,
      );
      sendSuccess(req, res, 200, item);
    },

    async remove(req: Request, res: Response): Promise<void> {
      const { userId } = getAuth(req);
      const { id } = parseOrThrow(schemas.idParams, req.params);
      const body = parseOrThrow(schemas.wishlistDeleteBody, req.body ?? {});
      const result = await deleteWishlistItem(
        ctx,
        userId,
        id,
        { date: body.date },
        getIdempotencyKey(req),
        req.requestId,
      );
      sendIdempotent(req, res, result);
    },
  };
}
