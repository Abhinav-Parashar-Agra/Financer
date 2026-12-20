import { rateLimit, ipKeyGenerator, type RateLimitRequestHandler } from 'express-rate-limit';
import type { Request } from 'express';
import type { AppConfig } from '../config/env.js';
import { AppError, ErrorCodes } from '../errors/AppError.js';

function clientKey(req: Request): string {
  // Prefer the server-established authenticated identity; otherwise bucket by IP
  // using the IPv6-safe helper from express-rate-limit.
  if (req.auth?.userId) return `user:${req.auth.userId}`;
  return `ip:${ipKeyGenerator(req.ip ?? 'unknown')}`;
}

function isHealthRoute(req: Request): boolean {
  return req.path === '/health' || req.path === '/ready';
}

function onLimitReached(_req: Request, _res: unknown, next: (error?: unknown) => void): void {
  next(
    new AppError(
      429,
      ErrorCodes.RATE_LIMITED,
      'Too many requests. Please slow down and retry later.',
    ),
  );
}

export interface RateLimiters {
  general: RateLimitRequestHandler;
  writes: RateLimitRequestHandler;
}

/**
 * Rate-limiting architecture: a general limiter for every protected API call
 * and a stricter limiter for non-GET financial writes. Keys fall back to IP
 * today and automatically switch to per-user buckets once authentication is
 * wired on Day 4. In-memory store is appropriate for a single local process; a
 * shared store would be required if the backend were ever deployed multi-node.
 */
export function createRateLimiters(config: AppConfig): RateLimiters | null {
  if (!config.rateLimitEnabled) return null;

  const general = rateLimit({
    windowMs: config.rateLimitWindowMs,
    limit: config.rateLimitMax,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: clientKey,
    skip: isHealthRoute,
    handler: onLimitReached,
  });

  const writes = rateLimit({
    windowMs: config.rateLimitWindowMs,
    limit: config.rateLimitWriteMax,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: clientKey,
    skip: (req) => isHealthRoute(req) || req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS',
    handler: onLimitReached,
  });

  return { general, writes };
}
