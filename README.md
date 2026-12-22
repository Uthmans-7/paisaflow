# PaisaFlow — Offline Personal Finance & Cashflow Tracker (PWA)

A clean, zero-dependency, **installable offline PWA** designed to answer one question clearly at the end of every month: **where did my money come from, and where did it go?**

## Live App & Phone Install (PWA)

- Open **https://uthmans-7.github.io/paisaflow/** on your phone or desktop.
- **Android / Chrome / Edge:** Tap **Install App** in the top bar (or browser menu → *Add to Home screen*).
- **iPhone / Safari:** Tap **Share → Add to Home Screen**.
- Works 100% offline via a local Service Worker (`sw.js`) with all data saved privately in your browser's `localStorage`.

## Features

- **Safe-to-Spend Daily Limit:** Automatically calculates how much you can safely spend per day for the rest of the month—reserving unlogged recurring bills and comparing spending pace against days elapsed.
- **Cashflow Map ("Where It Came From → Where It Went"):** Visual flow diagram linking every income source to your expense categories and unspent savings.
- **6-Month Trend Chart:** Interactive Income vs. Spending vs. Net Savings bars across the last 6 months (click any month to jump straight into its Cashflow Map).
- **2-Second Quick Add (`N` shortcut):** Log **Income (+)**, **Expenses (-)**, and **Wallet Transfers (⇄)** without transfers faking expenses.
- **Multi-Wallet Balances & Reconciliation:** Track Cash, Bank, Mobile Wallets (SadaPay, EasyPaisa, JazzCash), Cards, and Savings—with a one-click **Fix Actual Balance** helper.
- **Monthly Budgets & Recurring Bills:** Set category limits and log repeating bills in one click.
- **Lent & Borrowed (Khata):** Track split bills and friend loans so money doesn't quietly vanish.
- **Privacy Blur (`P` shortcut) & Dark Mode:** Hide balances in public with one tap.
- **Full Data Ownership:** One-click **JSON Backup/Restore** and **CSV Export** for Excel/Sheets.

## Running Locally

No build step or dependencies required—just open `index.html` in any browser, or run:

```bash
python3 -m http.server 8080
```
