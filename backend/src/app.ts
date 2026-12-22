import express, { type Express } from 'express';
import helmet from 'helmet';
import type { AppConfig } from './config/env.js';
import type { PrismaClient } from './generated/prisma/client.js';
import { systemClock, type Clock } from './lib/clock.js';
import { createLogger, type Logger } from './lib/logger.js';
import {
  createIdentityMiddleware,
  createLocalOwnerResolver,
  type IdentityResolver,
} from './middleware/auth.js';
import { createCorsMiddleware } from './middleware/cors.js';
import { createErrorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFound.js';
import { createRequestContextMiddleware } from './middleware/requestContext.js';
import { createApiRouter } from './routes/index.js';
import type { ServiceContext } from './services/context.js';

export interface CreateAppDeps {
  config: AppConfig;
  prisma: PrismaClient;
  clock?: Clock;
  logger?: Logger;
  /**
   * Identity resolver. Defaults to the server-side local owner resolver.
   * Tests may inject a test-only resolver; request-supplied user ids are
   * never accepted.
   */
  identityResolver?: IdentityResolver;
}

export interface FinancerApp {
  app: Express;
  ctx: ServiceContext;
}

export function createApp(deps: CreateAppDeps): FinancerApp {
  const logger = deps.logger ?? createLogger(deps.config.logLevel);
  const ctx: ServiceContext = {
    prisma: deps.prisma,
    config: deps.config,
    clock: deps.clock ?? systemClock,
    logger,
  };

  const app = express();
  app.disable('x-powered-by');
  // Never trust X-Forwarded-For from arbitrary clients; local deployment has no proxy.
  app.set('trust proxy', false);

  app.use(createRequestContextMiddleware(logger));
  app.use(helmet());
  app.use(createCorsMiddleware(deps.config));
  app.use(
    express.json({
      limit: deps.config.jsonBodyLimit,
      strict: false,
      type: ['application/json', 'application/*+json'],
    }),
  );
  app.use(
    createIdentityMiddleware(
      deps.identityResolver ?? createLocalOwnerResolver(deps.prisma),
      logger,
    ),
  );
  app.use('/api/v1', createApiRouter(ctx));
  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return { app, ctx };
}
