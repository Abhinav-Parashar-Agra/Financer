# Financer Financial Rules

> Status: Sections 1–11 describe the Day 1 frontend implementation, which still runs in demo mode against fictional in-memory data. **Day 2 adds the authoritative backend implementation** in `backend/` — see [Section 12](#12-day-2--authoritative-backend-rules) for the server-side rules, exact formulas, threshold differences, reversal/correction semantics and verified demo reconciliation. Where this document's Day 1 text and Section 12 differ, Section 12 is authoritative for the backend and the difference is listed explicitly.

## 1. Money representation

- All amounts are stored and calculated as **integer paise** (`1 rupee = 100 paise`). No financial total uses floating-point arithmetic.
- User input is accepted as rupee text (whole rupees, optional commas/`₹`, up to two decimal places). `parseAmountToPaise` splits the whole and fractional parts and constructs the integer directly (`19.99 → 1999`).
- Malformed inputs, negative values, more than two decimals and zero are rejected.
- The demo UI limits a single amount to **₹1,00,00,000** (`1_00_00_000 * 100` paise) to keep safe-integer arithmetic comfortable.
- Display uses the `en-IN` locale (Indian digit grouping, e.g. `₹12,40,000`). Balances show `.00` on hero/summary surfaces; compact chart axes use `₹34k`, `₹1.2L`, etc.
- Demo timestamps are stored as ISO strings with the `+05:30` offset and displayed in `Asia/Kolkata`.

## 2. Financial periods

- The financial cycle **starts on the 4th** of each month and ends on the **3rd** of the next month.
- Period ids use `YYYY-MM` of the month in which the period starts. Examples:

| Calendar date | Period id | Period range |
| --- | --- | --- |
| 3 Dec 2026 | `2026-11` | 4 Nov – 3 Dec 2026 |
| 4 Dec 2026 | `2026-12` | 4 Dec 2026 – 3 Jan 2027 |
| 3 Jan 2027 | `2026-12` | 4 Dec 2026 – 3 Jan 2027 |
| 4 Jan 2027 | `2027-01` | 4 Jan – 3 Feb 2027 |

- The function `periodIdForDateString` implements this rule; `financialPeriodIdForDate` applies it to a JS Date's local calendar day.
- The demo contains four selectable periods: **September, October, November and December 2026** (`2026-09` … `2026-12`). The current demo period is `2026-12` anchored to 19 December 2026.
- **Historical periods are independent.** Each has its own opening bank snapshot and ledger. Adding a credit or debit to an older demo period recalculates that period's totals, closing balance, budgets and analytics; later periods keep their own fixed opening snapshots and are not rewritten.

## 3. Transaction types

| Type | Direction | Counts as income/expense? | Notes |
| --- | --- | --- | --- |
| `credit` | Money in | Yes — income (credits total) | Categories: allowance, freelance, refund, gift |
| `debit` | Money out | Yes — expenditure (debits total) | Categories: Zomato, Canteen, Shopping, Travel, Entertainment, Miscellaneous; counts against that category's budget |
| `transfer` | Internal movement between the user's bank and a savings bucket (in either direction) | **No** | Category is always `internal-transfer`; carries a `transfer: { bucket, direction, goalId? }` reference |

Every transaction stores: id, type, positive `amountPaise`, category, description, counterparty (sender for credits, merchant/recipient for debits, bucket/bank label for transfers), `occurredAt`, `periodId`, `accountId`, optional `transfer`, and `createdAt`.

Additional records keep internal movements explicit:

- `SavingsContribution` — a contribution or withdrawal affecting one bucket (`kind: 'contribution' | 'withdrawal'`) with optional dream `goalId`, note and period.
- `Transfer` — a paired ledger record (`from`, `to`, `amountPaise`, `transactionId`, `contributionId`, optional `goalId`).
- Each savings contribution/withdrawal creates **all three** records together: contribution record, transfer record and transfer transaction.

## 4. Opening balance snapshot and bank balance

### 4.1 Opening snapshot

`OpeningBalance` is a fixed snapshot at the start of each financial period for the fictional bank account. It is stored separately from transactions and is never derived from the live balance.

### 4.2 Period totals

For a period's transactions:

- `creditsPaise` = sum of `credit` amounts.
- `debitsPaise` = sum of `debit` amounts.
- `transfersToSavingsPaise` = sum of `transfer` amounts moving from bank to savings (`direction: 'to-savings'`).
- `transfersFromSavingsPaise` = sum of `transfer` amounts moving from savings back to the bank (`direction: 'from-savings'`).
- `netTransfersPaise` = transfersToSavings − transfersFromSavings.

Transfers are excluded from credits and debits in every selector, budget, chart and analytics calculation.

### 4.3 Bank balance equation

```text
bankBalance(period) =
    openingBankSnapshot(period)
  + credits(period)
  − debits(period)
  − transfersToSavings(period)
  + transfersFromSavings(period)
```

Equivalently:

```text
bankBalance = opening + credits − debits − netTransfers
```

Without any internal transfers, this reduces exactly to the base rule **current balance = opening balance + credits − debits**. The transfer legs are included so moving money to savings reduces the bank balance while increasing savings by the same amount, leaving total money unchanged.

- **Current bank balance** shown in the UI is the closing bank balance of the latest demo period (`2026-12`).
- Viewing an earlier period on the Dashboard shows that period's closing bank balance and a `historical period` badge.

### 4.4 Total balance

```text
totalBalance = bankBalance(period) + totalSavings(current)
```

Savings balances always show their current standing across all periods, even when a historical period is selected on the Dashboard; the surrounding copy states this.

## 5. Savings buckets

Three buckets are independent and never merged:

### 5.1 Dream Savings (`dream`)

- Holds allocations toward active wishlist goals (`WishlistItem`).
- Each wishlist item stores `pricePaise`, `savedPaise`, optional `productUrl`, built-in `artwork`, and `purchaseStatus: 'saving' | 'ready' | 'purchased'`.
- `bucketBalance.dream = sum(savedPaise of wishlist items where purchaseStatus !== 'purchased')`.
- Display status: `purchased` if purchased; `ready` when `savedPaise >= pricePaise`; `almost` when funding ≥ 75% else `saving` (the stored status remains `saving`/`ready`/`purchased`).
- A contribution must reference an existing dream; it cannot exceed `price − saved`. On reaching the price, status becomes `ready` and a milestone notification is sent when Dream funded milestones is enabled.
- Removing a dream with `savedPaise > 0` records a withdrawal from Dream Savings tied to that goal and a bank transfer back, so the money returns to the bank as an internal transfer. Removing an unfunded dream moves no money.
- `getDreamContributionHistory` filters contribution records by `goalId`, giving each dream its own history.

### 5.2 Big Savings (`big`)

- A single goal (`goals` entry `big-savings`) with an editable `targetPaise` (demo default ₹60,000).
- Current balance = sum of contributions minus withdrawals for bucket `big` (withdrawals are not currently offered in the UI).
- A contribution cannot exceed the remaining amount to target or the available bank balance.
- The target can be changed at any time as long as the new target is **strictly above** the amount already saved. Progress = `min(current / target, 1)`.
- The pace card computes average contribution per period = all-time contributions ÷ number of distinct periods with history, then estimates periods left = remaining ÷ average per period (rounded up). This is explicitly illustrative, not a scheduled payment.

### 5.3 Emergency Fund (`emergency`)

- A single goal (`emergency-fund`) with `targetPaise: null`. **There is no target and no deadline.**
- Current balance = contributions − withdrawals for bucket `emergency`.
- Withdrawals cannot exceed the current Emergency Fund balance and require a short reason/note.
- Total contributions and total withdrawals are displayed separately.
- A withdrawal creates a `transfer` transaction from `emergency` to `bank`, increasing bank balance and reducing Emergency Fund without touching spending totals.

### 5.4 Savings movement restrictions

- New contributions and withdrawals are accepted **only for the current demo period** (dates between the current period start and 19 December 2026 inclusive). This prevents a back-dated transfer from changing current bucket balances while leaving later opening snapshots fixed.
- Contributions require sufficient current bank balance; dream and Big Savings contributions also require sufficient remaining goal amount.
- Transfers entered through the Add Transaction dialog follow the same rules; the Transfer type is disabled when a historical period is selected.
- Withdrawals move money from Emergency Fund back to the bank. Dream removal uses its own withdrawal record on today's demo date.
- Savings movements never change credits, debits or budget spending.

## 6. Budgets

- Budgets are per category **per financial period**. The demo seeds the same plan for all four periods:

| Category | Monthly limit |
| --- | --- |
| Zomato | ₹2,500 |
| Canteen | ₹3,000 |
| Shopping | ₹5,000 |
| Travel | ₹2,000 |
| Entertainment | ₹1,500 |
| Miscellaneous | ₹2,500 |

- **Spent** for a category = sum of `debit` transactions in that period with that category. Credits do not offset spending; transfers are excluded.

### 6.1 Status thresholds

| Status | Condition | UI label |
| --- | --- | --- |
| `normal` | spent / limit < 0.75 | On track |
| `approaching` | 0.75 ≤ ratio < 1 | Watch |
| `exhausted` | spent = limit exactly | Limit reached |
| `overspent` | spent > limit | Over budget |

`remainingPaise = limit − spent` may be negative when overspent. Ratio is reported un-clamped (e.g. `116% used`) while bars clamp visually at 100%.

### 6.2 Warnings and blocking

- Financer **never blocks** a debit for budget reasons. The transaction is recorded first; the user is warned.
- After adding a debit, the category's status before and after is compared. A warning is generated when the status rank increases and the new status is not `normal` (`normal < approaching < exhausted < overspent`). This catches crossings at 75%, 100%, and over-limit.
- Warning copy:
  - approaching: “`Category` is nearing its limit” with percentage used and amount left.
  - exhausted: “`Category` budget is fully used” with the limit and a note that new spending will be flagged.
  - overspent: “`Category` is over budget” with the amount over and confirmation the transaction was still accepted.
- If **Notifications → Budget warnings** is on, the warning is pushed as a toast and a bell notification linking to Budgets. When off, the debit succeeds without a budget warning toast/notification.
- Adding a debit while already overspent does not repeat a crossing warning unless the status rank rose.
- Adjusting a budget limit is always allowed with a positive amount. Lowering a limit below what is already spent immediately produces an `overspent` state; the adjust dialog previews the resulting state. Setting exactly the spent amount previews `exhausted`.
- Adjusting a budget does not create a transaction or notification by itself; the cards and snapshots recalculate live.

## 7. Wishlist / Dream Board

- Fields: name, price, saved amount, optional product URL, built-in artwork choice, purchase status, created date, optional purchased date.
- Create: name 2–52 characters (case-insensitive duplicate names rejected), price > 0, optional URL must be `http://` or `https://`; saved starts at 0.
- Edit: same validation; if the new price is at or below `savedPaise`, the stored status becomes `ready` (unless already `purchased`).
- External links open in a new tab with `target="_blank"` and `rel="noopener noreferrer"`. Demo links use `example.com`; there is no scraping, price sync, cart sync or remote image fetching.
- Artwork is selected from seven locally rendered SVG scenes; all product images are placeholders.

## 8. Analytics definitions

- **Monthly trend:** six points, July–December 2026. July and August are seeded historical summaries; September–December are computed from live ledger transactions and contributions so edits are reflected. Each point carries `creditsPaise`, `debitsPaise`, `savingsAddedPaise` (net transfers), `savingsBalancePaise` (running total from zero at the start of July) and `isCurrent`.
- **Average spending:** arithmetic mean of debits across the selected trend range (6 or 3 periods), rounded to the nearest paise for display.
- **Net cash flow:** `credits − debits` for the selected period.
- **Savings rate (period):** `netTransfersPaise / creditsPaise`; displayed as `—` when credits are zero.
- **Kept after spending:** `netCashFlow / credits`.
- **Category-wise spending / top categories:** debits by category for the selected period, sorted descending; share = category amount ÷ total debits.
- **Budget utilisation:** the same budget progress list used on Dashboard and Budgets for the selected period.
- **Range filters:** trend charts and the average-spending KPI follow the Analytics range control (6 or 3 periods). Category, top-spending, budget, net cash flow and savings-rate cards follow the selected financial period from the top-bar selector. The page copy states this distinction.
- **PDF report:** not implemented. The card is a disabled placeholder with no fake download.

## 9. Validation layers

| Layer | Examples |
| --- | --- |
| UI schema (Zod + React Hook Form) | Required fields, max lengths, amount format/precision, URL scheme, note length, date presence |
| Domain guards in `FinanceProvider` | Bank balance sufficiency, goal remaining cap, fully funded check, date within current/historical period, future-date rejection, target above saved balance, duplicate dream name, withdrawal cap, positive integer paise |
| Component guards | Disabled submit when nothing can be contributed/withdrawn; Transfer disabled for historical periods; Add money disabled for fully funded dreams |

When the backend arrives it must validate every input again, enforce account ownership, recompute totals from authoritative records, and reject tampered amounts or cross-account transfers.

## 10. Demo dataset reconciliation

The fictional demo state reconciles exactly. Values are in Indian rupees.

### 10.1 Bank ledger by period

| Period | Opening | Credits | Debits | Net moved to savings | Closing bank balance |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sep 2026 (4 Sep – 3 Oct) | 12,500 | 25,000 | 10,450 | 7,400 | 19,650 |
| Oct 2026 (4 Oct – 3 Nov) | 19,650 | 29,800 | 12,600 | 6,900 | 29,950 |
| Nov 2026 (4 Nov – 3 Dec) | 29,950 | 32,450 | 14,300 | 11,200 | 36,900 |
| Dec 2026 (4 Dec – 3 Jan) | 36,900 | 33,920 | 12,110 | 9,000 | **49,710** |

- October's net savings is 8,900 contributed − 2,000 withdrawn = 6,900.
- Each period's closing balance equals the next period's opening snapshot.
- Closing formula example (December): `36,900 + 33,920 − 12,110 − 9,000 = 49,710`.

### 10.2 Savings buckets (as of 19 December 2026)

| Bucket | Detail | Balance |
| --- | --- | ---: |
| Dream Savings | Sony WH-1000XM5 ₹6,800 + Keychron K2 ₹3,200 + Instax Mini 12 ₹1,600 + Earbuds ₹800 | 12,400 |
| Big Savings | Contributions since July 2026; target ₹60,000 | 16,500 |
| Emergency Fund | Contributions ₹20,300 − withdrawals ₹2,000 (clinic visit, Oct 2026) | 18,300 |
| **Total savings** | | **47,200** |

Total money = bank ₹49,710 + savings ₹47,200 = **₹96,910**.

### 10.3 Current-period budgets (December 2026)

| Category | Spent | Limit | Ratio | State |
| --- | ---: | ---: | ---: | --- |
| Zomato | 2,050 | 2,500 | 82% | Watch (approaching) |
| Canteen | 1,740 | 3,000 | 58% | On track |
| Shopping | 3,600 | 5,000 | 72% | On track |
| Travel | 2,000 | 2,000 | 100% | Limit reached (exhausted) |
| Entertainment | 1,740 | 1,500 | 116% | Over budget (overspent) |
| Miscellaneous | 980 | 2,500 | 39% | On track |
| **Total** | **12,110** | **16,500** | **73%** | |

Current period entries: 3 credits, 26 debits and 9 internal transfers (38 total before any edits).

### 10.4 Monthly trend seed (Analytics)

| Period | Credits | Debits | Net savings added | Closing savings balance |
| --- | ---: | ---: | ---: | ---: |
| Jul 2026 | 25,000 | 9,800 | 6,500 | 6,500 |
| Aug 2026 | 26,200 | 10,650 | 6,200 | 12,700 |
| Sep 2026 | 25,000 | 10,450 | 7,400 | 20,100 |
| Oct 2026 | 29,800 | 12,600 | 6,900 | 27,000 |
| Nov 2026 | 32,450 | 14,300 | 11,200 | 38,200 |
| Dec 2026 | 33,920 | 12,110 | 9,000 | 47,200 |

September–December trend values are computed live from the ledger, so the table represents the untouched seed state.

## 11. Future backend invariants

The backend milestone should preserve and strengthen these invariants:

1. Integer minor-unit storage in PostgreSQL (for example `BIGINT` paise or `NUMERIC(14,0)`), never floating point.
2. Period id and opening snapshots computed deterministically from the cycle-start rule; edits to historical periods must either preserve independent snapshots or cascade through an explicit, audited recomputation policy.
3. Ledger entries immutable or corrected via reversing entries; transfers represented with explicit legs so both bank and bucket balances reconcile.
4. Per-user/per-account ownership checks on every read and write; no cross-account leakage through IDs, search or analytics.
5. Server-side budget evaluation and warnings; debits still accepted when over budget.
6. Transactional writes: contribution + transfer + ledger entry + goal update succeed or fail together (database transaction).
7. Idempotency keys for create operations to avoid duplicates on retries.
8. Server-authoritative timestamps, timezone handling and period assignment.
9. Export/delete/backup flows added only with authentication, local-first defaults and clear privacy documentation.

---

## 12. Day 2 — authoritative backend rules

The backend in `backend/` implements these rules authoritatively. The frontend remains on its Day 1 demo engine until the Day 3 integration is approved; both use the same integer-paise model and 4th-to-3rd period cycle.

### 12.1 Money

- Storage: PostgreSQL `BIGINT` integer paise. JavaScript internals: `BigInt`. No monetary value ever passes through `parseFloat`, `Number` arithmetic or PostgreSQL floating types.
- API input: **decimal string only**, for example `"1250.50"`, `"0.01"`, `"999999.99"`. No currency symbols, commas, spaces, signs or exponent notation. More than two decimal places is rejected (`TOO_MANY_DECIMALS`) — the backend never rounds. Zero is rejected for transactions/contributions/targets/budgets/prices; allowed for opening balances.
- API output: canonical decimal string with exactly two decimals (`"1250.50"`, negative balances `"-50.00"`). `BigInt` is never serialized directly; serializers format every amount.
- Configurable maximum: `MAX_AMOUNT_RUPEES` (default `10000000` = ₹1,00,00,000 = `1_000_000_000` paise). Applies to every money input.
- Worked examples verified by tests: `"100.00"` → `10000n`, `"0.01"` → `1n`, `"999999.99"` → `99999999n`, `"1250.50"` round-trips unchanged.

### 12.2 Financial periods and dates

- Period key `YYYY-MM` identifies the period starting on the 4th of that month and ending on the 3rd of the next month (`periodBounds`). Examples: `2026-12` = 2026-12-04 → 2027-01-03; `2026-01` = 2026-01-04 → 2026-02-03; `2024-02` (leap year) = 2024-02-04 → 2024-03-03.
- Calendar date assignment (`periodKeyForDate`): days 1–3 belong to the previous month's period, days 4–31 to the current month's period. `2027-01-03 → 2026-12`, `2027-01-04 → 2027-01`, `2026-12-04 → 2026-12`.
- Calendar dates are stored as PostgreSQL `DATE` and handled as validated `YYYY-MM-DD` strings using UTC-only date construction; no server-timezone conversion can shift a transaction to another day.
- "Today" for future-date checks, current-period resolution and savings-movement restrictions is computed in the **user's configured IANA timezone** (default `Asia/Kolkata`), never the server timezone or UTC date. Example: instant `2026-12-31T19:00Z` is `2027-01-01` in `Asia/Kolkata` and `2026-12-31` in `UTC`.
- Each period has a unique `(userId, periodKey)` and `(userId, startDate)`; CHECK constraints enforce day-4 start, next-month day-3 end and `opening_bank_balance_paise >= 0`; a GiST exclusion constraint (`financial_periods_no_overlap`) makes overlaps impossible at the database level.
- Opening balance is entered when the period is opened, requires an explicit decimal string (zero allowed), and is **immutable**: there is no update endpoint; `PATCH/PUT/DELETE /financial-periods/:id` return `405`.
- Periods are `OPEN` until closed via `POST /financial-periods/:id/close` (records `closedAt` and an audit event). Closing twice returns `409 PERIOD_ALREADY_CLOSED`. Closed periods remain fully readable and cannot be reopened or have their opening balance/budgets changed.
- Ordinary mutations (posting credits/debits, metadata edits, budget creation/adjustment, savings movements) are rejected with `409 PERIOD_CLOSED` in a closed period. **Audited reversal and correction are the only permitted changes to closed-period history** (Section 12.6).
- Ledger entries are dated `transaction_date` and stamped by the server; clients cannot choose `periodId` — it is derived from the date.

### 12.3 Bank balance

For one financial period, using only `POSTED` transactions:

```text
bankBalance = openingBankBalance
            + Σ credits
            − Σ debits
            − Σ transfers from bank to savings
            + Σ transfers from savings to bank
```

`netTransfers = transfersToSavings − transfersFromSavings`. Transfers never enter credits, debits, budgets or spending analytics. `REVERSED` originals and `REVERSAL` entries are excluded from every total.

- Negative projected bank balances are allowed and flagged: the transaction is still recorded, the response has `bankBalance.balance` as a negative string, `bankBalance.isNegative = true` and `warnings[0].code = "NEGATIVE_BANK_BALANCE"`. Example: opening ₹100.00, debit ₹150.00 → accepted, balance `"-50.00"`, flagged.
- Credits and debits are allowed in any `OPEN` period (including historical ones); later periods keep their own opening snapshots and are not rewritten. Example: adding a ₹500.00 credit dated 2026-11-15 to an open November period changes November's closing balance only; December's opening snapshot stays ₹36,900.00-equivalent.
- **Current bank balance** shown on the dashboard for a period is that period's computed closing balance. Savings buckets in the dashboard/analytics are current standing across all periods (same convention as Day 1); `totalBalance = bankBalance(selected period) + totalSavings(current)`.

### 12.4 Budgets and warning thresholds (backend)

A budget is one positive limit per `(user, period, expense category)`. `spent` is the sum of `POSTED` `DEBIT` transactions of that category in that period — credits, transfers, reversed debits and reversal entries are excluded. Budget creation/adjustment recomputes `spent` immediately (creating or lowering a budget below existing spending shows `overspent`).

Thresholds use **exact BigInt cross-multiplication** (no floating-point boundary error):

| Condition (integer arithmetic) | `warningLevel` | `status` | Notification meaning |
| --- | --- | --- | --- |
| `spent × 100 < limit × 70` | `none` | `normal` | On track |
| `spent × 100 ≥ limit × 70` and `< limit × 90` | `informational` | `approaching` | Informational notification |
| `spent × 100 ≥ limit × 90` and `spent < limit` | `warning` | `approaching` | Warning |
| `spent = limit` | `exhausted` | `exhausted` | Budget exhausted |
| `spent > limit` | `overspending` | `overspent` | Overspending notification |

- Worked boundary tests (limit ₹100.00): 69 → `none`; 70 → `informational`; 89 → `informational`; 90 → `warning`; 99 → `warning`; 100 → `exhausted`; 101 → `overspending`.
- Non-round boundary example (limit ₹600.00): ₹419.99 → `none`; ₹420.00 (exactly 70%) → `informational`; ₹539.99 → `informational`; ₹540.00 (exactly 90%) → `warning`; ₹599.99 → `warning`; ₹600.00 → `exhausted`; ₹600.01 → `overspending`.
- Response fields: `limit`, `spent`, `remaining` (may be negative), `percentageUsed` and `ratio` (display-only numbers computed from integer basis points, truncated), `overspentBy`, `status`, `warningLevel`, `warning: { level, title, message } | null`.
- **Over-budget debits are always accepted and recorded.** The response returns the transaction plus the resulting budget state; no budget check can reject a debit.
- **Difference from Day 1 frontend:** the Day 1 UI defines `approaching` at ≥ 75% and emits crossing warnings at 75% / 100% / over. The Day 2 contract explicitly specifies 70% / 90% / 100% / above 100%. The backend therefore reports `warningLevel` on the 70/90/100 scale and keeps the existing four-value `status` with `approaching` starting at 70%. The Day 1 frontend is unchanged today; Day 3 should drive warnings from `warningLevel` (or copy updates) as documented in `docs/API_CONTRACT.md`.
- Concurrency: debits lock the matching budget row (`SELECT … FOR UPDATE`) before insert and compute spending in the same transaction, so two simultaneous debits against one budget return sequential, authoritative states (`60.00` then `120.00` for two ₹60 debits under a ₹100 limit) rather than a stale snapshot.

### 12.5 Savings engine

Three independent buckets, each backed by its own `SAVINGS_*` account and `SavingsGoal`:

- **DREAM** — one goal/account per wishlist dream (asset target = wishlist `price`). Contributions are capped at `price − saved`. Reaching `price` sets wishlist `purchaseStatus = READY` and goal `ACHIEVED`; a withdrawal below the price returns them to `SAVING` / `ACTIVE`. `wishlist_items.id == goalId`.
- **BIG** — single goal/account. Target must be configured via `PATCH /savings/goals/:id` (strictly above the saved balance). Without a target, contributions fail `409 SAVINGS_TARGET_NOT_SET`. Contributions are capped at `target − saved` (`EXCEEDS_GOAL_REMAINING`); reaching it sets `ACHIEVED`; further contributions fail `SAVINGS_GOAL_FULLY_FUNDED`. Lowering the target to/below saved fails `SAVINGS_TARGET_BELOW_BALANCE`.
- **EMERGENCY** — single goal/account with no target (`target = null`). Contributions are uncapped by any target; withdrawals require a note of at least 3 characters and cannot exceed the bucket balance (`INSUFFICIENT_SAVINGS_BALANCE`).

Every contribution or withdrawal is one atomic database transaction creating:

1. a `TRANSFER` transaction (`status = POSTED`, category `internal-transfer`, `transferDirection = TO_SAVINGS | FROM_SAVINGS`),
2. a `SavingsContribution` (`CONTRIBUTION | WITHDRAWAL`, positive amount, goal/account/period),
3. an `InternalTransfer` linking source and destination accounts (never equal),
4. goal/wishlist status reconciliation, and
5. an audit event.

Bucket balance = `Σ CONTRIBUTION − Σ WITHDRAWAL` from contribution rows, never from expense transactions. **Money conservation:** a transfer changes bank balance by `±amount` and the bucket balance by `∓amount`; `bank + totalSavings` is unchanged. Example: opening ₹6,000.00, contribute ₹1,000.00 to Big Savings → bank `"5000.00"`, Big Savings `"1000.00"`, total `"6000.00"`, credits/debits/budgets unchanged.

Movement rules:

- New savings transfers (contributions/withdrawals), dream removals with saved balance, and transfer reversals involving new money must use the user's **current financial period** (the period containing today in the user's timezone), which must exist (`CURRENT_PERIOD_NOT_FOUND`) and be `OPEN` (`PERIOD_CLOSED`). The movement date may be any date inside that current period up to today (future dates fail `DATE_IN_FUTURE`; other periods fail `SAVINGS_MOVEMENT_OUTSIDE_CURRENT_PERIOD`).
- Contributions require sufficient bank balance in the current period (`INSUFFICIENT_BANK_BALANCE`) and, for Dream/Big, sufficient remaining goal room.
- Withdrawals require sufficient bucket balance (`INSUFFICIENT_SAVINGS_BALANCE`); Dream and Big withdrawals also require a note of at least 3 characters.
- **Dream removal** (`DELETE /wishlist/:id`, idempotency key required): if saved balance > 0, a `FROM_SAVINGS` refund transfer is created first, then the wishlist item, goal and savings account are archived; if saved balance is 0, they are archived without money movement. History rows remain. Archived goals/accounts reject new contributions (`SAVINGS_GOAL_NOT_ACTIVE` / `SAVINGS_ACCOUNT_ARCHIVED`) and cannot be reversed (`SAVINGS_ACCOUNT_ARCHIVED`).
- Concurrency: bank account, savings account (and goal) rows are locked with `SELECT … FOR UPDATE` in deterministic order inside the transaction, so two simultaneous ₹400 contributions against ₹500 cannot both succeed and two simultaneous ₹400 withdrawals from a ₹500 bucket cannot both succeed. Dream/Big goal caps are checked under the same locks.
- Reversal of a transfer flips direction: reversing a contribution creates a reversal TRANSFER (`FROM_SAVINGS`), a `WITHDRAWAL` contribution, a reversal internal transfer and restores wishlist/goal status; reversing a withdrawal creates a `TO_SAVINGS` reversal contribution. Reversing a contribution requires `savingsBalance ≥ amount` (otherwise `INSUFFICIENT_SAVINGS_BALANCE`); reversing a withdrawal requires the original period's bank balance `≥ amount` (otherwise `INSUFFICIENT_BANK_BALANCE`).

