# Financer

**Take Control of Every Rupee.**

Financer is a privacy-first, local-first personal finance workspace built for college students. It brings together a bank ledger, monthly category budgets, three separate savings buckets, a wishlist-style Dream Board and spending analytics in one calm, premium interface.

> **Day 1 status: frontend preview only.** Every number in the app is fictional demo data held in browser memory. There is no backend, database, authentication or persistence yet, and nothing you change survives a page refresh. Do not enter real financial information.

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
| Local backend, PostgreSQL, persistence, Google OAuth, PDF reports, dark mode, multi-currency | Planned for later milestones |

The fictional dataset is anchored to **19 December 2026** and the financial period **4 Dec 2026 – 3 Jan 2027**. It remains a fixed demo snapshot whenever the app is opened.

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
├─ docs/
│  ├─ ARCHITECTURE.md
│  ├─ DESIGN_SYSTEM.md
│  ├─ FINANCIAL_RULES.md
│  ├─ PRIVACY.md
│  └─ ROADMAP.md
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
├─ .env.example            Sanitized environment template
├─ .gitignore              Privacy-focused ignore rules
├─ .oxlintrc.json          Lint configuration
├─ index.html
├─ package.json
├─ vite.config.ts          Localhost binding, aliases, vendor chunk groups
└─ vitest.config.ts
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

The dev and preview servers bind to `127.0.0.1`, not the network. No environment file is required for Day 1. `.env.example` documents planned variables and contains no secrets.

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
- Budgets warn at 75%, 100% and over-limit, but never block a transaction.
- Everything is calculated on the frontend and is **provisional** until a validated backend is implemented.

The complete contract, formulas, demo reconciliation and edge cases are in [`docs/FINANCIAL_RULES.md`](docs/FINANCIAL_RULES.md).

---

## Privacy and public-repository security

Financer will be public on GitHub; users' financial information must never be part of it.

- Only fictional sample data is in source. Names, emails (`example.com`), college, bank label, transactions and balances are made up.
- `.gitignore` blocks dependencies, build output, environment files, database files, dumps, backups, private uploads, local financial exports, statements, generated financial PDFs, private screenshots, logs and temporary files.
- `.env.example` is sanitized. No credentials, API keys or OAuth secrets exist in the repository.
- No analytics, advertising trackers, telemetry, external scripts, external fonts or behaviour tracking are included. Fonts and illustrations ship with the app.
- Product links in the Dream Board are stored only as references (demo links use `example.com`) and open only when you click them with `rel="noopener noreferrer"`.
- The app binds to localhost. No network request is made by the frontend at runtime except loading its own local assets.

**Not claimed today:** database persistence, encryption at rest, Google authentication, account isolation, backups or PDF report generation. None of these exist yet, and the UI says so where relevant. See [`docs/PRIVACY.md`](docs/PRIVACY.md).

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

---

## Documentation

| Document | What it covers |
| --- | --- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Layers, state flow, routing, component boundaries, code splitting, testing and the future backend boundary |
| [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) | Colour and type tokens, spacing, layout, iconography, motion, charts, accessibility and content voice |
| [`docs/FINANCIAL_RULES.md`](docs/FINANCIAL_RULES.md) | Money model, period math, balance equations, budgets, savings rules, validation and demo reconciliation |
| [`docs/PRIVACY.md`](docs/PRIVACY.md) | What is and is not protected today, planned privacy architecture, contributor checklist and leaked-secret response |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Completed Day 1 scope, recommended Day 2 backend foundation and later milestones |

---

## Recommended next step: Day 2

Start the **local backend foundation** rather than adding more frontend surface area:

1. Add a local Node.js + TypeScript API and PostgreSQL (bound to localhost), with migrations and fictional seed data only.
2. Model the existing contracts as database tables with integer-paise amounts, financial-period boundaries, opening snapshots, budgets, buckets, transfers and wishlist goals.
3. Re-implement the financial rules server-side, with per-account/per-period transfer integrity and API validation tests. The backend becomes authoritative; the frontend calculations become provisional mirrors.
4. Define the API client and replace in-memory demo repositories gradually, adding real loading and error states. Keep Google OAuth and account isolation for the following milestone so auth is not rushed.

Details and exit criteria are in [`docs/ROADMAP.md`](docs/ROADMAP.md).

---

## Guiding principles

- Track every rupee.
- Understand spending habits.
- Maintain monthly budgets.
- Build savings discipline.
- Track personal financial goals.
- Keep financial information private.

Financer is a personal finance tool, not a bank or a source of financial advice. No license has been selected yet; add one deliberately before accepting external contributions.
