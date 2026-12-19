# Financer Design System

> Visual direction: a warm, premium orange-and-white financial workspace — not a generic admin template. The system was established before page implementation and applied consistently through tokens, components and layouts.

## 1. Design principles

1. **One clear hero per screen.** The most important number or decision gets the strongest focus (orange balance card on Dashboard, espresso total-saved panel on Savings Centre, radial target ring on Big Savings, soft green cushion on Emergency Fund).
2. **Warm paper, crisp white surfaces, disciplined orange.** Orange is a focused accent and primary action colour, not confetti. Warm neutrals, soft borders and restrained shadows carry structure.
3. **Editorial typography with numeric clarity.** A characterful display face handles headings and financial figures; a calm sans handles UI copy. Money uses tabular lining numerals.
4. **Information first, decoration second.** Structural devices encode meaning: progress bars, the 75% watch marker, category dots, status badges, period-range pills and ring progress. There is no decorative chartjunk.
5. **Honest interfaces.** Planned features are labelled, disabled and explained. Demo data and session-only behaviour are stated where users make decisions.
6. **Accessible by construction.** Interactive orange fills use a deeper shade for text contrast; status is never conveyed by colour alone; reduced motion and keyboard focus are first-class.
7. **Restraint with 3D.** A single floating coin, soft concentric arcs and flat vector product illustrations add depth without a WebGL runtime.

## 2. Visual identity

- **Brand mark:** rounded-square orange gradient tile with a geometric “F” and a peach dot, paired with the lowercase `financer.` wordmark (the period is orange). The same mark is used for the favicon.
- **Signature object:** a peach-to-orange 3D coin bearing `₹`, gently floating over concentric ledger arcs on the dashboard balance card.
- **Illustrations:** seven built-in SVG product scenes (headphones, keyboard, instant camera, earbuds, desk lamp, sneakers, gift box) on warm gradient backgrounds. No external image URLs, stock photos or emoji are used.
- **Reference cues:** the user reference conveyed a left navigation rail, rounded white content cards, a warm off-white canvas, an orange hero balance card and calm data panels. Financer keeps that spatial language while using its own brand, palette details, typography, illustrations, components and content.

## 3. Colour tokens

Tokens are declared in `src/styles/index.css` under `@theme` and consumed as Tailwind utilities and raw hex values where dynamic chart colours are required.

### Surfaces and text

| Token | Value | Use |
| --- | --- | --- |
| Brand primary orange | `#F47738` | Brand mark, hero gradient, chart primary, icon accents, focus outlines |
| Secondary orange | `#FF9B62` | Hero gradient end, soft illustration motifs |
| Background | `#FAFAF8` | App canvas (with very faint warm radial washes) |
| Card | `#FFFFFF` | Cards, dialogs, popovers, navigation |
| Primary text | `#242424` | Headings, primary body |
| Secondary text | `#6B6B67` | Body copy on white/cream (5.1:1 on background) |
| Subtle text | `#8A857E` | Captions/meta; never sole carrier of critical data |
| Border | `#ECE8E1` | Card and divider lines |
| Strong border | `#DED7CC` | Inputs and controls |
| Soft muted surface | `#F3F1EC` | Segmented-control track, neutral badges, icon tiles |
| Soft cream surface | `#FCFBF9` | Nested cards, table headers, inset panels |
| Espresso ink | `#2B160A` | Text on bright orange surfaces; dark Savings Centre panel base `#26211D` |

### Semantic and interactive

| Token | Value | Use |
| --- | --- | --- |
| Interactive deep orange | `#C94F16` (hover `#B54311`) | Primary buttons, active nav, checked switches, links emphasis. White text reaches ~4.55:1 |
| Soft orange tint | `#FFF1E8` | Secondary buttons, icon tiles, active settings item |
| Credit green | `#1B7A57` on `#E9F6EF` | Credits, savings contributions, positive states |
| Debit red | `#C43C3C` on `#FDECEA` | Debits, withdrawals, destructive emphasis |
| Warning amber | `#8A5A00` on `#FFF4D9` | Approaching-limit states, milestones planned badges |
| Exhausted / limit reached | `#A13F10` on `#FFEDE3` | Exactly 100% budget used |
| Over budget | `#B42318` on `#FDECEA` | Overspent categories and aggressive warnings |

