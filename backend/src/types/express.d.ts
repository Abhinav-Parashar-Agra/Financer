import type { AuthContext } from './auth.js';

declare global {
  namespace Express {
    interface Request {
      /** Correlation id assigned by requestContext middleware. */
      requestId: string;
      /** Server-resolved identity. Never derived from request bodies or query params. */
      auth?: AuthContext;
      /** Validated Idempotency-Key header for financial writes. */
      idempotencyKey?: string;
    }
  }
}

export {};
