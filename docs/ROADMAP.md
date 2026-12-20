# Financer Development Roadmap

Financer is built in small, reviewable milestones. Each milestone must keep the public repository free of real financial data and must not claim capabilities it has not implemented.

## Milestone 1 — Day 1: Frontend foundation and complete preview (completed)

**Delivered**

- React + TypeScript + Vite + Tailwind CSS 4 workspace with localhost-bound dev/preview servers.
- shadcn/ui-style component library built on Radix primitives with local fonts, Lucide icons, Recharts and Framer Motion.
- Orange-and-white design system, tokens, motion rules and accessibility decisions documented in `docs/DESIGN_SYSTEM.md`.
- Responsive application shell: collapsible desktop sidebar, mobile Sheet navigation, sticky top bar, command palette (Ctrl/Cmd+K), financial period selector, notification centre, profile menu and demo-mode notice.
- Nine navigable pages: Dashboard, Transactions, Budgets, Savings Centre, Dream Board, Big Savings, Emergency Fund, Analytics, Settings. Plus designed 404 and error boundary.
- Dashboard: current bank balance hero, monthly credits/debits, total savings, six-period cash-flow bars, spending-mix donut, recent transactions, budget overview and three-bucket savings overview.
- Transactions: search, type/category filters, sorting, pagination, URL-driven filters from search/dashboard/analytics, and validated Add Transaction dialog for credits, debits and internal transfers.
- Budgets: six category cards with normal/approaching/exhausted/overspent visual states, adjust-limit dialog with live preview, and warning notifications that never block a debit. Budget warnings respect the Notifications preference.
- Savings Centre: Dream goals with per-goal progress and contribution history tabs, Big Savings and Emergency Fund summaries, add-money and withdrawal dialogs.
- Dream Board: four demo wishlist items with original local SVG artwork, create/edit/remove flows, contribution flow, funding status, safe external product references, and return-to-bank when a funded dream is removed.
- Big Savings: editable target, SVG progress ring, contribution history, milestones and illustrative pace estimate.
- Emergency Fund: no-target cushion, contribution/withdrawal history tabs, add-money and withdrawal flows, validation and summary stats.
- Analytics: six/three-period range filter, KPI strip, monthly expenditure trend, credits-vs-debits comparison, category bar chart, budget utilisation, savings growth, top spending categories, recent activity and a disabled, clearly labelled PDF-report placeholder.
- Settings panels: profile editing, appearance (active light theme + planned dark preview, reduce-motion toggle, typography), currency information, fixed financial rules, notification toggles, privacy guarantees, in-memory data management with confirmed reset, and planned Google authentication information.
- Typed financial contracts, integer-paise engine, 4th-to-3rd period logic, transfer-aware balances, demo reconciliation and 22 Vitest unit tests.
- Privacy-focused `.gitignore`, sanitized `.env.example`, README and documentation set.
- Verification: type check, zero-warning lint, 22/22 unit tests, production build, responsive route sweeps and 110 automated browser interaction checks with zero console errors.

**Explicitly not in Milestone 1**

- No backend, API, database, migrations, ORM, Docker services or persistence.
- No Google OAuth or real sessions.
- No real financial data, no PDF generation, no exports, no cloud services and no trackers.
- No dark theme implementation, multi-currency conversion, recurring transactions or bank sync.
- No Three.js dependency; visual depth is CSS/SVG.

## Milestone 2 — Day 2: Local backend and data model (completed as backend foundation; frontend wiring on Day 3)

> Status: the backend foundation (Express/TypeScript API, PostgreSQL + Prisma schema/migrations, fictional seed, authoritative financial engines, idempotency, security baseline, tests and documentation) was implemented in `backend/` and documented in README, `docs/ARCHITECTURE.md` §13, `docs/DATABASE_SCHEMA.md`, `docs/API_CONTRACT.md`, `docs/FINANCIAL_RULES.md` §12, `docs/SECURITY.md` and `docs/FAILURE_HANDLING.md`. Google OAuth was intentionally not implemented; the Day 2 server entrypoint returns `401` on protected routes until Day 4. The original Day 1 recommendation is preserved below for reference.

**Goal:** make the financial rules authoritative on a local backend before adding authentication on top.

1. **Choose and scaffold the backend**
   - Recommended: Node.js + TypeScript (Fastify or Express) in a clear `server/` or workspace package, sharing contracts with the frontend.
   - Bind to `127.0.0.1` by default; expose a documented local port such as `4000`.
   - Add strict validation (Zod or equivalent), structured local logging with no sensitive payloads, and environment configuration via an ignored `.env`.
