# Financer

**Take Control of Every Rupee.**

I built Financer to bring my personal and college finances into one place. I wanted something beyond a regular expense tracker — a workspace where I can record every transaction, manage monthly budgets, monitor savings, plan future purchases and understand exactly where my money goes.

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

## Technology Stack

| Area | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Routing | React Router |
| Styling | Tailwind CSS |
| UI Components | Radix UI-based components |
| Icons | Lucide React |
| Charts | Recharts |
| Animations | Framer Motion |
| Forms & Validation | React Hook Form, Zod |
| Backend (planned) | Node.js, Express, TypeScript |
| Database (planned) | PostgreSQL |
| ORM (planned) | Prisma |

## Financial Logic

I want Financer to maintain accurate financial records rather than simply displaying numbers on a dashboard.

Some important rules govern the application:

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

- Local-first application architecture.
- Local database storage as the intended default.
- No third-party analytics, advertising trackers or behavioural tracking.
- No automatic bank synchronization.
- No personal financial information in source code or demonstration data.
- Environment files, credentials, database files and private exports excluded from Git.
- Planned Google authentication with independent financial data access for each authenticated account.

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

Open the application at:

`http://127.0.0.1:5173`

### Available Commands

```bash
npm run dev
npm run build
npm run preview
npm run typecheck
npm run lint
npm test
```

The current frontend uses fictional demonstration data. Changes are held in browser memory and reset on refresh. Do not enter real financial information into the current preview.

## Project Structure

```text
Financer/
├── docs/
├── public/
├── src/
│   ├── components/
│   │   ├── analytics/
│   │   ├── budgets/
│   │   ├── dashboard/
│   │   ├── layout/
│   │   ├── savings/
│   │   ├── settings/
│   │   ├── transactions/
│   │   ├── ui/
│   │   └── wishlist/
│   ├── context/
│   ├── data/
│   │   └── demo/
│   ├── hooks/
│   ├── lib/
│   ├── pages/
│   ├── routes/
│   ├── styles/
│   ├── types/
│   └── utils/
├── .env.example
├── .gitignore
├── package.json
└── vite.config.ts
```

## Development and Future Plans

I'm developing Financer incrementally, with an emphasis on maintainability and data integrity.

My planned improvements include:

- Building a reliable Node.js and PostgreSQL backend.
- Implementing persistent financial records.
- Integrating the existing frontend with backend APIs.
- Adding Google authentication and user-specific financial data isolation.
- Implementing monthly PDF reports.
- Improving backup, recovery and security mechanisms.

I want the application to remain modular, maintainable and easy to extend without compromising its existing functionality.

## Verification

The frontend includes automated tests and development checks.

The currently verified results include:

- TypeScript checks passed.
- Lint checks passed with zero warnings.
- 22 unit tests passed.
- Production build completed successfully.
- Nine application pages and the 404 page tested across desktop, tablet and mobile viewports.
- 110 browser interaction checks passed.

These results describe the current frontend implementation and do not imply that the planned backend or authentication features have been tested or implemented.

## My Goal

I want Financer to become a dependable personal finance workspace that gives me complete visibility into my money.

Track every rupee. Understand spending habits. Build savings discipline. Plan financial goals.

**Your Money. Your Rules.**
