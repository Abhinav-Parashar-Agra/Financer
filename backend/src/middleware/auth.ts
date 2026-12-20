/**
 * Authentication interface.
 *
 * Identity is resolved server-side by an injected resolver. The production
 * entrypoint currently installs `noIdentityResolver` because Google OAuth is
 * scheduled for Day 4 — every protected route returns 401 until real session
 * verification is wired in. Tests inject a resolver through the test-only app
 * factory. No route ever accepts a userId from a request body, query or
 * arbitrary header in production.
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { PrismaClient } from '../generated/prisma/client.js';
import { AppError, ErrorCodes } from '../errors/AppError.js';
import type { Logger } from '../lib/logger.js';
import { findUserById } from '../repositories/userRepository.js';
import type { AuthContext } from '../types/auth.js';

export type IdentityResolver = (req: Request) => Promise<AuthContext | null> | AuthContext | null;

/** Default resolver: no identity is ever established (OAuth arrives on Day 4). */
export const noIdentityResolver: IdentityResolver = () => null;

export function createIdentityMiddleware(
  resolver: IdentityResolver,
  logger: Logger,
): RequestHandler {
  return async (req, _res, next) => {
    try {
      const identity = await resolver(req);
      if (identity && typeof identity.userId === 'string' && identity.userId.length > 0) {
        req.auth = { userId: identity.userId };
      } else {
        req.auth = undefined;
      }
    } catch (error) {
      // Fail closed: an identity lookup failure is treated as unauthenticated.
      req.auth = undefined;
      logger.warn({ requestId: req.requestId, error }, 'identity resolution failed');
    }
    next();
  };
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth?.userId) {
    next(new AppError(401, ErrorCodes.UNAUTHENTICATED, 'Authentication is required.'));
    return;
  }
  next();
}

/**
 * Verify that the server-established identity still maps to an existing user.
 * Mounted after requireAuth so every protected request fails closed with 401
 * when the identity is stale, deleted or forged to a nonexistent user id.
 */
export function createUserLoader(prisma: PrismaClient): RequestHandler {
  return async (req, _res, next) => {
    if (!req.auth?.userId) {
      next(new AppError(401, ErrorCodes.UNAUTHENTICATED, 'Authentication is required.'));
      return;
    }
    const user = await findUserById(prisma, req.auth.userId);
    if (!user) {
      next(new AppError(401, ErrorCodes.USER_NOT_FOUND, 'Authenticated user no longer exists.'));
      return;
    }
    next();
  };
}

/** Read the server-established identity. Throws 401 if middleware was bypassed. */
export function getAuth(req: Request): AuthContext {
  if (!req.auth?.userId) {
    throw new AppError(401, ErrorCodes.UNAUTHENTICATED, 'Authentication is required.');
  }
  return req.auth;
}
