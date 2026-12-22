# FINANCER Database Schema

> Scope: Day 2 backend foundation. PostgreSQL 17, Prisma ORM 7.10.1 with the
> `pg` driver adapter. Schema source: `backend/prisma/schema.prisma`. Applied
> migration: `backend/prisma/migrations/20261220042625_init/migration.sql`.

## 1. Design principles

| Principle | How it is enforced |
| --- | --- |
| Money is exact integer paise | `BIGINT` columns everywhere (`*_paise`); no `FLOAT`, `REAL`, `DOUBLE` or `NUMERIC` money columns. JavaScript uses `BigInt`; API uses decimal strings. |
| Every owned row has an owner | `user_id UUID NOT NULL` on every financial table. Owner-scoped relationships use **composite foreign keys** `(id, user_id)` so a row of user A can never reference an account, period, category, goal or transaction of user B — even through a raw insert or a service bug. |
| No orphaned financial records | Every FK is `ON DELETE RESTRICT`; there are no cascading deletes of financial history. Wishlist dreams are archived, not deleted. |
| History is corrected, never destroyed | Transactions are `REVERSED` via a linked `REVERSAL` row; corrections add a reversal plus a posted replacement. Savings history lives in append-only contribution rows. |
| Deterministic period boundaries | Periods are identified by `period_key` (`YYYY-MM`), constrained to start on the 4th and end on the 3rd of the next month. Unique `(user_id, period_key)` and `(user_id, start_date)` plus a GiST exclusion constraint forbid overlap. |
| Single source of truth for balances | No mutable balance columns. Bank balances derive from the period opening snapshot + posted transactions; savings balances derive from contribution rows. |
| Idempotent financial writes | `idempotency_records` is uniquely keyed by `(user_id, scope, key)` and stores the request hash and response inside the same transaction as the financial mutation. |

## 2. Entity-relationship overview

```mermaid
erDiagram
    users ||--o{ financial_accounts : owns
    users ||--o{ financial_periods : owns
    users ||--o{ transaction_categories : owns
    users ||--o{ transactions : owns
    users ||--o{ budgets : owns
    users ||--o{ savings_goals : owns
    users ||--o{ savings_contributions : owns
    users ||--o{ internal_transfers : owns
    users ||--o{ wishlist_items : owns
    users ||--o{ audit_events : owns
    users ||--o{ idempotency_records : owns

    financial_accounts ||--o| savings_goals : "savings account of"
    financial_accounts ||--o{ transactions : "bank account of"
    financial_periods ||--o{ transactions : contains
    financial_periods ||--o{ budgets : contains
    financial_periods ||--o{ savings_contributions : contains
    financial_periods ||--o{ internal_transfers : contains
    transaction_categories ||--o{ transactions : classifies
    transaction_categories ||--o{ budgets : "budgeted as"
    savings_goals ||--o| wishlist_items : "dream goal"
    savings_goals ||--o{ savings_contributions : accumulates
    savings_goals ||--o{ internal_transfers : "moves via"
    transactions ||--o| internal_transfers : "transfer leg"
    transactions ||--o| savings_contributions : "savings leg"
    transactions ||--o| transactions : "reversal / correction"
```

Key identity decisions:

- **Single local owner**: `is_local_owner` (partial unique index) marks the one
  owner row resolved server-side. Google OAuth was removed and its unused
  `google_subject` column dropped. `email` is unique for profile purposes but is
  never used as the authentication key.
- **Dream identity**: a wishlist item, its `DREAM` savings goal and its
  `SAVINGS_DREAM` account are created together. `wishlist_items.id == wishlist_items.goal_id == savings_goals.id`,
  so `goalId` in savings APIs is also the wishlist item id used by the Day 1
  frontend. Big Savings and Emergency Fund goals are created once per user at
  bootstrap.
- **Bank account**: every user has exactly one `BANK` account. All transactions
  (including savings transfers) carry `account_id = bank account`; the two
  savings legs are recorded in `internal_transfers.from_account_id / to_account_id`.

## 3. Tables

Timestamps are `TIMESTAMP(3)` stored in UTC. Calendar dates (`*_date`) are
PostgreSQL `DATE` values representing the user's calendar day; they are never
shifted through a UTC timestamp conversion.

