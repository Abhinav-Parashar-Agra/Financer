/**
 * Vitest global setup: validate the isolated test database, create it if it
 * does not exist, and apply Prisma migrations. Never touches any database
 * whose name does not end with `_test`.
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { Client } from 'pg';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function assertTestDatabaseUrl(raw: string | undefined): string {
  if (!raw) {
    throw new Error(
      'TEST_DATABASE_URL is not set. Add it to backend/.env.test (see backend/.env.example) before running tests.',
    );
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('TEST_DATABASE_URL is not a valid URL.');
  }
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
    throw new Error('TEST_DATABASE_URL must use the postgresql:// scheme.');
  }
  const dbName = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!/^[a-z0-9_]+_test$/.test(dbName)) {
    throw new Error(
      `Refusing to run tests against "${dbName}": the database name must be lowercase and end with "_test".`,
    );
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
    throw new Error('Refusing to run tests against a non-loopback database host.');
  }
  return raw;
}

export default async function globalSetup(): Promise<void> {
  dotenv.config({ path: path.join(backendRoot, '.env'), quiet: true });
  dotenv.config({ path: path.join(backendRoot, '.env.test'), quiet: true });
  process.env.NODE_ENV = 'test';

  const testUrl = assertTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  process.env.TEST_DATABASE_URL = testUrl;

  // Ensure the test database exists (CREATE DATABASE only; never drops anything).
  const parsed = new URL(testUrl);
  const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  const adminUrl = new URL(testUrl);
  adminUrl.pathname = '/postgres';
  adminUrl.search = '';

  const admin = new Client({ connectionString: adminUrl.toString(), connectionTimeoutMillis: 5000 });
  try {
    await admin.connect();
  } catch (error) {
    throw new Error(
      `Cannot connect to PostgreSQL to prepare the test database: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
  }
  try {
    const existing = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (!existing.rowCount) {
      await admin.query(`CREATE DATABASE "${dbName.replaceAll('"', '""')}"`);
    }
  } finally {
    await admin.end();
  }

  // Apply migrations to the TEST database only.
  const require = createRequire(import.meta.url);
  const prismaCli = require.resolve('prisma/build/index.js');
  try {
    execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
      cwd: backendRoot,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        DATABASE_URL: testUrl,
      },
      stdio: 'pipe',
    });
  } catch (error) {
    const failure = error as { stdout?: Buffer; stderr?: Buffer; message?: string };
    const output = `${failure.stdout?.toString() ?? ''}\n${failure.stderr?.toString() ?? ''}`.trim();
    throw new Error(`Failed to apply migrations to the test database:\n${output || failure.message}`);
  }
}
