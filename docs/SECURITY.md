# FINANCER Security

> Scope: single-user local Financer application. This document states what is
> implemented and tested today and what is deliberately **not** claimed or
> implemented. Google OAuth, registration, passwords/PINs and multi-user
> accounts are intentionally absent.

## 1. Current security posture (honest summary)

| Property | Status today |
| --- | --- |
| Backend binds to `127.0.0.1` by default (non-loopback requires explicit `ALLOW_NON_LOOPBACK_BIND=true`) | Implemented |
| PostgreSQL local-only (`127.0.0.1` in Docker Compose; remote DB URL refused unless `ALLOW_REMOTE_DATABASE=true`) | Implemented |
| Server-side identity boundary (`IdentityResolver` → `req.auth`) with no production bypass or request-supplied user ids | Local owner resolver implemented and tested |
| Single local owner row in PostgreSQL (`users.is_local_owner`, partial unique index) | Implemented and migrated (existing data preserved) |
| Owner-scoped data isolation (composite FKs + `userId`-scoped queries) | Implemented and tested (IDOR suite) |
| Google Sign-In / OAuth / sessions / cookies / registration | **Removed / not present by design** |
| Encryption at rest or in transit (plain local HTTP/PostgreSQL) | **Not implemented**; rely on OS disk encryption and local machine security if needed |
| Audit events in DB (same transaction as mutations) | Implemented; no query/retention API yet |
| Structured logs with redaction of secrets/authorization headers and no financial payloads | Implemented and tested |
| Helmet headers, strict CORS allowlist, body size limit, rate limiting | Implemented and tested |
| Real financial data in Git / seed / tests | Prohibited; only fictional demo data exists |
| Multi-node / production hardening (shared rate-limit store, HTTPS termination, external secrets manager) | **Not implemented** (single local process design) |

## 2. Threat model assumed for Day 2

- **Assets**: financial records (transactions, balances, budgets, savings,
  wishlist), user profile/preferences, database credentials, future OAuth
  secrets.
- **Principals**: the local user (owner), other local users/accounts once
  OAuth is added, a malicious website in the user's browser (CORS/CSRF),
  a malicious API client sending crafted inputs, and accidental misuse
  (double clicks, retries).
- **Trust boundaries**: browser ↔ local backend HTTP API; backend ↔ local
  PostgreSQL; backend process ↔ filesystem/env secrets.
- **Out of scope today**: hostile local OS administrators/processes (local
  PostgreSQL trust is OS-level), remote network attackers (loopback binding),
  bank/UPI integrations (none), third-party analytics (none).

## 3. Authentication and authorization architecture

### 3.1 Identity interface

- `IdentityResolver` (`backend/src/middleware/auth.ts`):
  `(req) => Promise<{ userId } | null> | { userId } | null`. Middleware stores
  the resolved identity in `req.auth` (server-controlled field).
- `requireAuth` rejects missing identity with `401 UNAUTHENTICATED`.
- `createUserLoader(prisma)` verifies the identity maps to an existing user and
  otherwise returns `401 USER_NOT_FOUND` (stale/forged identity fails closed).
- The production entrypoint (`server.ts`) initialises the single local owner
  (`ensureLocalOwner`) and installs the local owner resolver. Identity comes only
  from the database marker `users.is_local_owner` (enforced unique by a partial
  unique index); request bodies, query strings, `Authorization` and
  `x-test-user-id` headers are never trusted.
- Controllers obtain `userId` only from `getAuth(req)` in middleware. Services
  and repositories require `userId` as an explicit argument and scope every
  query/mutation with it.
- Request bodies and queries are **strict** Zod objects: unknown fields are
  rejected. Sending `userId` in a body/query returns `400 VALIDATION_ERROR` and
  can never override the resolved identity.
- Tests inject identity through `tests/helpers/harness.ts` only (`x-test-user-id`
  resolver). Security tests also build the app without that resolver and confirm
  the production resolver selects the local owner and ignores caller-supplied
  headers/ids. Production code never imports the test helper, and no dev bypass
  exists in the server.

### 3.2 Single local owner identity

- Financer is used by one person on their own computer; there is no Google
  OAuth, registration, password/PIN, session cookie or public account
  management.
- The migration `20261222060000_single_local_owner` adds `users.is_local_owner`,
  marks the oldest existing user as owner (preserving all existing financial
  records), enforces at most one true row with a partial unique index, and drops
  the unused legacy `google_subject` column.
- On an empty local database the backend bootstraps one owner using
  `LOCAL_OWNER_EMAIL` / `LOCAL_OWNER_FULL_NAME` defaults.
- Access relies on loopback-only binding (`127.0.0.1`), exact CORS origins,
  rate limiting and the local operating-system account; it is not a defence
  against other processes running as the same OS user.

### 3.3 Ownership and IDOR defence

