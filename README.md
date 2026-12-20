# Financer

**Take Control of Every Rupee.**

Financer is a privacy-first, local-first personal finance workspace built for college students. It brings together a bank ledger, monthly category budgets, three separate savings buckets, a wishlist-style Dream Board and spending analytics in one calm, premium interface.

> **Status: Day 1 frontend demo + Day 2 backend foundation.** The React frontend still runs entirely on fictional in-memory demo data and is **not wired to the API yet**. Day 2 adds a local Node.js/Express/TypeScript backend, PostgreSQL + Prisma schema/migrations, authoritative financial engines, API contract, security baseline and automated tests under `backend/`. Google OAuth is not implemented yet (scheduled for Day 4); the production backend entrypoint returns `401` on protected routes until server-side sessions are added. Do not enter real financial information into the frontend demo.

---

## What is implemented today

| Area | Status |
| --- | --- |
| React + TypeScript + Vite frontend | Done |
| Orange-and-white design system and reusable component library | Done |
| Responsive application shell with collapsible sidebar and mobile navigation | Done |
| Nine navigable pages | Done |
| Dashboard with balance, credits, debits, savings, charts, recent activity, budgets and savings overview | Done |
| Transaction manager with search, filters, sorting, pagination and validated add form | Done |
| Budget manager with four visual states, limit adjustments and in-app warnings | Done |
| Savings Centre, Dream Board, Big Savings and Emergency Fund | Done |
| Analytics with period filters, charts and a clearly marked PDF-report placeholder | Done |
| Settings with profile, appearance, currency, financial rules, notifications, privacy, data and auth panels | Done |
| Typed financial contracts, integer-paise engine and unit tests | Done |
| Privacy-focused repository configuration and documentation | Done |
| Local Node.js + Express 5 + TypeScript backend (`backend/`), bound to `127.0.0.1:3001` | Done (Day 2) |
| PostgreSQL 17 + Prisma 7 schema, migration, fictional demo seed and DB-level integrity constraints | Done (Day 2) |
| Authoritative transaction, balance, period, budget, savings and wishlist engines with idempotency, row locking, reversal/correction and audit events | Done (Day 2) |
| Backend security baseline (Helmet, strict CORS, rate-limit architecture, validation, centralized errors, redacted logs) | Done (Day 2) |
| Automated backend tests (unit + real-PostgreSQL integration), OpenAPI spec, API/security/failure docs | Done (Day 2) |
| Frontend ↔ backend integration (API client, adapters, async states) | Planned for Day 3 |
| Google OAuth, cookie sessions, CSRF protection | Planned for Day 4 (not implemented) |
| PDF reports, dark mode, multi-currency, automated backups, exports | Planned for later milestones |

The fictional dataset is anchored to **19 December 2026** and the financial period **4 Dec 2026 – 3 Jan 2027**. It remains a fixed demo snapshot whenever the app is opened.

---

## Day 2 backend foundation at a glance

The Day 2 milestone lives in [`backend/`](backend/) and keeps the Day 1 frontend untouched. It implements the complete local backend foundation:

| Layer | Choice |
| --- | --- |
| Runtime | Node.js 22+ (verified on Node 26), TypeScript 7, ESM |
| HTTP | Express 5, Helmet 9, strict CORS allowlist, `express-rate-limit` 8 architecture, 16kb JSON limit |
| Database | PostgreSQL 17 (local only, `127.0.0.1`), Prisma ORM 7.10.1 with `@prisma/adapter-pg` |
| Validation | Zod 4 strict schemas; decimal money strings → `BigInt` paise; UUID/date/period checks |
| Testing | Vitest 5 + Supertest 7 against an isolated real PostgreSQL `*_test` database |
| Docs | `docs/openapi.yaml` (OpenAPI 3.0.3) + `docs/API_CONTRACT.md` + architecture/database/financial/security/failure docs |

**Implemented capabilities**

