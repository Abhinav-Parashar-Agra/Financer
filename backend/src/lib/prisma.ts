import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import type { AppConfig } from '../config/env.js';

export interface PrismaConnectionOptions {
  databaseUrl: string;
  poolMax: number;
  connectTimeoutMs: number;
  queryTimeoutMs: number;
}

/**
 * Create a Prisma client backed by the pg driver adapter with bounded pool
 * size, connect timeout and query timeout. No infinite retries are configured.
 */
export function createPrismaClient(options: PrismaConnectionOptions): PrismaClient {
  const adapter = new PrismaPg({
    connectionString: options.databaseUrl,
    max: options.poolMax,
    connectionTimeoutMillis: options.connectTimeoutMs,
    idleTimeoutMillis: 30_000,
    query_timeout: options.queryTimeoutMs,
    statement_timeout: options.queryTimeoutMs,
  });
  return new PrismaClient({ adapter });
}

export function createPrismaClientFromConfig(config: AppConfig): PrismaClient {
  return createPrismaClient({
    databaseUrl: config.databaseUrl,
    poolMax: config.databasePoolMax,
    connectTimeoutMs: config.databaseConnectTimeoutMs,
    queryTimeoutMs: config.databaseQueryTimeoutMs,
  });
}