**Why deep orange for text-bearing controls?** Brand orange `#F47738` with white text is only ~2.8:1. Rather than compromise the brand or ship unreadable buttons, bright orange is used where contrast is high (large hero surfaces, charts, icon accents), and interactive fills with white text use `#C94F16`. On the orange hero gradient, text is espresso ink (`#2B160A`), which reaches ~6.2:1 on primary orange and ~8.3:1 on secondary orange. This is an intentional accessibility decision.

### Category palette

| Category | Hex | Notes |
| --- | --- | --- |
| Zomato | `#F47738` | Primary orange |
| Canteen | `#FFAA72` | Light peach-orange |
| Shopping | `#E7B24B` | Warm gold |
| Travel | `#6F9C8C` | Muted sage |
| Entertainment | `#6B5B54` | Cocoa |
| Miscellaneous | `#C9B8A8` | Warm sand |
| Allowance | `#2E9B6B` | Green |
| Freelance | `#3B8C88` | Teal |
| Refund | `#7C9A92` | Soft sage |
| Gift | `#E7B24B` | Gold |
| Internal transfer | `#B4531C` | Deep orange accent |

Category colour is always paired with a text label, so hue is never the only cue.

### Budget status system

| Status | Rule | Label | Bar | Badge surface |
| --- | --- | --- | --- | --- |
| Normal | used < 75% | On track | `#F47738` | green tint |
| Approaching | 75% ≤ used < 100% | Watch | `#D98A1C` | amber tint |
| Exhausted | used = 100% | Limit reached | `#D15A1E` | burnt-orange tint |
| Overspent | used > 100% | Over budget | `#D14343` | red tint |

Cards for approaching, exhausted and overspent states use softly tinted backgrounds and borders in addition to the badge, bar colour and explanatory strip. Overspent bars clamp visually at 100% while the percentage label shows the real figure (for example, `116% used`). A thin white marker at 75% explains the watch threshold.

## 4. Typography

| Role | Typeface | Details |
| --- | --- | --- |
| Display / headings / big numbers | **Bricolage Grotesque Variable** | 650–700 weight, tight tracking (-0.025em to -0.05em); expressive but legible at financial sizes |
| Interface / body / tables | **Manrope Variable** | 400–700 weight, 14px baseline, 1.55 line-height |
| Numeric treatment | `.font-numeric` | `font-variant-numeric: tabular-nums lining-nums` on balances, table amounts, percentages and chart totals |

Both families are bundled locally through `@fontsource-variable/*`; there are no Google Fonts or other CDN requests.

### Type scale (responsive)

| Role | Size | Weight / notes |
| --- | --- | --- |
| Page title (H1) | 29px → 33px → 35px | Bricolage 600, tracking -0.04em |
| Section title (H2) | 21px → 24px | Bricolage 600, tracking -0.03em |
| Card title | 19px (usually 18–22px) | Bricolage 600 |
| Hero figure | 30–52px | Bricolage 700, tracking -0.04em to -0.05em |
| KPI / summary figure | 22–28px | Bricolage 700, tabular |
| Dialog title | 22px | Bricolage 600 |
| Body | 13.5–14px | Manrope 400–500 |
| Meta / captions | 11–12px | Manrope 500–600 |
| Badges | 11–11.5px | Manrope 600–700 |

Copy measure is constrained around 60–68 characters for descriptions.

## 5. Space, radius, elevation

- **Spacing rhythm:** 4px base; common steps 4, 8, 12, 16, 20, 24, 28, 32, 40. Page sections use 24px vertical gaps (`space-y-6`); card padding is 20px mobile / 24px desktop; page gutters 16px mobile → 24px sm → 32px xl → 40px 2xl.
- **Radii:**
  - Cards and large panels: 24–28px
  - Nested cards / inset panels: 16–22px
  - Controls and inputs: 13–14px
  - Pills, badges, chips, toggles: 9999px
