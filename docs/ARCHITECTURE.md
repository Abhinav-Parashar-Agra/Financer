# Financer Architecture

> Scope: Sections 1–12 describe the Day 1 frontend foundation and remain accurate for the frontend, which still runs entirely in demo mode. **Day 2 adds the local backend, PostgreSQL database and financial engines described in Section 13** (`backend/`). The frontend is not wired to the backend yet; Google OAuth is still planned for Day 4. See also `docs/DATABASE_SCHEMA.md`, `docs/API_CONTRACT.md`, `docs/FINANCIAL_RULES.md`, `docs/SECURITY.md` and `docs/FAILURE_HANDLING.md`.

## 1. System context

```text
┌────────────────────────────────────────────────────────────────────┐
│  Browser (localhost:5173 dev / 4173 preview)                      │
│                                                                    │
│  index.html → src/main.tsx → BrowserRouter → App                  │
│                                                                    │
│  AppErrorBoundary                                                  │
│   └─ NotificationProvider  (toasts + notification centre)          │
│       └─ FinanceProvider   (in-memory reducer + validated actions) │
│           └─ AppRoutes → AppShell (sidebar, top bar, outlet)       │
│                         └─ lazy page modules                       │
│                                                                    │
│  No fetch calls · No cookies · No localStorage · No remote assets  │
└────────────────────────────────────────────────────────────────────┘
                              │
                     (future boundary — not built)
                              ▼
        Local Node.js API on 127.0.0.1 → local PostgreSQL
        Google OAuth (server-side) → account-scoped workspace
```

Day 1 runs entirely in the browser. `src/data/demo/` provides a fictional seed snapshot dated 19 December 2026, which is copied into React state at load time.

## 2. Directory responsibilities

| Path | Responsibility |
| --- | --- |
| `src/main.tsx`, `src/App.tsx` | Entry point, providers, error boundary, scroll reset |
| `src/routes/navigation.ts` | Single source of truth for sidebar groups, labels, icons, search keywords and page metadata |
| `src/routes/AppRoutes.tsx` | Route table inside `AppShell`, lazy page imports with `Suspense` |
| `src/components/layout/` | Application shell, sidebar (`SidebarContent` reused by desktop rail and mobile `Sheet`), top bar, command palette, period selector, notification popover, profile menu, page header, loading skeleton, error boundary |
| `src/components/ui/` | shadcn/ui-style, project-owned primitives: button, card, badge, input/textarea, label, select, dialog, sheet, popover, dropdown menu, switch, tabs, progress, skeleton, segmented control, empty state, toast viewport |
| `src/components/dashboard/` | Balance hero, summary cards, cash-flow chart, spending donut, recent transactions, budget snapshot, savings overview |
| `src/components/transactions/` | Add-transaction dialog, category icon map, amount/icon helpers |
| `src/components/budgets/` | Adjust-budget dialog |
| `src/components/savings/` | Contribution/withdrawal dialogs, contribution list, Dream/Big/Emergency bucket cards, edit-target dialog |
| `src/components/wishlist/` | Built-in SVG `ProductArt`, artwork option metadata, dream card, create/edit/delete dialogs |
| `src/components/analytics/` | Monthly expenditure area chart, credits-vs-debits bars, category bar chart, savings growth area chart, top-category ranking |
| `src/components/settings/` | Profile, appearance, notifications, data panel and informational panels |
| `src/context/` | `FinanceProvider` + `finance-context`, `NotificationProvider` + `notification-context` |
| `src/data/demo/` | Fictional categories/status metadata and the ledger, opening balances, budgets, wishlist, savings history, transfers and seeded trend points |
| `src/hooks/` | `useChartMotion` (OS reduced-motion preference combined with the in-app toggle) |
| `src/lib/` | `cn()` class merge helper |
| `src/pages/` | One folder per route: `Dashboard`, `Transactions`, `Budgets`, `Savings`, `DreamBoard`, `BigSavings`, `EmergencyFund`, `Analytics`, `Settings`, plus `NotFound` |
| `src/styles/` | Tailwind import, Fontsource imports, theme tokens, base styles, keyframes and reduced-motion overrides |
| `src/types/` | Financial contracts (`finance.ts`) and notification contracts (`notifications.ts`) |
| `src/utils/` | `financialPeriods.ts`, `format.ts`, `finance.ts` selectors and `finance.test.ts` |
| `public/` | Local favicon only |

