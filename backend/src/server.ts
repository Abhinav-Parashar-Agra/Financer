/**
 * Production/local server entrypoint.
 *
 * Financer is a single-user application bound to loopback. Identity is the
 * database-marked local owner resolved entirely server-side; no Google OAuth,
 * registration, session cookie or development authentication bypass exists.
 */
import dotenv from 'dotenv';
import { createApp } from './app.js';
import { ConfigError, loadConfig } from './config/env.js';
import { systemClock } from './lib/clock.js';
import { createLogger } from './lib/logger.js';
import { createPrismaClientFromConfig } from './lib/prisma.js';
import { createLocalOwnerResolver } from './middleware/auth.js';
import type { ServiceContext } from './services/context.js';
import { checkReadiness } from './services/readiness.js';
import { ensureLocalOwner } from './services/userService.js';

dotenv.config({ quiet: true });

async function main(): Promise<void> {
  let config;
  try {
    config = loadConfig(process.env);
  } catch (error) {
    if (error instanceof ConfigError) {
      // Config messages never include secret values.
      process.stderr.write(`${error.message}\n`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }

  const logger = createLogger(config.logLevel);
  const prisma = createPrismaClientFromConfig(config);
  const ctx: ServiceContext = { prisma, config, clock: systemClock, logger };

  // Ensure the single local owner exists before accepting live requests. If
  // PostgreSQL is down at startup the server still starts for /health and
  // /ready; the resolver retries owner initialisation on the first request
  // once the database is available.
  try {
    await ensureLocalOwner(ctx);
    logger.info({}, 'local owner identity ready');
  } catch (error) {
    logger.warn(
      { database: 'unavailable' },
      'local owner identity could not be initialised at startup; it will be retried when the database is ready',
    );
    logger.debug({ error }, 'local owner initialisation error');
  }

  const identityResolver = createLocalOwnerResolver(prisma, () => ensureLocalOwner(ctx));

  const { app } = createApp({
    config,
    prisma,
    logger,
    clock: systemClock,
    identityResolver,
  });

  // Probe readiness once for an early, honest log line. The server still
  // starts if PostgreSQL is down so /health stays alive while /ready reports 503.
  const readiness = await checkReadiness(prisma, config.dbHealthTimeoutMs);
  if (readiness.ready) {
    logger.info({ database: 'up', latencyMs: readiness.latencyMs }, 'database readiness check passed');
  } else {
    logger.warn(
      { database: readiness.database, latencyMs: readiness.latencyMs },
      'database is not ready at startup; /api/v1/ready will report 503 until resolved',
    );
  }

  const server = app.listen(config.port, config.host, () => {
    logger.info(
      { host: config.host, port: config.port, nodeEnv: config.nodeEnv, corsOrigins: config.corsOrigins },
      'FINANCER backend listening',
    );
    logger.info({}, 'single local owner identity active; no Google OAuth or registration enabled');
  });

  server.on('error', (error: NodeJS.ErrnoException) => {
    logger.error({ error, code: error.code }, 'HTTP server failed to start');
    process.exitCode = 1;
  });

  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'shutting down');
    const forceExit = setTimeout(() => {
      logger.error({}, 'graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, 10_000);
    forceExit.unref();
    server.close(() => {
      prisma
        .$disconnect()
        .catch(() => undefined)
        .finally(() => {
          clearTimeout(forceExit);
          process.exit(0);
        });
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((error: unknown) => {
  process.stderr.write(`Fatal startup error: ${error instanceof Error ? error.name : 'unknown'}\n`);
  process.exitCode = 1;
});
