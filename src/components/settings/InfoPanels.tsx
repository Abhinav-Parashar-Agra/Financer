import {
  BadgeCheck,
  CalendarRange,
  Check,
  Coins,
  Database,
  Info,
  KeyRound,
  LockKeyhole,
  Server,
  ShieldCheck,
  X,
} from 'lucide-react';

import { PanelHeading } from '@/components/settings/PanelHeading';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useFinance } from '@/context/finance-context';
import { initialsOf } from '@/utils/format';

export function CurrencyPanel() {
  return (
    <div>
      <PanelHeading
        title="Currency"
        description="Financer currently works in one base currency — Indian Rupees — so budgets, balances and analytics never mix units. Multi-currency conversion is planned for a later milestone."
      />

      <div className="mt-6 flex flex-col gap-4 rounded-[22px] border border-[#EFE9E1] bg-[#FCFBF9] p-5 sm:flex-row sm:items-center">
        <span className="font-display inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-[18px] bg-[#FFF1E8] text-[24px] font-bold text-[#963B0F]">
          ₹
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[#242424]">
              Indian Rupee
            </p>
            <Badge variant="orange" size="sm">
              INR · Base currency
            </Badge>
          </div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[#6B6B67]">
            Displayed with Indian digit grouping (₹1,00,000) using the en-IN locale.
          </p>
        </div>
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E9F6EF] text-[#1B7451]">
          <Check className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
        </span>
      </div>

      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-[18px] border border-[#EFE9E1] p-4">
          <dt className="text-[11px] font-semibold text-[#8A857E]">Storage</dt>
          <dd className="mt-1 text-[13px] font-bold text-[#2B2926]">Integer paise</dd>
          <dd className="mt-1 text-[11.5px] leading-relaxed text-[#77736D]">
            ₹1 = 100 paise. No floating-point money math.
          </dd>
        </div>
        <div className="rounded-[18px] border border-[#EFE9E1] p-4">
          <dt className="text-[11px] font-semibold text-[#8A857E]">Input precision</dt>
          <dd className="mt-1 text-[13px] font-bold text-[#2B2926]">Up to 2 decimals</dd>
          <dd className="mt-1 text-[11.5px] leading-relaxed text-[#77736D]">
            Amounts are parsed from text without float drift.
          </dd>
        </div>
        <div className="rounded-[18px] border border-[#EFE9E1] p-4">
          <dt className="text-[11px] font-semibold text-[#8A857E]">Balances</dt>
          <dd className="mt-1 text-[13px] font-bold text-[#2B2926]">₹ with 2 decimals</dd>
          <dd className="mt-1 text-[11.5px] leading-relaxed text-[#77736D]">
            Summary figures round only at display time.
          </dd>
        </div>
      </dl>

      <div className="mt-6 border-t border-[#F3EFE9] pt-6">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-bold text-[#2F2C29]">Other currencies</h3>
          <Badge variant="outline" size="sm">
            Planned
          </Badge>
        </div>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
          {[
            { code: 'USD', name: 'US Dollar', symbol: '$' },
            { code: 'EUR', name: 'Euro', symbol: '€' },
            { code: 'GBP', name: 'British Pound', symbol: '£' },
          ].map((currency) => (
            <div
              key={currency.code}
              aria-disabled="true"
              className="flex items-center justify-between gap-2 rounded-[16px] border border-[#EEE8DF] bg-[#FCFBF9] px-3.5 py-3 opacity-70"
            >
              <div className="flex items-center gap-2.5">
                <span className="font-display inline-flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#F1ECE6] text-sm font-bold text-[#6B6B67]">
                  {currency.symbol}
                </span>
                <div>
                  <p className="text-[12.5px] leading-tight font-semibold text-[#3C3935]">
                    {currency.code}
                  </p>
                  <p className="mt-0.5 text-[10.5px] leading-tight text-[#8A857E]">{currency.name}</p>
                </div>
              </div>
              <LockKeyhole className="h-3.5 w-3.5 text-[#A39E97]" aria-hidden="true" />
            </div>
          ))}
        </div>
        <p className="mt-3 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[#77736D]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C8881]" aria-hidden="true" />
          Multi-currency needs exchange-rate handling and backend validation. It isn&apos;t faked
          with a display-only switch here.
        </p>
      </div>
    </div>
  );
}

export function FinancialPreferencesPanel() {
  const { currentPeriod, mode } = useFinance();

  return (
    <div>
      <PanelHeading
        title="Financial preferences"
        description="Financer's money rules are part of the financial contract, so they stay fixed for everyone. This page shows exactly how they work rather than offering switches that could quietly break your numbers."
      />

      <div className="mt-6 flex flex-col gap-4 rounded-[22px] border border-[#F1E3D6] bg-[#FFF9F4] p-5 sm:flex-row sm:items-start">
        <div className="flex h-[76px] w-[76px] shrink-0 flex-col items-center justify-center rounded-[20px] border border-[#F0DAC9] bg-white text-[#B54311] shadow-[0_10px_22px_-16px_rgba(180,83,28,0.5)]">
          <span className="text-[10px] font-bold tracking-[0.08em]">DAY</span>
          <span className="font-numeric font-display text-[34px] leading-none font-bold">4</span>
          <span className="text-[9.5px] font-semibold text-[#8A6A55]">every month</span>
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[#2B1A10]">
              Financial periods start on the 4th
            </h3>
            <Badge variant="amber" size="sm">
              Fixed rule
            </Badge>
          </div>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6E5544]">
            A period runs from the 4th of one month through the 3rd of the next. Month-end
            allowance cycles and early-month rent or fees no longer split one pay cycle across two
            reports.
          </p>
          <p className="mt-3 inline-flex flex-wrap items-center gap-1.5 rounded-full border border-white bg-white/80 px-3 py-1.5 text-[11.5px] text-[#6E5544]">
            <CalendarRange className="h-3.5 w-3.5 text-[#B54311]" aria-hidden="true" />
            {mode === 'demo' ? 'Current demo period' : 'Current period'}:&nbsp;
            <span className="font-semibold text-[#3A2317]">{currentPeriod.rangeLabel}</span>
          </p>
        </div>
      </div>

      <ul className="mt-5 space-y-3">
        <li className="flex items-start gap-3 rounded-[18px] border border-[#EFE9E1] p-4">
          <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] bg-[#FFF1E8] text-[#B54311]">
            <Coins className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[13px] font-bold text-[#2F2C29]">
                Internal transfers count as spending
              </p>
              <Badge variant="green" size="sm">
                Locked off
              </Badge>
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-[#6B6B67]">
              Moving money into Dream Savings, Big Savings or Emergency Fund is a transfer between
              your own buckets. It never increases debits or counts as an expense.
            </p>
          </div>
        </li>
        <li className="flex items-start gap-3 rounded-[18px] border border-[#EFE9E1] p-4">
          <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] bg-[#E9F6EF] text-[#1B7451]">
            <BadgeCheck className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[13px] font-bold text-[#2F2C29]">Independent historical periods</p>
              <Badge variant="green" size="sm">
                Always on
              </Badge>
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-[#6B6B67]">
              Each period holds its own opening bank snapshot and ledger. Credits and debits
              recorded later never rewrite an earlier period&apos;s opening balance.
            </p>
          </div>
        </li>
        <li className="flex items-start gap-3 rounded-[18px] border border-[#EFE9E1] p-4">
          <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] bg-[#F3EFE9] text-[#5C5954]">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[13px] font-bold text-[#2F2C29]">
                Current balance = opening + credits − debits
              </p>
              <Badge variant="neutral" size="sm">
                With transfer legs
              </Badge>
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-[#6B6B67]">
              Bank balance follows that equation and is adjusted for money moved into or out of
              savings. Without transfers it reduces exactly to opening + credits − debits.
            </p>
          </div>
        </li>
      </ul>

      <p className="mt-4 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[#77736D]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C8881]" aria-hidden="true" />
        Full details live in <span className="font-semibold">docs/FINANCIAL_RULES.md</span>.{' '}
        {mode === 'demo'
          ? 'These demo calculations are provisional until backend validation is used.'
          : 'In live mode these rules are enforced by the backend ledger inside PostgreSQL transactions.'}
      </p>
    </div>
  );
}

export function PrivacyPanel() {
  const { mode } = useFinance();
  const facts = [
    { label: 'Third-party analytics', value: 'Off', good: true },
    { label: 'Advertising or behavioural tracking', value: 'Off', good: true },
    { label: 'Telemetry or crash reporting SDKs', value: 'Off', good: true },
    { label: 'External fonts or scripts', value: 'None', good: true },
    {
      label: 'Automatic financial data transmission',
      value: mode === 'demo' ? 'None' : 'Local API only',
      good: true,
    },
    { label: 'Cloud sync or remote database', value: 'Not connected', good: true },
  ];

  return (
    <div>
      <PanelHeading
        title="Privacy"
        description={
          mode === 'demo'
            ? 'Financer is designed to be private by default. Demo mode is a local frontend preview with no account, server or tracker — here is exactly what that means.'
            : 'Financer is designed to be private by default. Live mode talks only to the loopback Financer backend and your local PostgreSQL database — no third-party service or tracker is involved.'
        }
      />

      <div className="mt-6 flex items-start gap-3 rounded-[22px] border border-[#DCEBE2] bg-[#F6FBF8] p-4 sm:p-5">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-white text-[#1B7451] shadow-[0_8px_18px_-14px_rgba(27,116,81,0.5)]">
          <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
        </span>
        <div>
          <p className="text-[13.5px] font-bold text-[#1D4534]">
            {mode === 'demo'
              ? 'No accounts. No servers. No tracking.'
              : 'Local server only. Local database only. No tracking.'}
          </p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[#4F6F60]">
            {mode === 'demo'
              ? 'Fictional demo data is created in browser memory when the app loads and disappears when the tab refreshes. Live API mode connects to the loopback backend when you select it.'
              : 'Live data is stored in local PostgreSQL through a loopback-only backend API. No data leaves this machine; Google sign-in for account-level identity arrives in Day 4.'}
          </p>
        </div>
      </div>

      <dl className="mt-5 grid gap-px overflow-hidden rounded-[20px] border border-[#ECE7DF] bg-[#ECE7DF] sm:grid-cols-2">
        {facts.map((fact) => (
          <div key={fact.label} className="flex items-center justify-between gap-3 bg-white px-4 py-3.5">
            <dt className="text-[12.5px] font-medium text-[#4E4B46]">{fact.label}</dt>
            <dd className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E9F6EF] px-2.5 py-1 text-[11px] font-bold text-[#1B6B4C]">
              <Check className="h-3 w-3" strokeWidth={2.4} aria-hidden="true" />
              {fact.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 rounded-[20px] border border-[#F1E3D6] bg-[#FFF9F4] p-4 sm:p-5">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#B54311]" strokeWidth={1.9} aria-hidden="true" />
          <div>
            <p className="text-[13px] font-bold text-[#3A2317]">
              What this demo does not claim
            </p>
            <ul className="mt-2 space-y-1.5 text-[12.5px] leading-relaxed text-[#6E4A34]">
              <li className="flex items-start gap-2">
                <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B54311]" aria-hidden="true" />
                {mode === 'demo'
                  ? 'Demo mode has no database persistence — refreshing resets everything.'
                  : 'Authentication is not implemented until Day 4, so live mode uses a single local backend identity.'}
              </li>
              <li className="flex items-start gap-2">
                <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B54311]" aria-hidden="true" />
                {mode === 'demo'
                  ? 'Data is not encrypted at rest because nothing is stored at rest in demo mode.'
                  : 'Local PostgreSQL is not encrypted at rest by the app; rely on OS account and disk encryption.'}
              </li>
              <li className="flex items-start gap-2">
                <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B54311]" aria-hidden="true" />
                {mode === 'demo'
                  ? 'Do not enter real financial information, real account numbers or real balances in demo mode.'
                  : 'Do not store real account numbers or credentials in transaction notes; Financer only stores ledger entries.'}
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="flex items-start gap-2.5 rounded-[18px] border border-[#EFE9E1] p-4">
          <Server className="mt-0.5 h-4 w-4 shrink-0 text-[#6B6B67]" aria-hidden="true" />
          <div>
            <p className="text-[12.5px] font-bold text-[#2F2C29]">Localhost by default</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#77736D]">
              Dev and preview servers bind to 127.0.0.1. The future API will do the same.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5 rounded-[18px] border border-[#EFE9E1] p-4">
          <Database className="mt-0.5 h-4 w-4 shrink-0 text-[#6B6B67]" aria-hidden="true" />
          <div>
            <p className="text-[12.5px] font-bold text-[#2F2C29]">Public repo, private money</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#77736D]">
              Only fictional sample data lives in source. .gitignore blocks databases, exports,
              backups, env files and private screenshots.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuthenticationPanel() {
  const { state, mode } = useFinance();
  const { user } = state;

  return (
    <div>
      <PanelHeading
        title="Authentication"
        description="Financer is planned to use Google sign-in so each person's financial workspace stays isolated. OAuth is not implemented in this milestone, and no sign-in button here will pretend otherwise."
      />

      <div className="mt-6 rounded-[22px] border border-[#EFE9E1] bg-[#FCFBF9] p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-white text-[#4285F4] shadow-[0_8px_18px_-14px_rgba(36,36,36,0.4)] ring-1 ring-[#ECE6DD]">
            <KeyRound className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[#242424]">
                Google sign-in
              </p>
              <Badge variant="amber" size="sm">
                Planned · not connected
              </Badge>
            </div>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[#6B6B67]">
              No OAuth client, session, token or Google account is active in this frontend
              preview.
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          disabled
          aria-disabled="true"
          className="mt-5 h-12 w-full border-dashed border-[#DDD5CA] bg-white/70 text-[#6B6B67] disabled:opacity-100 sm:w-auto"
        >
          <LockKeyhole className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          Continue with Google — available later
        </Button>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="rounded-[20px] border border-[#EFE9E1] p-4 sm:p-5">
          <h3 className="text-[13px] font-bold text-[#2F2C29]">Planned safeguards</h3>
          <ul className="mt-3 space-y-2.5 text-[12.5px] leading-relaxed text-[#5C5954]">
            {[
              'Strict account-level financial data isolation on every query.',
              'Tokens kept server-side; minimal profile scopes only.',
              'Localhost-first backend with local PostgreSQL storage.',
              'No silent sharing of financial data with third parties.',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1B7451]" strokeWidth={2.2} aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-[20px] border border-[#EFE9E1] bg-[#FCFBF9] p-4 sm:p-5">
          <h3 className="text-[13px] font-bold text-[#2F2C29]">Current session</h3>
          <div className="mt-3 flex items-center gap-3 rounded-[16px] border border-[#EEE8DF] bg-white px-3.5 py-3">
            <span className="font-display inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(140deg,#FFE7D8_0%,#FFD0B3_100%)] text-[13px] font-bold text-[#7A320D]">
              {initialsOf(user.fullName)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-[#2B2926]">{user.fullName}</p>
              <p className="truncate text-[11.5px] text-[#77736D]">{user.email}</p>
            </div>
            <Badge variant="orange" size="sm">
              {mode === 'demo' ? 'Fictional' : 'Local DB'}
            </Badge>
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-[#6B6B67]">
            {mode === 'demo'
              ? 'You are using a local demo identity that cannot sign in anywhere. In the future, this panel will show your Google account, connected devices and sign-out controls.'
              : 'You are viewing the local database profile. The production server intentionally rejects protected routes with 401 until Day 4 Google sign-in is connected.'}
          </p>
          <p className="mt-3 text-[11.5px] font-medium text-[#8A857E]">
            Remote data stored about you: none — only this local machine.
          </p>
        </div>
      </div>
    </div>
  );
}