- **Borders:** 1px warm grey; dashed borders reserved for empty states and planned/disabled features.
- **Shadows:**
  - `--shadow-card`: `0 1px 2px rgba(36,36,36,.025), 0 14px 34px -24px rgba(45,32,20,.22)`
  - `--shadow-card-hover`: slightly deeper lift for interactive cards
  - `--shadow-dialog`: `0 32px 80px -24px rgba(36,25,16,.34), 0 2px 6px rgba(36,25,16,.06)`
  - `--shadow-hero`: orange-tinted lift under the balance hero
- **Hover behavior:** interactive cards lift by 2px with a deeper shadow and arrow nudge; buttons scale to 0.98 on press; transitions stay in the 150–300ms range.

## 6. Layout system

### Application shell

- **Desktop ≥1280px (`xl`):** sticky white sidebar, 268px expanded / 88px collapsed, with a circular collapse control floating on its right border. Main column fills remaining width, capped at 1480px content width inside the padding.
- **Tablet and below:** sidebar becomes an accessible left slide-over Sheet opened from the top-bar menu button; no permanent rail is shown.
- **Top bar:** 72px sticky bar with breadcrumb (desktop) or page title (mobile), command-palette search, financial period selector, notification bell with unread badge and account menu.
- **Mobile header controls:** icon-only buttons at 40px, avatar 36px; fit verified at 390px width.

### Page grid patterns

- Dashboard summary: orange hero (2-col span) + three summary cards in a nested 3-column row at `sm`, becoming a four-column weighted grid at `xl` (`1.35fr 1fr 1fr 1fr`).
- Analytics/chart rows: `lg:grid-cols-12` with 8/4 or 7/5 splits; cards stack full width on smaller screens.
- Budgets: overview 7/5 split; category cards `md:grid-cols-2 2xl:grid-cols-3`.
- Dream Board: `md:grid-cols-2 2xl:grid-cols-4`; card artwork uses a 16:10 frame.
- Savings Centre: full-width dark summary, full-width Dream panel with two-column internal split, then 2-column Big/Emergency row.

### Responsive safeguards

- `min-w-0` on cards and grid children prevents long labels from forcing horizontal scroll.
- Wide tables switch to purpose-built mobile lists below `md`; tab strips and settings navigation scroll horizontally inside their own containers.
- All nine pages are verified for zero horizontal document overflow at 1440px, 820px and 390px widths.

## 7. Component inventory

| Family | Components |
| --- | --- |
| Primitives | `Button`, `Card` (+ header/title/description/content/footer), `Badge`, `Input`, `Textarea`, `Label`, `Select`, `Dialog`, `Sheet`, `Popover`, `DropdownMenu`, `Switch`, `Tabs`, `Progress`, `Skeleton`, `EmptyState`, `SegmentedControl`, `ToastViewport` |
| Shell | `AppShell`, `SidebarContent`, `Topbar`, `SearchCommand`, `PeriodSelector`, `NotificationsPopover`, `ProfileMenu`, `PageHeader`, `PageLoading`, `AppErrorBoundary` |
| Dashboard | `BalanceHero`, `SummaryCard`, `CashFlowChart`, `SpendingDonut`, `RecentTransactionsCard`, `BudgetSnapshot`, `SavingsOverview` |
| Transactions | `AddTransactionDialog`, `CategoryIcon`, `TransactionAmount`, `TransactionIconTile` |
| Budgets | `AdjustBudgetDialog` |
| Savings | `DreamBucketSection`, `BigBucketCard`, `EmergencyBucketCard`, `AddContributionDialog`, `WithdrawEmergencyDialog`, `ContributionList`, `EditBigTargetDialog` |
| Wishlist | `ProductArt`, `DreamCard`, `DreamFormDialog`, `DeleteDreamDialog` |
| Analytics | `SpendingTrendChart`, `CreditDebitComparison`, `CategoryBarChart`, `SavingsGrowthChart`, `TopSpendingCategories` |
| Settings | `ProfilePanel`, `AppearancePanel`, `NotificationsPanel`, `DataManagementPanel`, `CurrencyPanel`, `FinancialPreferencesPanel`, `PrivacyPanel`, `AuthenticationPanel` |

Dialogs share a consistent structure: title + one-line purpose description, clear form hierarchy, optional info strip about demo behaviour, inline validation, footer with Cancel and a specific action verb (`Add debit`, `Move to savings`, `Save budget`, `Record withdrawal`).

