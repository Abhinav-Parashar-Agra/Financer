/**
 * Create the isolated test database if it does not exist yet.
 *
 * Safety: this script only runs against a database whose name ends with
 * `_test`. It connects to the `postgres` maintenance database with the same
 * credentials and issues CREATE DATABASE. It never drops or resets anything.
 *
 * Usage (from backend/):
 *   TEST_DATABASE_URL=postgresql://user:pass@127.0.0.1:5432/financer_test npm run db:test:create
 */
import 'dotenv/config';
import { Client } from 'pg';

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

async function main(): Promise<void> {
  const raw = process.env.TEST_DATABASE_URL;
  if (!raw) {
    throw new Error('TEST_DATABASE_URL is not set. Add it to backend/.env or the shell environment.');
  }

  const url = new URL(raw);
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
    throw new Error('TEST_DATABASE_URL must use the postgresql:// scheme.');
  }
  const databaseName = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!/^[a-z0-9_]+_test$/.test(databaseName)) {
    throw new Error(
      `Refusing to create "${databaseName}": the test database name must be lowercase and end with "_test".`,
    );
  }

  const adminUrl = new URL(raw);
  adminUrl.pathname = '/postgres';
  adminUrl.search = '';

  const client = new Client({ connectionString: adminUrl.toString() });
  await client.connect();
  try {
    const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      databaseName,
    ]);
    if (existing.rowCount && existing.rowCount > 0) {
      console.log(`Test database "${databaseName}" already exists.`);
      return;
    }
    await client.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    console.log(`Created test database "${databaseName}".`);
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
