/** Loads a complete, backend-confirmed FinanceState snapshot for live mode. */
import type { ApiClient } from './api-client';
import type {
  PaginationMeta,
  PeriodSummaryDto,
  SavingsTransferDto,
  TransactionDto,
  UserDto,
} from './api-types';
import { buildLiveFinanceState } from './live-adapters';
import type { FinanceState } from '@/types/finance';

export class EmptyWorkspaceError extends Error {
  readonly owner?: UserDto;

  constructor(owner?: UserDto) {
    super('No financial periods exist for this account yet.');
    this.name = 'EmptyWorkspaceError';
    this.owner = owner;
  }
}

function paginationFromMeta(meta: Record<string, unknown>): PaginationMeta | null {
  const raw = meta.pagination;
  if (typeof raw !== 'object' || raw === null) return null;
  const value = raw as Partial<PaginationMeta>;
  if (typeof value.hasNextPage !== 'boolean' || typeof value.page !== 'number') return null;
  return value as PaginationMeta;
}

const MAX_PAGES = 200;

async function fetchAllTransactionsForPeriod(
  client: ApiClient,
  periodKey: string,
): Promise<TransactionDto[]> {
  const items: TransactionDto[] = [];
  let page = 1;
  for (;;) {
    const result = await client.transactions.list({
      periodKey,
      status: 'posted',
      sort: 'date_desc',
      page,
      pageSize: 100,
    });
    items.push(...result.data.items);
    const pagination = paginationFromMeta(result.meta);
    if (!pagination?.hasNextPage || page >= MAX_PAGES) break;
    page += 1;
  }
  return items;
}

async function fetchAllTransfers(client: ApiClient): Promise<SavingsTransferDto[]> {
  const items: SavingsTransferDto[] = [];
  let page = 1;
  for (;;) {
    const result = await client.savings.transfers.list({ page, pageSize: 100 });
    items.push(...result.data.items);
    const pagination = paginationFromMeta(result.meta);
    if (!pagination?.hasNextPage || page >= MAX_PAGES) break;
    page += 1;
  }
  return items;
}

export interface LoadLiveSnapshotOptions {
  periodKey?: string;
  signal?: AbortSignal;
}

export async function loadLiveSnapshot(
  client: ApiClient,
  options: LoadLiveSnapshotOptions = {},
): Promise<FinanceState> {
  const [meResult, periodsResult] = await Promise.all([client.me.get(), client.periods.list()]);
  const periods: PeriodSummaryDto[] = periodsResult.data.items;
  if (periods.length === 0) {
    throw new EmptyWorkspaceError(meResult.data);
  }

  const periodKeys = new Set(periods.map((period) => period.periodKey));
  const selectedPeriodKey =
    options.periodKey && periodKeys.has(options.periodKey) ? options.periodKey : undefined;

  const [
    dashboardResult,
    budgetResponses,
    transactionsByPeriod,
    transfers,
    savingsResult,
    wishlistResult,
    accountsResult,
    analyticsResult,
  ] = await Promise.all([
    client.dashboard.summary(selectedPeriodKey ? { periodKey: selectedPeriodKey } : {}),
    Promise.all(
      periods.map((period) =>
        client.budgets.list({ periodKey: period.periodKey }).then((result) => result.data),
      ),
    ),
    Promise.all(
      periods.map((period) => fetchAllTransactionsForPeriod(client, period.periodKey)),
    ),
    fetchAllTransfers(client),
    client.savings.overview(),
    client.wishlist.list(),
    client.accounts.list(),
    client.analytics.monthly({
      ...(selectedPeriodKey ? { periodKey: selectedPeriodKey } : {}),
      months: 24,
    }),
  ]);

  return buildLiveFinanceState({
    me: meResult.data,
    periods,
    transactionsByPeriod,
    budgetsByPeriod: budgetResponses,
    transfers,
    savings: savingsResult.data,
    wishlist: wishlistResult.data.items,
    accounts: accountsResult.data.items,
    dashboard: dashboardResult.data,
    analytics: analyticsResult.data,
    selectedPeriodKey,
  });
}
