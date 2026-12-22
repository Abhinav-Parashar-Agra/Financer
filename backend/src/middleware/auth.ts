/**
 * Authentication interface for the single-user local application.
 *
 * Identity is resolved server-side only. Production installs the local owner
 * resolver, which reads the `users.is_local_owner` marker from PostgreSQL and
 * never trusts a userId from a body, query string or header. There is no
 * Google OAuth, registration, session cookie or development auth bypass.
 * Tests may inject a resolver through the test-only app factory.
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { PrismaClient } from '../generated/prisma/client.js';
import { AppError, ErrorCodes } from '../errors/AppError.js';
import type { Logger } from '../lib/logger.js';
import { findLocalOwner, findUserById } from '../repositories/userRepository.js';
import type { User } from '../generated/prisma/client.js';
import type { AuthContext } from '../types/auth.js';

export type IdentityResolver = (req: Request) => Promise<AuthContext | null> | AuthContext | null;

/**
 * Resolve the single local owner row from the database. Returns null when no
 * owner has been initialised yet; the server entrypoint ensures the owner
 * exists at startup. Request headers and parameters are ignored.
 */
export function createLocalOwnerResolver(
  prisma: PrismaClient,
  ensureOwner?: () => Promise<User>,
): IdentityResolver {
  return async () => {
    let owner = await findLocalOwner(prisma);
    if (!owner && ensureOwner) {
      owner = await ensureOwner();
    }
    return owner ? { userId: owner.id } : null;
  };
}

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
 * when the local owner row is missing.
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