Components stay presentational where possible. Selectors are pure functions called by pages; actions live in `FinanceProvider` so that every entry point (Add Transaction dialog, savings dialogs, Dream Board, Budgets page) uses identical validation and accounting.

## 3. State management

### FinanceProvider

`FinanceProvider` uses `useReducer` over a single `FinanceState`:

```ts
FinanceState = {
  user, account, periods, openingBalances, transactions, budgets,
  wishlist, contributions, transfers, goals, preferences, selectedPeriodId
}
```

Actions are validated command-style methods exposed through `useFinance()`:

- `setSelectedPeriod`
- `addTransaction` (credit/debit entries, or transfer delegates to `addContribution`)
- `addContribution`, `withdrawEmergency`
- `addDream`, `updateDream`, `removeDream`
- `updateBigTarget`, `updateBudgetLimit`
- `updatePreferences`, `updateProfile`
- `resetDemo`

Each method follows the same order: input validation → domain guards → construct linked records → `dispatch` → user feedback. Composite savings movements create a **contribution/withdrawal record**, a **transfer record** and a **transfer transaction** together. Removing a dream with savings creates the same withdrawal records so the bank balance and bucket totals stay reconciled.

### NotificationProvider

Holds up to 30 bell-menu notifications plus up to four transient toasts. Toasts auto-dismiss after 5.2 seconds; notification entries remain unread until marked read. Seeded notifications are restored by `resetNotifications()` when demo data resets. Finance actions decide whether to call `notify`/`pushToast` based on user preferences (for example, budget warnings are skipped when Budget warnings is off).

### Why no external state library?

All state is local, synchronous and session-scoped. React context plus a reducer keeps the ownership clear without adding Redux, Zustand, React Query or persistence middleware. When the backend arrives, server-cache concerns can be added deliberately (for example, a query layer) without rewriting the domain contracts.

### Persistence stance

There is no persistence layer. The app never touches `localStorage`, `sessionStorage`, `IndexedDB` or cookies. `resetDemo()` is a frontend convenience that dispatches a fresh copy of the seed state and restores seeded notifications. Refreshing the tab has the same effect.

## 4. Routing and loading

`src/routes/AppRoutes.tsx` nests all pages under `<AppShell />`. Each page is loaded with `React.lazy`, and a `Suspense` boundary renders `PageLoading` only inside the shell so the sidebar and top bar do not flash. A catch-all route renders `NotFoundPage` inside the shell.

`ScrollToTop` resets scroll position on pathname changes. The global command palette (`SearchCommand`) searches:

- all navigation entries (label, description, keywords), and
- fictional transactions by description, counterparty, category label and type.

Selecting a transaction navigates to `/transactions?q=<description>`. `TransactionsPage` keys its inner ledger component by period + URL query/type so URL-driven filters apply cleanly without state-sync side effects. `/transactions?type=credit` and `?type=debit` are used by dashboard summary cards and analytics links.

## 5. Financial engine

Pure utilities in `src/utils/` are the calculation core:

- `financialPeriods.ts` — period id derivation (`YYYY-MM` of the start month), 4th-to-3rd boundaries, shifting and range building.
- `format.ts` — integer paise parsing, INR formatting (en-IN), compact chart labels, date formatting in IST, input helpers.
- `finance.ts` — totals, balances, bucket balances, budget progress/status, dream progress/status, contribution totals, category spending, six-point trend and monthly analytics.

Key choices:

1. **Integer paise everywhere.** `parseAmountToPaise` splits the rupee/decimal strings instead of multiplying a float. Display formatting happens only at the React boundary.
2. **Ledger-derived balances.** Bank balance and savings bucket balances are never stored as mutable totals; they are derived from opening snapshots, transactions and contributions. That makes reconciliation testable and prevents drift.
3. **Transfer-aware bank balance.** `opening + credits − debits − transfersToSavings + transfersFromSavings`. Transfers never enter credits, debits or budget spending.
4. **Savings movements are current-period only.** This prevents back-dated transfers from changing current bucket balances while leaving later fixed opening snapshots untouched. Credits and debits can be entered in historical demo periods and recalculate that period's closing figures, budgets and analytics.
5. **Dream Savings equals the sum of active wishlist saved amounts.** Contributions increment both the wishlist goal and history. Removal or purchase status 'purchased' is modeled; removal returns saved money through a withdrawal transfer.
6. **Trend data mixes static and live sources.** July and August 2026 are seeded historical points; September–December are computed live from the ledger so analytics react to edits. The savings balance trend compounds net transfers across periods.

