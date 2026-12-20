# FINANCER Failure Handling and Reliability

> Scope: Day 2 backend foundation. This document lists the failure modes the
> backend is designed for, the exact defence and observable behaviour of each,
> and the automated tests that exercise them. It also states known limitations
> honestly.

## 1. Principles

1. **Never claim success without database confirmation.** A write is reported
   successful only after its PostgreSQL transaction commits.
2. **No fake persistence.** There is no in-memory fallback for financial data.
3. **Fail closed and fail safe.** Unknown errors return a generic `500`; the
   transaction is rolled back; no partial financial state survives. Configuration
   errors stop startup with variable names only (never secret values).
4. **Bounded waits.** Connection, query, readiness and transaction timeouts are
   configured explicitly; there are no infinite retry loops or automatic retries.
5. **Preserve history.** Corrections create reversal/replacement rows; nothing
   is silently overwritten or deleted.
6. **Do not leak internals.** Clients receive stable codes/messages and a
   `requestId`; diagnostics stay in redacted server logs.

## 2. Database failures

| Failure | Defence | Client-visible result | Verification |
| --- | --- | --- | --- |
| `DATABASE_URL` missing/invalid scheme/missing host or db name | `loadConfig` validates at startup and refuses to start | Startup exits non-zero with variable name, no secret value | `config.test.ts` |
| Placeholder password (`change-me-locally`) | Startup refuses | Startup error mentions placeholder (not the value) | `config.test.ts` |
| PostgreSQL not running / wrong port / wrong password | Bounded pg pool (`DATABASE_CONNECT_TIMEOUT_MS`, default 5s; `DATABASE_POOL_MAX`, default 10; `DATABASE_QUERY_TIMEOUT_MS`, default 10s). Server still starts and logs a warning; `/health` stays `200`, `/ready` returns `503 SERVICE_NOT_READY` | API requests fail `503 DATABASE_UNAVAILABLE` (or `SERVICE_NOT_READY` on `/ready`) with generic message | `failures.test.ts` (unreachable port 59999) |
| Database unavailable mid-request / connection dropped | Error classifier maps Prisma `P1000/P1001/P1002/P1008/P1017/P2024`, pg `08xxx/57P0x/53300`, `ECONNREFUSED/ECONNRESET/ETIMEDOUT/EPIPE/ENOTFOUND/EAI_AGAIN` to `503 DATABASE_UNAVAILABLE`; transaction rolls back | `503` error envelope; no write claimed | unit `errors-readiness.test.ts`, `failures.test.ts` |
| Connection/query timeout | pg `connectionTimeoutMillis`, `query_timeout`, `statement_timeout`; interactive transactions `maxWait: 10s`, `timeout: 20s`; readiness wrapped in `DB_HEALTH_TIMEOUT_MS` (default 2s) | `503 DATABASE_UNAVAILABLE` or `SERVICE_NOT_READY` | `errors-readiness.test.ts` timeout test |
| Pool exhaustion | Pool capped (`DATABASE_POOL_MAX`); requests wait only up to `maxWait`, then Prisma `P2024` → `503 DATABASE_UNAVAILABLE` | `503`, no queue growth beyond pool/timeout | classifier test (P2024) |
| Missing migrations / schema mismatch / missing table or column | Readiness runs `SELECT 1 FROM "users" LIMIT 1` and classifies `42P01/42703/P2021/P2022` as `schema_missing` → `503 SCHEMA_NOT_READY`; request errors similarly map to `503 SCHEMA_NOT_READY` | `/ready` `503 SCHEMA_NOT_READY`; API writes `503` | `failures.test.ts` (search_path to missing schema), unit `errors-readiness.test.ts` |
| Database disconnection/failure during a multi-row write | Every multi-row operation runs in one `prisma.$transaction`; failure at any step (including audit insert) rolls back all rows and the idempotency claim | `500 INTERNAL_ERROR` (generic) or `503`; nothing persisted | `failures.test.ts`, `savings.test.ts` (audit-trigger faults) |
| Duplicate/unique conflict | Pre-checks plus DB unique constraints; Prisma `P2002`/pg `23505` → `409 CONFLICT` (or specific code where service maps it) | `409` envelope | transactions/savings/budgets/security suites |
| Constraint violation (CHECK, FK, exclusion) | DB constraints are final authority; `23514/23503/23P01/P2003/P2004` → `409 CONSTRAINT_VIOLATION`; covered by row locks/validation in normal flows | `409` generic safe message | `database.test.ts` |