### 12.6 Transactions, editing, reversal and correction

- **Create** (`POST /transactions`, `Idempotency-Key` required): `credit` requires an `INCOME` category; `debit` requires an `EXPENSE` category. Description 2–200 chars, counterparty 2–100 chars, date valid and not in the future, period must exist and be `OPEN`, category must exist for the user. The server derives the period from the date and always uses the user's bank account; unknown fields (including `userId`, `accountId`, `periodId`) are rejected.
- **Allowed metadata updates** (`PATCH /transactions/:id`): only `description`, `counterparty` and `category` (same kind rules) on a `POSTED` credit/debit in an `OPEN` period. Amount, type and date are not editable. Changing a debit category recomputes both budgets and returns the new category's budget state. Transfers and reversed/reversal rows return `409 TRANSACTION_NOT_EDITABLE`; closed periods return `409 PERIOD_CLOSED`. Each successful edit writes an audit event.
- **Reversal** (`POST /transactions/:id/reverse`, body `{ reason }` 3–300 chars, `Idempotency-Key` required): locks the original row, requires `status = POSTED` (`409 TRANSACTION_NOT_REVERSIBLE` otherwise), marks it `REVERSED`, creates a linked `REVERSAL` row (`reversalOfId = original.id`, opposite type for credits/debits, flipped direction + opposite contribution + reversal internal transfer for transfers) and records `TRANSACTION_REVERSED` with the reason. Both rows are excluded from balances, totals, budgets and analytics; the original and reversal remain visible via `GET /transactions/:id` and `GET /transactions?status=all`. Reversal is allowed in `CLOSED` periods as the explicit audited correction mechanism. A unique index plus the row lock prevents double reversal.
- **Correction** (`POST /transactions/:id/correct`, body `{ reason, amount?, category?, description?, counterparty?, date? }` with at least one changed field, `Idempotency-Key` required): allowed only for `POSTED` credits/debits (`TRANSFER_CORRECTION_UNSUPPORTED` for transfers). In one transaction it marks the original `REVERSED`, creates a `REVERSAL` row, creates a replacement `POSTED` row with `correctsTransactionId = original.id`, recomputes affected budgets and bank balances for affected periods, and writes `TRANSACTION_CORRECTED`. In-place correction inside a `CLOSED` period is permitted (audited correction); moving a replacement into a different `CLOSED` period is rejected (`PERIOD_CLOSED`); moving to a different `OPEN` period is allowed. If nothing actually changes, the call fails validation (`400`).
- **Idempotency**: every financial write (`POST /transactions`, `/reverse`, `/correct`, `/savings/transfers`, `DELETE /wishlist/:id`) requires `Idempotency-Key` (8–128 chars `[A-Za-z0-9._:-]`). The key claim, mutation, audit event and stored response commit or roll back together:
  - repeat the same key + same payload → stored response replayed (same status/data, `Idempotent-Replayed: true`, `meta.idempotentReplay: true`), no second record;
  - same key + different payload → `409 IDEMPOTENCY_KEY_REUSED`;
  - two identical requests arriving simultaneously → both get the same success response and exactly one record is created;
  - a failed/rolled-back request releases its key so a corrected retry with the same key is allowed.