The complete rules, formulas and demo reconciliation are in [`FINANCIAL_RULES.md`](FINANCIAL_RULES.md).

## 6. Forms and validation

Every form uses React Hook Form with a Zod schema via `zodResolver`:

- Add Transaction (`AddTransactionDialog`) — dynamic fields by type (debit/credit/transfer), amount parsing, date bounds, category/counterparty validation, transfer-to-dream goal selection, server-style errors from context.
- Adjust Budget, Add Contribution, Withdraw Emergency, Edit Big Target, Dream create/edit, Profile.
- Appearance/Notifications use switches with immediate preference updates.

Validation layers:

1. **Schema layer** — required fields, formats, amount shape and basic bounds.
2. **Domain layer** — insufficient bank balance, more than remaining goal/target, date outside current period, dream already funded, target not above saved balance, duplicate dream names, link scheme validation.
3. **Future backend** — must repeat every rule authoritatively and add authentication/ownership checks; never trust frontend validation.

Radix Select is integrated through `Controller`; native inputs are registered directly. Field errors use `aria-invalid`, `aria-describedby` and `role="alert"`. Dialog-level domain errors appear in a dedicated alert box.

## 7. Styling architecture

- Tailwind CSS 4 with the Vite plugin (`@tailwindcss/vite`). No `tailwind.config.js` is required; tokens live in `@theme` inside `src/styles/index.css`.
- Fonts are imported from local Fontsource packages, so no font CDN request occurs.
- shadcn/ui convention is followed at source level: Radix primitives + CVA variants + `cn()`; components live in the repository and can be freely adapted.
- Token names cover surfaces, text, borders, brand orange, accessible deep orange for interactive fills, credit/debit, category colours and budget statuses.
- Radix open/close states use hand-written CSS keyframes (`financer-*` classes) so no animation plugin is needed.
- Reduced motion is handled twice: Framer Motion's `MotionConfig` (`reducedMotion={reduceMotion ? 'always' : 'user'}`), CSS overrides keyed on `html[data-reduce-motion='true']`, the OS `prefers-reduced-motion` media query, and `useChartMotion` for Recharts.

See [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) for the visual system.

## 8. Accessibility

- Semantic landmarks: `<aside>`, `<nav aria-label>`, `<header>`, `<main id="main-content">`, `<footer>`, headings in order.
- Skip-to-content link; visible `:focus-visible` outlines on interactive elements; focus rings inside dialogs; Radix handles focus trapping, Escape and return focus.
- Mobile navigation uses a Radix Dialog-based Sheet with an accessible title/description.
- Charts are rendered inside `role="img"` wrappers with descriptive `aria-label`s summarising values, and key values are repeated as text/legends so colour is not the only indicator.
- Credit/debit meaning is carried by plus/minus signs, labels and colour; budgets use labels plus percentage/colour; transfer rows use badges and signs.
- Icon-only controls have accessible names. Decorative icons use `aria-hidden`.
- Minimum touch targets on primary controls are 40–44 px in the header and 36–44 px in dense rows; dialog buttons are 44 px.
- Radix Switch and Tabs expose proper roles/states. `prefers-reduced-motion` is always honoured.

## 9. Bundle strategy

`vite.config.ts` sets route-level lazy loading and explicit Rolldown vendor groups:

- `react-vendor` (React, React DOM, React Router)
- `charts-vendor` (Recharts and dependencies; fetched only by Dashboard/Analytics)
- `motion-vendor` (Framer Motion)
- `forms-vendor` (React Hook Form, resolvers, Zod)
- `radix-vendor` (Radix primitives and Floating UI)