> Note: startup does **not** auto-run migrations. Run `npm run db:deploy`
> before starting the server (documented in README). A server started against
> an unmigrated database reports `/ready` `503 SCHEMA_NOT_READY`.

## 3. Input failures

All request bodies, queries and params pass through strict Zod schemas
(`backend/src/validators/schemas.ts`); validation errors return
`400 VALIDATION_ERROR` with `error.details.issues = [{ path, message, code }]`.
No input is ever coerced through floating point or `parseFloat`.

| Input | Result |
| --- | --- |
| Missing amount / missing field | `400 VALIDATION_ERROR` (issue path names the field) |
| `"0.00"` where positive required | `400` ("Amount must be greater than zero.") |
| `"-5.00"` | `400` ("Amount cannot be negative.") |
| `"1.234"`, `"0.001"`, `"10.000"` | `400` ("Amount cannot have more than two decimal places.") — never rounded |
| Extremely large amount (> `MAX_AMOUNT_RUPEES` or > 15 whole digits) | `400` ("Amount exceeds the maximum allowed value…") |
| Numeric JSON amount `100` | `400` (must be decimal string) |
| Invalid calendar date (`2026-02-30`, `2025-02-29`, `19-12-2026`) | `400` |
| Future date (after today in user timezone) | `400 DATE_IN_FUTURE` |
| Invalid UUID path/query/body | `400 VALIDATION_ERROR` (validated before Prisma) |
| Category not owned / wrong kind / unknown slug | `400 INVALID_CATEGORY` (or `BUDGET_INVALID_CATEGORY` for budgets) |
| Empty/whitespace description (< 2 chars) or > 200 chars | `400` |
| Invalid external URL (`javascript:`, `ftp:`, credentials, > 2048 chars) | `400` |
| Unexpected JSON type (array, null, string, number) | `400 VALIDATION_ERROR` (or `400 INVALID_JSON` for malformed JSON) |
| Malformed/truncated JSON | `400 INVALID_JSON` (parser details hidden) |
| Unknown fields / client-supplied `userId`, `accountId`, `periodId`, `status` | `400 VALIDATION_ERROR` (`unrecognized_keys`) |
| Unknown query parameters | `400 VALIDATION_ERROR` |
| Body over limit (default 16kb) | `413 PAYLOAD_TOO_LARGE` |
| Non-JSON content type on write | body undefined → `400 VALIDATION_ERROR` |

## 4. Transaction, concurrency and integrity failures

