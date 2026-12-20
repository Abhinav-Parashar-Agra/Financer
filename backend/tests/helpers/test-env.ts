/** Test-database safety guard shared by every integration helper. */
export function getTestDatabaseUrl(): string {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Test helpers may only run with NODE_ENV=test.');
  }
  const raw = process.env.TEST_DATABASE_URL;
  if (!raw) {
    throw new Error('TEST_DATABASE_URL is not set for tests.');
  }
  const url = new URL(raw);
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
    throw new Error('TEST_DATABASE_URL must use the postgresql:// scheme.');
  }
  const dbName = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!/^[a-z0-9_]+_test$/.test(dbName)) {
    throw new Error(
      `Refusing to use database "${dbName}" in tests: the name must be lowercase and end with "_test".`,
    );
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
    throw new Error('Refusing to use a non-loopback database host in tests.');
  }
  return raw;
}