This keeps each chunk under the default 500 kB warning threshold while retaining full route-level code splitting. The local fonts are emitted as small WOFF2 files with unicode-range hints.

## 10. Testing and verification

- **Unit tests (`npm test`)** — 22 Vitest tests cover period boundary math (including year boundaries), integer-paise parsing/formatting, demo ledger reconciliation across all periods, credits/debits/transfers isolation, bucket independence, per-goal history reconciliation, Emergency Fund contribution/withdrawal totals, budget thresholds and all four demo states, category share totals, analytics derivation and the six-point trend.
- **Type check (`npm run typecheck`)** — TypeScript project build with strict mode, `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax` and `erasableSyntaxOnly`.
- **Lint (`npm run lint`)** — Oxlint with React hooks rules and Fast Refresh export hygiene.
- **Production build (`npm run build`)** — type-check + Vite production bundle.
- **Browser verification** — During Day 1, every route was exercised at desktop, tablet and phone widths with Chromium, plus interaction flows for navigation, search, notifications, validation, budget warnings, savings movements, dream CRUD, target edits, analytics filters, settings, reset, 404 and mobile layouts. These checks were run with temporary external automation scripts; the repository intentionally ships only the dependency-light unit suite today.

## 11. Deliberate omissions and known limits

- No backend/API, database, ORM, migrations, Docker services or session cookies.
- No authentication or OAuth; Google sign-in is marked as planned and its button is disabled.
- No PDF generation; the Analytics placeholder and disabled button are explicit.
- No dark theme, multi-currency conversion, recurring transactions, CSV/JSON export or import, or bank sync.
- No Three.js dependency; the 3D cue is a CSS coin and SVG illustrations.
- Demo data is anchored to a fixed date; live dates will come from the backend later.
- Editing a historical credit/debit changes that period's closing balance while later opening snapshots remain fixed (each opening snapshot is independent by design).
- Browser-only storage means all changes reset on refresh; nothing should be treated as a secure store of records.

## 12. Backend integration path

The frontend is structured so the in-memory layer can be replaced without rewriting pages:

1. Keep the types in `src/types/finance.ts` as the API contract starting point.
2. Move selectors to shared domain logic or mirror them on the server; the backend becomes the authority.
3. Replace `FinanceProvider` action bodies with API calls while preserving method signatures and `ActionResult`-style responses.
4. Preserve the same invariants server-side (integer minor units, period boundaries, transfer legs, per-account ownership, idempotency).
5. Add async loading/error states per route and optimistic updates only where rollback is defined.
6. Introduce auth and per-account scoping before any real user data is accepted.

See [`ROADMAP.md`](ROADMAP.md) for a milestone breakdown.

---

## 13. Day 2 — backend architecture

### 13.1 System context (now)

```text
Browser (localhost)
  ├─ React frontend (Day 1 demo mode, unchanged today)   :5173 / :4173
  │     └─ future Day 3: API client → VITE_API_BASE_URL
  │
  └─ Local Node.js + TypeScript backend (Express 5)      127.0.0.1:3001
        Routes → Middleware → Controllers → Services → Repositories → Prisma 7 → PostgreSQL 17
        (Google OAuth + cookie sessions arrive on Day 4 — protected routes return 401 until then)
```

The backend is a self-contained package in `backend/` with its own
`package.json` and lockfile; the Day 1 frontend root package is untouched except
for documentation/config additions.

### 13.2 Backend directory layout