### 3.1 `users`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | UUID PK | `uuid()` |
| `is_local_owner` | BOOLEAN NOT NULL DEFAULT false | True for the single local owner; partial unique index |
| `email` | VARCHAR(320) UNIQUE NOT NULL | Profile/contact |
| `full_name` | VARCHAR(120) NOT NULL | |
| `college`, `course` | VARCHAR(160) NULL | Fictional profile fields |
| `currency` | VARCHAR(3) NOT NULL DEFAULT `'INR'` | CHECK `^[A-Z]{3}$`; only INR supported in this milestone |
| `timezone` | VARCHAR(64) NOT NULL DEFAULT `'Asia/Kolkata'` | Validated IANA name in service |
| `budget_alerts`, `goal_milestones`, `reduce_motion` | BOOLEAN NOT NULL | Notification/UI preferences |
| `created_at`, `updated_at` | TIMESTAMP(3) | |

### 3.2 `financial_accounts`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | UUID PK | |
| `user_id` | UUID FK → `users` | RESTRICT |
| `name` | VARCHAR(120) | e.g. `Primary Bank Account`, `Big Savings`, `Dream: <name>` |
| `type` | ENUM `AccountType` | `BANK`, `SAVINGS_DREAM`, `SAVINGS_BIG`, `SAVINGS_EMERGENCY` |
| `status` | ENUM `AccountStatus` | `ACTIVE`, `ARCHIVED` (archived when a dream is removed) |
| `currency` | VARCHAR(3) | CHECK format |
| `institution_label` | VARCHAR(160) NULL | Display-only fictional label |
| `created_at`, `updated_at` | TIMESTAMP(3) | |

Constraints: `UNIQUE (id, user_id)`; partial unique index
`financial_accounts_one_system_account_per_user (user_id, type) WHERE type IN ('BANK','SAVINGS_BIG','SAVINGS_EMERGENCY')`
so each user has exactly one bank, one Big Savings and one Emergency account.
Dream accounts are one-per-goal via `savings_goals.account_id UNIQUE`.

### 3.3 `financial_periods`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | UUID PK | |
| `user_id` | UUID FK → `users` | |
| `period_key` | VARCHAR(7) | `YYYY-MM` of the period start month, CHECK `^[0-9]{4}-(0[1-9]\|1[0-2])$` |
| `start_date` | DATE | Always day 4 (CHECK) |
| `end_date` | DATE | Always `start_date + 1 month − 1 day` = 3rd of next month (CHECK) |
| `opening_bank_balance_paise` | BIGINT NOT NULL | CHECK `>= 0`; manual snapshot, never edited by any API |
| `status` | ENUM `PeriodStatus` | `OPEN` or `CLOSED`; CHECK `closed_at` null iff OPEN |
| `closed_at` | TIMESTAMP(3) NULL | |
| `created_at`, `updated_at` | TIMESTAMP(3) | |

Constraints:

- `UNIQUE (user_id, period_key)`, `UNIQUE (user_id, start_date)`, `UNIQUE (id, user_id)`.
- CHECK `financial_periods_cycle_bounds` ties `period_key`, `start_date` and
  `end_date` together.
- `CREATE EXTENSION btree_gist` + `EXCLUDE USING gist (user_id WITH =, daterange(start_date, end_date, '[]') WITH &&)`
  named `financial_periods_no_overlap` forbids overlapping periods at the
  database level.

### 3.4 `transaction_categories`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | UUID PK | |
| `user_id` | UUID FK → `users` | Categories are owned per user |
| `slug` | VARCHAR(40) | Seeded: `zomato`, `canteen`, `shopping`, `travel`, `entertainment`, `miscellaneous`, `allowance`, `freelance`, `refund`, `gift`, `internal-transfer` |
| `name` | VARCHAR(60) | Display label |
| `kind` | ENUM `CategoryKind` | `EXPENSE`, `INCOME`, `TRANSFER` |
| `is_system` | BOOLEAN | True for seeded categories |
| `created_at` | TIMESTAMP(3) | |

Constraints: `UNIQUE (user_id, slug)`, `UNIQUE (id, user_id)`.

