import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ROUTE_PATTERNS } from '../../src/middleware/notFound.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const specPath = path.resolve(here, '../../../docs/openapi.yaml');
const spec = parse(fs.readFileSync(specPath, 'utf8')) as Record<string, any>;

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head'] as const;

function templateToOpenApi(template: string): string {
  return template.replace(/^\/api\/v1/, '').replace(/:([A-Za-z0-9_]+)/g, '{$1}');
}

function resolvePointer(ref: string): unknown {
  const segments = ref
    .replace(/^#\//, '')
    .split('/')
    .map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'));
  let current: unknown = spec;
  for (const segment of segments) {
    if (current === null || typeof current !== 'object' || !(segment in (current as object))) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

function collectRefs(value: unknown, refs: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectRefs(item, refs);
  } else if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (key === '$ref' && typeof entry === 'string') refs.push(entry);
      else collectRefs(entry, refs);
    }
  }
  return refs;
}

describe('OpenAPI specification', () => {
  it('is a well-formed OpenAPI 3 document with every local $ref resolvable', () => {
    expect(spec.openapi).toMatch(/^3\.0\.\d+$/);
    expect(spec.info?.title).toBe('FINANCER Backend API');
    expect(spec.servers?.[0]?.url).toBe('http://127.0.0.1:3001/api/v1');
    expect(spec.components?.securitySchemes?.sessionCookie).toBeTruthy();

    const refs = collectRefs(spec);
    expect(refs.length).toBeGreaterThan(50);
    for (const ref of refs) {
      expect(ref.startsWith('#/'), `external refs are not allowed: ${ref}`).toBe(true);
      expect(resolvePointer(ref), `unresolved $ref ${ref}`).toBeDefined();
    }
  });

  it('documents exactly the routes and methods implemented by the API router', () => {
    const documented = new Set<string>();
    for (const [routePath, pathItem] of Object.entries(spec.paths as Record<string, any>)) {
      for (const method of HTTP_METHODS) {
        if (pathItem?.[method]) documented.add(`${method.toUpperCase()} ${routePath}`);
      }
    }

    const implemented = new Set<string>();
    for (const entry of ROUTE_PATTERNS) {
      const openApiPath = templateToOpenApi(entry.template);
      for (const method of entry.methods) {
        implemented.add(`${method.toUpperCase()} ${openApiPath}`);
      }
    }

    expect([...documented].sort()).toEqual([...implemented].sort());
  });

  it('marks protected operations with 401 and financial writes with Idempotency-Key', () => {
    const publicOps = new Set(['GET /health', 'GET /ready']);
    const idempotentOps = new Set([
      'POST /setup',
      'POST /transactions',
      'POST /transactions/{id}/reverse',
      'POST /transactions/{id}/correct',
      'POST /savings/goals',
      'POST /savings/transfers',
      'DELETE /wishlist/{id}',
    ]);

    for (const [routePath, pathItem] of Object.entries(spec.paths as Record<string, any>)) {
      for (const method of HTTP_METHODS) {
        const operation = pathItem?.[method];
        if (!operation) continue;
        const key = `${method.toUpperCase()} ${routePath}`;
        if (!publicOps.has(key)) {
          expect(operation.responses?.['401'], `${key} should document 401`).toBeDefined();
        } else {
          expect(operation.security).toEqual([]);
        }
        const params = (operation.parameters ?? []) as Array<{ $ref?: string }>;
        const hasIdempotency = params.some((p) => p.$ref === '#/components/parameters/IdempotencyKey');
        expect(hasIdempotency, `${key} Idempotency-Key`).toBe(idempotentOps.has(key));
      }
    }
    expect(spec.components.parameters.IdempotencyKey.required).toBe(true);
  });

  it('documents money as decimal strings and the standard error envelope', () => {
    expect(spec.components.schemas.Money.type).toBe('string');
    expect(spec.components.schemas.Money.example).toBe('1250.50');
    expect(spec.components.schemas.ErrorEnvelope.required).toEqual(['success', 'error']);
    expect(spec.components.schemas.ErrorEnvelope.properties.error.required).toEqual([
      'code',
      'message',
      'requestId',
    ]);
    expect(spec.components.schemas.Budget.properties.warningLevel.enum).toEqual([
      'none',
      'informational',
      'warning',
      'exhausted',
      'overspending',
    ]);
  });
});
