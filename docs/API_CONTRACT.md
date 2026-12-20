# FINANCER API Contract — v1 (Day 2)

> Status: implemented and tested backend contract for Day 3 frontend
> integration. The existing React frontend is **not wired** to these endpoints
> yet and continues to run its Day 1 in-memory demo mode.
>
> Machine-readable specification: [`docs/openapi.yaml`](openapi.yaml) (OpenAPI
> 3.0.3, validated by `backend/tests/unit/openapi.test.ts`, which also asserts
> that every implemented route/method is documented).

## 1. Base URL and versioning

| Environment | Base URL |
| --- | --- |
| Local backend (default) | `http://127.0.0.1:3001/api/v1` |
| Frontend future env var | `VITE_API_BASE_URL=http://127.0.0.1:3001/api/v1` (never put secrets in `VITE_*`) |

All routes are versioned under `/api/v1`. Breaking contract changes require a
new version prefix or an explicit coordinated frontend update.

## 2. Authentication status (important)

- **Google OAuth is scheduled for Day 4 and is not implemented.**
- The production/local server entrypoint (`backend/src/server.ts`) installs an
  explicit "no identity" resolver. Until Day 4 every protected route returns
  `401 UNAUTHENTICATED` with the standard error envelope. `/api/v1/health` and
  `/api/v1/ready` are public.
- There is **no development bypass**, no header that grants identity in
  production, and no route that accepts a client-supplied `userId` as proof of
  identity. Supplying `userId` in a body or query returns `400 VALIDATION_ERROR`.
- The authentication interface is `IdentityResolver` in
  `backend/src/middleware/auth.ts`. On Day 4 the OAuth callback will resolve a
  server-side session cookie to `{ userId }`; every service already scopes
  reads/writes by that server-resolved `userId`.
- Automated tests inject identity through a **test-only** resolver in
  `backend/tests/helpers/harness.ts` (header `x-test-user-id`). That resolver
  is never imported by production code; a test verifies that the production app
  ignores that header and `Authorization` headers.
- Reserved auth scheme in OpenAPI: `sessionCookie` (HTTP-only, SameSite cookie +
  CSRF protection to be implemented with OAuth on Day 4).

## 3. Conventions

### 3.1 Envelopes

Success (any 2xx):

```json
{
  "success": true,
  "data": {},
  "meta": { "requestId": "2783a681-7b72-4d8c-8af2-92b671b2bed7" }
}
```

