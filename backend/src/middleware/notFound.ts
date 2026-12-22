import type { NextFunction, Request, Response } from 'express';
import { AppError, ErrorCodes } from '../errors/AppError.js';

export interface RoutePattern {
  /** OpenAPI-style template, e.g. /api/v1/transactions/:id */
  template: string;
  pattern: RegExp;
  methods: string[];
}

function compileRoute(pathTemplate: string): RegExp {
  const escaped = pathTemplate
    .split('/')
    .map((segment) => {
      if (segment.startsWith(':')) return '[^/]+';
      return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return new RegExp(`^${escaped}/?$`);
}

function route(pathTemplate: string, methods: string[]): RoutePattern {
  return { template: pathTemplate, pattern: compileRoute(pathTemplate), methods };
}

/** Method table for every /api/v1 route; used to answer 405 instead of 404 on a wrong verb. */
export const ROUTE_PATTERNS: RoutePattern[] = [
  route('/api/v1/health', ['GET']),
  route('/api/v1/ready', ['GET']),
  route('/api/v1/me', ['GET', 'PATCH']),
  route('/api/v1/setup', ['POST']),
  route('/api/v1/dashboard/summary', ['GET']),
  route('/api/v1/accounts', ['GET']),
  route('/api/v1/accounts/:id', ['GET']),
  route('/api/v1/transactions', ['GET', 'POST']),
  route('/api/v1/transactions/:id', ['GET', 'PATCH']),
  route('/api/v1/transactions/:id/reverse', ['POST']),
  route('/api/v1/transactions/:id/correct', ['POST']),
  route('/api/v1/financial-periods', ['GET', 'POST']),
  route('/api/v1/financial-periods/current', ['GET']),
  route('/api/v1/financial-periods/:id', ['GET']),
  route('/api/v1/financial-periods/:id/close', ['POST']),
  route('/api/v1/budgets', ['GET', 'POST']),
  route('/api/v1/budgets/:id', ['GET', 'PATCH']),
  route('/api/v1/savings', ['GET']),
  route('/api/v1/savings/goals', ['GET', 'POST']),
  route('/api/v1/savings/goals/:id', ['PATCH']),
  route('/api/v1/savings/transfers', ['GET', 'POST']),
  route('/api/v1/savings/transfers/:id', ['GET']),
  route('/api/v1/wishlist', ['GET', 'POST']),
  route('/api/v1/wishlist/:id', ['GET', 'PATCH', 'DELETE']),
  route('/api/v1/analytics/monthly', ['GET']),
];

export function findAllowedMethods(path: string): string[] | null {
  const normalized = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  for (const entry of ROUTE_PATTERNS) {
    if (entry.pattern.test(normalized)) return entry.methods;
  }
  return null;
}

export function notFoundHandler(req: Request, res: Response, next: NextFunction): void {
  const allowed = findAllowedMethods(req.path);
  if (allowed && !allowed.includes(req.method)) {
    res.setHeader('Allow', [...allowed, 'OPTIONS'].join(', '));
    next(
      new AppError(
        405,
        ErrorCodes.METHOD_NOT_ALLOWED,
        `Method ${req.method} is not allowed for this route.`,
      ),
    );
    return;
  }
  if (allowed) {
    res.setHeader('Allow', [...allowed, 'OPTIONS'].join(', '));
  }
  next(new AppError(404, ErrorCodes.ROUTE_NOT_FOUND, 'Route not found.'));
}