### 12.7 Analytics definitions (backend)

For a selected period (default: period containing today, otherwise latest):

- `credits` = Σ posted credits; `debits` = Σ posted debits; `netCashFlow = credits − debits`; `savingsAdded = transfersToSavings − transfersFromSavings = netTransfers`; `savingsRate = savingsAdded / credits` (display ratio from integer basis points, `0` when credits = 0; negative allowed).
- `spendingByCategory`: every expense category (including zero-spend ones) with `amount` and `share = categorySpend / totalDebits` (integer basis points → 4-decimal display ratio); sorted by amount descending, then fixed category order (`zomato, canteen, shopping, travel, entertainment, miscellaneous`). Credits, transfers and reversed rows never appear.
- `budgetUtilisation`: the same authoritative budget progress list as `/budgets` for the selected period.
- `trend`: up to `months` (default 6, range 1–24) periods ending at the selected period, chronological. For each period: `credits`, `debits`, `savingsAdded` (net transfers), `netCashFlow`, `savingsBalance` = all-time net contributions with `contribution_date ≤ period.endDate`, `isCurrent` = period is the user's current period. With the demo seed this reproduces Day 1's trend from September onward (₹20,100 → ₹27,000 → ₹38,200 → ₹47,200); for the July/August pre-history periods, credits/debits are ₹0.00 because no bank transactions were seeded for them (savings added ₹6,500/₹6,200 match).
- Dashboard recent activity: five latest posted transactions in the selected period, ordered by `transaction_date DESC, created_at DESC, id DESC`.