```text
backend/
├─ prisma/
│  ├─ schema.prisma            models, enums, composite owner-scoped relations
│  ├─ migrations/
│  │  ├─ migration_lock.toml
│  │  └─ 20261220042625_init/migration.sql   generated DDL + hand-reviewed CHECK/index/exclusion SQL
│  ├─ seed.ts                  fictional demo seed, verifies reconciliation, non-destructive
│  └─ seed-data.ts             fictional demo dataset mirroring Day 1 (example.com only)
├─ scripts/create-test-database.ts   creates a *_test database if absent (guarded)
├─ prisma.config.ts            Prisma 7 config (schema, migrations, seed, datasource URL)
├─ src/
│  ├─ server.ts                entrypoint: config → logger → Prisma → app → listen → graceful shutdown
│  ├─ app.ts                   createApp(deps): middleware pipeline + router + 404/error handlers
│  ├─ config/env.ts            validated environment config (no secret echoes)
│  ├─ lib/                     prisma factory (pg adapter + timeouts), clock, structured redacting logger
│  ├─ domain/categories.ts     system category catalogue + labels
│  ├─ errors/AppError.ts       AppError + stable ErrorCodes
│  ├─ utils/                   money (BigInt paise), dates/periods (timezone-aware), budget evaluator
│  ├─ validators/schemas.ts    strict Zod request schemas (cached per max amount)
│  ├─ middleware/              requestContext, auth (identity/user loader), idempotency, cors, rateLimit, errorHandler, notFound
│  ├─ routes/index.ts          /api/v1 router; per-route auth; financial writes require Idempotency-Key
│  ├─ controllers/             thin HTTP adapters (parse → call service → envelope)
│  ├─ services/
│  │  ├─ context.ts            ServiceContext { prisma, config, clock, logger }
│  │  ├─ userService.ts        bootstrapUser (categories, bank, Big/Emergency goals), profile/preferences
│  │  ├─ periodService.ts      open/list/get/current/close; immutable opening balance
│  │  ├─ ledger.ts             shared read calculations: bank state, budget progress, period resolution, current-period movement rules
│  │  ├─ idempotency.ts        canonical hashing + transactional claim/replay helper
│  │  ├─ transactionService.ts create/list/get/update/reverse/correct with locking + audit
│  │  ├─ budgetService.ts      list/get/create/update budgets
│  │  ├─ savingsService.ts     overview/goals/target/transfers (atomic savings engine)
│  │  ├─ wishlistService.ts    dream CRUD + archival/refund on removal
│  │  ├─ accountService.ts     accounts with derived balances
│  │  ├─ dashboardService.ts   dashboard aggregation
│  │  ├─ analyticsService.ts   monthly analytics + trend
│  │  ├─ readiness.ts          bounded DB + schema probe
│  │  └─ dto.ts                serializers (BigInt → decimal strings; never exposes Prisma rows)
│  ├─ repositories/            data access only: users, accounts, periods, categories, transactions, budgets, savings, wishlist, audit, idempotency, row-lock helpers
│  ├─ types/                   AuthContext + Express request augmentation
│  └─ generated/prisma/        Prisma Client 7 output (git-ignored; regenerated by `prisma generate`)
└─ tests/
   ├─ global-setup.ts          test DB guard + create DB if missing + `prisma migrate deploy`
   ├─ setup.ts                 loads env files, forces NODE_ENV=test
   ├─ helpers/                 test harness (test-only identity resolver), test DB guard
   ├─ unit/                    money, dates, budget thresholds, config, logger, errors/readiness, seed data, OpenAPI, test guard
   └─ integration/             transactions, periods, budgets, savings/wishlist, security, failures, reports, database constraints
```

### 13.3 Request lifecycle and layering

```text
HTTP request
  → requestContext        assign/echo X-Request-Id, Cache-Control: no-store, completion log
  → helmet                security headers
  → cors                  exact-origin allowlist
  → express.json          body limit, JSON parse (errors mapped centrally)
  → createIdentityMiddleware  optional server-side identity → req.auth
  → /api/v1 router
      ├─ GET /health, GET /ready              public
      ├─ rate limiters (general + writes)     placed before protected handlers; key = userId or IP
      └─ per route: requireAuth → createUserLoader → [requireIdempotencyKey] → controller
  → controller            strict Zod parse → call service with userId from req.auth → envelope
  → service               business rules, ownership, transactions, locking, audit, idempotency
  → repository            Prisma Client / parameterized raw lock queries
  → PostgreSQL
  → errorHandler          AppError / Zod / parser / Prisma / pg classification → safe envelope
  → notFoundHandler       404 vs 405 (Allow header) via ROUTE_PATTERNS table
```

Rules kept consistently:

- **Routes** wire middleware/controllers only; **controllers** validate and
  translate HTTP; **services** own financial rules; **repositories** own data
  access; **utils** hold pure math. Financial calculations never live in route
  handlers or controllers.
- Every controller gets `userId` from `getAuth(req)` (middleware-established).
  No service accepts a client-supplied owner id.
