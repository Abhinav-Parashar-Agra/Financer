# Financer

Financer is a **single-user, local-first personal finance application for Windows**. It runs a React frontend on your computer and stores all live financial data in one persistent PostgreSQL database managed through Docker, exposed only on `127.0.0.1`.

Financer focuses on keeping financial records organized, maintaining spending discipline and making personal financial management easier. I'm building it with privacy, reliable financial calculations and a clean, premium user experience as the main priorities.

## What I'm Building

Financer brings together the following features:

- **Dashboard:** A complete overview of my bank balance, monthly income, expenses, savings and recent transactions.
- **Transaction Manager:** A place to record every credit and debit manually, including the amount, category, description, sender or recipient and date.
- **Budget Manager:** Monthly spending limits for individual categories such as food, shopping, travel and entertainment, with warnings when I approach or exceed a budget.
- **Savings Centre:** Three independent savings buckets — Dream Savings, Big Savings and Emergency Savings.
- **Dream Board:** A personal wishlist where I can save product references, target prices and track how much I've saved towards each purchase.
- **Big Savings:** A dedicated space for long-term savings targets and their progress.
- **Emergency Fund:** A separate savings reserve without a fixed target.
- **Analytics:** Spending breakdowns, category-wise expenditure, budget utilization and monthly financial comparisons.
- **Monthly Reports:** Planned downloadable PDF reports covering transactions, spending patterns, budgets and savings.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, React Router, Recharts, React Hook Form + Zod |
| Backend | Node.js, Express 5, TypeScript, Zod, Prisma 7, `@prisma/adapter-pg` |
| Database | PostgreSQL 17 in Docker, bound to `127.0.0.1` only, persistent named volume `financer_pgdata` |
| Tests | Vitest, Supertest, frontend unit tests, Playwright browser verification |

## Financial Logic

I want Financer to maintain accurate financial records rather than simply displaying numbers on a dashboard.


- Every financial period starts on the 4th of the month and ends on the 3rd of the following month.
- The opening bank balance is treated as a fixed snapshot.
- Current balance is calculated using the opening balance, credits, debits and internal transfers.
- Credits and debits are maintained as separate transaction types.
- Transfers between the bank account and savings buckets are not counted as income or expenses.
- Dream Savings, Big Savings and Emergency Savings maintain separate balances.
- Budget warnings never prevent me from recording a legitimate transaction.
- Money calculations use integer paise to avoid floating-point precision errors.

I'm designing the backend around these financial rules so that calculations remain consistent as the application grows.

## Privacy and Security

Privacy is one of the most important parts of Financer.

I'm keeping the source code public while ensuring that personal financial information does not become part of the public repository.

My approach includes:

On first backend start, the single local owner (`Abhinav Parashar <abhinav.parashar.agc@gmail.com>`) is created automatically if it does not already exist. Do **not** run `npm run db:seed` for the personal workspace — that script is only for the old fictional demo database.

## Launch Financer locally

Use two terminals from the repository root.

**Terminal 1 — backend:**

```powershell
cd "D:\SKILLS\Vibe Codes\Financer\backend"
npm run dev
```

Expected log lines:

```text
local owner identity ready
database readiness check passed
FINANCER backend listening   host: 127.0.0.1, port: 3001
```

The application currently uses fictional demonstration data in browser memory. Backend persistence, Google authentication and account-level data isolation are planned capabilities, not yet implemented.

## Running Locally

### Prerequisites

- Node.js 22 LTS or newer.
- npm 11 or newer.

### Installation

```bash
git clone https://github.com/Abhinav-Parashar-Agra/Financer.git
cd Financer
npm install
npm run dev
```

Expected log lines:

```text
local owner identity ready
database readiness check passed
FINANCER backend listening   host: 127.0.0.1, port: 3001
```

Production-style backend alternative:

```powershell
cd "D:\SKILLS\Vibe Codes\Financer\backend"
npm run build
npm start
```

**Terminal 2 — frontend:**

```powershell
cd "D:\SKILLS\Vibe Codes\Financer"
npm run dev
```

Open **http://127.0.0.1:5173** in your browser. Live mode is the default and loads from the local PostgreSQL database. The first time you open a clean workspace, you will see the first-use setup screen. On subsequent launches your saved data is loaded automatically.

Production-style frontend alternative:

```powershell
npm run build
npm run preview
# http://127.0.0.1:4173
```

### After a Windows restart

