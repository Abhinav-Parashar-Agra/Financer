import type { Request, Response } from 'express';
import { AppError, ErrorCodes } from '../errors/AppError.js';
import { checkReadiness } from '../services/readiness.js';
import type { ServiceContext } from '../services/context.js';
import { sendSuccess } from './http.js';

export function createHealthController(ctx: ServiceContext) {
  return {
    health(_req: Request, res: Response): void {
      sendSuccess(_req, res, 200, {
        status: 'ok',
        service: 'financer-backend',
        version: '0.1.0',
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      });
    },

    async ready(req: Request, res: Response): Promise<void> {
      const result = await checkReadiness(ctx.prisma, ctx.config.dbHealthTimeoutMs);
      if (!result.ready) {
        if (result.database === 'schema_missing') {
          throw new AppError(
            503,
            ErrorCodes.SCHEMA_NOT_READY,
            'Database schema is not ready. Run the project migrations and retry.',
            { database: result.database, latencyMs: result.latencyMs },
          );
        }
        throw new AppError(
          503,
          ErrorCodes.SERVICE_NOT_READY,
          'Database is not reachable. The service is not ready.',
          { database: result.database, latencyMs: result.latencyMs },
        );
      }
      sendSuccess(req, res, 200, {
        status: 'ready',
        database: { status: 'up', latencyMs: result.latencyMs },
      });
    },
  };
}
