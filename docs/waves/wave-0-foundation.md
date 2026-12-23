# Foundation & Installable PWA (Wave 0)

- **Commits:** `5aa9557` (Initial offline tracker), `07374b4` (PWA + Safe-to-Spend + 6-Month Trend + Privacy Blur)
- **Date:** 2026-12-22
- **Goal:** Solve the core end-of-month confusion (*"Where did my money come from, and where did it go?"*) with a clean, 100% offline-first web app installable on phones.

---

## Key Capabilities Delivered

1. **5-Section Personal Finance Workspace:**
   - **Money Flow (Overview):** KPIs (Income, Expenses, Net Leftover, Total Across Wallets), visual **Cashflow Map** (Sankey-style SVG flow diagram), category breakdowns, and plain-English *Reality Check* insights.
   - **Transactions (Ledger):** Searchable, filterable, date-grouped transaction history supporting Expenses, Income, and Wallet Transfers.
   - **Wallets:** Multi-wallet tracking (Cash, Bank, Mobile Wallet, Savings) with inflow/outflow summaries and 1-click **Fix Actual Balance** reconciliation.
   - **Budgets & Recurring Bills:** Monthly category spending limits and recurring bill templates with 1-click monthly logging.
   - **Lent & Borrowed (Khata):** Track money owed to you and owed by you separately from spending.
2. **Safe-to-Spend Daily Pace (`07374b4`):**
   - Calculates free remaining money after reserving unlogged recurring bills, divides by remaining days in the month, and compares spending pace against calendar time elapsed.
3. **6-Month Income vs. Spending Trend (`07374b4`):**
   - Interactive SVG bar chart comparing inflow vs. outflow across 6 months; clicking any month jumps directly into that month's Money Flow.
4. **Installable Offline PWA + Privacy Blur (`07374b4`):**
   - `manifest.json`, SVG + PNG app icons (`192px` / `512px`), and `sw.js` Service Worker for full offline usage.
   - Light/Dark editorial theme and 1-tap **Privacy Blur** (`P` keyboard shortcut) to mask balances in public.
   - JSON backup/restore and CSV export.

---

## Current Modular Ownership
- Core Flow & KPIs: `src/ui/overview.js`, `src/ui/charts.js`
- Balances & Dates: `src/domain/ledger.js`, `src/domain/dates.js`
- Persistence & Demo Data: `src/storage/schema.js`, `src/storage/repository.js`
- Offline Shell: `sw.js`, `manifest.json`
