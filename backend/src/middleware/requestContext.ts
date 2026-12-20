import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { Logger } from '../lib/logger.js';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{8,64}$/;

/**
 * Assign a request id, set safe response headers and emit one structured
 * access log line when the response finishes. Logs never include query
 * strings, bodies or headers.
 */
export function createRequestContextMiddleware(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const incoming = req.get('X-Request-Id');
    const requestId = incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('Cache-Control', 'no-store');

    // Capture these before routing mutates req.url for mounted routers.
    const method = req.method;
    const path = req.path;
    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      logger.info(
        {
          requestId,
          method,
          path,
          statusCode: res.statusCode,
          durationMs: Math.round(durationMs * 10) / 10,
          userId: req.auth?.userId ?? null,
        },
        'request completed',
      );
    });
    next();
  };
}
