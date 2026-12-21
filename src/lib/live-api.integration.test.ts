/**
 * Gated live frontend↔backend contract + reconciliation test.
 *
 * Runs only when FINANCER_LIVE_API_URL and FINANCER_LIVE_TEST_USER are set
 * (against the test-only backend harness on the isolated *_test database).
 * The identity header below is injected by this test only; the production
 * frontend/backend never uses it.
 */
import { beforeAll, describe, expect, it } from 'vitest';

import { ApiError, createApiClient, type ApiClient } from './api-client';
import { loadLiveSnapshot } from './live-snapshot';
import { parseMoneyToPaise, paiseToDecimalString } from './money';
import {
  getBudgetProgressList,
  getBucketBalances,
  getFinancialSummary,
  getMonthlyAnalytics,
  getMonthlyTrend,
  getPeriodTransactions,
  getTotalsForPeriod,
} from '@/utils/finance';
import type { FinanceState } from '@/types/finance';

const testEnv =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
const API_URL = testEnv.FINANCER_LIVE_API_URL;
const TEST_USER = testEnv.FINANCER_LIVE_TEST_USER;
const EMPTY_USER = testEnv.FINANCER_LIVE_EMPTY_USER;
const OTHER_USER = testEnv.FINANCER_LIVE_OTHER_USER;
const OTHER_TX = testEnv.FINANCER_LIVE_OTHER_TX;
const EXPECT_PERSISTED = testEnv.FINANCER_LIVE_EXPECT_PERSISTED === '1';
const hasLiveEnv = Boolean(API_URL && TEST_USER);

const describeLive = hasLiveEnv ? describe : describe.skip;
const liveIt = (condition: boolean) => (condition ? it : it.skip);

function makeTestFetch(userId: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(init?.headers);
    headers.set('x-test-user-id', userId);
    return fetch(input, { ...init, headers });
  };
}

