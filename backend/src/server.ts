/**
 * Production/local server entrypoint.
 *
 * Google OAuth is scheduled for Day 4, so this entrypoint wires the explicit
 * "no identity" resolver: every protected route returns 401 UNAUTHENTICATED
 * until real server-side session verification is added. There is deliberately
 * no development authentication bypass here.
 */
import dotenv from 'dotenv';
import { createApp } from './app.js';
import { ConfigError, loadConfig } from './config/env.js';
import { systemClock } from './lib/clock.js';
import { createLogger } from './lib/logger.js';
import { createPrismaClientFromConfig } from './lib/prisma.js';
import { noIdentityResolver } from './middleware/auth.js';
import { checkReadiness } from './services/readiness.js';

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

  const { app } = createApp({
    config,
    prisma,
    logger,
    clock: systemClock,
    identityResolver: noIdentityResolver,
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
    logger.warn(
      {},
      'authentication provider is not configured yet (Day 4 OAuth); protected routes return 401',
    );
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