### 12.8 Demo seed reconciliation (verified through PostgreSQL)

The seed script re-computes and asserts these values before exiting successfully:

| Period | Opening | Credits | Debits | Net savings | Closing bank |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2026-07 (pre-history, closed) | 25,200.00 | 0.00 | 0.00 | 6,500.00 | 18,700.00 |
| 2026-08 (pre-history, closed) | 18,700.00 | 0.00 | 0.00 | 6,200.00 | 12,500.00 |
| 2026-09 | 12,500.00 | 25,000.00 | 10,450.00 | 7,400.00 | 19,650.00 |
| 2026-10 | 19,650.00 | 29,800.00 | 12,600.00 | 6,900.00 | 29,950.00 |
| 2026-11 | 29,950.00 | 32,450.00 | 14,300.00 | 11,200.00 | 36,900.00 |
| 2026-12 | 36,900.00 | 33,920.00 | 12,110.00 | 9,000.00 | 49,710.00 |

December budget spending (all six budgets seeded): Zomato ₹2,050.00 (82%,
`informational`), Canteen ₹1,740.00 (58%, `none`), Shopping ₹3,600.00 (72%,
`informational`), Travel ₹2,000.00 (100%, `exhausted`), Entertainment
₹1,740.00 (116%, `overspending`), Miscellaneous ₹980.00 (39.2%, `none`) —
total ₹12,110.00. (Day 1 `status` thresholds: Zomato and Shopping are
`approaching`, Travel `exhausted`, Entertainment `overspent`; only the
`warningLevel` values differ from the Day 1 75% UI thresholds.)

