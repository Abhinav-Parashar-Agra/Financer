# Financer Frontend ↔ Backend Integration Notes (Day 3)

This document records the integration architecture and adapter mappings used to
connect the Day 1 React frontend to the Day 2 Express + Prisma backend. No API
contract changes were required.

## 1. Data sources and isolation

- **Live mode** (`dataSource: 'live'`, default): a complete snapshot loaded from
  the backend API and stored in local PostgreSQL. It loads automatically on
  launch and after every refresh.
- **Demo mode** (`dataSource: 'demo'`): the original in-memory fictional dataset
  and reducer from Day 1. It stays available as a clearly labelled fallback from
  the top bar data-source switch and Settings → Data management. Demo and live
  state live in separate provider state and are never merged.
- **Identity boundary:** the production backend resolves the single local owner
  server-side from PostgreSQL (`users.is_local_owner`). Protected routes no
  longer return 401 for normal use; no production bypass, header, query
  parameter or hardcoded identity is accepted. Integration tests use only the
  backend's test harness resolver on the isolated `*_test` database.

## 2. API layer

| File | Responsibility |
| --- | --- |
| `src/lib/api-client.ts` | Centralized fetch client, base URL (`VITE_API_BASE_URL`, default `http://127.0.0.1:3001/api/v1`), envelopes, request IDs, timeout, bounded retries, typed endpoint modules |
| `src/lib/api-errors.ts` | Maps HTTP/network failures to UI messages and field errors (400/401/404/409/413/429/503, offline, timeout) |
| `src/lib/api-types.ts` | Backend DTO types (money always decimal strings) |
| `src/lib/money.ts` | Exact decimal-string ↔ integer-paise adapters |
| `src/lib/live-adapters.ts` | Pure DTO → frontend model mappers |
| `src/lib/live-snapshot.ts` | Paginated full snapshot loader (profile, periods, dashboard, accounts, transactions, budgets, savings, wishlist, analytics) |
| `src/context/use-demo-finance.ts` | Preserved Day 1 reducer/actions |
| `src/context/use-live-finance.ts` | Live state machine, optimistic-free mutations, refresh/revalidation, idempotency, stale tracking |
| `src/context/FinanceProvider.tsx` | Selects active data source and exposes one async context API |

Endpoints are wrapped in typed service groups: `dashboard`, `accounts`,
`transactions`, `periods`, `budgets`, `savings`, `wishlist`, `analytics`,
`me`, `health`, `ready`. UI components never call `fetch` directly.

## 3. Money adapters and limits

- Backend responses use canonical decimal rupee strings (`"1250.50"`, `"-50.00"`).
- Requests send canonical non-negative decimal strings (`"0.01"`), never JSON
  numbers.
- `parseMoneyToPaise(value)` parses with string splitting and integer arithmetic
  only — no `parseFloat`. It accepts optional `-` and up to 2 decimals, validates
  input is a string, and rejects >15 whole digits / non-safe results.
- `paiseToDecimalString(paise)` formats with integer `Math.floor`/`%` only.
- Frontend paise values remain JavaScript safe integers. The backend maximum
  (`MAX_AMOUNT_RUPEES=10,000,000` → `1,000,000,000` paise) is far below
  `Number.MAX_SAFE_INTEGER` (`9,007,199,254,740,991`), so all supported values
  are exact.
- All authoritative calculations, thresholds, balances and summaries remain on
  the backend (`BIGINT` paise); the frontend converts only for display and input.

## 4. DTO mapping summary

| Backend DTO | Frontend model | Mapping notes |
| --- | --- | --- |
| `PeriodSummary.id` (UUID) + `periodKey` | `FinancialPeriod.id` (`YYYY-MM`) + `backendId` | Frontend uses `periodKey` as `id`; writes needing a period UUID use `backendId` |
| `PeriodSummary.bank`, `dashboard.summary`, `savings.buckets` | `FinanceState.serverSummaries`, `serverBuckets` | Live `getFinancialSummary`, `getBankBalance`, `getBucketBalances` return these backend-authoritative values |
| `TransactionDto` | `Transaction` | `amount` → paise; `occurredAt = "${date}T12:00:00+05:30"`; `periodId = periodKey`; `transfer` mapped when present; only posted rows are loaded into ledger state |
| `BudgetDto` | `Budget` | `limit` → paise; backend `spent/remaining/ratio/status/warningLevel/warning` stored in `serverProgress` and used by live budget views |
| `SavingsGoalDto` | `SavingsGoal` | UUID `id` kept opaque; `big`/`emergency` goals map to the existing bucket model |
| `SavingsTransferDto` | `SavingsContribution` + `Transfer` | `direction` → contribution/withdrawal; `from`/`to` derived from bucket direction; reversal entries net correctly |
| `WishlistItemDto` | `WishlistItem` | `id === goalId`; nullable URL/purchasedAt normalized; artwork lowercase |
| `MonthlyAnalyticsDto` | `serverAnalytics` + `serverTrend` | Backend category shares, budget utilisation and trend points are displayed directly in live mode |

## 5. Reliability and idempotency

- Financial writes (`POST /transactions`, reverse, correct, savings transfers,
  `DELETE /wishlist/:id`) require an `Idempotency-Key`. Each dialog generates one
  key per submission session and reuses it across retries until success/close.
  The API client automatically retries at most once on network/timeout/429/503
  for idempotent writes using the **same key** and payload. Non-idempotent writes
  are never auto-retried.
- GET requests retry up to twice with bounded exponential backoff, honoring
  `Retry-After` (capped by `maxRetryDelayMs`; longer waits are surfaced to UI).
- Submit buttons disable while pending; the provider deduplicates in-flight
  mutations by idempotency key / operation key.
- After a successful mutation the provider reloads the backend snapshot. On
  timeout/network/503 after a write or failed refresh, displayed live data is
  marked **stale** with the last confirmed timestamp and a refresh action —
  never labelled as confirmed live data.
- Request sequence guards prevent older refreshes from overwriting newer state.
  Financial write requests are never aborted by UI navigation.

## 6. Loading, empty and error states

- `DataSourceGate` renders a styled loading/local-owner-unavailable/empty/
  offline/503/error screen whenever live mode has no backend-confirmed snapshot.
- Empty workspace (no financial periods) shows an explanatory empty state; the
  new Settings → Financial periods panel opens periods with their opening bank
  balance and closes finished periods.
- `StaleDataBanner` and mode-aware `DataStatusBadge` mark unconfirmed snapshots.
- 400 validation issues map to inline field errors while preserving user input.
- 401 → local-owner-unavailable gate; 404 → backend resource message; 409 →
  domain message (closed period, insufficient balance, duplicate, idempotency
  reuse); 429 → wait/retry message; 503 → database/readiness hint;
  network/timeout → offline guidance with input preserved.

## 7. Known limitations

- Google OAuth, registration, passwords/PINs and multi-user accounts are
  intentionally absent: Financer is a single-owner application bound to
  127.0.0.1 and protected by the local machine account.
- The Day 2 wishlist schema/DTO has no notes/description field, so a per-dream
  Notes input cannot be persisted without a schema/contract change (out of scope
  today).
- Live snapshot loading fetches all periods, budgets and paginated transactions
  for consistency; for very large ledgers a server-side paginated ledger view
  would be a future optimization. Transaction listing UI pages client-side over
  the confirmed period snapshot.
- Integration tests against the live harness are gated by
  `FINANCER_LIVE_API_URL` and `FINANCER_LIVE_TEST_USER`; they are skipped in a
  normal test run and executed explicitly during verification.
