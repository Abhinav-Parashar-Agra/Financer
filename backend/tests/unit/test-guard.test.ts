import { afterEach, describe, expect, it } from 'vitest';
import { getTestDatabaseUrl } from '../helpers/test-env.js';

const originalTestUrl = process.env.TEST_DATABASE_URL;
const originalNodeEnv = process.env.NODE_ENV;

afterEach(() => {
  process.env.TEST_DATABASE_URL = originalTestUrl;
  process.env.NODE_ENV = originalNodeEnv;
});

describe('test database safety guard', () => {
  it('accepts only an isolated loopback *_test database under NODE_ENV=test', () => {
    process.env.NODE_ENV = 'test';
    process.env.TEST_DATABASE_URL =
      'postgresql://financer:pw@127.0.0.1:5432/financer_test?schema=public';
    expect(getTestDatabaseUrl()).toContain('financer_test');

    process.env.TEST_DATABASE_URL = 'postgresql://financer:pw@localhost:5432/financer_test';
    expect(getTestDatabaseUrl()).toContain('financer_test');

    // Development/production database name is refused.
    process.env.TEST_DATABASE_URL = 'postgresql://financer:pw@127.0.0.1:5432/financer?schema=public';
    expect(() => getTestDatabaseUrl()).toThrow(/_test/);

    // Remote hosts are refused.
    process.env.TEST_DATABASE_URL = 'postgresql://financer:pw@db.example.com:5432/financer_test';
    expect(() => getTestDatabaseUrl()).toThrow(/non-loopback/);

    // Non-test NODE_ENV is refused even with a _test database.
    process.env.TEST_DATABASE_URL = 'postgresql://financer:pw@127.0.0.1:5432/financer_test';
    process.env.NODE_ENV = 'production';
    expect(() => getTestDatabaseUrl()).toThrow(/NODE_ENV=test/);

    // Missing URL is refused.
    process.env.NODE_ENV = 'test';
    delete process.env.TEST_DATABASE_URL;
    expect(() => getTestDatabaseUrl()).toThrow(/not set/);
  });
});