| Failure | Defence | Result | Verification |
| --- | --- | --- | --- |
| Duplicate submission / repeated button click | Required `Idempotency-Key`; claim + mutation + response stored in one transaction | Repeat replays same response/status (`Idempotent-Replayed: true`), one record | transactions/savings suites |
| Two identical requests simultaneously | `INSERT … ON CONFLICT DO NOTHING` blocks the duplicate until the first commits, then replays stored response | Both succeed with same resource id; one record | transactions/savings suites |
| Same key, different payload | Request hash mismatch | `409 IDEMPOTENCY_KEY_REUSED` | transactions suite |
| Retry after network timeout | Client reuses key; if first committed → replay; if rolled back → key free and retry executes | Safe retry | transactions/savings suites |
| Missing/malformed key | Middleware | `400 IDEMPOTENCY_KEY_REQUIRED` / `400 VALIDATION_ERROR` | transactions/savings suites |
| Simultaneous debits against one budget | Period lock → budget row `FOR UPDATE` → insert → aggregate spending in same transaction | Both accepted; responses show sequential authoritative spend (`60.00`, `120.00`) | budgets suite |
| Simultaneous savings contributions overspending bank | Period lock → account locks (bank, savings, sorted) → balance checks → insert | One succeeds, other `409 INSUFFICIENT_BANK_BALANCE`; money conserved | savings suite |
| Simultaneous withdrawals double-spending a bucket | Same account locks | One succeeds, other `409 INSUFFICIENT_SAVINGS_BALANCE` | savings suite |
| Simultaneous contributions exceeding dream/Big cap | Same account locks + remaining check | One succeeds, other `409 EXCEEDS_GOAL_REMAINING` | savings suite |
| Concurrent period close vs posting/transfer/budget edit | Period row lock ordered before budget/accounts; status re-read after lock | Either mutation commits before close or is rejected `409 PERIOD_CLOSED` | locking review + periods/transactions suites |
| Double reversal / double correction | `SELECT … FOR UPDATE` on original transaction; status must be `POSTED`; UNIQUE `reversal_of_id`/`corrects_transaction_id` | Second attempt `409 TRANSACTION_NOT_REVERSIBLE` / `TRANSACTION_NOT_EDITABLE` | transactions suite |
| Transfer between identical accounts | Source/destination derived from server-side bank + bucket records (never client accounts); DB CHECK `from_account_id <> to_account_id` | Not reachable via API; raw update rejected | `database.test.ts`, savings suite |
| Invalid transfer destination (unknown/cross-user dream goalId) | Goal lookup scoped by `userId`; non-dream rejects `goalId` | `404 SAVINGS_GOAL_NOT_FOUND` / `400` | security/savings suites |
| Insufficient savings or bank balance | Checked under locks | `409 INSUFFICIENT_SAVINGS_BALANCE` / `INSUFFICIENT_BANK_BALANCE` | savings suite |
| Transaction owned by another user | `userId` filter on every query; composite FKs | `404` (no existence leak), data unchanged | security suite |
| Transfer/contribution outside current period | Current-period key computed in user timezone; must exist and be OPEN | `409 SAVINGS_MOVEMENT_OUTSIDE_CURRENT_PERIOD` / `CURRENT_PERIOD_NOT_FOUND` / `PERIOD_CLOSED` | savings suite |
| Mutation of closed financial period | Ordinary mutations reject `409 PERIOD_CLOSED`; only idempotent audited reversal/correction allowed | Clear `PERIOD_CLOSED` error; history change only via audit trail | periods/transactions/savings suites |
| Failure between transfer legs | Single PostgreSQL transaction + idempotency claim; injected audit failure proves full rollback | `500` generic, zero partial rows, key reusable | savings/wishlist rollback tests |
| Deadlocks | Deterministic lock ordering: period → budget/accounts/transaction rows sorted by UUID; accounts locked in sorted UUID order | Avoided by design; residual serialization/deadlock errors (`40001/40P01/P2034`) map to retryable `409 CONFLICT` | code review + concurrency suites |

## 5. Financial calculation failures

| Risk | Defence | Verification |
| --- | --- | --- |
| Floating-point rounding / drift | Decimal string → `BigInt` paise; DB `BIGINT`; formatting by integer division; display-only ratios derived from integer basis points | money + budget unit tests, API round-trip tests (`"1250.50"`, `"0.01"`) |
| Duplicate opening balances | One period per `(user, periodKey)` and `(user, startDate)`; opening balance immutable column, no edit route | periods suite |
| Incorrect monthly boundary (3rd vs 4th, year rollover, leap year) | Pure date helpers; dates stored as `DATE`; user-timezone "today" | dates unit tests, periods/transactions/savings integration tests |
| Timezone shift causing wrong calendar day/period | No `Date` local-timezone getters for calendar dates; `todayInTimeZone` with IANA timezone; tested UTC/IST/New York boundary | dates tests, savings timezone test |
| Savings transfers double-counted as expenses/credits | Transfers have own type/category; totals/budgets/analytics filter `CREDIT`/`DEBIT` only; reversal entries excluded | transactions/budgets/savings suites |
| Budgets including credits, transfers or reversed entries | Budget spend aggregates `type=DEBIT, status=POSTED` only (and category) | budgets suite |
| Negative virtual savings | Withdrawals/reversals locked and checked; DB guarantees non-negative via service invariant + tests | savings suite |
| Incorrect category aggregation / share | Fixed expense category set, zero-spend categories included, deterministic sort, basis-point shares | analytics unit/integration tests |
| Historical transaction changes silently altering later periods | Later periods keep fixed opening snapshots; corrections across periods update only affected period summaries and return both in `bankBalances`; savings movements limited to current period | transactions/periods/savings suites |
| Overflow | `BigInt`/`BIGINT` + configurable per-input maximum; display ratios clamped to safe integer range | money tests, max boundary tests |
| Seed drift from Day 1 reconciliation | Seed script verifies period closings, buckets and December budget spending before success | seed reconciliation unit tests + seed run |

