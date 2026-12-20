import type { AppConfig } from '../config/env.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { Clock } from '../lib/clock.js';
import type { Logger } from '../lib/logger.js';

/** Shared dependencies passed to every service function. */
export interface ServiceContext {
  prisma: PrismaClient;
  config: AppConfig;
  clock: Clock;
  logger: Logger;
}