Error (any 4xx/5xx):

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Amount cannot have more than two decimal places.",
    "requestId": "3f0c1c36-6e6a-4a5e-9c62-2e6b3a0e1d11",
    "details": {
      "issues": [
        { "path": "amount", "message": "Amount cannot have more than two decimal places.", "code": "custom" }
      ]
    }
  }
}
```

- Every response carries `X-Request-Id` and `Cache-Control: no-store`. Clients
  may send a valid `X-Request-Id` (8–64 chars `[A-Za-z0-9._-]`); otherwise the
  server generates a UUID. The same id appears in logs and error bodies.
- Error responses never contain stack traces, SQL, database credentials,
  connection strings or internal file paths.

### 3.2 Idempotency

Required header `Idempotency-Key` (8–128 chars `[A-Za-z0-9._:-]`) on:

| Route | Scope stored |
| --- | --- |
| `POST /transactions` | `transactions.create` |
| `POST /transactions/:id/reverse` | `transactions.reverse:<id>` |
| `POST /transactions/:id/correct` | `transactions.correct:<id>` |
| `POST /savings/transfers` | `savings.transfers.create` |
| `DELETE /wishlist/:id` | `wishlist.delete:<id>` |

- Missing header → `400 IDEMPOTENCY_KEY_REQUIRED`; malformed header → `400 VALIDATION_ERROR`.
- Same user + scope + key + identical normalized payload → original status and
  `data` are replayed; response includes header `Idempotent-Replayed: true` and
  `meta.idempotentReplay: true`. No second record is created.
- Same key with a different payload → `409 IDEMPOTENCY_KEY_REUSED`.
- Concurrent identical requests: one executes, the other waits and replays;
  both observe the same resource id.
- Failed validation/conflict/rolled-back request does **not** burn the key.
- Keys are scoped per user (two users may coincidentally use the same key).

### 3.3 Money and numeric formats

- Request money fields are **decimal strings**: `"1250.50"`, `"0.01"`, `"600"`.
  Maximum two decimal places; more is rejected, never rounded. No commas,
  currency symbols, spaces or signs. Max amount: `MAX_AMOUNT_RUPEES`
  (default ₹1,00,00,000).
- Response money fields are decimal strings with exactly two decimals
  (`"1250.50"`, `"-50.00"`). They are never JSON numbers or BigInt.
- `percentageUsed`, `ratio`, `share`, `savingsRate`, `progressPercentage` are
  display-only JSON numbers computed from integer basis points (truncated, not
  used for further financial arithmetic by the backend). `progressPercentage` is
  clamped to 100.

### 3.4 Dates and timezones

- Calendar dates: `YYYY-MM-DD` (e.g. `"2026-12-19"`).
- Financial periods: `periodKey` is `YYYY-MM` of the **start** month
  (period starts on the 4th, ends on the 3rd of the next month). Example:
  `2026-12` = 2026-12-04 → 2027-01-03; a transaction dated `2027-01-03` belongs
  to `2026-12`.
- `periodId` is a UUID; DTOs also include `periodKey`.
- Timestamps (`createdAt`, `updatedAt`, `closedAt`) are ISO-8601 UTC strings.
- "Today" (future-date checks, current-period selection, savings-movement
  restriction) uses the user's `timezone` (default `Asia/Kolkata`), never the
  server timezone. Tests can pin the clock; the demo seed is anchored to
  `2026-12-19`.
- Pass either `periodId` or `periodKey` in period-selector query parameters,
  never both (`400 VALIDATION_ERROR`). If neither is given, routes default to
  the period containing today in the user's timezone, falling back to the latest
  period; `404 FINANCIAL_PERIOD_NOT_FOUND` when the user has no periods.

### 3.5 Pagination, filtering and sorting

List endpoints that paginate return `data.items` plus:

```json
"meta": {
  "requestId": "…",
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "total": 42,
    "totalPages": 3,
    "hasNextPage": true,
    "hasPreviousPage": false
  }
}
```

- `page` ≥ 1 (default 1); `pageSize` 1–100 (default 20 for transactions and
  transfers). Invalid values → `400 VALIDATION_ERROR`.
- `GET /transactions` query parameters: `periodId`, `periodKey`, `type`
  (`credit|debit|transfer`), `category` (slug), `status`
  (`posted|reversed|reversal|all`, default `posted`), `search` (literal
  case-insensitive substring on description/counterparty, max 100 chars),
  `dateFrom`, `dateTo` (inclusive), `sort`
  (`date_desc|date_asc|amount_desc|amount_asc`, default `date_desc`), `page`,
  `pageSize`.
- Sorting is deterministic with tie-breakers: date sorts use
  `(transaction_date, created_at, id)`; amount sorts use
  `(amount_paise, created_at, id)`.
- Query objects are strict: unknown query parameters are rejected with `400`.
- `data.totals` on transaction lists summarizes the filtered rows (default
  `status=posted` gives the familiar credits/debits/transfers totals; with
  `status=all` it sums all matching rows, so use it for audit viewing only).

### 3.6 HTTP status codes

| Code | Meaning |
| --- | --- |
| 200 | Success / replayed idempotent response / mutation completed |
| 201 | Resource created (transaction, transfer, wishlist, budget, period) |
| 204 | CORS preflight success |
| 400 | Validation, malformed JSON, semantic input error |
| 401 | Missing/invalid identity or stale user |
| 403 | CORS origin not allowed |
| 404 | Resource missing **or owned by another user** (never reveals existence) |
| 405 | Known route, unsupported method (`Allow` header set) |
| 409 | Domain/state conflict (closed period, caps, balances, duplicates, idempotency reuse) |
| 413 | JSON body exceeds limit (default 16kb) |
| 429 | Rate limit exceeded |
| 500 | Unexpected server error (generic message) |
| 503 | Database unavailable, schema not migrated, or readiness check failed |

### 3.7 Error codes

| Code | HTTP | When |
| --- | --- | --- |
| `VALIDATION_ERROR` | 400 | Zod issues, malformed input, unknown fields, invalid UUID/date/query |
| `INVALID_JSON` | 400 | Malformed JSON body |
| `INVALID_CATEGORY` | 400 | Unknown category, wrong kind for type, transfer category change |
| `DATE_IN_FUTURE` | 400 | Date after today in user's timezone |
| `BUDGET_INVALID_CATEGORY` | 400 | Budget category missing or not `EXPENSE` |
| `IDEMPOTENCY_KEY_REQUIRED` | 400 | Missing `Idempotency-Key` on a financial write |
| `UNAUTHENTICATED` | 401 | No server-resolved identity |
| `USER_NOT_FOUND` | 401 | Identity does not map to an existing user |
| `CORS_ORIGIN_NOT_ALLOWED` | 403 | Browser Origin not in allowlist |
| `ROUTE_NOT_FOUND` | 404 | Unknown path |
| `TRANSACTION_NOT_FOUND` | 404 | Missing or not owned transaction |
| `FINANCIAL_PERIOD_NOT_FOUND` | 404 / 409 | Explicit period selector missing (404); posting date has no period, or correction target period missing (409) |
| `BUDGET_NOT_FOUND` | 404 | Missing or not owned budget |
| `ACCOUNT_NOT_FOUND` | 404 | Missing or not owned account |
| `SAVINGS_TRANSFER_NOT_FOUND` | 404 | Missing or not owned transfer |
| `SAVINGS_GOAL_NOT_FOUND` | 404 | Missing/not owned goal, or cross-user/unknown dream goalId |
| `WISHLIST_ITEM_NOT_FOUND` | 404 | Missing, archived or not owned wishlist item |
| `NOT_FOUND` | 404 | Generic fallback (Prisma `P2025`) |
| `METHOD_NOT_ALLOWED` | 405 | Wrong verb on known route |
| `FINANCIAL_PERIOD_ALREADY_EXISTS` | 409 | Duplicate `periodKey` for user |
| `FINANCIAL_PERIOD_OVERLAP` | 409 | Overlapping period |
| `PERIOD_CLOSED` | 409 | Ordinary mutation in a closed period, closed current period for savings, closed target period |
| `PERIOD_ALREADY_CLOSED` | 409 | Closing an already closed period |
| `CURRENT_PERIOD_NOT_FOUND` | 409 | No period for today's period key when a savings movement is attempted |
| `TRANSACTION_NOT_EDITABLE` | 409 | PATCH/correct on non-posted tx, PATCH on transfer, PATCH in closed period |
| `TRANSACTION_NOT_REVERSIBLE` | 409 | Reversing a non-posted transaction |
| `TRANSFER_CORRECTION_UNSUPPORTED` | 409 | In-place correction of a transfer |
| `BUDGET_ALREADY_EXISTS` | 409 | Budget already exists for user/period/category |
| `SAVINGS_GOAL_NOT_ACTIVE` | 409 | Goal archived |
| `SAVINGS_ACCOUNT_ARCHIVED` | 409 | Savings account archived (contribution/removal reversal) |
| `SAVINGS_TARGET_NOT_SET` | 409 | Big Savings contribution before setting a target |
| `SAVINGS_TARGET_NOT_EDITABLE` | 409 | PATCH target on Dream or Emergency goal |
| `SAVINGS_TARGET_BELOW_BALANCE` | 409 | New Big target ≤ saved balance |
| `SAVINGS_GOAL_FULLY_FUNDED` | 409 | Contributing to a fully funded Dream/Big goal |
| `EXCEEDS_GOAL_REMAINING` | 409 | Contribution exceeds remaining dream price / Big target |
| `INSUFFICIENT_SAVINGS_BALANCE` | 409 | Withdrawal/reversal exceeds bucket balance |
| `INSUFFICIENT_BANK_BALANCE` | 409 | Contribution/reversal exceeds period bank balance |
| `SAVINGS_MOVEMENT_OUTSIDE_CURRENT_PERIOD` | 409 | Savings movement date outside current period |
| `WISHLIST_NAME_CONFLICT` | 409 | Duplicate active dream name (case-insensitive) per user |
| `IDEMPOTENCY_KEY_REUSED` | 409 | Same key, different payload |
| `IDEMPOTENCY_REQUEST_IN_PROGRESS` | 409 | Existing key not yet completed (rare; retry) |
| `CONFLICT` | 409 | Generic unique conflict (e.g. email in use) or retryable serialization/deadlock conflict |
| `CONSTRAINT_VIOLATION` | 409 | Database CHECK/FK/exclusion constraint rejected the write |
| `PAYLOAD_TOO_LARGE` | 413 | Body over `JSON_BODY_LIMIT` |
| `RATE_LIMITED` | 429 | General or financial-write rate limit exceeded |
| `INTERNAL_ERROR` | 500 | Unexpected exception (generic message) |
| `SERVICE_NOT_READY` | 503 | Readiness probe failed (database unreachable/timeout) |
| `SCHEMA_NOT_READY` | 503 | Expected tables/columns missing (migrations not applied) |
| `DATABASE_UNAVAILABLE` | 503 | Database connection/pool/query timeout failed during request |

## 4. Endpoint reference

### 4.1 Health

#### `GET /health` (public)

```json
{ "success": true, "data": { "status": "ok", "service": "financer-backend", "version": "0.1.0", "uptimeSeconds": 42, "timestamp": "2026-12-20T04:42:33.264Z" }, "meta": { "requestId": "…" } }
```

Never touches PostgreSQL — use only for liveness.

#### `GET /ready` (public)

- `200` when PostgreSQL answers the schema probe (`SELECT 1 FROM users LIMIT 1`):

```json
{ "success": true, "data": { "status": "ready", "database": { "status": "up", "latencyMs": 3 } }, "meta": { "requestId": "…" } }
```

- `503 SERVICE_NOT_READY` (database unreachable or timed out; `error.details.database = "down"`)
  or `503 SCHEMA_NOT_READY` (migrations missing; `error.details.database = "schema_missing"`).
  Do not show a healthy financial system while `/ready` fails.

### 4.2 Profile — `/me`

| Method | Path | Description |
| --- | --- | --- |
| GET | `/me` | Profile + preferences |
| PATCH | `/me` | Update `fullName`, `email`, `college`, `course`, `timezone`, `preferences.{budgetAlerts,goalMilestones,reduceMotion}`. At least one field. Email conflict → `409 CONFLICT`. Cannot change `currency` (INR only) or `id`. |

`GET /me` example data:

```json
{
  "id": "94715351-3237-4ae3-a37d-220642ae6e2a",
  "email": "aarav.mehta@example.com",
  "fullName": "Aarav Mehta",
  "college": "Sunrise Institute of Technology (demo)",
  "course": "B.Tech, Computer Science · 3rd year",
  "currency": "INR",
  "timezone": "Asia/Kolkata",
  "preferences": { "budgetAlerts": true, "goalMilestones": true, "reduceMotion": false },
  "createdAt": "2026-12-20T04:30:00.000Z",
  "updatedAt": "2026-12-20T04:30:00.000Z"
}
```

### 4.3 Dashboard — `GET /dashboard/summary`

Query: optional `periodId` or `periodKey`.

```json
{
  "user": { "id": "…", "email": "aarav.mehta@example.com", "fullName": "Aarav Mehta", "preferences": { "budgetAlerts": true, "goalMilestones": true, "reduceMotion": false } },
  "period": { "id": "…", "periodKey": "2026-12", "label": "December 2026", "rangeLabel": "4 Dec 2026 – 3 Jan 2027", "startDate": "2026-12-04", "endDate": "2027-01-03", "openingBankBalance": "36900.00", "status": "open", "closedAt": null },
  "bank": { "periodId": "…", "periodKey": "2026-12", "openingBalance": "36900.00", "credits": "33920.00", "debits": "12110.00", "transfersToSavings": "9000.00", "transfersFromSavings": "0.00", "netTransfers": "9000.00", "balance": "49710.00", "isNegative": false },
  "summary": {
    "openingBankBalance": "36900.00", "credits": "33920.00", "debits": "12110.00",
    "transfersToSavings": "9000.00", "transfersFromSavings": "0.00", "netTransfers": "9000.00",
    "bankBalance": "49710.00", "isBankBalanceNegative": false,
    "totalSavings": "47200.00", "totalBalance": "96910.00",
    "savingsBuckets": { "dream": "12400.00", "big": "16500.00", "emergency": "18300.00", "total": "47200.00" }
  },
  "budgets": [ { "id": "…", "periodId": "…", "category": "zomato", "categoryLabel": "Zomato", "limit": "2500.00", "spent": "2050.00", "remaining": "450.00", "percentageUsed": 82, "ratio": 0.82, "status": "approaching", "warningLevel": "informational", "overspentBy": "0.00", "warning": { "level": "informational", "title": "Zomato is nearing its limit", "message": "…" } } ],
  "savings": { "buckets": { "dream": "12400.00", "big": "16500.00", "emergency": "18300.00", "total": "47200.00" }, "goals": { "big": { "id": "…", "bucket": "big", "target": "60000.00", "balance": "16500.00", "remainingToTarget": "43500.00", "progressPercentage": 27.5, "status": "active" }, "emergency": { "id": "…", "bucket": "emergency", "target": null, "balance": "18300.00", "progressPercentage": null, "status": "active" }, "dreams": [ { "id": "…", "bucket": "dream", "title": "Sony WH-1000XM5 Headphones", "target": "29990.00", "balance": "6800.00", "remainingToTarget": "23190.00", "progressPercentage": 22.67 } ] } },
  "recentTransactions": [ { "id": "…", "type": "debit", "amount": "200.00", "category": "canteen", "description": "Chole bhature breakfast", "counterparty": "Campus canteen", "date": "2026-12-19", "periodKey": "2026-12", "status": "posted", "transfer": null } ],
  "currentPeriodId": "…",
  "currentPeriodKey": "2026-12",
  "today": "2026-12-19"
}
```

- `recentTransactions` = latest 5 posted transactions in the selected period.
- Savings buckets/goals are current standing across all periods even when a historical `periodKey` is selected (same as Day 1); `totalBalance = selected period bank balance + current total savings`.
- No period exists yet → `404 FINANCIAL_PERIOD_NOT_FOUND`.

### 4.4 Accounts

| Method | Path | Description |
| --- | --- | --- |
| GET | `/accounts` | All owned accounts ordered: bank, Big, Emergency, Dream accounts (created order) |
| GET | `/accounts/:id` | One account (`404 ACCOUNT_NOT_FOUND` if missing/not owned) |

Account DTO:

```json
{
  "id": "…", "name": "Primary Bank Account", "type": "bank", "status": "active", "currency": "INR",
  "institutionLabel": "Demo Bank · Fictional", "balance": "49710.00", "isNegative": false,
  "asOfPeriodId": "…", "asOfPeriodKey": "2026-12", "savings": null,
  "createdAt": "…", "updatedAt": "…"
}
```

- Bank `balance` = closing balance of the current period (or latest period) with `asOfPeriod*`; `0.00` + null `asOf*` if the user has no periods.
- Savings account `balance` = net contributions; `savings` object holds `{ goalId, bucket, goalStatus, wishlistItemId }`. Archived dream accounts remain listed with `status: "archived"`.

### 4.5 Transactions

#### `POST /transactions` — record credit/debit

Headers: `Idempotency-Key` (required). Body (strict; no extra fields):

```json
{
  "type": "debit",
  "amount": "200.00",
  "category": "zomato",
  "description": "Sunday biryani bowl",
  "counterparty": "Zomato",
  "date": "2026-12-06"
}
```

- `type`: `credit` (requires income category `allowance|freelance|refund|gift`) or `debit` (requires expense category `zomato|canteen|shopping|travel|entertainment|miscellaneous`). Transfers use `/savings/transfers`.
- `description` 2–200 chars, `counterparty` 2–100 chars, `amount` decimal string > 0, `date` valid, ≤ today, period must exist and be OPEN.
- Overdrafts and over-budget debits are accepted and flagged. The response (`201`):

```json
{
  "transaction": { "id": "…", "type": "debit", "status": "posted", "amount": "200.00", "category": "zomato", "categoryId": "…", "categoryLabel": "Zomato", "description": "Sunday biryani bowl", "counterparty": "Zomato", "date": "2026-12-06", "periodId": "…", "periodKey": "2026-12", "periodLabel": "December 2026", "accountId": "…", "transfer": null, "reversalOfId": null, "reversedByTransactionId": null, "correctsTransactionId": null, "correctedByTransactionId": null, "idempotencyKey": "…", "createdAt": "…", "updatedAt": "…" },
  "budget": { "id": "…", "periodId": "…", "category": "zomato", "categoryLabel": "Zomato", "limit": "600.00", "spent": "200.00", "remaining": "400.00", "percentageUsed": 33.33, "ratio": 0.3333, "status": "normal", "warningLevel": "none", "overspentBy": "0.00", "warning": null },
  "bankBalance": { "periodId": "…", "periodKey": "2026-12", "openingBalance": "6000.00", "credits": "0.00", "debits": "200.00", "transfersToSavings": "0.00", "transfersFromSavings": "0.00", "netTransfers": "0.00", "balance": "5800.00", "isNegative": false },
  "warnings": []
}
```

- `budget` is `null` for credits or when no budget exists for that category/period.
- When the projected balance is negative, `bankBalance.isNegative = true` and `warnings` contains `{ "code": "NEGATIVE_BANK_BALANCE", "message": "Projected bank balance for this period is -50.00. The entry was recorded and flagged as an overdraft." }`.

#### `GET /transactions` — list

Query parameters as in §3.5. Response `200`:

```json
{
  "success": true,
  "data": {
    "items": [ { "id": "…", "type": "debit", "status": "posted", "amount": "200.00", "category": "zomato", "description": "Biryani", "counterparty": "Zomato", "date": "2026-12-06", "periodId": "…", "periodKey": "2026-12", "transfer": null } ],
    "totals": { "credits": "25000.00", "debits": "200.00", "transfersToSavings": "0.00", "transfersFromSavings": "0.00", "netTransfers": "0.00" }
  },
  "meta": { "requestId": "…", "pagination": { "page": 1, "pageSize": 20, "total": 1, "totalPages": 1, "hasNextPage": false, "hasPreviousPage": false } }
}
```

Transfer rows carry `type: "transfer"`, `category: "internal-transfer"` and:

```json
"transfer": { "id": "…", "bucket": "dream", "direction": "to-savings", "goalId": "…", "fromAccountId": "…", "toAccountId": "…" }
```

#### `GET /transactions/:id`

Returns any transaction status (`posted`, `reversed`, `reversal`), or `404 TRANSACTION_NOT_FOUND` if missing/not owned. Reversal/correction links are visible through `reversalOfId`, `reversedByTransactionId`, `correctsTransactionId`, `correctedByTransactionId`.

#### `PATCH /transactions/:id` — metadata edit

Body: any of `description` (2–200), `counterparty` (2–100), `category` (same kind as original); at least one changed field. Only `POSTED` credit/debit in an `OPEN` period; transfers → `409 TRANSACTION_NOT_EDITABLE`; closed period → `409 PERIOD_CLOSED`; non-posted → `409 TRANSACTION_NOT_EDITABLE`; amount/date/type are rejected as unknown fields (`400`).

Response `200`: `{ "transaction": { … }, "budget": { … } | null }` (budget for the resulting category when the transaction is a debit).

#### `POST /transactions/:id/reverse`

Headers: `Idempotency-Key`. Body: `{ "reason": "Duplicate entry" }` (3–300 chars).

Response `200`:

```json
{
  "originalTransaction": { "id": "…", "status": "reversed", "reversedByTransactionId": "…" },
  "reversalTransaction": { "id": "…", "status": "reversal", "type": "credit", "amount": "200.00", "description": "Reversal: Sunday biryani bowl", "reversalOfId": "…" },
  "budget": { "category": "zomato", "spent": "0.00", "status": "normal", "warningLevel": "none" },
  "bankBalance": { "periodKey": "2026-12", "credits": "0.00", "debits": "0.00", "balance": "6000.00", "isNegative": false },
  "warnings": []
}
```

- Reversing a transfer flips direction: reversal transaction has `type: "transfer"`, `status: "reversal"`, `transfer.direction` opposite, and a reversal contribution + internal transfer are created atomically. Reversal can fail with `INSUFFICIENT_SAVINGS_BALANCE` (reversing a contribution whose savings were spent) or `SAVINGS_ACCOUNT_ARCHIVED` (archived dream).
- Permitted in CLOSED periods (audited correction mechanism); `409 TRANSACTION_NOT_REVERSIBLE` if already reversed/reversal.

#### `POST /transactions/:id/correct`

Headers: `Idempotency-Key`. Body: `{ "reason": "…" }` plus at least one of `amount`, `category`, `description`, `counterparty`, `date` with an actual change.

Response `200`:

```json
{
  "originalTransaction": { "id": "…", "status": "reversed", "reversedByTransactionId": "…", "correctedByTransactionId": "…" },
  "reversalTransaction": { "id": "…", "status": "reversal", "type": "credit", "amount": "200.00", "reversalOfId": "…" },
  "replacementTransaction": { "id": "…", "status": "posted", "type": "debit", "amount": "250.00", "category": "canteen", "correctsTransactionId": "…" },
  "budgets": [ { "category": "canteen", "spent": "250.00" }, { "category": "zomato", "spent": "0.00" } ],
  "bankBalances": [ { "periodKey": "2026-12", "debits": "250.00", "balance": "5750.00" } ],
  "bankBalance": { "periodKey": "2026-12", "debits": "250.00", "balance": "5750.00" },
  "warnings": []
}
```

- Credits/debits only; transfers → `409 TRANSFER_CORRECTION_UNSUPPORTED`.
- Allowed in place inside a CLOSED period; moving to a different CLOSED period → `409 PERIOD_CLOSED`; moving to a different OPEN period is allowed.

### 4.6 Financial periods

| Method | Path | Description |
| --- | --- | --- |
| GET | `/financial-periods` | Chronological list of `PeriodSummary` (`data.items`) |
| POST | `/financial-periods` | Open period: `{ "periodKey": "2027-01", "openingBalance": "49710.00" }` → `201 PeriodSummary` |
| GET | `/financial-periods/current` | Period containing today (user timezone), fallback latest; `404` if none |
| GET | `/financial-periods/:id` | One `PeriodSummary` |
| POST | `/financial-periods/:id/close` | Close OPEN period → `200 PeriodSummary` (`status: "closed"`, `closedAt`); already closed → `409 PERIOD_ALREADY_CLOSED` |

`PeriodSummary` = period DTO + `bank` (`BankBalance`) + `transactionCount` (posted rows in the period). No PATCH/PUT/DELETE routes exist (`405`); opening balances are immutable. `openingBalance` accepts `"0.00"`; missing/negative/>2 decimals → `400`.

### 4.7 Budgets

| Method | Path | Description |
| --- | --- | --- |
| GET | `/budgets?periodId=…` or `?periodKey=…` | `{ "period": FinancialPeriod, "items": [Budget] }` ordered `zomato, canteen, shopping, travel, entertainment, miscellaneous`; only created budgets are listed |
| POST | `/budgets` | `{ "periodId": "…", "category": "zomato", "limit": "600.00" }` → `201 Budget` |
| GET | `/budgets/:id` | `200 Budget` |
| PATCH | `/budgets/:id` | `{ "limit": "500.00" }` → `200 Budget` with recomputed progress |

Errors: duplicate → `409 BUDGET_ALREADY_EXISTS`; income/unknown category → `400 BUDGET_INVALID_CATEGORY`; period closed → `409 PERIOD_CLOSED`; missing/foreign period → `404 FINANCIAL_PERIOD_NOT_FOUND`; missing/foreign budget → `404 BUDGET_NOT_FOUND`.

`Budget` fields: `id, periodId, category, categoryId, categoryLabel, limit, spent, remaining, percentageUsed, ratio, status, warningLevel, overspentBy, warning, createdAt, updatedAt` — thresholds per `docs/FINANCIAL_RULES.md` §12.4.

### 4.8 Savings

| Method | Path | Description |
| --- | --- | --- |
| GET | `/savings` | `{ buckets, goals: { big, emergency, dreams[] }, recentTransfers }` (latest 10 transfers) |
| GET | `/savings/goals?bucket=dream\|big\|emergency` | `{ items: [SavingsGoal], buckets }` active goals ordered Big, Emergency, Dream |
| PATCH | `/savings/goals/:id` | `{ "target": "60000.00" }` — Big Savings goal only; target must be > balance (`409 SAVINGS_TARGET_BELOW_BALANCE`); other buckets → `409 SAVINGS_TARGET_NOT_EDITABLE` |
| POST | `/savings/transfers` | Create contribution/withdrawal (see below) |
| GET | `/savings/transfers?bucket=&direction=&goalId=&periodId=&page=&pageSize=` | `data.items` + pagination, newest first |
| GET | `/savings/transfers/:id` | One `SavingsTransfer` |

#### `POST /savings/transfers`

Headers: `Idempotency-Key` (required). Body (strict):

```json
{
  "direction": "to-savings",
  "bucket": "dream",
  "goalId": "0b0c8f5e-6f0e-4f7e-9a1c-6f0e4f7e9a1c",
  "amount": "500.00",
  "date": "2026-12-10",
  "note": "Headphones fund"
}
```

| Field | Rules |
| --- | --- |
| `direction` | `to-savings` (contribution) or `from-savings` (withdrawal) |
| `bucket` | `dream`, `big`, or `emergency` |
| `goalId` | **Required** for `dream` (use wishlist item id / goal id from `/wishlist` or `/savings/goals`); must be absent for `big`/`emergency` |
| `amount` | decimal string > 0 ≤ max |
| `date` | optional `YYYY-MM-DD`, default today in user timezone; must be in current period and ≤ today; other period → `409 SAVINGS_MOVEMENT_OUTSIDE_CURRENT_PERIOD`; future → `400 DATE_IN_FUTURE` |
| `note` | optional for contributions (max 240); **required ≥ 3 chars for withdrawals** |

Success `201` (both directions):

```json
{
  "transfer": { "id": "…", "transactionId": "…", "contributionId": "…", "periodId": "…", "goalId": "…", "bucket": "dream", "direction": "to-savings", "amount": "500.00", "date": "2026-12-10", "note": "Headphones fund", "transactionStatus": "posted", "fromAccount": { "id": "…", "name": "Primary Bank Account", "type": "bank" }, "toAccount": { "id": "…", "name": "Dream: Sony Headphones", "type": "savings_dream" }, "reversalOfTransferId": null, "createdAt": "…" },
  "transaction": { "id": "…", "type": "transfer", "status": "posted", "category": "internal-transfer", "amount": "500.00", "transfer": { "bucket": "dream", "direction": "to-savings", "goalId": "…" } },
  "contribution": { "id": "…", "accountId": "…", "goalId": "…", "periodId": "…", "transactionId": "…", "kind": "contribution", "amount": "500.00", "date": "2026-12-10", "note": "Headphones fund", "createdAt": "…" },
  "bankBalance": { "periodKey": "2026-12", "openingBalance": "6000.00", "transfersToSavings": "500.00", "balance": "5500.00", "isNegative": false },
  "savings": {
    "accountId": "…", "goalId": "…", "bucket": "dream", "balance": "500.00",
    "goal": { "id": "…", "bucket": "dream", "title": "Sony Headphones", "target": "1000.00", "balance": "500.00", "remainingToTarget": "500.00", "progressPercentage": 50, "status": "active" },
    "wishlistItem": { "id": "…", "saved": "500.00", "remaining": "500.00", "progressPercentage": 50, "purchaseStatus": "saving" }
  },
  "warnings": []
}
```

Key error codes for savings: `INSUFFICIENT_BANK_BALANCE`, `INSUFFICIENT_SAVINGS_BALANCE`, `SAVINGS_TARGET_NOT_SET`, `EXCEEDS_GOAL_REMAINING`, `SAVINGS_GOAL_FULLY_FUNDED`, `SAVINGS_GOAL_NOT_FOUND`, `SAVINGS_GOAL_NOT_ACTIVE`, `SAVINGS_ACCOUNT_ARCHIVED`, `CURRENT_PERIOD_NOT_FOUND`, `PERIOD_CLOSED`, `SAVINGS_MOVEMENT_OUTSIDE_CURRENT_PERIOD`.

### 4.9 Wishlist / Dream Board

| Method | Path | Description |
| --- | --- | --- |
| GET | `/wishlist` | Active items ordered oldest first (`data.items`); saved is derived from contributions |
| POST | `/wishlist` | `{ name, price, productUrl?, artwork? }` → `201 WishlistItem`; creates dream goal + savings account |
| GET | `/wishlist/:id` | Active item or `404 WISHLIST_ITEM_NOT_FOUND` |
| PATCH | `/wishlist/:id` | Any of `name`, `price`, `productUrl` (string or `null` to clear), `artwork`; updates goal title/target/status; price ≤ saved → `purchaseStatus: "ready"` / goal `achieved` |
| DELETE | `/wishlist/:id` | Headers: `Idempotency-Key`; optional body `{ "date": "2026-12-15" }`; returns saved balance to bank then archives item/goal/account (`200`) |

Validation: `name` 2–52 chars unique among active dreams per user (case-insensitive, `409 WISHLIST_NAME_CONFLICT`); `price` decimal > 0; `productUrl` optional `http://`/`https://` URL ≤ 2048 chars (no credentials; `javascript:`/`ftp:` rejected); `artwork` ∈ `headphones|keyboard|camera|earbuds|lamp|sneakers|generic`.