## 8. Charts and data visualisation

- **Cash flow:** grouped bars, pale peach for money in and orange gradient for spending, custom tooltip including net savings moved.
- **Spending mix:** donut with rounded segments and a grey track, centre total, full legend with percentage and amount.
- **Monthly expenditure:** orange area line with dotted average reference line; tooltip notes period, spending, credits and savings transfer.
- **Credits vs debits:** compact horizontal bars in green/red with net cash flow summary and ratios.
- **Category-wise spending:** horizontal bars per category using category colours.
- **Savings growth:** green area chart of closing savings balances.
- **Big Savings:** SVG progress ring with orange-to-gold gradient and milestone checklist.
- **Top categories:** ranked list using numbers only because ranking is real sequence data.

All charts use responsive containers with fixed-height parents, zero-line remapping only where needed, `isAnimationActive={!reducedMotion}`, and descriptive `role="img"` labels. Tooltips use custom cards instead of default Recharts chrome. Essential values are repeated in text/legends for non-visual access.

## 9. Motion

Motion is deliberate and sparse:

- **Page-level:** no decorative scroll reveals or entrance waterfall; only `AnimatePresence` for Settings panel switches, toast enter/exit and Radix dialog/sheet/popover state animations.
- **Micro-interactions:** card hover lift (2px), icon arrow nudge, button press scale, progress bar width transitions, ring dash-offset transition.
- **Ambient:** the balance coin floats gently over 7 seconds.
- **Reduced motion:** Framer Motion `MotionConfig` switches to `reducedMotion="always"` when the user enables Appearance → Reduce motion, or respects the OS preference; CSS keyframes/transitions are disabled via `html[data-reduce-motion='true']` and `prefers-reduced-motion`; Recharts animations turn off through `useChartMotion`.

Durations are 140–260ms for UI state transitions and 650–700ms for chart draws.

## 10. Iconography and illustration rules

- Lucide icons only for UI semantics; consistent 1.8–2 stroke widths, 14–20px sizes inside controls, 20px in icon tiles.
- No emoji used as icons or structure.
- Every icon-only control has an accessible name; decorative icons are `aria-hidden`.
- Illustrative artwork (`ProductArt`) is original inline SVG, labelled or marked decorative when adjacent text already describes the product. It never loads remote images.
- Official third-party brand logos are not recreated. Product names in demo data are references only; the camera illustration is generic.

## 11. Content and voice

- Plain, calm, active language: `Save budget`, `Move to savings`, `Record withdrawal`, `Reset demo data`.
- Actions keep their names through success feedback: `Add debit` → toast `Debit added`; `Reset demo data` → toast `Demo data reset`.
- Errors say what happened and how to fix it: `That's more than the ₹250 left to fully fund Big Savings.`
- No fake security or persistence claims. Demo labels, in-memory notices, planned badges and the disabled Google/PDF controls are part of the design system, not an afterthought.
- Empty states always offer a next action or explanation.

## 12. Accessibility checklist

- [x] Text contrast ≥ 4.5:1 for normal text on cards/canvas (interactive orange uses deep orange; hero uses espresso ink).
- [x] Credit/debit and budget states use text labels and signs in addition to colour.
- [x] Visible keyboard focus via global `:focus-visible` and component rings; skip link present.
- [x] Radix dialogs/sheets/popovers trap focus, close on Escape and restore focus.
- [x] Form fields have labels, descriptions and inline `role="alert"` errors.
- [x] Charts have text alternatives; icons are hidden or labelled appropriately.
- [x] OS and in-app reduced motion respected; chart animation disabled.
- [x] Responsive layouts verified at 390px, 820px, 1440px with no horizontal overflow.
- [ ] Dark theme and Dynamic Type (native app scope) are not applicable / planned for web dark mode.

## 13. Anti-patterns avoided

- No excessive gradients, glassmorphism or neon glow; glass is limited to a few translucent overlays over artwork/hero.
- No identical template card for every section; heroes, rings, dark panels, soft green/gold/red states create hierarchy.
- No random accent colours outside the warm palette plus semantic green/red.
- No oversized marketing headings in the workspace.
- No fake buttons for OAuth or PDF export; no fake persistence.
- No unnecessary 3D dependency.