### 3.5 `transactions`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | UUID PK | |
| `user_id` | UUID FK → `users` | |
| `account_id` | UUID | Composite FK `(account_id, user_id)` → `financial_accounts(id, user_id)` |
| `period_id` | UUID | Composite FK `(period_id, user_id)` → `financial_periods(id, user_id)` |
| `category_id` | UUID | Composite FK `(category_id, user_id)` → `transaction_categories(id, user_id)` |
| `type` | ENUM `TransactionType` | `CREDIT`, `DEBIT`, `TRANSFER` |
| `status` | ENUM `TransactionStatus` | `POSTED`, `REVERSED`, `REVERSAL` |
| `amount_paise` | BIGINT NOT NULL | CHECK `> 0` |
| `description` | VARCHAR(240) | |
| `counterparty` | VARCHAR(120) | Sender for credits, merchant/recipient for debits, bucket/bank label for transfers |
| `transaction_date` | DATE | Calendar date; determines the financial period via the 4th-to-3rd rule |
| `transfer_direction` | ENUM `TransferDirection` NULL | `TO_SAVINGS` or `FROM_SAVINGS`; CHECK set iff `type = 'TRANSFER'` |
| `reversal_of_id` | UUID UNIQUE NULL | Self-FK to the original transaction; UNIQUE guarantees at most one reversal |
| `corrects_transaction_id` | UUID UNIQUE NULL | Self-FK from a replacement row to the corrected original; UNIQUE guarantees at most one correction |
| `idempotency_key` | VARCHAR(128) NULL | Copied from the request header for traceability |
| `created_at`, `updated_at` | TIMESTAMP(3) | |

Additional CHECKs: `transactions_no_self_reference`,
`transactions_reversal_or_correction_not_both`. Indexes cover
`(user_id, period_id, status)`, `(user_id, transaction_date)`,
`(user_id, category_id, status)`, `(user_id, type, status)`,
`(user_id, idempotency_key)`.

Status semantics: only `POSTED` rows enter balances, budgets and analytics.
`REVERSED` is the original after reversal; `REVERSAL` is the reversing entry.
Neither is ever deleted.

### 3.6 `budgets`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | UUID PK | |
| `user_id` | UUID FK → `users` | |
| `period_id` | UUID | Composite FK to `financial_periods(id, user_id)` |
| `category_id` | UUID | Composite FK to `transaction_categories(id, user_id)`; service requires `EXPENSE` kind |
| `limit_paise` | BIGINT | CHECK `> 0` |
| `created_at`, `updated_at` | TIMESTAMP(3) | |

Constraints: `UNIQUE (user_id, period_id, category_id)` — one budget per
category per period; `UNIQUE (id, user_id)`.

### 3.7 `savings_goals`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | UUID PK | For DREAM goals this equals the wishlist item id |
| `user_id` | UUID FK → `users` | |
| `account_id` | UUID UNIQUE | Composite FK `(account_id, user_id)` → `financial_accounts(id, user_id)`; 1:1 with a savings account |
| `bucket` | ENUM `SavingsBucket` | `DREAM`, `BIG`, `EMERGENCY` |
| `title` | VARCHAR(80) | Dream name or bucket label |
| `target_amount_paise` | BIGINT NULL | Nullable for BIG until configured, always NULL for EMERGENCY, always NOT NULL and > 0 for DREAM (CHECK `savings_goals_target_checks`) |
| `status` | ENUM `SavingsGoalStatus` | `ACTIVE`, `ACHIEVED`, `ARCHIVED` |
| `created_at`, `updated_at` | TIMESTAMP(3) | |

Constraints: partial unique index
`savings_goals_one_big_emergency_per_user (user_id, bucket) WHERE bucket IN ('BIG','EMERGENCY')`
(max one Big and one Emergency goal per user; Dreams are unlimited);
`UNIQUE (id, user_id)` and `UNIQUE (id, account_id, user_id)` for composite
contribution FKs; `UNIQUE (account_id, user_id)`.

