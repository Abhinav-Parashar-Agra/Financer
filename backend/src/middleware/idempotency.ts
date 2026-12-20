import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError, ErrorCodes } from '../errors/AppError.js';

const KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

/** Require a well-formed Idempotency-Key header on financial write routes. */
export const requireIdempotencyKey: RequestHandler = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  const raw = req.get('Idempotency-Key');
  if (!raw) {
    next(
      new AppError(
        400,
        ErrorCodes.IDEMPOTENCY_KEY_REQUIRED,
        'Idempotency-Key header is required for financial write operations.',
      ),
    );
    return;
  }
  if (!KEY_PATTERN.test(raw)) {
    next(
      new AppError(
        400,
        ErrorCodes.VALIDATION_ERROR,
        'Idempotency-Key must be 8–128 characters using letters, digits, dot, colon, underscore or hyphen.',
        {
          issues: [
            {
              path: 'Idempotency-Key',
              message: 'Invalid Idempotency-Key format.',
              code: 'custom',
            },
          ],
        },
      ),
    );
    return;
  }
  req.idempotencyKey = raw;
  next();
};

export function getIdempotencyKey(req: Request): string {
  if (!req.idempotencyKey) {
    throw new AppError(
      400,
      ErrorCodes.IDEMPOTENCY_KEY_REQUIRED,
      'Idempotency-Key header is required for financial write operations.',
    );
  }
  return req.idempotencyKey;
}
