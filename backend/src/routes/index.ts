import { Router, type RequestHandler } from 'express';
import { createAccountController } from '../controllers/accountController.js';
import { createAnalyticsController } from '../controllers/analyticsController.js';
import { createBudgetController } from '../controllers/budgetController.js';
import { createDashboardController } from '../controllers/dashboardController.js';
import { createHealthController } from '../controllers/healthController.js';
import { createMeController } from '../controllers/meController.js';
import { createPeriodController } from '../controllers/periodController.js';
import { createSavingsController } from '../controllers/savingsController.js';
import { createSetupController } from '../controllers/setupController.js';
import { createTransactionController } from '../controllers/transactionController.js';
import { createWishlistController } from '../controllers/wishlistController.js';
import { createUserLoader, requireAuth } from '../middleware/auth.js';
import { requireIdempotencyKey } from '../middleware/idempotency.js';
import { createRateLimiters } from '../middleware/rateLimit.js';
import type { ServiceContext } from '../services/context.js';

/**
 * Versioned API router mounted at /api/v1.
 *
 * Order: public health endpoints → optional rate limiting → per-route auth +
 * user loader. Auth middleware is attached per protected route so that
 * unknown routes still return 404 and wrong methods return 405 instead of a
 * misleading 401.
 */
export function createApiRouter(ctx: ServiceContext): Router {
  const router = Router();
  const auth: RequestHandler[] = [requireAuth, createUserLoader(ctx.prisma)];

  const health = createHealthController(ctx);
  router.get('/health', health.health);
  router.get('/ready', health.ready);

  const limiters = createRateLimiters(ctx.config);
  if (limiters) {
    router.use(limiters.general);
    router.use(limiters.writes);
  }

  const me = createMeController(ctx);
  router.get('/me', ...auth, me.get);
  router.patch('/me', ...auth, me.update);

  const setup = createSetupController(ctx);
  router.post('/setup', ...auth, requireIdempotencyKey, setup.initialize);

  const dashboard = createDashboardController(ctx);
  router.get('/dashboard/summary', ...auth, dashboard.summary);

  const accounts = createAccountController(ctx);
  router.get('/accounts', ...auth, accounts.list);
  router.get('/accounts/:id', ...auth, accounts.get);

  const transactions = createTransactionController(ctx);
  router.get('/transactions', ...auth, transactions.list);
  router.post('/transactions', ...auth, requireIdempotencyKey, transactions.create);
  router.get('/transactions/:id', ...auth, transactions.get);
  router.patch('/transactions/:id', ...auth, transactions.patch);
  router.post('/transactions/:id/reverse', ...auth, requireIdempotencyKey, transactions.reverse);
  router.post('/transactions/:id/correct', ...auth, requireIdempotencyKey, transactions.correct);

  const periods = createPeriodController(ctx);
  router.get('/financial-periods', ...auth, periods.list);
  router.post('/financial-periods', ...auth, periods.create);
  router.get('/financial-periods/current', ...auth, periods.current);
  router.get('/financial-periods/:id', ...auth, periods.get);
  router.post('/financial-periods/:id/close', ...auth, periods.close);

  const budgets = createBudgetController(ctx);
  router.get('/budgets', ...auth, budgets.list);
  router.post('/budgets', ...auth, budgets.create);
  router.get('/budgets/:id', ...auth, budgets.get);
  router.patch('/budgets/:id', ...auth, budgets.patch);

  const savings = createSavingsController(ctx);
  router.get('/savings', ...auth, savings.overview);
  router.get('/savings/goals', ...auth, savings.listGoals);
  router.post('/savings/goals', ...auth, requireIdempotencyKey, savings.createGoal);
  router.patch('/savings/goals/:id', ...auth, savings.updateGoal);
  router.get('/savings/transfers', ...auth, savings.listTransfers);
  router.post('/savings/transfers', ...auth, requireIdempotencyKey, savings.createTransfer);
  router.get('/savings/transfers/:id', ...auth, savings.getTransfer);

  const wishlist = createWishlistController(ctx);
  router.get('/wishlist', ...auth, wishlist.list);
  router.post('/wishlist', ...auth, wishlist.create);
  router.get('/wishlist/:id', ...auth, wishlist.get);
  router.patch('/wishlist/:id', ...auth, wishlist.patch);
  router.delete('/wishlist/:id', ...auth, requireIdempotencyKey, wishlist.remove);

  const analytics = createAnalyticsController(ctx);
  router.get('/analytics/monthly', ...auth, analytics.monthly);

  return router;
}