### 3.8 `wishlist_items`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | UUID PK (no default) | Equals `goal_id` |
| `user_id` | UUID FK → `users` | |
| `goal_id` | UUID UNIQUE | Composite FK `(goal_id, user_id)` → `savings_goals(id, user_id)` |
| `name` | VARCHAR(80) | 2–52 chars validated by API |
| `price_paise` | BIGINT | CHECK `> 0` |
| `product_url` | VARCHAR(2048) NULL | API accepts `http://`/`https://` only; no server-side fetching |
| `artwork` | ENUM `WishlistArtwork` | `HEADPHONES`, `KEYBOARD`, `CAMERA`, `EARBUDS`, `LAMP`, `SNEAKERS`, `GENERIC` |
| `purchase_status` | ENUM `WishlistPurchaseStatus` | `SAVING`, `READY` (saved ≥ price), `PURCHASED` (reserved; no purchase flow in Day 2) |
| `purchased_at` | TIMESTAMP(3) NULL | CHECK consistent with `purchase_status` |
| `archived_at` | TIMESTAMP(3) NULL | Set when a dream is removed; `NULL` = active |
| `created_at`, `updated_at` | TIMESTAMP(3) | |

Partial unique index `wishlist_items_active_name_unique (user_id, lower(name)) WHERE archived_at IS NULL`
prevents duplicate active dream names per user, case-insensitively. The saved
balance is **not stored**; it is derived from `savings_contributions` for the
linked DREAM goal.

### 3.9 `savings_contributions`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | UUID PK | |
| `user_id` | UUID FK → `users` | |
| `account_id` | UUID | Part of composite FK `(goal_id, account_id, user_id)` → `savings_goals(id, account_id, user_id)` — guarantees the account really belongs to the goal and user |
| `goal_id` | UUID | |
| `period_id` | UUID | Composite FK to `financial_periods(id, user_id)` |
| `transaction_id` | UUID UNIQUE | Composite FK `(transaction_id, user_id)` → `transactions(id, user_id)` — the paired TRANSFER transaction |
| `kind` | ENUM `ContributionKind` | `CONTRIBUTION` or `WITHDRAWAL` |
| `amount_paise` | BIGINT | CHECK `> 0` |
| `contribution_date` | DATE | Calendar date of the movement |
| `note` | VARCHAR(240) | |
| `created_at` | TIMESTAMP(3) | Append-only |

Savings balance for a goal/account = `SUM(CONTRIBUTION) − SUM(WITHDRAWAL)`.
Bucket balances aggregate goals by `bucket` (Dream, Big, Emergency).

### 3.10 `internal_transfers`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | UUID PK | |
| `user_id` | UUID FK → `users` | |
| `transaction_id` | UUID UNIQUE | Composite FK to `transactions(id, user_id)` (the TRANSFER ledger row) |
| `contribution_id` | UUID UNIQUE | Composite FK to `savings_contributions(id, user_id)` |
| `period_id` | UUID | Composite FK to `financial_periods(id, user_id)` |
| `goal_id` | UUID | Composite FK to `savings_goals(id, user_id)` (the savings bucket affected) |
| `from_account_id`, `to_account_id` | UUID | Composite FKs to `financial_accounts(id, user_id)`; CHECK `from_account_id <> to_account_id` |
| `amount_paise` | BIGINT | CHECK `> 0` |
| `transfer_date` | DATE | |
| `reversal_of_transfer_id` | UUID UNIQUE NULL | Self-FK; set on transfer reversals |
| `created_at` | TIMESTAMP(3) | |

Every successful savings movement writes one TRANSFER transaction, one
contribution and one internal transfer inside one PostgreSQL transaction.

### 3.11 `audit_events`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | UUID PK | |
| `user_id` | UUID FK → `users` | |
| `action` | VARCHAR(64) | `TRANSACTION_CREATED`, `TRANSACTION_UPDATED`, `TRANSACTION_REVERSED`, `TRANSACTION_CORRECTED`, `SAVINGS_TRANSFER_CREATED`, `WISHLIST_ITEM_CREATED`, `WISHLIST_ITEM_UPDATED`, `WISHLIST_ITEM_REMOVED`, `BUDGET_CREATED`, `BUDGET_UPDATED`, `SAVINGS_TARGET_UPDATED`, `FINANCIAL_PERIOD_OPENED`, `FINANCIAL_PERIOD_CLOSED`, `USER_PROFILE_UPDATED` |
| `entity_type` | VARCHAR(40) | e.g. `TRANSACTION`, `INTERNAL_TRANSFER`, `WISHLIST_ITEM` |
| `entity_id` | UUID | |
| `metadata` | JSONB NULL | Minimal structured facts (ids, changed field names, reason, amount paise string) |
| `request_id` | VARCHAR(64) NULL | Correlation with structured request logs |
| `created_at` | TIMESTAMP(3) | |

