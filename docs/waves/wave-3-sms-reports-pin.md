# Wave 3 — Pakistani Bank SMS Parser, Executive PDF Reports, Heatmap, Forecast & PIN Lock

- **Commit:** `cc3670a`
- **Date:** 2026-12-23
- **Goal:** Eliminate manual entry for Pakistani bank/wallet users, add forward-looking cashflow visibility, provide a shareable monthly statement, and lock down local device privacy.

---

## Key Capabilities Delivered

1. **Pakistani Bank & Mobile Wallet SMS Paste Parser:**
   - Paste one or multiple SMS alerts from **JazzCash, EasyPaisa, SadaPay, NayaPay, Meezan Bank, HBL, UBL, Bank Alfalah, MCB, Faysal, Askari, SCB**, or generic bank alerts.
   - Auto-extracts currency amount (`PKR`, `Rs.`, `USD`, etc.), debit vs. credit direction, embedded date, matching wallet brand, and merchant/counterparty name.
   - Runs user Auto-Rules + history learning, flags duplicates, lets users tweak each row inline, and imports in 1 click with Undo.
2. **Monthly Executive Report + Print / Save PDF:**
   - Clean statement modal featuring Savings Grade (*Strong Saver*, *Healthy Pace*, *Tight Margin*, *Overspent*), Month-over-Month percentage deltas, **Top 3 Money Leaks**, no-spend days, average daily spend, full category table, wallet snapshot, clipboard text summary, and dedicated `@media print` CSS (`styles/print.css`).
3. **Spending Calendar Heatmap:**
   - Full-month Mon–Sun calendar grid highlighting green zero-spend days (with a *No-Spend Days* badge), green income dots, and 4-level heat shading for spending intensity.
   - Tap any day to open an inline drill-down drawer showing that day's entries plus a **`+ Add on this day`** shortcut.
4. **30-Day Cashflow Forecast:**
   - Forward-looking SVG balance runway projecting all unlogged recurring bills and salaries over the next 30 days, with a **`+ Avg Spend: On/Off`** toggle to include daily discretionary burn and status pills (*Safe runway*, *Tight cushion*, *Shortfall risk*).
5. **Local 4-Digit PIN Lock + Backup Safety Nudge:**
   - Optional `SHA-256` hashed 4-digit PIN lock screen with touch keypad + physical keyboard support and session-based locking.
   - Backup Health tracker in header & Backup modal nudging users after 7+ days or 15+ local edits without a download.

---

## Current Modular Ownership
- SMS Parser: `src/domain/parsers.js` (`parseSingleBankSMS`, `parseBankSMSBlock`), `src/ui/modals/importModals.js`
- Executive Report & PIN Gate: `src/domain/analytics.js` (`buildMonthlyReportData`), `src/ui/modals/securityReport.js`, `src/storage/crypto.js` (`hashPin`)
- Heatmap & 30-Day Forecast: `src/ui/charts.js` (`renderSpendingHeatmap`, `renderCashflowForecast`)
- Print Stylesheet: `styles/print.css`