- Every owned table has `user_id`; owner-scoped relationships use composite
  foreign keys to `(id, user_id)` (see `docs/DATABASE_SCHEMA.md`). A row cannot
  reference another user's account, period, category, goal, transaction or
  wishlist item even if a service check were bypassed.
- Repository queries always include `userId`. Cross-user ids return `404` (never
  `403` with existence disclosure or partial data).
- Tested attacks (all pass): reading/updating/reversing/correcting another
  user's transactions, budgets, goals, transfers, wishlist items, accounts and
  periods; listing with another user's `periodId`/`goalId`; creating records
  with another user's ids; body/query `userId` override attempts; dashboards and
  analytics scoped strictly to the caller.

## 4. Input validation and injection defence

- **Zod strict schemas** for every body/query/params. Unknown keys rejected,
  arrays/numbers/null rejected where strings are required, enum/format checks,
  max lengths, cross-field refinements (e.g. dream requires `goalId`, withdrawal
  requires note, `periodId` XOR `periodKey`, `dateFrom ≤ dateTo`).
- **Money** parsed from decimal strings with regex + `BigInt` (no `parseFloat`),
  rejects malformed, negative, zero (where disallowed), >2 decimals and values
  above configurable max. Never rounds.
- **UUIDs** validated before Prisma sees them (invalid ids → `400`, not a
  database error). Invalid calendar dates and period keys rejected.
