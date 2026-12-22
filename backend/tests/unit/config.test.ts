import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../../src/config/env.js';

const BASE_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://financer:local-password@127.0.0.1:5432/financer?schema=public',
};

function expectConfigError(env: NodeJS.ProcessEnv, variable: string, secretLeak?: string): ConfigError {
  try {
    loadConfig(env);
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError);
    const configError = error as ConfigError;
    expect(configError.message).toContain(variable);
    if (secretLeak) expect(configError.message).not.toContain(secretLeak);
    return configError;
  }
  throw new Error('Expected loadConfig to throw ConfigError');
}

describe('validated environment configuration', () => {
  it('applies safe local defaults', () => {
    const config = loadConfig(BASE_ENV);
    expect(config.nodeEnv).toBe('development');
    expect(config.host).toBe('127.0.0.1');
    expect(config.port).toBe(3001);
    expect(config.maxAmountRupees).toBe(10_000_000n);
    expect(config.maxAmountPaise).toBe(1_000_000_000n);
    expect(config.corsOrigins).toEqual([
      'http://127.0.0.1:5173',
      'http://localhost:5173',
      'http://127.0.0.1:4173',
      'http://localhost:4173',
    ]);
    expect(config.rateLimitEnabled).toBe(true);
    expect(config.logLevel).toBe('info');
    expect(config.localOwnerEmail).toBe('aarav.mehta@example.com');
    expect(config.localOwnerFullName).toBe('Aarav Mehta');
  });

  it('validates the single local owner profile fields', () => {
    expectConfigError({ ...BASE_ENV, LOCAL_OWNER_EMAIL: 'not-an-email' }, 'LOCAL_OWNER_EMAIL');
    expectConfigError({ ...BASE_ENV, LOCAL_OWNER_FULL_NAME: 'A' }, 'LOCAL_OWNER_FULL_NAME');
    const custom = loadConfig({
      ...BASE_ENV,
      LOCAL_OWNER_EMAIL: 'Owner@Example.com',
      LOCAL_OWNER_FULL_NAME: 'Local Owner',
    });
    expect(custom.localOwnerEmail).toBe('owner@example.com');
    expect(custom.localOwnerFullName).toBe('Local Owner');
  });

  it('requires a valid PostgreSQL DATABASE_URL and never echoes its password', () => {
    expectConfigError({ ...BASE_ENV, DATABASE_URL: undefined }, 'DATABASE_URL');
    expectConfigError({ ...BASE_ENV, DATABASE_URL: 'mysql://u:secretpw@127.0.0.1/db' }, 'DATABASE_URL', 'secretpw');
    expectConfigError({ ...BASE_ENV, DATABASE_URL: 'not-a-url-secretpw' }, 'DATABASE_URL', 'secretpw');
    expectConfigError({ ...BASE_ENV, DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/' }, 'DATABASE_URL', ':p@');
    expectConfigError(
      {
        ...BASE_ENV,
        DATABASE_URL: 'postgresql://financer:change-me-locally@127.0.0.1:5432/financer',
      },
      'DATABASE_URL',
      'change-me-locally',
    );
  });

  it('refuses remote databases and public binding unless explicitly allowed', () => {
    expectConfigError(
      { ...BASE_ENV, DATABASE_URL: 'postgresql://u:superpass@db.example.com:5432/financer' },
      'DATABASE_URL',
      'superpass',
    );
    const remoteAllowed = loadConfig({
      ...BASE_ENV,
      DATABASE_URL: 'postgresql://u:superpass@db.example.com:5432/financer',
      ALLOW_REMOTE_DATABASE: 'true',
    });
    expect(remoteAllowed.allowRemoteDatabase).toBe(true);

    expectConfigError({ ...BASE_ENV, HOST: '0.0.0.0' }, 'HOST');
    const publicBind = loadConfig({ ...BASE_ENV, HOST: '0.0.0.0', ALLOW_NON_LOOPBACK_BIND: 'true' });
    expect(publicBind.host).toBe('0.0.0.0');
  });

  it('refuses NODE_ENV=test against a database not named *_test', () => {
    expectConfigError({ ...BASE_ENV, NODE_ENV: 'test' }, 'DATABASE_URL');
    const ok = loadConfig({
      ...BASE_ENV,
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://financer:local-password@127.0.0.1:5432/financer_test?schema=public',
    });
    expect(ok.nodeEnv).toBe('test');
  });

  it('requires explicit CORS origins in production and rejects wildcards or malformed origins', () => {
    expectConfigError({ ...BASE_ENV, NODE_ENV: 'production' }, 'CORS_ORIGINS');
    expectConfigError({ ...BASE_ENV, CORS_ORIGINS: '*' }, 'CORS_ORIGINS');
    expectConfigError({ ...BASE_ENV, CORS_ORIGINS: 'https://app.example.com/path' }, 'CORS_ORIGINS');
    expectConfigError({ ...BASE_ENV, CORS_ORIGINS: 'https://user:pass@app.example.com' }, 'CORS_ORIGINS', 'pass');
    expectConfigError({ ...BASE_ENV, CORS_ORIGINS: 'ftp://app.example.com' }, 'CORS_ORIGINS');
    expectConfigError({ ...BASE_ENV, CORS_ORIGINS: ' , ' }, 'CORS_ORIGINS');

    const prod = loadConfig({
      ...BASE_ENV,
      NODE_ENV: 'production',
      CORS_ORIGINS: 'https://app.example.com, https://app.example.com/',
    });
    expect(prod.corsOrigins).toEqual(['https://app.example.com']);

    const local = loadConfig({
      ...BASE_ENV,
      CORS_ORIGINS: 'http://127.0.0.1:5173,http://localhost:5173',
    });
    expect(local.corsOrigins).toEqual(['http://127.0.0.1:5173', 'http://localhost:5173']);
  });

  it('validates ports, booleans, limits, timeouts and enums', () => {
    expectConfigError({ ...BASE_ENV, PORT: 'abc' }, 'PORT');
    expectConfigError({ ...BASE_ENV, PORT: '70000' }, 'PORT');
    expectConfigError({ ...BASE_ENV, PORT: '0' }, 'PORT');
    expectConfigError({ ...BASE_ENV, ALLOW_REMOTE_DATABASE: 'yes' }, 'ALLOW_REMOTE_DATABASE');
    expectConfigError({ ...BASE_ENV, NODE_ENV: 'staging' }, 'NODE_ENV');
    expectConfigError({ ...BASE_ENV, LOG_LEVEL: 'verbose' }, 'LOG_LEVEL');
    expectConfigError({ ...BASE_ENV, MAX_AMOUNT_RUPEES: '0' }, 'MAX_AMOUNT_RUPEES');
    expectConfigError({ ...BASE_ENV, MAX_AMOUNT_RUPEES: '1.5' }, 'MAX_AMOUNT_RUPEES');
    expectConfigError({ ...BASE_ENV, JSON_BODY_LIMIT: '10gb' }, 'JSON_BODY_LIMIT');
    expectConfigError({ ...BASE_ENV, JSON_BODY_LIMIT: 'huge' }, 'JSON_BODY_LIMIT');
    expectConfigError({ ...BASE_ENV, DATABASE_POOL_MAX: '0' }, 'DATABASE_POOL_MAX');
    expectConfigError({ ...BASE_ENV, DB_HEALTH_TIMEOUT_MS: '10' }, 'DB_HEALTH_TIMEOUT_MS');

    const custom = loadConfig({
      ...BASE_ENV,
      PORT: '4100',
      MAX_AMOUNT_RUPEES: '5000',
      JSON_BODY_LIMIT: '64kb',
      RATE_LIMIT_ENABLED: 'false',
      CORS_ORIGINS: 'http://127.0.0.1:5173',
    });
    expect(custom.port).toBe(4100);
    expect(custom.maxAmountPaise).toBe(500_000n);
    expect(custom.jsonBodyLimit).toBe('64kb');
    expect(custom.rateLimitEnabled).toBe(false);
    expect(custom.corsOrigins).toEqual(['http://127.0.0.1:5173']);
  });
});
