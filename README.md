# Financer

Financer is a **single-user, local-first personal finance application for Windows**. It runs a React frontend on your computer and stores all live financial data in one persistent PostgreSQL database managed through Docker, exposed only on `127.0.0.1`.

- **One local owner** — resolved server-side from PostgreSQL; no Google OAuth, registration, multi-user accounts, or public sign-in.
- **Real persistence** — transactions, budgets, savings, wishlist entries, and periods are saved in PostgreSQL and survive browser refreshes, backend restarts, Docker restarts, and Windows restarts.
- **First-use setup** — a brand-new installation starts with a genuinely empty workspace and guides you through opening your first financial period, starting bank balance, and optional budgets, savings goals, and wishlist entries.
- **Backend-authoritative calculations** — all balances, budget warnings, savings buckets, analytics, and periods are computed on the Express backend using integer paise and atomic, idempotent database writes.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, React Router, Recharts, React Hook Form + Zod |
| Backend | Node.js, Express 5, TypeScript, Zod, Prisma 7, `@prisma/adapter-pg` |
| Database | PostgreSQL 17 in Docker, bound to `127.0.0.1` only, persistent named volume `financer_pgdata` |
| Tests | Vitest, Supertest, frontend unit tests, Playwright browser verification |

## Fresh first-use state

On a new active database the local owner exists with **zero financial records**:

- Starting bank balance: ₹0
- Total income: ₹0
- Total expenses: ₹0
- Transactions: 0
- Budgets: 0
- Savings goals: 0
- Savings contributions: 0
- Internal transfers: 0
- Wishlist items: 0
- Historical financial periods: none

When you first open the app, the **Set up your Financer workspace** screen asks for:

1. **Opening financial period** — the month of your first period (periods always run from the 4th to the 3rd).
2. **Starting bank balance** — entered manually by you and stored as the period's **opening bank balance**, never as income. Entering `₹0` keeps the balance at ₹0.
3. **Initial budgets** — optional; leave categories blank to skip.
4. **Savings goals** — optional Big Savings target and/or Emergency Fund.
5. **Wishlist dreams** — optional; each dream creates its own Dream Savings goal.

Only the opening period and starting balance are required. Budgets, savings goals, and wishlist entries can all be added later. Big Savings and Emergency Fund can also be enabled later from the Savings pages.

No fake transactions, demo balances, or old development records are created or shown.

## Active database and separation from old development data

The active application uses the Docker PostgreSQL database **`financer_personal`** on `127.0.0.1:5432`, configured by `DATABASE_URL` in `backend/.env` (git-ignored).

The previous development database **`financer`** (121 fictional seeded transactions, 6 periods, 4 wishlist items) is preserved unchanged in the same Docker volume for recovery. A verified custom-format dump was also written outside Git:

```text
backups/financer-financer-20261222T062557Z.dump
```

Backups are git-ignored (`backups/`, `*.dump`). No old data is copied into the active account. The app never silently switches between databases.

The active clean database also has a pre-first-use dump:

```text
backups/financer-financer_personal-20261222T062908Z.dump
```

## Requirements on Windows

- Windows 10/11
- [Node.js](https://nodejs.org/) 22.12 or newer (with npm)
- [Docker Desktop for Windows](https://www.docker.com/products/docker-desktop/) with the WSL 2 backend, running and healthy
- PostgreSQL 17 Docker image is pulled automatically by `docker compose`

## First-time installation (Windows PowerShell)

From the repository root:

```powershell
# 1. Install dependencies
npm install
cd backend
npm install
cd ..

# 2. Start local PostgreSQL (persistent Docker volume, loopback only)
docker compose up -d

# 3. Create the active clean database (only once)
docker exec financer-postgres createdb -U financer financer_personal
```

Configure `backend/.env` locally (it is git-ignored; never commit it). Example shape:

```dotenv
NODE_ENV=development
HOST=127.0.0.1
PORT=3001
DATABASE_URL=postgresql://financer:<local-password>@127.0.0.1:5432/financer_personal?schema=public
CORS_ORIGINS=http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:4173,http://localhost:4173
LOCAL_OWNER_EMAIL=abhinav.parashar.agc@gmail.com
LOCAL_OWNER_FULL_NAME=Abhinav Parashar
```

Use the same local password configured in the root `.env` for Docker Compose. Do not change the database password unless you also update both ignored `.env` files.

Apply database migrations:

```powershell
cd backend
npm run db:deploy
```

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