- Versioned API under `/api/v1`: `health`, `ready`, `me`, `dashboard/summary`, `accounts`, `transactions` (create/list/get/patch/reverse/correct), `financial-periods` (list/create/get/current/close), `budgets`, `savings` (+ goals, transfers), `wishlist`, `analytics/monthly`.
- Integer-paise ledger with `BIGINT` storage and decimal-string API values; no floating point for money.
- 4th-to-3rd monthly financial periods with user-timezone date handling, non-overlapping DB constraint, immutable opening snapshots and closed-period protection.
- Bank/savings balance engines, savings buckets (Dream, Big, Emergency) as separate accounts/goals with atomic internal transfers, and wishlist dreams with refund-on-removal.
- Budget thresholds at 70% / 90% / 100% / over (exact integer comparisons); over-budget debits are always accepted and reported with authoritative budget state.
- Idempotency keys for every financial write (replay-safe, concurrent-safe, rollback-safe), audited reversal and atomic correction, `audit_events`, row locks with deterministic ordering.
- Owner-scoped data isolation using composite `(id, user_id)` foreign keys and `userId`-scoped queries — tested against cross-user IDOR attempts.
- Auth-ready middleware interface with **no production bypass**: the server currently returns `401` on protected routes; tests inject identity through a test-only resolver. Google OAuth is Day 4.
- Failure defence: validated config, bounded pool/timeouts, `/health` vs `/ready` (DB + schema probe), centralized non-leaking error handling, redacted structured logs, graceful shutdown, trigger-injected DB failure rollback tests.

**Backend quick start (from the repository root)**

```bash
# 1) Local PostgreSQL (Docker Compose, bound to 127.0.0.1 only, no credentials in the file)
#    Put POSTGRES_USER, POSTGRES_PASSWORD and POSTGRES_DB in an ignored root .env (see .env.example)
#    or provide them in your shell, then:
docker compose up -d
docker compose exec postgres createdb -U financer financer_test   # optional; tests can create it too

# 2) Backend environment (copy template, edit local credentials/URLs — never commit backend/.env)
cp backend/.env.example backend/.env

# 3) Install, migrate, seed fictional demo data, start
cd backend
npm install
npm run db:deploy        # apply Prisma migration (dev alternative: npm run db:migrate)
npm run db:seed          # fictional Aarav Mehta workspace, verified against the Day 1 reconciliation table
npm run dev              # http://127.0.0.1:3001/api/v1/health and /ready

# 4) Tests: create backend/.env.test with TEST_DATABASE_URL=…/financer_test (see backend/.env.example)
npm test                 # applies migrations to the *_test DB and runs unit + integration suites
npm run build            # production TypeScript build → backend/dist
npm start                # run built backend (protected routes return 401 until Day 4 auth)
```

> `docker-compose.yml` has **no credentials** and binds PostgreSQL to `127.0.0.1` only. If Docker is not available, install PostgreSQL 17 locally and create `financer` / `financer_test` databases; see `backend/.env.example`. The build/verification environment for Day 2 had neither Docker nor system PostgreSQL, so tests were executed against a local portable PostgreSQL 17.10 instance on `127.0.0.1:55432` (details in Verification below).

**API & backend documentation**