- Services receive a `ServiceContext { prisma, config, clock, logger }`. The
  clock is injectable (`fixedClock`) so date/period behaviour is deterministic
  in tests; production uses `systemClock`.
- Every response is built through `src/services/dto.ts`; Prisma rows and
  `BigInt` values never reach `res.json`. The idempotency helper additionally
  verifies JSON serializability before committing.

### 13.4 Financial write pipeline (idempotency + transactions + locks)

`runIdempotent(ctx, { userId, scope, key, request, execute })` wraps every
financial write in one Prisma interactive transaction (`maxWait 10s`, `timeout
20s`):

1. Compute `requestHash = sha256(canonicalJson({ scope, request }))`.
2. `INSERT INTO idempotency_records (…, status='IN_PROGRESS') ON CONFLICT (user_id, scope, key) DO NOTHING`.
   - 1 row inserted → this request owns the key.
   - 0 rows → wait for the other transaction, then read the stored record:
     different hash → `409 IDEMPOTENCY_KEY_REUSED`; completed → return stored
     status/body with `replayed: true`; otherwise `409 IDEMPOTENCY_REQUEST_IN_PROGRESS`.
3. `execute(tx)` runs the service logic inside the same transaction: period/
   account locks, validation, inserts, derived recomputation, audit event.
4. Store the JSON-serialized `data` payload and status on the idempotency row
   (`COMPLETED`), then commit.
5. Any thrown error rolls back **everything**, including the idempotency claim,
   so failures never burn a key and never leave partial financial state.

**Lock ordering** (to prevent deadlocks; all row locks use `SELECT … FOR UPDATE`):

| Operation | Lock order |
| --- | --- |
| Create credit/debit | period → (debit only) budget row → insert transaction → recompute budget + bank state → audit |
| Update transaction metadata | transaction row → period → (category change on debit) budget row |
| Reverse transaction | transaction row → period → (transfer: accounts sorted bank+savings; debit: budget row) |
| Correct transaction | transaction row → periods (sorted) → budget rows (sorted) → inserts |
| Savings transfer | current period → accounts (sorted: bank + target savings account) → balance/cap checks → inserts |
| Wishlist removal | wishlist row → current period → accounts (sorted) → refund records → archive |
| Budget create/update | period → budget row |
| Close period | period row |

Accounts are always locked in sorted-UUID order; credits/debits never need a
bank account lock because overdrafts are legitimate and flagged rather than
rejected. Budget debits hold the budget row lock while computing the returned
budget state, so concurrent debits observe sequential authoritative spending.

### 13.5 Idempotency storage and response contract

- Stored payload is the response `data` object (money already formatted as
  strings). Replay returns the same `data` and HTTP status, sets
  `Idempotent-Replayed: true` and `meta.idempotentReplay = true`, and a fresh
  `requestId` for tracing.
- Scopes include the target id for reverse/correct/delete, so a key used on one
  transaction cannot collide with another transaction's operation.
- No expiry/cleanup job yet (documented limitation).

### 13.6 Error handling and logging pipeline

- `AppError(status, code, message, details?)` is the only error type whose
  message/details reach clients.
- `errorHandler` classifies: `AppError`; `ZodError`; body-parser
  (`INVALID_JSON`, `PAYLOAD_TOO_LARGE`); CORS error (`AppError 403`); Prisma
  known errors (`P2002`, `P2003`, `P2021`, `P2025`, connection/timeout codes,
  `P2034`); raw pg SQLSTATEs (`23505`, `23503`, `23514`, `23P01`, `42P01`,
  `40001`, `57014`, `53300`, `08xxx`, etc.); Prisma initialization/panic
  errors; unknown errors → generic `500 INTERNAL_ERROR` (full error logged with
  `requestId`).
- Logs are single-line JSON; access logs never include query strings, headers or
  bodies; errors are sanitized (`sanitizeString` scrubs connection-string
  passwords and bearer/basic tokens); `redactValue` masks sensitive keys.
- See `docs/FAILURE_HANDLING.md` for the complete mapping table.

### 13.7 Configuration and startup