`WishlistItem` fields: `id` (= `goalId`), `goalId`, `accountId`, `name`, `price`, `saved`, `remaining`, `progressPercentage`, `productUrl`, `artwork`, `purchaseStatus`, `goalStatus`, `createdAt`, `updatedAt`, `purchasedAt`.

`DELETE /wishlist/:id` response `200`:

```json
{
  "removed": true,
  "id": "…",
  "refunded": "500.00",
  "refund": {
    "transfer": { "id": "…", "bucket": "dream", "direction": "from-savings", "amount": "500.00", "date": "2026-12-15" },
    "transaction": { "id": "…", "type": "transfer", "status": "posted", "transfer": { "bucket": "dream", "direction": "from-savings", "goalId": "…" } },
    "contribution": { "id": "…", "kind": "withdrawal", "amount": "500.00" }
  },
  "bankBalance": { "openingBalance": "6000.00", "transfersToSavings": "500.00", "transfersFromSavings": "500.00", "balance": "6000.00", "isNegative": false },
  "warnings": [],
  "archivedAt": "2026-12-19T06:30:00.000Z"
}
```

Unfunded dream: `refunded: "0.00"`, `refund: null`, `bankBalance: null`, no transactions. Replay with the same key returns the stored response; a new key after removal returns `404 WISHLIST_ITEM_NOT_FOUND`. Errors while refunding (e.g. closed current period) roll back the whole removal.

