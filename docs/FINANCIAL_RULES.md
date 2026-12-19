# Financer Financial Rules

> Status: frontend implementation for Day 1. Calculations run in the browser against fictional demo data and are **provisional** until a validated backend becomes authoritative. The same rules must be enforced server-side later.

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
