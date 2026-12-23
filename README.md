# PaisaFlow — Offline Personal Finance & Cashflow Tracker (PWA)

A clean, zero-dependency, **installable offline PWA** designed to answer one question clearly at the end of every month: **where did my money come from, and where did it go?**

## Live App & Phone Install (PWA)

- Open **https://uthmans-7.github.io/paisaflow/** on your phone or desktop.
- **Android / Chrome / Edge:** Tap **Install App** in the top bar (or browser menu → *Add to Home screen*).
- **iPhone / Safari:** Tap **Share → Add to Home Screen**.
- Works 100% offline via a local Service Worker (`sw.js`) with all data saved privately in your browser's `localStorage`.

## Features

- **Smart 1-Line Quick-Log Bar:** Type `"chai 250 cash"`, `"fuel 1.5k #trip"`, or `"+freelance 25k bank #client"` and hit Enter—auto-parses type, amount, wallet, `#tags`, and category with a live preview and instant **Undo**.
- **1-Tap Quick Presets & 1-Tap Duplicate (`⧉`):** Pin your most frequent daily expenses (*Chai*, *Lunch*, *Fuel*, *Groceries*) as 1-tap chips, or duplicate any past entry to today in one click.
- **Smart Title Memory + Keyword Auto-Rules:** Define custom keyword rules (`"foodpanda" → Food & Dining`, `"upwork" → Freelance`) plus automatic memory from past notes.
- **Split Transactions:** Split a single supermarket or shopping receipt across multiple categories—accurately reflected in your Cashflow Map, Category Breakdowns, and Monthly Budgets.
- **Custom Categories & `#Tags`:** Add or remove custom Income/Expense categories and tag trips or projects (`#winter-trip`, `#work`, `#friends`).
- **Safe-to-Spend Daily Limit:** Calculates how much you can safely spend per day for the rest of the month—reserving unlogged recurring bills and comparing spending pace against days elapsed.
- **Cashflow Map & 6-Month Trend:** Visual Sankey-style flow diagram ("Where It Came From → Where It Went") plus interactive 6-month Income vs. Spending bars.
- **Wallets, 6-Month Net Worth Curve & Savings Goals:** Track Cash, Bank, Mobile Wallets (SadaPay, EasyPaisa, JazzCash), and Savings alongside a 6-month Net Worth curve and target Savings Goals (*Emergency Fund*, *New Laptop*, *Travel*).
- **Partial Khata / IOU Repayments + WhatsApp Reminder Copy:** Record partial returns from friends with payment history and 1-click **Copy Msg** for WhatsApp.
- **Bank & Wallet SMS Paste Parser:** Paste 1 or multiple SMS alerts from **JazzCash, EasyPaisa, SadaPay, NayaPay, Meezan, HBL, UBL, Alfalah**, or any bank—auto-extracts amount, income/expense, wallet, merchant, date, runs Auto-Rules, skips duplicates, and imports in one click with Undo.
- **Monthly "Where Did My Money Go?" Executive Report + Print/PDF:** 1-click statement showing your savings grade, month-over-month deltas, Top 3 Money Leaks, no-spend days, category breakdown, wallet snapshot, clipboard text summary, and clean **Print / Save PDF** export.
- **Spending Calendar Heatmap & 30-Day Cashflow Forecast:** Visual monthly calendar highlighting green no-spend days and heavy spend spikes with tap-to-inspect daily details, paired with a 30-day forward wallet runway chart projecting upcoming recurring bills and optional average daily spend.
- **Local 4-Digit PIN Lock & Backup Safety Nudge:** Optional local `SHA-256` hashed 4-digit PIN lock screen (keypad + keyboard support) plus smart backup reminders tracking days and edits since your last JSON/CSV backup.
- **CSV Statement Importer & Full Backup:** Import Bank / SadaPay / EasyPaisa CSV statements with auto-column mapping, duplicate skipping, and auto-categorization—plus JSON backup/restore and CSV export.
- **Privacy Blur (`P` shortcut) & Dark Mode:** Blur balances in public with one tap.

## Running Locally

No build step or dependencies required—just open `index.html` in any browser, or run:

```bash
python3 -m http.server 8080
```