## 6. API failures

| Failure | Result |
| --- | --- |
| Unknown route | `404 ROUTE_NOT_FOUND` JSON with `requestId` (does not reveal whether auth was needed) |
| Unsupported HTTP method on known path | `405 METHOD_NOT_ALLOWED` with `Allow` header (e.g. `PATCH/PUT/DELETE /financial-periods/:id`) |
| Invalid JSON | `400 INVALID_JSON` |
| Request too large | `413 PAYLOAD_TOO_LARGE` |
| Missing `Idempotency-Key` | `400 IDEMPOTENCY_KEY_REQUIRED` |
| Missing/invalid authentication | `401 UNAUTHENTICATED` / `USER_NOT_FOUND` |
| Disallowed CORS origin | `403 CORS_ORIGIN_NOT_ALLOWED`, no `Access-Control-Allow-Origin` |
| Repeated requests | Rate limiter → `429 RATE_LIMITED` with envelope and rate-limit headers; `/health` and `/ready` exempt |
| Unexpected exception | Logged server-side with `requestId` and sanitized error; client gets `500 INTERNAL_ERROR` generic message |
| Database down during request | `503 DATABASE_UNAVAILABLE` / `SERVICE_NOT_READY` / `SCHEMA_NOT_READY` |
| Response after headers sent | Error handler delegates to Express default close behaviour (`next(error)`) |

## 7. Logging, monitoring and observability

- **Health**: `GET /api/v1/health` — liveness only, never touches PostgreSQL.
- **Readiness**: `GET /api/v1/ready` — executes a bounded DB + schema probe;
  reports `503 SERVICE_NOT_READY` (database down) or `503 SCHEMA_NOT_READY`
  (migrations missing) with `details.database`. Never reports ready just
  because Express is running.
- **Request logs**: one JSON line per completed request with `requestId`,
  `method`, `path`, `statusCode`, `durationMs`, `userId` (or null). Query
  strings, headers, bodies and financial data are never logged.
- **Error logs**: 5xx and dependency errors log `requestId`, classified code
  and sanitized error (name/code/message with credentials scrubbed).
- **Startup logs**: config-independent structured logs; startup performs a
  readiness probe and warns honestly if the database is unavailable or
  migrations are missing, while still serving `/health` (which reports only
  process liveness). The server logs a warning that the authentication provider
  is not configured yet.
- **Graceful shutdown**: `SIGINT`/`SIGTERM` stop accepting connections, close
  HTTP server, disconnect Prisma, force-exit after 10s if hung.
- **Not implemented**: metrics/Prometheus endpoint, external log shipping,
  alerting, log rotation (stdout logs can be redirected by the operator),
  audit-event query API. No telemetry is sent anywhere.

## 8. Operational runbook