describeLive('live frontend API integration (test harness)', () => {
  let client: ApiClient;
  let snapshot: FinanceState;

  beforeAll(async () => {
    client = createApiClient({
      baseUrl: API_URL as string,
      fetchImpl: makeTestFetch(TEST_USER as string),
    });
    snapshot = await loadLiveSnapshot(client, { periodKey: '2026-12' });
  });

  it('loads a complete live snapshot with backend today and period mapping', () => {
    expect(snapshot.dataSource).toBe('live');
    expect(snapshot.today).toBe('2026-12-19');
    expect(snapshot.selectedPeriodId).toBe('2026-12');
    expect(snapshot.currentPeriodId).toBe('2026-12');
    expect(snapshot.periods.map((period) => period.id)).toEqual([
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(snapshot.user).toMatchObject({
      fullName: 'Day 3 Verify',
      email: 'day3.verify@example.com',
    });
    expect(snapshot.wishlist).toHaveLength(1);
    expect(snapshot.wishlist[0]).toMatchObject({
      name: 'Sony WH-1000XM5 Headphones',
      pricePaise: 2999000,
      savedPaise: 500000,
    });
    expect(snapshot.goals.find((goal) => goal.bucket === 'big')?.targetPaise).toBe(6000000);
  });

  it('reconciles dashboard summary, bank account and budgets with the backend', async () => {
    const summary = (await client.dashboard.summary({ periodKey: '2026-12' })).data;
    const frontend = getFinancialSummary(snapshot, '2026-12');

    expect(frontend.openingBankPaise).toBe(parseMoneyToPaise(summary.summary.openingBankBalance));
    expect(frontend.creditsPaise).toBe(parseMoneyToPaise(summary.summary.credits));
    expect(frontend.debitsPaise).toBe(parseMoneyToPaise(summary.summary.debits));
    expect(frontend.transfersToSavingsPaise).toBe(
      parseMoneyToPaise(summary.summary.transfersToSavings),
    );
    expect(frontend.transfersFromSavingsPaise).toBe(
      parseMoneyToPaise(summary.summary.transfersFromSavings),
    );
    expect(frontend.netTransfersPaise).toBe(parseMoneyToPaise(summary.summary.netTransfers));
    expect(frontend.bankBalancePaise).toBe(parseMoneyToPaise(summary.summary.bankBalance));
    expect(frontend.totalSavingsPaise).toBe(parseMoneyToPaise(summary.summary.totalSavings));
    expect(frontend.totalBalancePaise).toBe(parseMoneyToPaise(summary.summary.totalBalance));
    expect(frontend.bankBalancePaise).toBe(
      frontend.openingBankPaise +
        frontend.creditsPaise -
        frontend.debitsPaise -
        frontend.netTransfersPaise,
    );

    // Hard-coded seed shape: opening 36,900 + credits 33,920 − debits 12,110 − transfers 9,000
    expect(frontend.bankBalancePaise).toBe(4971000);
    expect(frontend.creditsPaise).toBe(3392000);
    expect(frontend.debitsPaise).toBe(1211000);
    expect(frontend.netTransfersPaise).toBe(900000);
    expect(frontend.totalSavingsPaise).toBe(900000);
    expect(frontend.totalBalancePaise).toBe(5871000);

    const accounts = (await client.accounts.list()).data.items;
    const bank = accounts.find((account) => account.type === 'bank');
    expect(bank).toBeTruthy();
    expect(parseMoneyToPaise(bank?.balance ?? '0.00')).toBe(frontend.bankBalancePaise);
    expect(snapshot.account.balancePaise).toBe(frontend.bankBalancePaise);

    const progress = getBudgetProgressList(snapshot, '2026-12');
    expect(progress).toHaveLength(summary.budgets.length);
    for (const backendBudget of summary.budgets) {
      const match = progress.find((item) => item.budget.category === backendBudget.category);
      expect(match, `budget ${backendBudget.category}`).toBeTruthy();
      expect(match?.spentPaise).toBe(parseMoneyToPaise(backendBudget.spent));
      expect(match?.remainingPaise).toBe(parseMoneyToPaise(backendBudget.remaining));
      expect(match?.status).toBe(backendBudget.status);
      expect(match?.budget.limitPaise).toBe(parseMoneyToPaise(backendBudget.limit));
    }
    // Overspending is flagged, never blocked: entertainment 1740 > 1500
    const entertainment = progress.find((item) => item.budget.category === 'entertainment');
    expect(entertainment?.status).toBe('overspent');
    expect(entertainment?.spentPaise).toBe(174000);
    expect(entertainment?.remainingPaise).toBe(-24000);
  });

  it('reconciles transactions, transfer ledger and savings buckets with the backend', async () => {
    const list = await client.transactions.list({
      periodKey: '2026-12',
      status: 'posted',
      pageSize: 100,
    });
    const pagination = list.meta.pagination as { total?: number } | undefined;
    const frontendTransactions = getPeriodTransactions(snapshot, '2026-12');
    expect(frontendTransactions).toHaveLength(pagination?.total ?? list.data.items.length);

    const totals = getTotalsForPeriod(snapshot, '2026-12');
    expect(totals.creditsPaise).toBe(parseMoneyToPaise(list.data.totals.credits));
    expect(totals.debitsPaise).toBe(parseMoneyToPaise(list.data.totals.debits));
    expect(totals.transfersToSavingsPaise).toBe(
      parseMoneyToPaise(list.data.totals.transfersToSavings),
    );
    expect(totals.transfersFromSavingsPaise).toBe(
      parseMoneyToPaise(list.data.totals.transfersFromSavings),
    );

    const savings = (await client.savings.overview()).data;
    const buckets = getBucketBalances(snapshot);
    expect(buckets.dream).toBe(parseMoneyToPaise(savings.buckets.dream));
    expect(buckets.big).toBe(parseMoneyToPaise(savings.buckets.big));
    expect(buckets.emergency).toBe(parseMoneyToPaise(savings.buckets.emergency));
    expect(buckets.total).toBe(parseMoneyToPaise(savings.buckets.total));
    expect(buckets).toEqual({
      dream: 500000,
      big: 200000,
      emergency: 200000,
      total: 900000,
    });

    const wishlist = (await client.wishlist.list()).data.items;
    const frontendWishlist = snapshot.wishlist[0];
    expect(frontendWishlist.savedPaise).toBe(parseMoneyToPaise(wishlist[0].saved));
    expect(frontendWishlist.pricePaise).toBe(parseMoneyToPaise(wishlist[0].price));
  });

  it('reconciles monthly analytics and multi-period trend with the backend', async () => {
    const backendAnalytics = (
      await client.analytics.monthly({ periodKey: '2026-12', months: 6 })
    ).data;
    const analytics = getMonthlyAnalytics(snapshot, '2026-12');

    expect(analytics.creditsPaise).toBe(parseMoneyToPaise(backendAnalytics.credits));
    expect(analytics.debitsPaise).toBe(parseMoneyToPaise(backendAnalytics.debits));
    expect(analytics.netCashFlowPaise).toBe(parseMoneyToPaise(backendAnalytics.netCashFlow));
    expect(analytics.savingsAddedPaise).toBe(parseMoneyToPaise(backendAnalytics.savingsAdded));
    expect(analytics.savingsRate).toBeCloseTo(backendAnalytics.savingsRate, 4);
    expect(analytics.savingsAddedPaise).toBe(900000);

    const backendCategories = backendAnalytics.spendingByCategory;
    expect(analytics.spendingByCategory).toHaveLength(backendCategories.length);
    for (const backendCategory of backendCategories) {
      const match = analytics.spendingByCategory.find(
        (item) => item.category === backendCategory.category,
      );
      expect(match, `category ${backendCategory.category}`).toBeTruthy();
      expect(match?.amountPaise).toBe(parseMoneyToPaise(backendCategory.amount));
      // Backend shares are truncated to 4 decimal places (basis points); the
      // frontend keeps full display precision, so compare within one basis unit.
      expect(match?.share ?? 0).toBeGreaterThanOrEqual(backendCategory.share);
      expect(match?.share ?? 0).toBeLessThan(backendCategory.share + 0.0001);
    }

    const trend = getMonthlyTrend(snapshot, '2026-12');
    expect(trend.map((point) => point.periodId)).toEqual(
      backendAnalytics.trend.map((point) => point.periodKey),
    );
    for (const backendPoint of backendAnalytics.trend) {
      const point = trend.find((item) => item.periodId === backendPoint.periodKey);
      expect(point, `trend ${backendPoint.periodKey}`).toBeTruthy();
      expect(point?.creditsPaise).toBe(parseMoneyToPaise(backendPoint.credits));
      expect(point?.debitsPaise).toBe(parseMoneyToPaise(backendPoint.debits));
      expect(point?.savingsAddedPaise).toBe(parseMoneyToPaise(backendPoint.savingsAdded));
      expect(point?.savingsBalancePaise).toBe(parseMoneyToPaise(backendPoint.savingsBalance));
      expect(point?.isCurrent).toBe(backendPoint.isCurrent);
    }
    expect(trend.at(-1)).toMatchObject({
      periodId: '2026-12',
      creditsPaise: 3392000,
      debitsPaise: 1211000,
      savingsAddedPaise: 900000,
      savingsBalancePaise: 900000,
      isCurrent: true,
    });
  });

  it('handles a real 401 without identity using the standardized error envelope', async () => {
    const anonymous = createApiClient({
      baseUrl: API_URL as string,
      fetchImpl: fetch,
      // Avoid slowing the suite; the 401 is not retryable anyway.
      maxRetryDelayMs: 0,
    });
    const error = await anonymous.me.get().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
  });

  it('replays idempotent writes and updates confirmed balances after debit and credit', async () => {
    const before = await loadLiveSnapshot(client, { periodKey: '2026-12' });
    const beforeSummary = getFinancialSummary(before, '2026-12');

    const debitKey = 'day3-live-debit-probe-1';
    const debitBody = {
      type: 'debit',
      amount: '1.23',
      category: 'canteen',
      description: 'Day 3 integration probe debit',
      counterparty: 'Verification Harness',
      date: '2026-12-19',
    };
    const firstDebit = await client.transactions.create(debitBody, debitKey);
    expect(firstDebit.status).toBe(201);
    const replayDebit = await client.transactions.create(debitBody, debitKey);
    expect(replayDebit.replayed).toBe(true);
    expect(replayDebit.data.transaction.id).toBe(firstDebit.data.transaction.id);
    expect(replayDebit.status).toBe(201);

    const creditKey = 'day3-live-credit-probe-1';
    const creditBody = {
      type: 'credit',
      amount: '2.00',
      category: 'refund',
      description: 'Day 3 integration probe credit',
      counterparty: 'Verification Harness',
      date: '2026-12-19',
    };
    const firstCredit = await client.transactions.create(creditBody, creditKey);
    expect(firstCredit.status).toBe(201);
    const replayCredit = await client.transactions.create(creditBody, creditKey);
    expect(replayCredit.replayed).toBe(true);
    expect(replayCredit.data.transaction.id).toBe(firstCredit.data.transaction.id);

    const after = await loadLiveSnapshot(client, { periodKey: '2026-12' });
    const afterSummary = getFinancialSummary(after, '2026-12');
    expect(afterSummary.debitsPaise).toBe(beforeSummary.debitsPaise + 123);
    expect(afterSummary.creditsPaise).toBe(beforeSummary.creditsPaise + 200);
    expect(afterSummary.bankBalancePaise).toBe(beforeSummary.bankBalancePaise + 200 - 123);

    const backendSummary = (await client.dashboard.summary({ periodKey: '2026-12' })).data;
    expect(afterSummary.bankBalancePaise).toBe(
      parseMoneyToPaise(backendSummary.summary.bankBalance),
    );
    const canteen = getBudgetProgressList(after, '2026-12').find(
      (item) => item.budget.category === 'canteen',
    );
    expect(canteen?.spentPaise).toBe(174000 + 123);
    expect(canteen?.spentPaise).toBe(
      parseMoneyToPaise(
        backendSummary.budgets.find((budget) => budget.category === 'canteen')?.spent ?? '0.00',
      ),
    );
    expect(
      getPeriodTransactions(after, '2026-12').some(
        (tx) => tx.id === firstDebit.data.transaction.id || tx.id === firstCredit.data.transaction.id,
      ),
    ).toBe(true);
  });

  it('records an idempotent savings transfer and refreshes bucket + bank balances', async () => {
    const before = await loadLiveSnapshot(client, { periodKey: '2026-12' });
    const beforeSummary = getFinancialSummary(before, '2026-12');
    const beforeBuckets = getBucketBalances(before);

    const key = 'day3-live-savings-probe-1';
    const body = {
      direction: 'to-savings',
      bucket: 'emergency',
      amount: '5.00',
      date: '2026-12-19',
      note: 'Day 3 verification transfer',
    };
    const first = await client.savings.transfers.create(body, key);
    expect(first.status).toBe(201);
    const replay = await client.savings.transfers.create(body, key);
    expect(replay.replayed).toBe(true);
    expect(replay.data.transfer.id).toBe(first.data.transfer.id);

    const after = await loadLiveSnapshot(client, { periodKey: '2026-12' });
    const afterSummary = getFinancialSummary(after, '2026-12');
    const afterBuckets = getBucketBalances(after);
    expect(afterBuckets.emergency).toBe(beforeBuckets.emergency + 500);
    expect(afterBuckets.total).toBe(beforeBuckets.total + 500);
    expect(afterSummary.bankBalancePaise).toBe(beforeSummary.bankBalancePaise - 500);
    expect(afterSummary.transfersToSavingsPaise).toBe(beforeSummary.transfersToSavingsPaise + 500);
    expect(afterSummary.debitsPaise).toBe(beforeSummary.debitsPaise);
    expect(afterSummary.creditsPaise).toBe(beforeSummary.creditsPaise);

    const backendSummary = (await client.dashboard.summary({ periodKey: '2026-12' })).data;
    expect(afterSummary.bankBalancePaise).toBe(
      parseMoneyToPaise(backendSummary.summary.bankBalance),
    );
    expect(afterBuckets.emergency).toBe(parseMoneyToPaise(backendSummary.savings.buckets.emergency));
  });

  it('creates, funds and removes a wishlist dream with idempotent refund replay', async () => {
    const created = (
      await client.wishlist.create({
        name: 'Day 3 Probe Dream',
        price: '10.00',
        artwork: 'lamp',
      })
    ).data;
    expect(created.saved).toBe('0.00');
    expect(created.goalId).toBe(created.id);

    const transferKey = 'day3-live-dream-transfer-1';
    const funded = await client.savings.transfers.create(
      {
        direction: 'to-savings',
        bucket: 'dream',
        goalId: created.goalId,
        amount: '4.00',
        date: '2026-12-19',
        note: 'Probe dream funding',
      },
      transferKey,
    );
    expect(funded.data.savings.wishlistItem?.saved).toBe('4.00');
    expect(funded.data.savings.wishlistItem?.purchaseStatus).toBe('saving');

    const beforeDelete = await loadLiveSnapshot(client, { periodKey: '2026-12' });
    const beforeBank = getFinancialSummary(beforeDelete, '2026-12').bankBalancePaise;
    const deleteKey = 'day3-live-dream-delete-1';
    const removed = await client.wishlist.remove(created.id, deleteKey, { date: '2026-12-19' });
    expect(removed.status).toBe(200);
    expect(removed.data.refunded).toBe('4.00');
    const replay = await client.wishlist.remove(created.id, deleteKey, { date: '2026-12-19' });
    expect(replay.replayed).toBe(true);
    expect(replay.data.removed).toBe(true);

    const afterDelete = await loadLiveSnapshot(client, { periodKey: '2026-12' });
    expect(afterDelete.wishlist.some((item) => item.id === created.id)).toBe(false);
    const afterSummary = getFinancialSummary(afterDelete, '2026-12');
    expect(afterSummary.bankBalancePaise).toBe(beforeBank + 400);
    expect(afterSummary.debitsPaise).toBe(getFinancialSummary(beforeDelete, '2026-12').debitsPaise);
    const backendSummary = (await client.dashboard.summary({ periodKey: '2026-12' })).data;
    expect(afterSummary.bankBalancePaise).toBe(
      parseMoneyToPaise(backendSummary.summary.bankBalance),
    );
    // Money conservation: bank + savings reflects only the credit/debit ledger.
    const buckets = getBucketBalances(afterDelete);
    expect(afterSummary.bankBalancePaise + buckets.total).toBe(
      parseMoneyToPaise(backendSummary.summary.totalBalance),
    );
  });

  it('sends decimal strings (not numbers) in request payloads', async () => {
    // Guard the money adapter at the boundary: paise → canonical string.
    expect(paiseToDecimalString(123)).toBe('1.23');
    expect(parseMoneyToPaise(paiseToDecimalString(123))).toBe(123);
  });

  it('tracks budget thresholds 70 / 90 / 100 / over 100 and still records every expense', async () => {
    const before = await loadLiveSnapshot(client, { periodKey: '2026-12' });
    const canteen = getBudgetProgressList(before, '2026-12').find(
      (item) => item.budget.category === 'canteen',
    );
    expect(canteen).toBeTruthy();
    const limit = canteen?.budget.limitPaise ?? 0;
    expect(limit).toBe(300000);
    let spent = canteen?.spentPaise ?? 0;

    const steps: Array<{
      targetPaise: number;
      status: 'approaching' | 'exhausted' | 'overspent';
      warningLevel: 'informational' | 'warning' | 'exhausted' | 'overspending';
    }> = [
      { targetPaise: Math.ceil(limit * 0.75), status: 'approaching', warningLevel: 'informational' },
      { targetPaise: Math.ceil(limit * 0.92), status: 'approaching', warningLevel: 'warning' },
      { targetPaise: limit, status: 'exhausted', warningLevel: 'exhausted' },
      { targetPaise: limit + 6000, status: 'overspent', warningLevel: 'overspending' },
    ];

    let index = 0;
    for (const step of steps) {
      index += 1;
      const delta = step.targetPaise - spent;
      expect(delta).toBeGreaterThan(0);
      const response = await client.transactions.create(
        {
          type: 'debit',
          amount: paiseToDecimalString(delta),
          category: 'canteen',
          description: `Budget threshold probe ${index}`,
          counterparty: 'Verification Harness',
          date: '2026-12-19',
        },
        `day3-live-threshold-${index}`,
      );
      // Expense is recorded even when over budget.
      expect(response.status).toBe(201);
      expect(response.data.budget?.status).toBe(step.status);
      expect(response.data.budget?.warningLevel).toBe(step.warningLevel);
      expect(response.data.budget?.spent).toBe(paiseToDecimalString(step.targetPaise));
      spent = step.targetPaise;
    }

    const after = await loadLiveSnapshot(client, { periodKey: '2026-12' });
    const afterCanteen = getBudgetProgressList(after, '2026-12').find(
      (item) => item.budget.category === 'canteen',
    );
    expect(afterCanteen).toMatchObject({
      spentPaise: limit + 6000,
      remainingPaise: -6000,
      status: 'overspent',
      warningLevel: 'overspending',
    });
    expect(afterCanteen?.warningMessage).toBeTruthy();
    const backendSummary = (await client.dashboard.summary({ periodKey: '2026-12' })).data;
    expect(getFinancialSummary(after, '2026-12').bankBalancePaise).toBe(
      parseMoneyToPaise(backendSummary.summary.bankBalance),
    );
    expect(getFinancialSummary(after, '2026-12').debitsPaise).toBe(
      parseMoneyToPaise(backendSummary.summary.debits),
    );
  });

  liveIt(Boolean(EMPTY_USER))(
    'handles an empty account (period exists, no transactions/budgets/wishlist)',
    async () => {
      const emptyClient = createApiClient({
        baseUrl: API_URL as string,
        fetchImpl: makeTestFetch(EMPTY_USER as string),
      });
      const emptySnapshot = await loadLiveSnapshot(emptyClient);
      expect(emptySnapshot.dataSource).toBe('live');
      expect(emptySnapshot.periods.map((period) => period.id)).toEqual(['2026-12']);
      expect(emptySnapshot.transactions).toEqual([]);
      expect(emptySnapshot.budgets).toEqual([]);
      expect(emptySnapshot.wishlist).toEqual([]);

      const summary = getFinancialSummary(emptySnapshot, '2026-12');
      expect(summary).toMatchObject({
        openingBankPaise: 0,
        creditsPaise: 0,
        debitsPaise: 0,
        bankBalancePaise: 0,
        totalSavingsPaise: 0,
        totalBalancePaise: 0,
      });
      expect(getBucketBalances(emptySnapshot)).toEqual({
        dream: 0,
        big: 0,
        emergency: 0,
        total: 0,
      });
      expect(getBudgetProgressList(emptySnapshot, '2026-12')).toEqual([]);
      const analytics = getMonthlyAnalytics(emptySnapshot, '2026-12');
      expect(analytics).toMatchObject({
        creditsPaise: 0,
        debitsPaise: 0,
        netCashFlowPaise: 0,
        savingsAddedPaise: 0,
        savingsRate: 0,
      });
      expect(analytics.spendingByCategory).toHaveLength(6);
      expect(analytics.spendingByCategory.every((item) => item.amountPaise === 0)).toBe(true);
      const trend = getMonthlyTrend(emptySnapshot, '2026-12');
      expect(trend).toHaveLength(1);
      expect(trend[0]).toMatchObject({ creditsPaise: 0, debitsPaise: 0, savingsBalancePaise: 0 });
    },
  );

  liveIt(Boolean(OTHER_USER && OTHER_TX))(
    'enforces cross-user isolation (other user transaction returns 404 and never leaks into lists)',
    async () => {
      const otherClient = createApiClient({
        baseUrl: API_URL as string,
        fetchImpl: makeTestFetch(OTHER_USER as string),
      });
      const own = await otherClient.transactions.get(OTHER_TX as string);
      expect(own.data.description).toBe('Other user private debit');

      const foreign = await client.transactions
        .get(OTHER_TX as string)
        .catch((caught: unknown) => caught);
      expect(foreign).toBeInstanceOf(ApiError);
      expect(foreign).toMatchObject({ status: 404, code: 'TRANSACTION_NOT_FOUND' });

      const allMain = await client.transactions.list({
        periodKey: '2026-12',
        status: 'all',
        pageSize: 100,
      });
      expect(allMain.data.items.some((item) => item.id === OTHER_TX)).toBe(false);
    },
  );

  liveIt(EXPECT_PERSISTED)(
    'persisted writes survive a backend restart (same PostgreSQL rows are still confirmed)',
    async () => {
      const afterRestart = await loadLiveSnapshot(client, { periodKey: '2026-12' });
      const transactions = getPeriodTransactions(afterRestart, '2026-12');
      expect(
        transactions.some((tx) => tx.description === 'Day 3 integration probe debit'),
      ).toBe(true);
      expect(
        transactions.some((tx) => tx.description === 'Day 3 integration probe credit'),
      ).toBe(true);
      const backendList = await client.transactions.list({
        periodKey: '2026-12',
        search: 'Day 3 integration probe debit',
        status: 'all',
        pageSize: 100,
      });
      expect(backendList.data.items.length).toBeGreaterThanOrEqual(1);
      const backendSummary = (await client.dashboard.summary({ periodKey: '2026-12' })).data;
      expect(getFinancialSummary(afterRestart, '2026-12').bankBalancePaise).toBe(
        parseMoneyToPaise(backendSummary.summary.bankBalance),
      );
      expect(getFinancialSummary(afterRestart, '2026-12').debitsPaise).toBe(
        parseMoneyToPaise(backendSummary.summary.debits),
      );
    },
  );
});