- **SQL injection**: all Prisma Client queries and tagged-template `$queryRaw`
  calls are parameterized; raw SQL is limited to `SELECT … FOR UPDATE` helpers,
  the idempotency `INSERT … ON CONFLICT`, the readiness probe, and test-only
  statements (no string interpolation of user input). Search wildcards
  (`%`, `_`, `\`) are escaped so search terms are literal. Tested with
  SQL-injection-shaped search, category and id inputs.
- **XSS**: the API only returns JSON (`application/json`); user text is stored
  and returned as data, never rendered as HTML. Invalid route paths containing
  `<script>` return a JSON 404, not an HTML error page. The frontend remains
  responsible for React escaping (no `dangerouslySetInnerHTML` with API data).
- **Unsafe URLs**: wishlist product links accept only `http://`/`https://` with
  no embedded credentials; `javascript:`, `ftp:` and similar are rejected. The
  backend never fetches product URLs.
- **Request hardening**: JSON body limit (`JSON_BODY_LIMIT`, default `16kb`,
  hard max 1 MiB), `strict: false` so non-object JSON reaches Zod validation
  instead of parser ambiguity, malformed JSON → `400 INVALID_JSON`, oversized →
  `413 PAYLOAD_TOO_LARGE`.

## 5. Web security controls

| Control | Implementation |
| --- | --- |
| Security headers | `helmet()` defaults (CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy`, HSTS, etc.); `x-powered-by` disabled |
| Caching | `Cache-Control: no-store` on every response |
| CORS | Exact allowlist from `CORS_ORIGINS`, no wildcards, credentials allowed only for allowlisted origins, explicit allowed/exposed headers, preflight max-age 600s, disallowed origins → `403 CORS_ORIGIN_NOT_ALLOWED` without ACAO |
| Proxy trust | `app.set('trust proxy', false)` — `X-Forwarded-For` is never trusted by default (prevents IP rate-limit spoofing in local deployment) |
| Rate limiting | `express-rate-limit` general limiter (`RATE_LIMIT_MAX`, default 300/min) and financial-write limiter (`RATE_LIMIT_WRITE_MAX`, default 60/min); keyed by authenticated user id when present else IPv6-safe IP key; health/ready exempt; JSON `429 RATE_LIMITED`; can be disabled only via explicit config (`RATE_LIMIT_ENABLED=false`, used in tests except dedicated limiter tests) |
| Request IDs | `X-Request-Id` accepted only if `[A-Za-z0-9._-]{8,64}`, otherwise server UUID; echoed in header and error bodies; logs correlate with it |
| Error hygiene | Central handler maps AppError/Zod/body-parser/Prisma/pg errors to fixed safe messages; unknown errors become generic `500 INTERNAL_ERROR`; stack/SQL/connection strings never returned |
| CSRF today | No cookies or ambient browser credentials are issued by the backend today, so classic CSRF does not apply; JSON requests with custom headers are additionally protected by CORS preflight. Full cookie CSRF protection is a Day 4 requirement (§3.2) |
| Clickjacking | `X-Frame-Options` via Helmet (API returns JSON only) |

### Rate-limiting limitations

- In-memory store: resets on process restart and is per-process; a multi-node
  deployment would need a shared store (e.g. Redis) — not needed for the
  local-first single-process design.
- The per-user key relies on the identity established by middleware; today the
  production entrypoint has no identity, so limits are effectively per-IP until
  Day 4.
- `trust proxy` is disabled; if a reverse proxy is introduced, configure it
  explicitly together with rate-limit key validation.

## 6. Secrets, configuration and privacy

### 6.1 Configuration validation (`backend/src/config/env.ts`)

Startup refuses incomplete or unsafe configuration, listing variable names
without printing values:

- `DATABASE_URL` required, PostgreSQL scheme, host and database name present,
  placeholder password `change-me-locally` rejected, non-loopback host refused
  unless `ALLOW_REMOTE_DATABASE=true`.
- `HOST` defaults to `127.0.0.1`; non-loopback binding requires
  `ALLOW_NON_LOOPBACK_BIND=true`.
- `NODE_ENV=test` requires the database name to end with `_test` (prevents
  tests from touching dev/prod data).
- `CORS_ORIGINS` defaults to localhost Vite origins in development/test,
  required in production, wildcards/credentials/paths rejected.
- `PORT`, timeouts, pool size, `MAX_AMOUNT_RUPEES`, `JSON_BODY_LIMIT`,
  `RATE_LIMIT_*`, `LOG_LEVEL`, boolean flags are range/format validated.
- No credentials are hardcoded in source, Compose or documentation. Real
  `.env` / `.env.test` files are git-ignored; `.env.example` files contain
  placeholders only. Frontend `VITE_*` variables must never contain secrets.

### 6.2 Logging and redaction

- Structured JSON logs (`backend/src/lib/logger.ts`) with levels
  `silent|error|warn|info|debug`.
- Access log line: `requestId, method, path (no query), statusCode, durationMs, userId`.
  **Never** logs request bodies, query strings, headers, cookies or financial
  payloads.
- `sanitizeString` scrubs connection-string passwords (`postgresql://user:***@`)
  and `Bearer`/`Basic` tokens; `redactValue` replaces values of keys matching
  authorization/cookie/password/secret/token/api-key/database-url with
  `[REDACTED]`, handles `BigInt` and `Error` safely, limits depth/array size.
  Tested with an injected logger sink while sending secrets/payloads.
- Error logs include the error name/code/sanitized message and `requestId` for
  operators; clients receive generic messages.

### 6.3 Public repository rules

- Only fictional demo data (`backend/prisma/seed-data.ts`,
  `src/data/demo/`): `example.com` URLs, invented people/merchants/amounts.
- Never commit: `.env*` (except `.env.example`), database dumps/backups/volumes,
  real statements/PDFs/exports, logs, credentials, screenshots of real data.
  `.gitignore` blocks these categories; keep `pg_dump` backups outside the repo.
- No telemetry, analytics, trackers, external fonts/scripts or third-party data
  transmission in the backend. The only outbound-capable code is Prisma/pg to
  the configured local PostgreSQL.
- Fictional tests create random UUID emails (`@example.com`) and ephemeral data
  only.

## 7. Financial integrity as a security property

Financial integrity controls are detailed in `docs/FINANCIAL_RULES.md` and
`docs/DATABASE_SCHEMA.md`: integer paise `BigInt`/`BIGINT`, immutable opening
snapshots, no destructive mutation of posted history (audited reversal and
correction only), atomic transactions for every multi-row movement, row locks
with deterministic ordering, idempotency keys for all financial writes,
database CHECK/FK/partial-unique/exclusion constraints, and a test database
safety guard. Any violation of these controls can silently corrupt a user's
financial record and is treated as a severe defect.

## 8. Security verification performed (Day 2)

| Area | Evidence |
| --- | --- |
| Auth boundary / no bypass | `tests/integration/security.test.ts`: 401 without identity; 401 for unknown user; production app ignores `x-test-user-id` and `Authorization` |
| Cross-user IDOR | security suite: A vs B transactions, budgets, goals, transfers, wishlist, accounts, periods, dashboards, analytics, body/query overrides |
| SQL injection / XSS-ish inputs / unsafe URLs | security, transactions and savings suites |
| CORS allowlist & preflight | security suite allowed/denied simple + preflight requests |
| Headers, request IDs, error hygiene | security suite checks Helmet headers, no-store, no stack/SQL/path leakage, 404/405/400 JSON envelopes |
| Log redaction | security suite captured log sink; unit `logger.test.ts` |
| Rate limiting | security suite general + write limiter, per-user buckets, health exemption, 429 envelope |
| Config refusal of unsafe settings | unit `config.test.ts` (invalid/unsafe config scenarios incl. missing/invalid DB URL, placeholder password, remote DB/host, wildcard CORS, non-`_test` test DB; asserts no secret leakage) |
| Database ownership/constraints | `tests/integration/database.test.ts` composite FKs, CHECKs, partial unique indexes, exclusion constraint presence |
| Atomic rollback on DB failure | `tests/integration/failures.test.ts`, `tests/integration/savings.test.ts` (trigger-injected audit failures; no partial rows, no burned idempotency key) |
| Test database isolation | unit `test-guard.test.ts`, `tests/global-setup.ts`, `tests/helpers/test-env.ts` |

These tests demonstrate specific properties; they do not prove the absence of
all defects. Independent security review and Day 4 auth-specific testing
remain necessary.
