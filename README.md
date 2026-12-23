# PaisaFlow — Offline Personal Finance & Cashflow Tracker (PWA)

A clean, zero-dependency, **installable offline PWA** designed to answer one question clearly at the end of every month: **where did my money come from, and where did it go?**

## Live App & Phone Install (PWA)

- Open **https://uthmans-7.github.io/paisaflow/** on your phone or desktop.
- **Android / Chrome / Edge:** Tap **Install App** in the top bar (or browser menu → *Add to Home screen*).
- **iPhone / Safari:** Tap **Share → Add to Home Screen**.
- Works 100% offline via a local Service Worker (`sw.js`) with all data saved privately in your browser's `localStorage`.

## Features

- **Smart 1-Line Quick-Log Bar:** Type `"chai 250 cash"`, `"fuel 1.5k #trip"`, or `"+freelance 25k bank #client"` and hit Enter—auto-parses type, amount, wallet, `#tags`, and category with a live preview and instant **Undo**.
- **1-Tap Quick Presets & 1-Tap Duplicate (`⧉`):** Pin your most frequent daily expenses (Chai, Lunch, Fuel, Groceries) as 1-tap chips, or duplicate any past entry to today in one click.
- **Smart Title Memory + Auto-Categorize:** Type a familiar note in the entry modal and PaisaFlow automatically suggests past notes and picks your usual category and wallet.
- **Custom Categories & `#Tags`:** Add or remove your own Income/Expense categories and tag trips or projects (`#winter-trip`, `#work`, `#friends`) to track total event spending across categories.
- **Safe-to-Spend Daily Limit:** Automatically calculates how much you can safely spend per day for the rest of the month—reserving unlogged recurring bills and comparing spending pace against days elapsed.
- **Cashflow Map ("Where It Came From → Where It Went"):** Visual Sankey-style flow diagram linking every income source to your expense categories and unspent savings.
- **6-Month Trend Chart:** Interactive Income vs. Spending vs. Net Savings bars across the last 6 months (click any month to jump straight into its Cashflow Map).
- **Multi-Wallet Balances & Reconciliation:** Track Cash, Bank, Mobile Wallets (SadaPay, EasyPaisa, JazzCash), Cards, and Savings—with a one-click **Fix Actual Balance** helper.
- **Monthly Budgets, Recurring Bills & Khata (Lent/Borrowed):** Keep fixed bills and friend splits under control.
- **Privacy Blur (`P` shortcut), Dark Mode & Full Backup:** Blur amounts in public, export/restore JSON backups, or export CSV (including `#tags`).

## Running Locally

No build step or dependencies required—just open `index.html` in any browser, or run:

```bash
python3 -m http.server 8080
```