2. **Local PostgreSQL**
   - Provide a local-only setup (for example Docker Compose bound to `127.0.0.1`, or documented local install) — no cloud database.
   - Add migrations for: users (initially a single fictional demo user), accounts, financial periods, opening balance snapshots, transactions, budgets, savings goals, wishlist items, savings contributions, transfers and notification/user preferences.
   - Store money as integer minor units (`BIGINT` paise or `NUMERIC(14,0)`), enforce amount > 0, unique ids and foreign keys.
3. **Server financial engine parity**
   - Re-implement period math, opening snapshots, balance equations, budget states, bucket rules and warnings server-side, mirroring `docs/FINANCIAL_RULES.md`.
   - Wrap contributions/transfers/goal updates in database transactions.
   - Define handling of historical-period edits and opening snapshots explicitly; add idempotency keys for creates.
   - Seed only fictional demo data matching the Day 1 reconciliation table.
4. **API surface**
   - Read endpoints for workspace summary, periods, transactions (with search/filter/sort/pagination), budgets, savings buckets/goals/history, wishlist and analytics.
   - Write endpoints for transactions, contributions, withdrawals, wishlist CRUD, target and budget adjustment, preferences and reset.
   - Consistent error envelope with field errors; never rely on client-side validation alone.
5. **Testing and security basics**
   - Integration tests against a test database covering the financial invariants, transfer isolation, over-budget acceptance and date/period boundaries.
   - Localhost-only CORS allowlist; security headers; request size limits; no telemetry.
   - Document local setup in README and update `.env.example` as needed (no real secrets).

**Exit criteria:** API tests prove the financial rules; the Day 1 seed reconciles identically through API responses; no real personal data exists in any seed, migration or fixture; the frontend can be wired in the next milestone without changing domain types.

## Milestone 3 — Authentication and account isolation

- Google OAuth 2.0 authorization-code flow with PKCE; redirect URIs restricted to localhost development origins.
- Server-side session storage with HTTP-only, SameSite cookies; CSRF protection; rate limiting on auth routes.
- Map every account, ledger entry, bucket, goal and preference to an owning user; enforce ownership on every query and mutation.
- Add tests proving one user cannot read or mutate another user's records by guessing ids.
- Replace the fictional header identity with the signed-in user; keep a read-only demo mode option if desired.

## Milestone 4 — Wire frontend to the backend

- Introduce an API client and async data layer (query cache/suspense as justified), replacing in-memory action bodies while keeping page composition and contracts stable.
- Real loading, empty, retry and conflict states per route; remove session-only wording once persistence exists.
- Replace “demo account” labels with real account context; keep sample-data mode clearly separated and opt-in.
- Add end-to-end tests covering authenticated flows and cross-account isolation.

## Milestone 5 — Reports, data control and operational polish

- Implement real monthly PDF report generation **locally** from validated period data; update the Analytics placeholder and docs accordingly.
- Add account-scoped export/import/deletion with explicit confirmation, safe file handling and ignored local outputs.
- Define backup and restore guidance for the local PostgreSQL database; keep backups out of Git.
- Add audit-friendly ledger corrections (reversing entries rather than silent edits).

## Milestone 6 — Product depth and release readiness

- Dark theme (designed intentionally, contrast-tested) while keeping the warm light theme as the default identity.
- Multi-currency only with proper base-currency conversion and backend rate handling; no display-only currency switch.
- Recurring transactions, optional contribution reminders and weekly digest (requires a real local/notification channel), CSV import with preview/validation.
- Performance budgets, accessibility audit (keyboard and screen reader walkthroughs), automated end-to-end test suite in CI, dependency and security review.
- Packaging/run instructions for non-developer local use, licence selection and contribution guidelines.

## Cross-cutting rules for every milestone

1. **Privacy first:** fictional data only in Git; real data stays in ignored local storage; no trackers or silent external calls.
2. **Honesty:** planned features stay visibly planned until implemented; never mock secure storage or fake downloads.
3. **Correct money math:** integer minor units, explicit transfer legs, server-authoritative validation.
4. **Accessibility and responsiveness are acceptance criteria,** not cleanup tasks.
5. **Incremental delivery:** small reviewable steps, tests for financial invariants, no automatic commits without human review.
6. **Local-first defaults:** localhost binding, local PostgreSQL, minimal external dependencies.
