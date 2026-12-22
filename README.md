# PaisaFlow — Offline Personal Finance & Cashflow Tracker

A clean, zero-dependency, 100% offline personal finance web app designed to answer one question clearly at the end of every month: **where did my money come from, and where did it go?**

## Features

- **Cashflow Map ("Where It Came From → Where It Went"):** Visual flow diagram linking every income source to your expense categories and leftover savings.
- **2-Second Quick Add (`N` shortcut):** Log **Income (+)**, **Expenses (-)**, and **Wallet Transfers (⇄)** without transfers faking expenses.
- **Multi-Wallet Balances:** Track Cash, Bank, Mobile Wallets (SadaPay, EasyPaisa, JazzCash), Cards, and Savings—with a one-click **"Fix Actual Balance"** reconciliation helper.
- **Monthly Budgets & Recurring Bills:** Set category spending caps and log repeating bills (rent, internet, salary) in one click.
- **Lent & Borrowed (Khata):** Keep track of split bills and friend loans so money doesn't quietly vanish.
- **100% Private & Offline:** Stored locally in browser `localStorage`, with one-click **JSON Backup/Restore** and **CSV Export** for Excel/Sheets.
- **Multi-Currency & Dark Mode:** Supports PKR, USD, EUR, GBP, AED, and INR.

## Running Locally

No build step or server required:

1. Open `index.html` directly in any browser, **or**
2. Serve locally with any static server:
   ```bash
   python3 -m http.server 8080
   ```

## Pushing to GitHub & Hosting on GitHub Pages

```bash
git remote add origin https://github.com/<your-username>/paisaflow.git
git branch -M main
git push -u origin main
```

To host it privately or publicly on **GitHub Pages**, go to **Settings → Pages → Deploy from branch (`main`, `/ (root)`)**. Because all data stays in each browser's `localStorage`, no backend or database is required.
