# Privacy, Security and Public Repository Policy

Financer is intended to become a public GitHub repository. Its users' financial information must remain private even though the code is public. This document states what is protected today, what is explicitly **not** implemented yet, and the rules every future milestone and contributor must follow.

## 1. The core promise

- **Public code, private money.** Only code, documentation and fictional demonstration data belong in this repository.
- **Local-first.** The Day 1 frontend runs at `127.0.0.1`. The Day 2 backend (`backend/`) binds to `127.0.0.1:3001` by default and uses local PostgreSQL bound to `127.0.0.1` only; remote databases and non-loopback binding are refused unless explicitly allowed by local configuration.
- **Privacy by default.** No third-party analytics, advertising trackers, telemetry, session replay, crash-reporting SDKs, external scripts, external fonts or remote images.
- **Honest status.** No frontend screen claims that data is stored securely when only in-memory demo data exists.

## 2. What is in this repository today

| Category | Examples |
| --- | --- |
| Source code | `src/**`, configuration files, tests |
| Documentation | `README.md`, `docs/**` |
| Sanitized environment template | `.env.example` with placeholder values only |
| Fictional demo data | Invented user “Aarav Mehta”, `example.com` email, fictional college/bank label, invented transactions, budgets, goals and balances dated 19 Dec 2026 |
| Built-in illustrations | Original inline SVG product art, CSS coin, `public/favicon.svg` |
| Ignore rules | `.gitignore` designed to keep private/sensitive files out of Git |

The demo dataset is generated in `src/data/demo/` and held in browser memory. No real person's transactions, balances, savings, account numbers, statements or credentials are present.

> **Day 2 update:** `backend/` now exists with a fictional seed (`backend/prisma/seed-data.ts`, same invented "Aarav Mehta" demo workspace) and a local PostgreSQL schema/migration. Its `backend/.env` and `backend/.env.test` files are ignored; generated Prisma Client, `dist/` and local database files are ignored; seed/test data uses `example.com` addresses and random UUIDs only. Google OAuth, cookie sessions and CSRF protection are still not implemented (Day 4), and frontend screens still run in demo mode. See `docs/SECURITY.md` for the current controls and non-claims, and `docs/FAILURE_HANDLING.md` for backup guidance (keep dumps outside Git).

## 3. What must never be committed

- Real transactions, real balances, real savings figures, real budgets or real account numbers.
- Bank statements, receipts, invoices, tax documents, financial exports, spreadsheets or PDFs containing real money data.
- Database files or local database clusters (`*.db`, `*.sqlite*`, PostgreSQL data directories, dumps, backups).
- Credentials and secrets: `.env`, `.env.local`, API keys, Google OAuth client secrets, database passwords, session secrets, private keys, keystores.
- Backups/archives of personal data (`.zip`, `.bak`, database dumps).
- Private uploads, private screenshots, logs, temporary files, local configuration.
- Generated financial reports/PDFs from real data.
- Any third-party analytics IDs, tracker snippets, ad pixels or telemetry keys.

### `.gitignore` coverage

The root `.gitignore` blocks, among other patterns:

- `node_modules/`, package-manager caches, build output (`dist/`, `.vite/`, coverage, tsbuildinfo)
- `.env`, `.env.*` while explicitly re-allowing `.env.example`, plus key/secret file patterns
- `*.db`, `*.sqlite*`, `*.duckdb`, dumps, `postgres-data/`, `pgdata/`, `.local-db/`, `prisma/dev.db*`
- Backups and archives (`backups/`, `*.bak`, `*.zip`, `*.tar.gz`, …)
- Private financial folders (`private/`, `personal/`, `finance-data/`, `financial-exports/`, `exports/`, `statements/`, `receipts/`, `invoices/`, `bank-statements/`, `*.local.json`, `*.private.*`, …)
- Private uploads and sensitive screenshots (`private-uploads/`, `user-uploads/`, `private-screenshots/`, `*.private.png`, …)
- Generated financial PDFs and reports (`reports/`, `generated-reports/`, `*.financial-report.pdf`, `*.statement.pdf`, `*.monthly-report.pdf`)
- Logs, temporary files, editor/OS files and test/browser artifacts

If a file could contain real money data or secrets, add it to `.gitignore` **before** creating it. When in doubt, leave it out of Git.

### Environment template

`.env.example` documents variable **names** only:

- `VITE_APP_NAME=Financer`, `VITE_API_BASE_URL=http://localhost:4000` (frontend-safe values).
- Backend-only placeholders (`DATABASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`) are commented out and contain no real credentials.

Remember that any `VITE_*` variable is bundled into the browser and is never a secret.

## 4. Runtime privacy in Day 1

Verified in source:

- No `fetch`/XHR calls, analytics SDKs, tracker pixels, telemetry or crash-reporting integrations.
- No cookies, `localStorage`, `sessionStorage` or IndexedDB usage. Demo changes exist only in React memory and disappear on refresh.
- Fonts (Manrope, Bricolage Grotesque via Fontsource) and all illustrations/scripts are bundled locally. No Google Fonts, CDN scripts or remote images are requested.
- Vite dev and preview servers bind to `127.0.0.1`.
- Product reference links in the Demo Dream Board point to `example.com` placeholders. A link opens only when the user clicks it, in a new tab with `rel="noopener noreferrer"`. Financer never fetches product pages, prices or images.
- Toast and bell notifications are in-app only. No email, push or webhook is sent.

### What is NOT claimed or implemented today

- **No database persistence.** Nothing is written to disk or browser storage.
- **No encryption at rest.** Nothing is stored at rest in this milestone.
- **No authentication or OAuth.** Google sign-in is shown as planned with a disabled button. No OAuth client, token, session or Google account exists in the app.
- **No account-level isolation yet.** There is one fictional demo workspace in memory.
- **No backups, exports, audit log or PDF reports.** The Analytics PDF card is an explicitly disabled placeholder.

Because of these limits, **do not enter real financial information** into the Day 1 demo. Only fictional data is appropriate.

## 5. Planned privacy architecture (not built yet)

The future milestones should implement:

1. **Local-first backend:** API and PostgreSQL bound to localhost by default; no cloud dependency required for normal use.
2. **Google authentication with strict account-level isolation:**
   - OAuth authorization-code flow with PKCE handled server-side.
   - Client secrets and tokens kept server-side or in secure HTTP-only, SameSite session cookies; never in `VITE_*` variables.
   - Minimal scopes (basic profile/email) and explicit consent.
   - Every database query scoped by authenticated user id; ownership checks on every resource id; no cross-account data leakage through search, analytics, exports or error messages.
3. **Server-authoritative financial engine:** validated inputs, integer paise, transactional writes, idempotency and immutable ledger corrections.
4. **Local data controls:** account-scoped export and deletion, documented backup locations excluded from Git, clear retention rules.
5. **Transport and storage hardening:** localhost HTTP(S) configuration, encryption decisions at rest documented when persistence exists, secure headers, CSRF protection and rate limiting on auth endpoints.
6. **Dependency hygiene:** review dependencies before adding them, avoid trackers, keep lockfile committed, run audit tooling locally. Do not add analytics “just for development.”

## 6. Contributor checklist before every commit

- [ ] Run `git status` and review every changed/untracked file.
- [ ] Confirm `.env`, `.env.local`, secrets, database files, dumps, backups, private uploads, real statements or screenshots are **not** staged.
- [ ] Confirm any new sample data is fictional and contains no real names beyond reserved placeholders (`example.com`) or invented details.
- [ ] Confirm no new network call, tracker, external font/script/image or telemetry was introduced without explicit review.
- [ ] Do not commit automatically; let a human review the diff first.
- [ ] If a secret was ever exposed, rotate it immediately before cleaning history.

Recommended review commands:

```bash
git status --short
git diff --stat
git diff
git ls-files --others --exclude-standard
git diff --cached --name-only
```

## 7. If sensitive data is accidentally committed

1. **Rotate/revoke** any exposed credential or token immediately. Removing a file in a later commit does not remove it from Git history.
2. Remove the file from the working tree and index (`git rm --cached <file>`), add it to `.gitignore`.
3. Purge it from history with a reviewed history-rewriting tool (for example `git filter-repo`) before pushing, and coordinate force-push with collaborators.
4. Treat any pushed real financial data as compromised: remove it, rotate related secrets, and avoid opening a public issue containing the leaked details. Use GitHub's private security advisory channel for the repository once available.
5. Document the incident privately and improve `.gitignore`/checks to prevent recurrence.

## 8. Reporting

A `SECURITY.md` with a private reporting route can be added when the repository is published. Until then, do not post real financial details or secrets in public issues, discussions or pull requests.