- [`docs/openapi.yaml`](docs/openapi.yaml) — machine-readable OpenAPI 3.0.3 specification (route-parity tested).
- [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) — endpoints, examples, error codes, pagination/date formats and the Day 1 → backend field mapping for Day 3.
- [`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) (Section 13), [`docs/FINANCIAL_RULES.md`](docs/FINANCIAL_RULES.md) (Section 12), [`docs/SECURITY.md`](docs/SECURITY.md), [`docs/FAILURE_HANDLING.md`](docs/FAILURE_HANDLING.md).

---

## Pages

1. **Dashboard** (`/`) — current bank balance, monthly credits and debits, total savings, cash-flow chart, spending mix donut, recent transactions, budget overview and three-bucket savings overview. The financial period selector and chart range controls work.
2. **Transactions** (`/transactions`) — complete demo ledger with search, type/category filters, sorting, pagination, summary totals and an Add Transaction dialog supporting credits, debits and internal transfers.
3. **Budgets** (`/budgets`) — six category budgets with on-track, watch, limit-reached and over-budget states. Limits can be adjusted; debits that cross a threshold trigger a warning without blocking the transaction.
4. **Savings Centre** (`/savings`) — total savings, bucket composition and detailed sections for Dream Savings, Big Savings and Emergency Fund.
5. **Dream Board** (`/dream-board`) — wishlist cards with built-in placeholder artwork, price, saved and remaining amounts, purchase status, create/edit/remove flows, contribution dialog and safe external product reference links.
6. **Big Savings** (`/big-savings`) — one editable target with a progress ring, contribution history, milestones and an illustrative pace estimate.
7. **Emergency Fund** (`/emergency-fund`) — a cushion with no target, contribution and withdrawal history tabs, add-money flow and withdrawal flow.
8. **Analytics** (`/analytics`) — KPI strip, monthly expenditure trend, credits-vs-debits comparison, category chart, budget utilisation, savings growth, top spending categories, recent activity and a non-functional PDF export placeholder labelled as planned.
9. **Settings** (`/settings`) — profile, appearance, currency, financial preferences, notifications, privacy, data management and authentication information.

A designed 404 page and an error boundary cover failure states.

---

## Technology stack

| Layer | Choice |
| --- | --- |
| Core | React 19, TypeScript 7, Vite 8 |
| Routing | React Router 7 with route-level code splitting |
| Styling | Tailwind CSS 4, CSS custom properties / theme tokens |
| UI primitives | shadcn/ui-style source components built on Radix UI primitives, CVA, clsx and tailwind-merge |
| Icons | Lucide React |
| Charts | Recharts 3 |
| Motion | Framer Motion 15 (dialogs, sheets, toasts, panel transitions, reduced-motion support) |
| Forms & validation | React Hook Form, Zod, `@hookform/resolvers` |
| Fonts | Bricolage Grotesque Variable + Manrope Variable, bundled locally via Fontsource |
| Testing | Vitest |
| Linting | Oxlint |

No Three.js / React Three Fiber dependency is included. The restrained 3D coin on the balance card and the product illustrations are lightweight CSS/SVG, which keeps the bundle and runtime simpler for a finance tool. No CSS-in-JS library, state library, analytics SDK or UI kit is used.

---

## Architecture at a glance

```text
Browser (localhost only)
  └─ React Router + lazy route pages
       └─ AppShell (sidebar, top bar, search, period selector, notifications, profile)
            └─ Pages
                 ├─ FinanceContext (in-memory reducer state + validated actions)
                 ├─ NotificationContext (toasts + notification centre)
                 ├─ selectors in src/utils/finance.ts
                 └─ fictional seed data in src/data/demo/
```

- **State** lives in two React contexts. `FinanceProvider` owns one typed `FinanceState` updated by a reducer; `NotificationProvider` owns transient toasts and the bell-menu notifications. Nothing is written to `localStorage`, cookies or a server.
- **Calculations** are pure functions in `src/utils/finance.ts` and `src/utils/financialPeriods.ts`, using integer paise and a 4th-to-3rd financial period. Selectors derive bank balance, bucket balances, budgets, analytics and trends from the ledger.
- **Actions** validate UI input with Zod, then apply domain guards in `FinanceProvider` (bank balance, goal remaining amounts, current-period-only savings movements, target above saved balance and so on). Domain errors appear inline in dialogs with a toast for success or budget warnings.
- **Code splitting** keeps Recharts out of the initial load and groups stable vendors into cacheable chunks.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the full design.

---

## Project structure

```text
financer/
├─ backend/                Day 2 local API, Prisma schema/migrations/seed, tests (see below)
├─ docs/
│  ├─ ARCHITECTURE.md      Day 1 frontend + Day 2 backend architecture
│  ├─ API_CONTRACT.md      Day 2 REST contract, error codes, Day 1→backend field mapping
│  ├─ DATABASE_SCHEMA.md   Day 2 tables, relations, constraints, demo seed
│  ├─ DESIGN_SYSTEM.md
│  ├─ FAILURE_HANDLING.md  Day 2 failure matrix, runbook, known limitations
│  ├─ FINANCIAL_RULES.md   Day 1 frontend rules + Day 2 authoritative backend rules
│  ├─ PRIVACY.md
│  ├─ ROADMAP.md
│  ├─ SECURITY.md          Day 2 security posture, controls, tests, non-claims
│  └─ openapi.yaml         OpenAPI 3.0.3 specification
├─ docker-compose.yml      Local PostgreSQL 17 on 127.0.0.1 only (no credentials in file)
├─ public/
│  └─ favicon.svg
├─ src/
│  ├─ components/
│  │  ├─ analytics/        Recharts cards for the Analytics page
│  │  ├─ budgets/          Adjust-budget dialog
│  │  ├─ dashboard/        Balance hero, summary cards, chart/donut, activity, budgets, savings overview
│  │  ├─ layout/           AppShell, Sidebar, Topbar, SearchCommand, PeriodSelector, notifications, profile
│  │  ├─ savings/          Contribution/withdrawal dialogs, bucket cards, history list
│  │  ├─ settings/         Settings panels
│  │  ├─ transactions/     Add-transaction dialog, category icons, amount helpers
│  │  ├─ ui/               shadcn-style primitives (button, card, dialog, select, tabs, etc.)
│  │  └─ wishlist/         ProductArt illustrations, DreamCard, dream dialogs
│  ├─ context/             Finance and notification providers + hooks
│  ├─ data/demo/           Fictional categories, ledger, budgets, goals, history and trends
│  ├─ hooks/               useChartMotion (OS + in-app reduced-motion aware)
│  ├─ lib/                 cn() class merge helper
│  ├─ pages/               Dashboard, Transactions, Budgets, Savings, DreamBoard, BigSavings,
│  │                       EmergencyFund, Analytics, Settings, NotFound
│  ├─ routes/              Navigation config and lazy AppRoutes
│  ├─ styles/              Tailwind import, design tokens, base styles and motion keyframes
│  ├─ types/               Finance contracts and notification types
│  └─ utils/               Periods, formatting/parsing, selectors and unit tests
├─ .env.example            Sanitized environment template (frontend + backend + compose pointers)
├─ .gitignore              Privacy-focused ignore rules (includes generated Prisma client)
├─ .oxlintrc.json          Lint configuration
├─ index.html
├─ package.json
├─ vite.config.ts          Localhost binding, aliases, vendor chunk groups
└─ vitest.config.ts

backend/
├─ src/
│  ├─ config/              validated environment configuration
│  ├─ controllers/         thin HTTP adapters
│  ├─ services/            financial engines, idempotency, ledger, DTO serializers
│  ├─ repositories/        Prisma data access + row-lock helpers
│  ├─ middleware/          auth, idempotency, CORS, rate limit, request context, errors, 404/405
│  ├─ routes/              /api/v1 router
│  ├─ validators/          strict Zod schemas
│  ├─ errors/, types/, utils/, lib/, domain/
│  └─ generated/prisma/    generated Prisma Client (git-ignored; `prisma generate`)
├─ prisma/
│  ├─ schema.prisma
│  ├─ migrations/20261220042625_init/migration.sql
│  ├─ seed.ts              fictional demo seed + reconciliation assertions
│  └─ seed-data.ts
├─ scripts/create-test-database.ts
├─ tests/                  unit/ and integration/ suites + guarded harness
├─ prisma.config.ts, vitest.config.ts, tsconfig.json, tsconfig.build.json
├─ package.json, .env.example
```

---

## Local setup

### Prerequisites

- Node.js 22 LTS or newer (Vite 8 requires Node 20.19+ or 22.12+; developed and verified on Node 26)
- npm 11 or newer

### Commands

```bash
npm install        # install dependencies
npm run dev        # http://127.0.0.1:5173 (localhost only)
npm run build      # type-check and create the production bundle in dist/
npm run preview    # serve the production build at http://127.0.0.1:4173
npm run typecheck  # TypeScript project build check
npm run lint       # Oxlint
npm test           # Vitest unit tests (22 tests)
```

The dev and preview servers bind to `127.0.0.1`, not the network. No environment file is required for Day 1 frontend demo mode. `.env.example` documents variables for both frontend and backend and contains no secrets.

### Backend setup (Day 2)

Prerequisites: Node.js 22.12+ (verified on Node 26), npm 11+, and PostgreSQL 17 (local install or Docker — `docker-compose.yml` is provided). No PostgreSQL credentials are stored in the repository.

```bash
# From the repository root — start local PostgreSQL bound to 127.0.0.1 only
# (set POSTGRES_USER / POSTGRES_PASSWORD / POSTGRES_DB in an ignored .env or shell; see .env.example)
docker compose up -d

cd backend
cp .env.example .env                 # edit DATABASE_URL etc. locally (backend/.env is git-ignored)
npm install                          # also runs `prisma generate` (postinstall)
npm run db:deploy                    # apply migrations (dev: npm run db:migrate)
npm run db:seed                      # fictional demo data; verifies reconciliation; skips if already seeded
npm run dev                          # tsx watch src/server.ts on http://127.0.0.1:3001
# npm run build && npm start         # production build → dist/server.js
# npm run typecheck                  # prisma generate + tsc --noEmit
# npm run db:status                  # migration status

# Tests — create financer_test in local PostgreSQL and point backend/.env.test at it:
#   TEST_DATABASE_URL=postgresql://financer:<password>@127.0.0.1:5432/financer_test?schema=public
#   (see backend/.env.example; copy to backend/.env.test, git-ignored)
npm run db:test:create               # optional: creates the *_test database if missing
npm test                             # Vitest: unit + integration against real PostgreSQL test DB
```

Environment highlights: `DATABASE_URL` (required, PostgreSQL URL), `HOST=127.0.0.1`, `PORT=3001`, `CORS_ORIGINS` (exact origins), `MAX_AMOUNT_RUPEES` (default 10000000), timeouts/pool/rate-limit/logging settings — all validated in `backend/src/config/env.ts`; unsafe configs (remote DB, non-loopback bind, wildcard CORS, test DB without `_test` suffix) are refused with variable names only. `npm run db:deploy` must be run before `npm start`; `/api/v1/ready` reports `503 SCHEMA_NOT_READY` if migrations are missing and `503 SERVICE_NOT_READY` if PostgreSQL is unreachable.

### Trying the interactive flows

- Use **Overview → Add transaction** to record a debit that crosses a category threshold (for example, add a Canteen debit of ₹520 when Canteen has ₹1,740 of its ₹3,000 budget spent). The debit is accepted and a budget warning appears.
- Use the **financial period selector** in the top bar to view the fictional September–December 2026 periods. Savings transfers are limited to the current period so historical snapshots stay intact.
- Use **Ctrl/Cmd + K** to open the command palette and search pages or transactions.
- Go to **Settings → Data management → Reset demo data** to restore the initial fictional workspace without reloading.
- Refresh the page at any time to reset all in-memory demo changes.

---

## Financial rules in brief

- Money is stored as **integer paise**; input is parsed without floating-point drift.
- A **financial period starts on the 4th** and ends on the 3rd of the following month.
- **Credits**, **debits** and **internal transfers** are distinct transaction types. Transfers never count as income or expenditure.
- Bank balance = opening snapshot + credits − debits − transfers into savings + withdrawals back to the bank. Without transfers this is exactly `opening + credits − debits`.
- Dream Savings, Big Savings and Emergency Fund are independent buckets. Removing a dream or withdrawing from Emergency Fund moves money back to the bank as an internal transfer.
- Budgets warn at 75%, 100% and over-limit in the **Day 1 frontend**, but never block a transaction. The **Day 2 backend** implements the newer explicit thresholds 70% / 90% / 100% / over-100% (`warningLevel`), still never blocking a debit, and also keeps a 4-value `status` whose `approaching` begins at 70% — see [`docs/FINANCIAL_RULES.md`](docs/FINANCIAL_RULES.md) §12.4 and the Day 3 mapping in [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) §5.
- The frontend demo remains provisional until Day 3 integration; the **backend in `backend/` is now the authoritative implementation** of the financial rules, verified against PostgreSQL (integer paise `BIGINT`, transactions, row locks, idempotency, reversal/correction).

The complete contract, formulas, demo reconciliation and edge cases are in [`docs/FINANCIAL_RULES.md`](docs/FINANCIAL_RULES.md).

---

## Privacy and public-repository security

Financer will be public on GitHub; users' financial information must never be part of it.

- Only fictional sample data is in source. Names, emails (`example.com`), college, bank label, transactions and balances are made up.
- `.gitignore` blocks dependencies, build output, environment files, database files, dumps, backups, private uploads, local financial exports, statements, generated financial PDFs, private screenshots, logs and temporary files.
- `.env.example` is sanitized. No credentials, API keys or OAuth secrets exist in the repository.
- No analytics, advertising trackers, telemetry, external scripts, external fonts or behaviour tracking are included. Fonts and illustrations ship with the app.
- Product links in the Dream Board are stored only as references (demo links use `example.com`) and open only when you click them with `rel="noopener noreferrer"`.
- The frontend binds to localhost. No network request is made by the frontend at runtime except loading its own local assets (it is still in demo mode and does not call the backend).
- The Day 2 backend binds to `127.0.0.1` by default, refuses non-loopback binding/remote database URLs unless explicitly allowed, binds Docker Compose PostgreSQL to `127.0.0.1` only, stores data in a local PostgreSQL database (never in Git), includes **only fictional demo data** in its seed/tests, and sends no telemetry. Real `.env` files and generated/local database files are git-ignored.

**Not claimed today:** Google authentication, cookie sessions/CSRF protection, real-user access control (the ownership-scoped schema, middleware interface and IDOR tests are in place, but no login exists yet), frontend ↔ API integration, encryption at rest, automated backups/restore drills, PDF report generation, dark mode or multi-currency. The production backend returns `401` on protected routes until Day 4 authentication; the frontend still runs in demo mode. See [`docs/PRIVACY.md`](docs/PRIVACY.md) and [`docs/SECURITY.md`](docs/SECURITY.md).

---

## Verification — Day 1

Verified on 19 December 2026:

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed with zero warnings |
| `npm test` | 22 / 22 tests passed |
| `npm run build` | Passed; largest chunk is ~468 kB raw / ~130 kB gzip and loads only on chart pages |
| Route sweep (9 pages + 404) at 1440×1000, 820×1100 and 390×844 | All headings correct; zero horizontal overflow; zero console errors or failed requests |
| Browser interaction flows | 110 / 110 checks passed across navigation, search, notifications, transaction validation, budget warnings, savings contribution/withdrawal flows, dream CRUD, target adjustment, analytics filters, settings, reset and mobile navigation |

Verified flows include the rule that savings contributions and withdrawals change bank/savings balances without changing monthly credits or debits, and that budget warnings respect the Notifications preference.

### Verification — Day 2 backend

Verified on 20 December 2026 against a local PostgreSQL 17.10 instance on `127.0.0.1:55432` (isolated `financer_test` database; Docker was not installed on the build host, so the provided `docker-compose.yml` was not executed):

| Check | Result |
| --- | --- |
| `npm run typecheck` (backend) | Passed |
| `npm run build` (Prisma generate + `tsc -p tsconfig.build.json`) | Passed |
| `npm run db:deploy` + `npm run db:seed` (dev DB) | Migration applied; seed reconciled and matched the Day 1 table: Dec closing bank `49710.00`, savings `47200.00` (dream `12400.00`, big `16500.00`, emergency `18300.00`), Dec budget spend `12110.00` |
| Production server smoke test (`node dist/server.js`) | `GET /api/v1/health` → `200`, `GET /api/v1/ready` → `200` (`database.status = up`), protected route without identity → `401 UNAUTHENTICATED`; logs were structured JSON |
| Backend test suite (`npm test`, 17 files) | **167 / 167 tests passed** — 9 unit files (money, dates/periods, budget thresholds, config, logger redaction, error classification/readiness, seed-data reconciliation, test-DB guard, OpenAPI) and 8 integration files against real PostgreSQL (transactions, periods, budgets, savings/wishlist, security/IDOR/CORS/rate-limits, failure/rollback/readiness, dashboard/accounts/analytics/profile, DB constraints). Includes concurrent idempotency/lock tests, trigger-injected database failure rollbacks, cross-user isolation, malformed input, closed-period and leap-year boundaries |
| Frontend regression checks | No file under `src/` was modified. `npm run typecheck` passed, `npm test` 22/22 passed, `npm run build` passed (Vite production bundle) |
| Git hygiene | No real data/secrets; `.env`, `.env.test` and generated Prisma client are ignored; nothing committed automatically |

The test run emits an upstream `pg` deprecation warning from `@prisma/adapter-pg` during some interactive transactions; it is documented in [`docs/FAILURE_HANDLING.md`](docs/FAILURE_HANDLING.md) §10 and does not affect test results or data integrity.

---

## Documentation

| Document | What it covers |
| --- | --- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Day 1 frontend layers/state/routing, plus Day 2 backend layering, request lifecycle, idempotency/locking, module layout and Day 3 path |
| [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) | Day 2 REST endpoints, envelopes, idempotency, error codes, pagination/date formats and Day 1 → backend field mapping |
| [`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md) | Day 2 tables, relations, composite ownership FKs, CHECK/UNIQUE/exclusion constraints, seed reconciliation and backup guidance |
| [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) | Colour and type tokens, spacing, layout, iconography, motion, charts, accessibility and content voice |
| [`docs/FAILURE_HANDLING.md`](docs/FAILURE_HANDLING.md) | Day 2 failure matrix (DB/input/transaction/financial/API), logging/readiness, operations runbook and known limitations |
| [`docs/FINANCIAL_RULES.md`](docs/FINANCIAL_RULES.md) | Day 1 frontend rules + Day 2 authoritative backend rules (money, periods, balances, budgets, savings, reversals/corrections, analytics, parity notes) |
| [`docs/openapi.yaml`](docs/openapi.yaml) | OpenAPI 3.0.3 specification (route/method parity tested against the implemented router) |
| [`docs/PRIVACY.md`](docs/PRIVACY.md) | What is and is not protected today, planned privacy architecture, contributor checklist and leaked-secret response |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Milestone breakdown from Day 1 through later milestones |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Day 2 threat model, auth-ready boundary, IDOR/injection/web controls, config/privacy rules, test evidence and explicit non-claims |