Savings buckets: Dream ₹12,400.00, Big ₹16,500.00, Emergency ₹18,300.00,
total ₹47,200.00; total money ₹49,710.00 + ₹47,200.00 = ₹96,910.00.

### 12.9 Parity summary — Day 1 frontend vs Day 2 backend

| Topic | Day 1 frontend (unchanged) | Day 2 backend (authoritative) |
| --- | --- | --- |
| Money in API/types | integer paise `number` | decimal strings on the wire; `BIGINT` paise in DB; BigInt internally |
| Period id | `YYYY-MM` string `periodId` | UUID `id` + `periodKey` (`YYYY-MM`); DTO exposes both |
| Transaction timestamp | `occurredAt` ISO with +05:30 | `date` (`YYYY-MM-DD`) + `createdAt`/`updatedAt` UTC |
| Budget “watch” threshold | 75% (`approaching`) | 70% (`informational`), plus 90% `warning`; `status=approaching` starts at 70% |
| IDs | demo slugs (`dream-sony-xm5`, `big-savings`) | UUIDs; wishlist id = dream goal id |
| Transfers | `type: 'transfer'` accepted by addTransaction | `POST /savings/transfers` only; `POST /transactions` accepts credit/debit |
| Savings dates | current demo period only, ≤ 19 Dec 2026 | current period only, ≤ today in user timezone |
| Reversal/correction | not available | audited reversal + atomic correction |
| Delete transaction | not available | no deletion; reversal only |
| Idempotency | none | required for all financial writes |
| Reversed rows in lists | n/a | hidden by default; `status=all` shows audit trail |
| Dream removal | withdraws saved amount, removes item | withdraws saved amount, archives item/goal/account |
| Opening balance | `OpeningBalance` record | column on `FinancialPeriod`, immutable, no edit endpoint |
| July/August trend | static seed credits/debits + savings | pre-history closed periods with savings transfers only (0 credits/debits) |