### 4.10 Analytics — `GET /analytics/monthly?periodId=|periodKey=&months=6`

`months` 1–24, default 6. Response data:

```json
{
  "period": { "id": "…", "periodKey": "2026-12", "label": "December 2026", "startDate": "2026-12-04", "endDate": "2027-01-03", "openingBankBalance": "36900.00", "status": "open" },
  "periodId": "…", "periodKey": "2026-12", "label": "December 2026",
  "credits": "33920.00", "debits": "12110.00", "netCashFlow": "21810.00", "savingsAdded": "9000.00", "savingsRate": 0.2653,
  "spendingByCategory": [
    { "category": "shopping", "categoryId": "…", "categoryLabel": "Shopping", "amount": "3600.00", "share": 0.2972 },
    { "category": "zomato", "categoryId": "…", "categoryLabel": "Zomato", "amount": "2050.00", "share": 0.1692 }
  ],
  "budgetUtilisation": [ { "id": "…", "category": "zomato", "limit": "2500.00", "spent": "2050.00", "remaining": "450.00", "percentageUsed": 82, "ratio": 0.82, "status": "approaching", "warningLevel": "informational", "overspentBy": "0.00" } ],
  "trend": [
    { "periodId": "…", "periodKey": "2026-11", "label": "Nov", "fullLabel": "November 2026", "credits": "32450.00", "debits": "14300.00", "savingsAdded": "11200.00", "netCashFlow": "18150.00", "savingsBalance": "38200.00", "isCurrent": false },
    { "periodId": "…", "periodKey": "2026-12", "label": "Dec", "fullLabel": "December 2026", "credits": "33920.00", "debits": "12110.00", "savingsAdded": "9000.00", "netCashFlow": "21810.00", "savingsBalance": "47200.00", "isCurrent": true }
  ]
}
```

