# Financer — Database Backup & Restore

Financer keeps all live financial data in the local PostgreSQL database
(`financer`) bound to `127.0.0.1`. Backups are complete custom-format
PostgreSQL dumps written under `<repo>/backups/`, which is git-ignored.

## Prerequisites

- Docker Desktop is running and the local `postgres` service is up
  (`docker compose up -d` from the repository root).
- `backend/.env` points at the local loopback database.
- Stop the Financer backend before restoring the live database.

## Backup

From `backend/`:

```powershell
npm run db:backup
```

Optional: choose another output folder with `BACKUP_DIR`.

```powershell
$env:BACKUP_DIR = "D:\FinancerBackups"; npm run db:backup
```

The script:

- refuses non-loopback database hosts and the placeholder password,
- runs `pg_dump --format=custom --compress=6 --no-owner --no-acl` inside the
  local `postgres` container (no host `pg_dump` install needed),
- writes `backups/financer-<database>-<UTC timestamp>.dump` with no credentials
  or financial rows printed to the console,
- fails if the dump is empty.

Keep backup files outside the repository as well (for example an encrypted
external drive) — `.gitignore` blocks `backups/` and `*.dump`, but a copy on the
same disk is not protection against disk failure.

## Restore

Restore the configured `financer` database:

```powershell
# 1. Stop the backend first (Ctrl+C in its terminal)
# 2. Restore
npm run db:restore -- --file ..\backups\financer-financer-<timestamp>.dump --yes
# 3. Start the backend again: npm run dev
```

The script requires `--yes`, accepts only loopback databases, resets the
`public` schema, and applies the dump in a single transaction with
`--exit-on-error`.

### Restore drill into an isolated test database

Never test a restore by overwriting live data first. Use the isolated
`financer_test` database:

```powershell
npm run db:restore -- --file ..\backups\financer-financer-<timestamp>.dump --database financer_test --yes
```

Verify the expected row counts and migration state:

```powershell
docker exec financer-postgres psql -U financer -d financer_test -c "SELECT COUNT(*) FROM users; SELECT COUNT(*) FROM transactions; SELECT migration_name FROM _prisma_migrations;"
```

## Verification checklist after a real restore

```powershell
docker exec financer-postgres psql -U financer -d financer -c "SELECT email, is_local_owner FROM users; SELECT period_key, status FROM financial_periods ORDER BY period_key; SELECT COUNT(*) FROM transactions;"
```

- One user row with `is_local_owner = true`.
- Expected financial periods and transaction/savings/wishlist counts.
- Both Prisma migrations present in `_prisma_migrations`.
- `npm run db:status` reports the schema is up to date.
- Start the backend and open the app; Dashboard loads the same confirmed
  balances from local PostgreSQL.

## Important notes

- Backups contain your real financial records. Treat `.dump` files as private;
  do not commit or share them.
- The restore replaces the whole target database with the dump. Anything created
  after the dump was taken is lost from that restored target.
- The app never logs transaction descriptions, amounts or counterparties;
  backup/restore scripts log only file paths, sizes, byte counts and target
  database names.