1. Start **Docker Desktop** and wait until it is running.
2. From the repository root run `docker compose up -d` (the `financer_pgdata` volume keeps your data).
3. Start the backend and frontend as above.

Docker Compose uses `restart: unless-stopped` for the PostgreSQL container and a named volume, so data persists across restarts. No data is stored in browser storage.

## What you can do in Financer

- **Dashboard** — live bank balance, credits, debits, total savings, recent transactions, budget snapshot, and savings overview.
- **Transactions** — add credits, debits, and internal transfers; edit details; use audited corrections and reversals; search, filter, sort, and paginate.
- **Budgets** — per-category limits per financial period with 70%/90%/100%/overspending warnings. Warnings never block a transaction.
- **Savings Centre** — Dream Savings, Big Savings, and Emergency Fund kept separate; enable Big Savings / Emergency Fund later if skipped during setup.
- **Dream Board / Wishlist** — create, edit, contribute to, and remove dreams; removing a funded dream returns its balance to the bank through an internal transfer.
- **Contributions and withdrawals** — atomic internal transfers with contribution history; withdrawals never count as spending.
- **Analytics** — monthly credits/debits, savings growth, category breakdowns, budget utilisation, and trends.
- **Financial periods** — 4th-to-3rd periods; open new periods with an opening balance and close finished periods from **Settings → Financial periods**.
- **Settings** — profile, preferences, appearance, notifications, data refresh, local owner info, and period management.
- **Demo mode** — clearly labelled in-memory fictional sample data available from the top-bar data-source switch. It is never mixed with live PostgreSQL data.

## Data safety and persistence

- All financial writes run in PostgreSQL transactions with row locks and `Idempotency-Key` support; retries do not duplicate transactions.
- The backend and database bind to `127.0.0.1` only and refuse remote database URLs or non-loopback binding unless explicitly overridden.
- Request bodies and query strings are strict; caller-supplied `userId` values are rejected and can never switch ownership.
- Logs omit financial payloads, request bodies, query strings, and credentials.

## Backup and restore

The active database is backed up with:

```powershell
cd "D:\SKILLS\Vibe Codes\Financer\backend"
npm run db:backup
```

This writes a compressed custom-format dump under `<repo>/backups/` (git-ignored) using the local Docker `postgres` container. Only loopback databases are allowed; credentials and financial rows are never printed.

Restore the active database (stop the backend first):

```powershell
cd "D:\SKILLS\Vibe Codes\Financer\backend"
npm run db:restore -- --file ..\backups\financer-financer_personal-<timestamp>.dump --yes
```

Restore drills into the isolated test database:

```powershell
npm run db:restore -- --file ..\backups\financer-financer_personal-<timestamp>.dump --database financer_test --yes
```

See [`docs/BACKUP_RESTORE.md`](docs/BACKUP_RESTORE.md) for verification steps. Treat all `.dump` files as private financial data and keep an additional copy outside the repository and, ideally, on another drive.

To recover the old development dataset without touching the active database, restore `backups/financer-financer-20261222T062557Z.dump` into a separate scratch database only, or point a separate copy of the backend at the legacy `financer` database.

## Verification commands

```powershell
# Frontend (repository root)
npm test
npm run typecheck
npm run lint
npm run build

# Backend
cd backend
npm test
npm run typecheck
npm run build
npm run db:status
```

Health endpoints while the backend is running:

- `GET http://127.0.0.1:3001/api/v1/health`
- `GET http://127.0.0.1:3001/api/v1/ready`

## Project layout

```text
src/                         React frontend (pages, components, context, API client)
backend/                     Express API, Prisma schema/migrations, services, tests
backend/prisma/              PostgreSQL schema, migrations, fictional demo seed (legacy dev only)
backend/scripts/             backup-database.ts, restore-database.ts
docs/                        Security, API contract, financial rules, backup/restore, etc.
docker-compose.yml           PostgreSQL 17 on 127.0.0.1 with named volume financer_pgdata
```

## Notes and limitations

- Single-user local desktop-style application: no public deployment, password/PIN login, OAuth, or multi-user sharing.
- Access relies on loopback-only binding and your Windows user account.
- Database files are not encrypted by the application; use Windows disk encryption (BitLocker) if desired.
- Financial records are never hard-deleted; transactions are reversed/corrected and wishlist dreams are archived.
- Dates and periods use the owner's configured timezone (`Asia/Kolkata` by default).
