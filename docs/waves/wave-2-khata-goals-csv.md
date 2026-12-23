# Wave 2 — Khata Partial Repayments, Split Transactions, Goals & CSV Importer

- **Commit:** `ce39e92`
- **Date:** 2026-12-23
- **Goal:** Learn from top international & local trackers (Splitwise, Monarch, YNAB, Udhaar) to handle real-world messy transactions: partial friend returns, multi-category supermarket bills, savings goals, and bulk bank CSV statements.

---

## Key Capabilities Delivered

1. **Partial Khata / IOU Repayments + WhatsApp Reminder Copy:**
   - Replaced all-or-nothing "Settle" with partial payment tracking (`paidAmount`, `payments[]` history chips, progress bar, remaining balance).
   - Optional automatic wallet inflow/outflow entry tagged `#khata` when recording a return.
   - 1-click **Copy Msg** generates a polite, ready-to-paste WhatsApp reminder (`"Assalam-o-Alaikum Hamza! Quick Khata note..."`).
2. **Split Transactions Across Multiple Categories:**
   - Split one receipt (e.g., *Imtiaz supermarket run Rs. 8,200* → *Groceries Rs. 5,400 + Shopping Rs. 2,800*) with live balance validation.
   - Fully reflected across Cashflow Map, Category Breakdowns, Monthly Budgets, and Reports via `txCategorySlices()`.
3. **6-Month Net Worth Curve & Target Savings Goals:**
   - SVG area curve plotting 6-month wallet wealth trajectory on the Wallets tab.
   - Savings Goals (*Emergency Fund*, *New Laptop*, *Trip*) with target deadlines, required monthly savings pace (`Save ~Rs. X/mo`), and a **+ Contribute** flow (optionally transferring funds to your Savings wallet).
4. **Bank / Wallet CSV Statement Importer + Keyword Auto-Rules:**
   - RFC-4180 CSV parser supporting quoted commas, separate Debit/Credit or signed Amount columns, auto-detected headers, live row preview, duplicate skipping, and Undo.
   - User-defined **Keyword Auto-Rules** (`"foodpanda" → Food & Dining`, `"indrive" → Transport & Fuel`, `"upwork" → Freelance`) that take highest priority during manual entry, Quick-Log, CSV import, and SMS parsing.

---

## Current Modular Ownership
- Khata Logic & UI: `src/domain/khata.js`, `src/ui/khata.js`
- Split Slices: `src/domain/money.js` (`txCategorySlices`), `src/ui/modals/txModal.js`
- Net Worth Curve & Goals: `src/ui/charts.js` (`renderNetWorthChart`), `src/ui/wealth.js`
- CSV Parser & Auto-Rules: `src/domain/parsers.js` (`parseCSV`, `normalizeCSVDate`), `src/ui/modals/importModals.js`
