import cors, { type CorsOptions } from 'cors';
import type { RequestHandler } from 'express';
import type { AppConfig } from '../config/env.js';
import { AppError, ErrorCodes } from '../errors/AppError.js';

/**
 * Strict CORS allowlist. Only exact origins from configuration are accepted;
 * requests without an Origin header (curl, server-to-server, same-origin) pass
 * through. Disallowed browser origins receive 403 CORS_ORIGIN_NOT_ALLOWED.
 */
export function createCorsMiddleware(config: AppConfig): RequestHandler {
  const allowed = new Set(config.corsOrigins);
  const options: CorsOptions = {
    origin(origin, callback) {
      if (!origin) {
        callback(null, false);
        return;
      }
      if (allowed.has(origin)) {
        callback(null, true);
        return;
      }
      callback(
        new AppError(
          403,
          ErrorCodes.CORS_ORIGIN_NOT_ALLOWED,
          'Origin is not allowed by the CORS policy.',
        ),
      );
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Idempotency-Key', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'Idempotent-Replayed', 'RateLimit', 'RateLimit-Policy', 'Retry-After'],
    maxAge: 600,
    optionsSuccessStatus: 204,
  };
  return cors(options);
}