Indexes: `(user_id, created_at)`, `(user_id, entity_type, entity_id)`. Audit
events are written in the same database transaction as the mutation they
describe; there is no HTTP endpoint exposing them in Day 2.

### 3.12 `idempotency_records`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | UUID PK | |
| `user_id` | UUID FK → `users` | |
| `scope` | VARCHAR(100) | e.g. `transactions.create`, `transactions.reverse:<id>`, `transactions.correct:<id>`, `savings.transfers.create`, `wishlist.delete:<id>` |
| `key` | VARCHAR(128) | Client `Idempotency-Key` header |
| `request_hash` | VARCHAR(64) | SHA-256 of canonical `{ scope, normalized payload }` |
| `status` | ENUM `IdempotencyStatus` | `IN_PROGRESS`, `COMPLETED`; CHECK a COMPLETED row has status code and response body |
| `response_status` | INTEGER NULL | Stored HTTP status |
| `response_body` | JSONB NULL | Stored `data` payload (money already as strings) |
| `resource_id` | VARCHAR(64) NULL | Created resource id |
| `created_at`, `completed_at` | TIMESTAMP(3) | |

Constraints: `UNIQUE (user_id, scope, key)`. The claim is inserted with
`INSERT ... ON CONFLICT DO NOTHING` inside the same transaction as the
financial write, so a failed/rolled-back request releases its key and a
concurrent duplicate waits for commit and replays the stored response.

## 4. Referential actions and deletion rules

- All FKs are `ON DELETE RESTRICT`. There are no HTTP delete endpoints for
  transactions, periods, budgets, contributions or transfers.
- Wishlist removal archives the wishlist item, its savings goal and its savings
  account (`ARCHIVED`, `archived_at`). Rows and history stay in the database.
- Archived savings accounts reject new contributions and transfer reversals.
- Deleting a user is intentionally not exposed and would require an explicit
  data-deletion design (planned after authentication); the FKs prevent
  accidental orphaning.

## 5. Where invariants are enforced

| Invariant | Database | Service layer |
| --- | --- | --- |
| Amounts positive, limits positive | CHECK constraints | Zod + BigInt parsing |
| Transfer source ≠ destination | CHECK `internal_transfers_distinct_accounts` | Account resolution from server-side bank/bucket records; the API never accepts arbitrary account ids |
| Transfer rows have a direction; credits/debits do not | CHECK `transactions_transfer_direction_matches_type` | Transaction engine |
| One reversal / one correction per original | UNIQUE `reversal_of_id`, `corrects_transaction_id` | Status check `POSTED` + `SELECT … FOR UPDATE` on the original row |
| Savings balance never negative | Derived from contribution rows; reversal check | `SELECT … FOR UPDATE` on bank + savings accounts; `INSUFFICIENT_SAVINGS_BALANCE` / `INSUFFICIENT_BANK_BALANCE` |
| Dream contributions never exceed price; Big never exceeds target | Target checks in DB | Goal cap checks under account row locks; `EXCEEDS_GOAL_REMAINING` / `SAVINGS_GOAL_FULLY_FUNDED` |
| One budget per category per period | UNIQUE `(user_id, period_id, category_id)` | Pre-check + `P2002` mapping + budget row lock for concurrent debits |
| Periods never overlap | Unique keys + `financial_periods_no_overlap` exclusion | Deterministic bounds from `periodKey` |
| Opening balance never edited | No update path in API; non-negative CHECK | Immutable period service; no PATCH/PUT route |
| Category/type compatibility (debit→EXPENSE, credit→INCOME, transfer→TRANSFER) | — (reversal rows intentionally keep the original category) | `resolveCategoryForType`, internal-transfer category lookup |
| One bank/Big/Emergency account per user | Partial unique index | Bootstrap user service |
| Active wishlist names unique per user | Partial unique index on `(user_id, lower(name))` | Case-insensitive pre-check + `P2002` mapping |
| Cross-user isolation | Composite `(id, user_id)` FKs on every owned relation | Every repository query filters by `userId`; controllers never accept a userId from the request |

## 6. Fictional demo seed

