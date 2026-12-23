# Wave 4 — Multi-Currency FX, Full Balance Sheet, Payday Cycles, Rollover Budgets & Bulk Review

- **Commit:** `6e68aa9`
- **Date:** 2026-12-23
- **Goal:** Match flagship international wealth apps (Monarch Money, Copilot, YNAB, PocketSmith) while staying deeply Pakistan-native (Payoneer USD freelancers, Gold tola, Committee/BC assets, 2.5% Zakat).

---

## Key Capabilities Delivered

1. **Multi-Currency Wallets & Editable FX Rates:**
   - Every wallet supports its own native currency (`PKR`, `USD`, `EUR`, `GBP`, `AED`, `INR`) — ideal for freelancers holding Payoneer USD alongside Meezan PKR.
   - Editable FX table (`FX Rates` modal) automatically rolls up foreign wallets and transactions into your primary display currency with inline `≈ Rs. X` hints.
2. **Full Balance Sheet (Assets, Debts, Snowball vs. Avalanche & 2.5% Zakat):**
   - **True Net Worth** strip (`Liquid Wallets + Assets − Debts`) integrated into the 6-month Net Worth curve.
   - **Assets & Investments:** Track Gold (tola), Mutual Funds, PSX/Stocks, Crypto, Property, and Office Committees (BC), each flagged as Zakat-eligible or exempt.
   - **Debts, Credit Cards & 0% EMIs:** Compare **Snowball** (smallest balance first) vs. **Avalanche** (highest APR first) payoff timelines, debt-free month, and total interest saved with an interactive extra-monthly payment input.
   - **2.5% Zakat Estimator:** Computes net Zakatable wealth (`Liquid Wallets + Zakat-Eligible Assets + Receivable Khata − Debts − Payable Khata`) against a configurable Nisab threshold.
3. **Custom Payday Cycle & Flexible Date Ranges:**
   - Configure salary start day (`1–28`, e.g., 25th → 24th) so monthly cycles match when you actually get paid.
   - Switch between Monthly Cycle, Last 30 Days, Last 90 Days, YTD, All Time, or any Custom Date Range.
4. **Subscription Burn Audit & YNAB-Style Rollover Budgets:**
   - Support `weekly`, `monthly`, `quarterly`, and `yearly` recurring cycles with normalized Monthly/Yearly burn totals, next-due countdown, and automatic **price-hike tracking** (`+12% price` badge when subscription cost increases).
   - Optional **Rollover** toggle per budget category automatically carries unspent budget surplus forward from the prior cycle.
5. **Needs Review Queue, Bulk Ledger Edit & Voice Quick-Log (`🎤`):**
   - SMS & CSV imports auto-flag as `Needs Review` with a dedicated Ledger filter and 1-tap `✓` approve button.
   - **Select** mode enables multi-select bulk recategorize, bulk `#tag`, bulk approve, and bulk delete (with Undo).
   - Web Speech API **`🎤` Voice Quick-Log** dictates expenses hands-free into the Quick-Log bar.

---

## Current Modular Ownership
- FX & Multi-Currency: `src/domain/money.js`, `src/domain/ledger.js`
- Wealth, Debt Payoff & Zakat: `src/domain/wealth.js`, `src/ui/wealth.js`
- Payday Cycle & Ranges: `src/domain/dates.js`, `src/ui/modals/importModals.js`
- Rollover Budgets & Subscription Audit: `src/domain/budgets.js`, `src/ui/budgets.js`
- Review Queue, Bulk Edit & Voice: `src/ui/ledger.js`, `src/ui/overview.js`