---

## Next steps after Day 2

Day 2 delivered the local backend foundation and authoritative financial engines. The remaining work is intentionally sequenced so authentication and integration are not rushed:

1. **Day 3 — Frontend integration**: add a separate API client (`VITE_API_BASE_URL=http://127.0.0.1:3001/api/v1`) and DTO→frontend adapters (see `docs/API_CONTRACT.md` §5), add real loading/error/empty/offline states, and keep the orange-and-white design system and all existing routes/components intact. Keep demo mode until integration is approved.
2. **Day 4 — Google OAuth & sessions**: implement server-side Google OAuth 2.0 (PKCE), sessions in HTTP-only SameSite cookies, CSRF defence, auth-route rate limiting and per-user scoping verification; then remove the current "unconfigured identity → 401" behaviour for real sign-in while keeping the no-bypass rule. `users.google_subject` is already the unique identity key.
3. **Later milestones**: PDF reports (locally generated), export/import/delete flows, backup/restore drills, dark theme, multi-currency only with real backend rates, and CI/dependency review.

See [`docs/ROADMAP.md`](docs/ROADMAP.md) for the milestone history and [`docs/SECURITY.md`](docs/SECURITY.md) §3.2 for the planned Day 4 auth/CSRF design.

---

## Guiding principles

- Track every rupee.
- Understand spending habits.
- Maintain monthly budgets.
- Build savings discipline.
- Track personal financial goals.
- Keep financial information private.

Financer is a personal finance tool, not a bank or a source of financial advice. No license has been selected yet; add one deliberately before accepting external contributions.