`backend/prisma/seed.ts` seeds one fictional user (`aarav.mehta@example.com`)
and refuses to run if that user already exists. It is the only seed in the
repository and contains invented data only (`example.com` links, fictional
merchants and amounts).

Seed construction:

1. `bootstrapUser` creates categories, the `Student Savings Account` bank
   account (`Demo Bank · Fictional`), Big Savings and Emergency Fund goals.
2. Periods `2026-07` … `2026-12` are opened with manual opening snapshots:
   Jul ₹25,200 · Aug ₹18,700 · Sep ₹12,500 · Oct ₹19,650 · Nov ₹29,950 · Dec ₹36,900.
3. Four wishlist dreams create their DREAM goals/accounts and the Big Savings
   target is set to ₹60,000.
4. September–December budgets are created for the six expense categories:
   Zomato ₹2,500 · Canteen ₹3,000 · Shopping ₹5,000 · Travel ₹2,000 ·
   Entertainment ₹1,500 · Miscellaneous ₹2,500.
5. All fictional credits/debits and the 31 savings contribution/withdrawal
   records are inserted in one transaction; each contribution creates its
   TRANSFER transaction and internal transfer row.
6. July and August 2026 are **closed pre-history periods**. They exist so the
   fictional July/August savings contributions (₹6,500 and ₹6,200; cumulative
   ₹12,700) reference valid periods and chain into September's opening balance
   (₹18,700 − ₹6,200 = ₹12,500; ₹25,200 − ₹6,500 = ₹18,700). They contain no
   credit/debit transactions, so API analytics for those two pre-history periods
   shows ₹0 credits/debits rather than the static illustrative values in the
   Day 1 mock trend. From September onward the ledger reconciles identically.
7. The seed verifies the reconciliation table through the same ledger functions
   used by the API before reporting success:

| Period | Opening | Credits | Debits | Net savings | Closing bank |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2026-07 (pre-history, closed) | 25,200.00 | 0.00 | 0.00 | 6,500.00 | 18,700.00 |
| 2026-08 (pre-history, closed) | 18,700.00 | 0.00 | 0.00 | 6,200.00 | 12,500.00 |
| 2026-09 | 12,500.00 | 25,000.00 | 10,450.00 | 7,400.00 | 19,650.00 |
| 2026-10 | 19,650.00 | 29,800.00 | 12,600.00 | 6,900.00 | 29,950.00 |
| 2026-11 | 29,950.00 | 32,450.00 | 14,300.00 | 11,200.00 | 36,900.00 |
| 2026-12 | 36,900.00 | 33,920.00 | 12,110.00 | 9,000.00 | **49,710.00** |

Savings buckets after seeding (as of 19 Dec 2026): Dream ₹12,400.00
(Sony ₹6,800 · Keychron ₹3,200 · Instax ₹1,600 · Earbuds ₹800), Big
₹16,500.00 (target ₹60,000), Emergency ₹18,300.00 (contributions ₹20,300 −
withdrawal ₹2,000). Total savings **₹47,200.00**. Total money = bank
₹49,710.00 + savings ₹47,200.00 = **₹96,910.00**.

## 7. Migrations, tooling and backups

- `backend/prisma/migrations/20261220042625_init/migration.sql` contains the
  generated DDL followed by hand-reviewed CHECK constraints, partial unique
  indexes and the `btree_gist` exclusion constraint. Future schema changes must
  use `prisma migrate dev --create-only`, be reviewed, and preserve these
  constraints (Prisma's schema DSL cannot express them, so an unreviewed
  auto-generated migration may try to drop them).
- Commands (run from `backend/`): `npm run db:generate`, `npm run db:deploy`,
  `npm run db:migrate`, `npm run db:seed`, `npm run db:status`.
- Tests run against an isolated `*_test` database (`TEST_DATABASE_URL`) and
  apply migrations automatically; `tests/helpers/test-env.ts` and
  `tests/global-setup.ts` refuse non-test database names, non-loopback hosts
  and non-test `NODE_ENV`.
- Backups: use `pg_dump` against the local database and store output **outside
  the repository** (for example `~/financer-backups/`). `.gitignore` already
  blocks `backups/`, `*.dump`, `*.sql.gz`, `*.backup` and local exports. Never
  place dumps or real financial data in Git.