- `spendingByCategory` includes all six expense categories (zero-spend included), sorted by amount descending then fixed category order; `share` is a 4-decimal display ratio of total debits.
- `trend` is chronological, up to `months` periods ending at the selected period; `savingsBalance` = all-time net contributions with `contribution_date ≤ period.endDate`.
- `savingsRate` is a display ratio: `savingsAdded / credits`, `0` when credits are zero.

## 5. Frontend (Day 1) → backend mapping

The Day 1 frontend remains untouched in demo mode. For Day 3, introduce a
separate API client (for example `src/lib/api-client.ts`) and adapter functions
so components keep their existing prop contracts:

| Day 1 type/field (`src/types/finance.ts`) | Backend field(s) | Adapter note |
| --- | --- | --- |
| `Money` (all `*Paise: number`) | `amount`, `limit`, `spent`, `remaining`, `balance`, `price`, … decimal strings | Convert strings to integer paise with an exact string splitter (no `parseFloat`); safe for values ≤ ₹1,00,00,000. |
| `Transaction.id` | `id` UUID | Treat as opaque string. |
| `Transaction.type` | `type` (`credit\|debit\|transfer`) | Same values. |
| `Transaction.amountPaise` | `amount` | Convert string → paise number via exact parser. |
| `Transaction.category` | `category` slug | Same slugs (`zomato`, `allowance`, `internal-transfer`, …). |
| `Transaction.occurredAt` | `date` + `createdAt` | Build display timestamp from `date` (`T12:00:00+05:30`) or format `date` directly. |
| `Transaction.periodId` (`YYYY-MM`) | `periodKey` (UUID is `periodId`) | Use `periodKey` where the frontend expects `'2026-12'`; use backend `periodId` for query params. |
| `Transaction.transfer` | `transfer` (`null` or `{ bucket, direction, goalId, … }`) | `bucket`/`direction`/`goalId` match; extra ids may be ignored. |
| `Transaction.accountId` | `accountId` | Bank account UUID; map to the single bank account. |
| `Transaction.createdAt` | `createdAt` | UTC ISO; format in `Asia/Kolkata`. |
| `FinancialPeriod.id` (`YYYY-MM`) | `periodKey` (`id` is UUID) | Map list items with `id: periodKey`; add backend `periodId` for writes. |
| `FinancialPeriod.startDate/endDate/label/rangeLabel` | same | Direct. |
| `OpeningBalance.amountPaise` | `FinancialPeriod.openingBankBalance` | No separate opening balance resource; use period DTO. |
| `Account.kind/name/currency/institutionLabel` | `type` (`bank` vs savings types), `name`, `currency`, `institutionLabel`, `balance` | Frontend demo has one bank account; backend exposes bank + Big + Emergency + Dream accounts. |
| `User.fullName/email/college/course/createdAt` | same | Plus `currency`, `timezone`, `preferences`. |
| `UserPreferences` (`budgetAlerts`, `goalMilestones`, `reduceMotion`) | `user.preferences.*` | PATCH `/me` with `{ preferences: {...} }`. |
| `Budget.id/periodId/category/limitPaise` | `id`, `periodId`, `category`, `limit` | Use backend period `id` (UUID) for `periodId` in `Budget` objects on Day 3. |
| `BudgetProgress.budget/spentPaise/remainingPaise/ratio/status` | `Budget` (`spent`, `remaining`, `ratio`, `status`, `warningLevel`) | Backend `status` values match (`normal\|approaching\|exhausted\|overspent`), but `approaching` begins at **70%** and `warningLevel` carries 70/90/100/over detail — update warning copy logic on Day 3. |
| `WishlistItem.id/goalId` | `id` (= `goalId`), `goalId` | Backend UUID replaces demo slug; use as `goalId` for dream transfers. |
| `WishlistItem.pricePaise/savedPaise/productUrl/artwork/purchaseStatus/createdAt/purchasedAt` | `price`, `saved`, `productUrl`, `artwork` (lowercase), `purchaseStatus`, `createdAt`, `purchasedAt` | `artwork` values match the Day 1 union after `.toLowerCase()`. |
| `SavingsGoal.id` (`big-savings`/`emergency-fund`) | UUID `id`; use `bucket` to identify | Fetch goals via `/savings` or `/savings/goals`; Big target update via `PATCH /savings/goals/:id`. |
| `SavingsContribution` | `contribution` in transfer responses + `SavingsTransfer` records | List via `/savings/transfers?bucket=…&goalId=…`; `bucket` from `transfer.bucket`, `goalId` same UUID. |
| `Transfer` | `SavingsTransfer` (`id`, `transactionId`, `contributionId`, `from`/`to` via `fromAccount.type`/`toAccount.type`, `bucket`, `direction`, `amount`, `date`, `periodId`, `goalId`) | Map `from`/`to` to `'bank' \| bucket` using account type/bucket. |
| `FinanceState.selectedPeriodId` | query `periodKey` or `periodId` | Keep selection in client state. |
| `addTransaction` (credit/debit/transfer) | `POST /transactions` (credit/debit) / `POST /savings/transfers` (transfer) | Generate `Idempotency-Key` (e.g. `crypto.randomUUID()`) per submit; reuse on retry. |
| `addContribution` / `withdrawEmergency` / dream contribution | `POST /savings/transfers` with `direction` + `bucket` (+ `goalId` for dream) | Same endpoint; withdrawals require `note` ≥ 3 chars. |
| `removeDream` | `DELETE /wishlist/:id` | Requires `Idempotency-Key`; response refund replaces local transfer construction. |
| `updateBudgetLimit` | `PATCH /budgets/:id` | Response is authoritative budget state. |
| `updateBigTarget` | `PATCH /savings/goals/:bigGoalId` | |
| `updatePreferences` / `updateProfile` | `PATCH /me` | |
| `addDream` / `updateDream` | `POST /wishlist` / `PATCH /wishlist/:id` | |
| Analytics (`MonthlyAnalytics`, `MonthlyTrendPoint`, `CategorySpend`) | `/analytics/monthly` | Strings → paise; `share`/`savingsRate` already numbers. |
| Notifications | no backend notification store in Day 2 | Continue deriving budget/dream notifications client-side from `warningLevel`/goal state, or add a Day 3+ endpoint. |

