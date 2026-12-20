import { describe, expect, it } from 'vitest';
import { createLogger, redactValue, sanitizeString } from '../../src/lib/logger.js';

describe('structured logger redaction', () => {
  it('scrubs connection-string passwords and bearer tokens from strings', () => {
    expect(
      sanitizeString('connect postgresql://financer:supersecret@127.0.0.1:5432/financer failed'),
    ).toBe('connect postgresql://financer:[REDACTED]@127.0.0.1:5432/financer failed');
    expect(sanitizeString('Authorization: Bearer abc.def.ghi')).toBe(
      'Authorization: Bearer [REDACTED]',
    );
    expect(sanitizeString('Basic dXNlcjpwYXNz')).toBe('Basic [REDACTED]');
  });

  it('redacts sensitive keys recursively and serializes BigInt/Error safely', () => {
    const redacted = redactValue({
      authorization: 'Bearer secret',
      nested: { password: 'hunter2', cookie: 'sid=1', safe: 'value' },
      databaseUrl: 'postgresql://u:p@127.0.0.1/db',
      amountPaise: 125_050n,
      error: Object.assign(new Error('failed at postgresql://u:topsecret@127.0.0.1/db'), {
        code: 'ECONNREFUSED',
      }),
    }) as Record<string, unknown>;

    expect(redacted.authorization).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).password).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).cookie).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).safe).toBe('value');
    expect(redacted.databaseUrl).toBe('[REDACTED]');
    expect(redacted.amountPaise).toBe('125050');
    expect(redacted.error).toMatchObject({
      name: 'Error',
      code: 'ECONNREFUSED',
      message: 'failed at postgresql://u:[REDACTED]@127.0.0.1/db',
    });
  });

  it('emits one JSON line per entry and honors log levels', () => {
    const lines: string[] = [];
    const logger = createLogger('warn', { write: (line) => lines.push(line) });
    logger.info({ requestId: 'r1' }, 'ignored');
    logger.warn({ requestId: 'r1', authorization: 'Bearer topsecret', amount: 10n }, 'careful');
    logger.error({ requestId: 'r2' }, 'failure');

    expect(lines).toHaveLength(2);
    const parsed = lines.map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(parsed[0]).toMatchObject({
      level: 'warn',
      msg: 'careful',
      requestId: 'r1',
      authorization: '[REDACTED]',
      amount: '10',
    });
    expect(parsed[1]).toMatchObject({ level: 'error', msg: 'failure' });
    expect(lines.join('\n')).not.toContain('topsecret');
  });

  it('silent logger never writes', () => {
    const lines: string[] = [];
    const logger = createLogger('silent', { write: (line) => lines.push(line) });
    logger.error({}, 'x');
    logger.info({}, 'y');
    expect(lines).toHaveLength(0);
  });
});
