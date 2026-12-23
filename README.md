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
- **Multi-Currency Wallets & Editable FX Rates:** Assign a native currency (`PKR`, `USD`, `EUR`, `GBP`, `AED`, `INR`) per wallet (e.g., *Payoneer USD*, *Meezan PKR*) with automatic FX rollup into your primary currency.
- **Full Balance Sheet (Assets, Debts, Snowball vs. Avalanche & 2.5% Zakat Estimator):** Track Gold (tola), Mutual Funds, PSX/Stocks, Crypto, and Committees (BC) alongside Credit Cards & 0% EMIs, compare Snowball vs. Avalanche debt payoff timelines, and estimate annual 2.5% Zakat against a configurable Nisab threshold.
- **Custom Payday Cycle & Date Range Picker:** Set your salary month start day (e.g., 25th→24th) or switch between Monthly Cycle, Last 30/90 Days, YTD, All Time, and custom date ranges.
- **Subscription Burn Audit & Envelope Budget Rollover:** Track weekly, monthly, quarterly, and yearly subscriptions with Monthly/Yearly burn totals, renewal countdowns, and automatic price-hike tracking—plus YNAB-style Rollover budgets.
- **Needs Review Inbox, Bulk Ledger Edit & Voice Quick-Log (`🎤`):** Auto-flag SMS/CSV imports for 1-tap review, multi-select transactions for bulk recategorize/tag/delete, and speak expenses straight into Quick-Log.
- **Bank & Wallet SMS Paste Parser:** Paste 1 or multiple SMS alerts from **JazzCash, EasyPaisa, SadaPay, NayaPay, Meezan, HBL, UBL, Alfalah**, or any bank—auto-extracts amount, income/expense, wallet, merchant, date, runs Auto-Rules, skips duplicates, and imports in one click with Undo.
- **Monthly "Where Did My Money Go?" Executive Report + Print/PDF:** 1-click statement showing your savings grade, month-over-month deltas, Top 3 Money Leaks, no-spend days, category breakdown, wallet snapshot, clipboard text summary, and clean **Print / Save PDF** export.
- **Spending Calendar Heatmap & 30-Day Cashflow Forecast:** Visual monthly calendar highlighting green no-spend days and heavy spend spikes with tap-to-inspect daily details, paired with a 30-day forward wallet runway chart projecting upcoming recurring bills and optional average daily spend.
- **Local 4-Digit PIN Lock & Backup Safety Nudge:** Optional local `SHA-256` hashed 4-digit PIN lock screen (keypad + keyboard support) plus smart backup reminders tracking days and edits since your last JSON/CSV backup.
- **CSV Statement Importer & Full Backup:** Import Bank / SadaPay / EasyPaisa CSV statements with auto-column mapping, duplicate skipping, and auto-categorization—plus JSON backup/restore and CSV export.
- **True Mobile-Native Experience:** Sticky bottom navigation + floating `+` FAB, slide-up bottom-sheet modals with swipe-to-dismiss & sticky Save footers, compact 2×2 mobile KPI cards, swipe-left transaction actions (Copy/Delete with Undo), collapsible Ledger filters with active count badge, horizontal-scroll quick presets, 1-tap quick-amount chips (`+100/+500/+1k/+5k`), 16px iOS no-zoom inputs (`inputmode="decimal"`), dynamic status-bar `theme-color`, and an iOS Safari Home Screen install guide.
- **Top Places Leaderboard, Category 6-Month Trends & Smart Anomaly Alerts:** Ranked merchant/description breakdown ("Top Places Your Money Goes"), tap-any-category 6-month trend curve modal, automatic `+30%` spending spike alerts, and possible double-charge detection.
- **Custom Transfer FX Received Amount & 1-Tap Due Bills Banner:** Enter the exact received amount on cross-currency transfers (showing effective rate and bank fee/spread), plus a smart due-bills banner to log all due recurring bills in one tap with Undo.
- **AES-256 Password-Encrypted Backups (`.paisaflow`) & Offline Receipt Photos:** Encrypt/decrypt full backups offline with Web Crypto `PBKDF2 + AES-256-GCM` for safe cloud/WhatsApp storage, and attach compressed receipt/bill photos stored offline in `IndexedDB`.
- **Split with Friend (Auto-Khata):** Log a shared expense and automatically create your friend's `lent` Khata IOU (with 1-click 50% split) in the same step.
- **Privacy Blur (`P` shortcut) & Dark Mode:** Blur balances in public with one tap.

## Architecture (Modular ES Modules — Zero Build Step)

PaisaFlow uses native browser ES Modules with a strict 4-layer separation so financial math is 100% pure and testable, storage is swappable (e.g., future cloud sync), and UI modules stay small:

```text
styles/          # Modular CSS cascade (tokens, base, layout, components, responsive, print)
src/
├── main.js      # Bootstrap, tab/mobile nav wiring, shortcuts, PWA & Service Worker
├── config/      # Currencies, default FX rates, categories, keyword hints
├── domain/      # Pure DOM-free financial engine (dates, money, ledger, budgets, wealth, khata, parsers, analytics)
├── storage/     # Versioned schema migrations, repository adapter, IndexedDB receipts, AES-256-GCM crypto
├── state/       # Centralized reactive store
└── ui/          # Thin tab renderers, SVG charts, and modal controllers
tests/           # Automated Node unit tests (node --test)
```

## Running Locally & Code Quality

Serve locally (required for ES Modules & Service Worker):

```bash
python3 -m http.server 8080
```

Run automated tests, ESLint, and Prettier checks:

```bash
npm test          # Run unit tests (node --test)
npm run lint      # Strict ESLint checks
npm run format    # Format code with Prettier
npm run check     # Lint + unit tests
```

