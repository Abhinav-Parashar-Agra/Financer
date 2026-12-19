# Financer Architecture

> Scope: Day 1 frontend foundation. No backend, database or authentication exists yet. Everything below describes the shipped frontend and the seams prepared for later milestones.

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