- `loadConfig(process.env)` validates all variables and returns a typed
  `AppConfig` (`nodeEnv, host, port, databaseUrl, pool/timeouts, corsOrigins,
  maxAmountRupees/Paise, jsonBodyLimit, rate limit settings, logLevel, bind/DB
  flags`). Invalid config stops startup with variable names only.
- `server.ts`: load `backend/.env` (dotenv, quiet), create logger + Prisma
  client (pg driver adapter with pool/timeouts), create app with
  `noIdentityResolver`, run one bounded readiness probe (logged honestly; server
  still starts if DB is down so `/health` stays alive while `/ready` is 503),
  listen on `HOST:PORT` (default `127.0.0.1:3001`), handle `SIGINT`/`SIGTERM`
  with graceful close + Prisma disconnect (10s forced-exit guard).
- No automatic migrations on start; scripts: `db:deploy`, `db:migrate`,
  `db:generate`, `db:seed`, `db:status`, `db:test:create`.

### 13.8 Testing architecture

- Vitest runs unit + integration suites sequentially (`fileParallelism: false`,
  one worker) against a real PostgreSQL **test** database named `*_test` on
  loopback.
- `tests/global-setup.ts` validates `TEST_DATABASE_URL`, creates the database if
  missing (CREATE DATABASE only), and applies `prisma migrate deploy` with
  `NODE_ENV=test`.
- `tests/setup.ts` loads `.env`/`.env.test` (shell env wins) and forces
  `NODE_ENV=test`.
- `tests/helpers/harness.ts`: builds Prisma client, service context with fixed
  clock (`2026-12-19T12:00:00+05:30`), app with the **test-only** identity
  resolver, and a guarded `resetTestDatabase` (`TRUNCATE users CASCADE` only
  after verifying `current_database()` ends with `_test`).
- Integration tests use Supertest against the Express app with real PostgreSQL
  transactions, locks, constraints and injected DB faults (temporary triggers on
  `audit_events`) to prove rollbacks.
- Unit tests avoid the database except where noted.

### 13.9 Trade-offs and decisions

- **Explicit SQL constraints over ORM-only rules**: Prisma's DSL cannot express
  CHECK constraints, partial unique indexes or GiST exclusion constraints, so
  the migration SQL is hand-reviewed. Trade-off: future auto-generated
  migrations must be reviewed so Prisma does not attempt to drop them.
- **Derived balances over cached columns**: avoids drift and makes conservation
  testable. Trade-off: each dashboard/summary performs small aggregate queries;
  acceptable for local single-user scale (indexed by `user_id`).
- **Row locks over Serializable isolation**: deterministic `FOR UPDATE` locks
  give precise serialization for budget/account caps with fewer retry surprises
  than `SERIALIZABLE`; residual deadlock/serialization errors are still mapped
  to retryable `409 CONFLICT`.
- **Seven pre-history July/August closed periods**: required so fictional
  savings contributions dated July/August (₹12,700 total) reference valid
  periods and chain to September's opening balance; these periods carry no
  credit/debit rows. Documented in `docs/DATABASE_SCHEMA.md` §6.
- **JWT-less Day 2**: no auth bypass is shipped; production protected routes
  return 401 until Day 4 OAuth/session middleware is added. Tests exercise all
  protected behaviour through injected test identity.
- **Prisma 7 + `@prisma/adapter-pg` + `pg`**: chosen current stable Prisma 7
  client without Rust engine; emits an upstream pg deprecation warning during
  some interactive transactions (non-functional; see
  `docs/FAILURE_HANDLING.md` §10).

### 13.10 Day 3 frontend integration path

1. Add a separate API client (no secrets in `VITE_*`; base URL from
   `VITE_API_BASE_URL=http://127.0.0.1:3001/api/v1`).
2. Add exact string↔paise adapters mapping backend DTOs to the existing
   `src/types/finance.ts` contracts (see `docs/API_CONTRACT.md` §5).
3. Add async loading/error/empty states per route while keeping every existing
   component, route and the orange-and-white design system intact.
4. Preserve demo mode until API-backed flows pass verification.
5. Authentication remains blocked on Day 4 OAuth; Day 3 can integrate the API
   client against the test harness or a Day 4 auth branch, but the production
   server intentionally returns 401 for protected routes today.