Demo data in `src/data/demo/` and all Day 1 in-memory actions stay available
until integration is approved. Do not replace mock interactions with unverified
API calls before Day 3.

## 6. Security headers, CORS and rate limiting (client-visible)

- Allowed browser origins come from `CORS_ORIGINS` config (exact origins;
  wildcards rejected; defaults to localhost Vite dev/preview origins in
  development/test; required explicitly in production). Disallowed origins
  receive `403 CORS_ORIGIN_NOT_ALLOWED` with no `Access-Control-Allow-Origin`.
- Credentials are allowed for allowlisted origins (future cookie auth); allowed
  request headers: `Content-Type`, `Idempotency-Key`, `X-Request-Id`; exposed
  response headers: `X-Request-Id`, `Idempotent-Replayed`, `RateLimit`,
  `RateLimit-Policy`, `Retry-After`.
- Helmet headers are enabled (`X-Content-Type-Options: nosniff`,
  `Content-Security-Policy`, `X-Frame-Options`, `Referrer-Policy`,
  `Strict-Transport-Security`, etc.); `X-Powered-By` is removed; all API
  responses carry `Cache-Control: no-store`.
- Rate limiting: general limiter on `/api/v1` (default 300 requests / 60s) and
  a stricter financial-write limiter on non-GET methods (default 60 / 60s),
  keyed by authenticated user when present, else IP. `/health` and `/ready` are
  exempt. Exceeding returns `429 RATE_LIMITED` with the standard error
  envelope. Rate limiting is in-memory and single-process; it resets on restart.

## 7. Integration notes for Day 3

1. Add `VITE_API_BASE_URL=http://127.0.0.1:3001/api/v1` to the frontend env
   (no secrets in `VITE_*`).
2. Create a typed API client with an envelope unwrapper, `X-Request-Id`
   handling, and retry logic that **reuses the same `Idempotency-Key`** for
   retried financial writes.
3. Introduce adapter functions mapping backend DTOs to existing frontend types
   (table in §5) so pages/components do not change their design system or
   visual structure.
4. Add explicit loading, empty, error and offline states per route (handle
   `400` issues inline, `401` as "sign-in required (Day 4)", `409` as domain
   messages, `429` with backoff, `503` with retry + readiness hint).
5. Keep demo mode as a clearly labelled fallback until API-backed flows pass
   end-to-end verification.
6. Authentication remains a Day 4 prerequisite for real use: the backend
   intentionally rejects every protected request in the production entrypoint
   until the OAuth session middleware is wired.