| Symptom | Checks | Action |
| --- | --- | --- |
| Server exits at startup with "Invalid backend configuration" | Read listed variable names (no secrets printed) | Fix `backend/.env`; see `backend/.env.example` |
| `/ready` returns `503 SERVICE_NOT_READY` | Is PostgreSQL running on `127.0.0.1:5432` (or configured port)? Are credentials correct? | Start PostgreSQL (`docker compose up -d` or local service); check `DATABASE_URL` |
| `/ready` returns `503 SCHEMA_NOT_READY` | Migrations not applied or wrong database | From `backend/`: `npm run db:deploy` (dev: `npm run db:migrate`) |
| `P1000`/authentication failed in logs | Wrong DB password/user | Fix `.env` (never commit it) |
| Requests return `429` | Rate limit reached | Client should back off; adjust `RATE_LIMIT_*` only deliberately |
| Tests fail at global setup with `_test` error | `TEST_DATABASE_URL` points to non-test DB/host or `NODE_ENV` wrong | Point `TEST_DATABASE_URL` at `…_test` on loopback; `npm run db:test:create` creates it |
| Want to reset demo data | Seed refuses to overwrite existing demo user | Use a fresh database (`prisma migrate reset` on the **dev** database only, never test/prod), then `npm run db:seed` |
| Backup | `pg_dump` local DB | Save output outside repo (ignored `backups/` or `~/financer-backups/`); test restore separately |
| Suspected corrupted data | Do not edit rows blindly | Take a backup, inspect `audit_events`, use audited reversal/correction APIs; restore from backup only with explicit approval |

## 9. Test evidence for failures

- **Unit**: `tests/unit/errors-readiness.test.ts` (error classification matrix,
  readiness up/down/schema-missing/timeout), `money.test.ts`, `dates.test.ts`,
  `budget.test.ts`, `config.test.ts`, `logger.test.ts`,
  `seed-data.test.ts`, `test-guard.test.ts`, `openapi.test.ts`.
- **Integration**: `tests/integration/failures.test.ts` (unreachable DB,
  missing schema, trigger-injected write failure + rollback + retry),
  `savings.test.ts` (audit-trigger rollbacks for transfers and dream removal,
  concurrency for bank/savings/goal caps, idempotent concurrent requests),
  `transactions.test.ts` (idempotency sequential/concurrent/reuse, invalid
  inputs, closed/missing periods, reversal/correction, rollback via shared
  trigger test), `budgets.test.ts` (simultaneous debits, thresholds),
  `periods.test.ts`, `security.test.ts`, `reports.test.ts`,
  `database.test.ts` (constraints, FKs, rollback).

## 10. Known limitations and upstream notes

- **No automatic retry loop**: transient `409` conflict errors
  (`40001/40P01/P2034`) are surfaced to the client; clients may retry
  financial writes safely using the same `Idempotency-Key`.
- **Idempotency records never expire automatically**; there is no cleanup job
  yet. Local demo volume makes this negligible; a retention policy can be added
  later without changing the API.
- **Rate limiting is in-memory and single-process**; resets on restart; per-user
  buckets activate once Day 4 authentication supplies identity.
- **Audit events are stored in PostgreSQL** but not exposed via API and have no
  retention/export tooling yet.
- **Prisma 7 pg-adapter deprecation warning**: `@prisma/adapter-pg@7.10.1` with
  `pg@8.23.x` emits Node's `DeprecationWarning: Calling client.query() when the
  client is already executing a query...` during some interactive transactions.
  It is an upstream adapter/pg interaction, does not affect correctness (all
  concurrency and rollback tests pass), and `pg` is pinned to `^8.23.1` (not
  pg 9) until the adapter supports it. Re-evaluate on Prisma/pg upgrades.
- **No app-level encryption**: local PostgreSQL stores data unencrypted at rest
  by default; rely on OS account/disk encryption or add storage-level
  encryption deliberately later. HTTP is plain local loopback.
- **No external dependency checks/CI pipeline** are configured in this
  milestone; run `npm audit`/dependency review separately if desired.
- **Backup/restore is a documented manual procedure**, not automated or tested
  against a restore drill.
- **Tests were verified on Windows with a local portable PostgreSQL 17.10**
  (temp directory, port 55432) because Docker and system PostgreSQL were not
  installed on the build machine; `docker-compose.yml` uses
  `postgres:17-alpine` and has not been executed on this host.
