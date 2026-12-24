# PaisaFlow User Guide

A practical walkthrough of every feature in PaisaFlow — from 2-second daily logging to monthly executive PDF reports, Khata management, and Zakat estimation.

---

## 1. Installing on Your Phone (Offline PWA)
1. Open **https://uthmans-7.github.io/paisaflow/**.
2. **Android (Chrome / Edge):** Tap **Install App** in the top bar (or browser menu → *Add to Home screen*).
3. **iPhone (Safari):** Follow the built-in install banner — tap **Share** (`↑`) → **Add to Home Screen**.
4. Once installed, PaisaFlow launches full-screen and works **100% offline** (even in Airplane Mode).

---

## 2. Fast Daily Logging (4 Ways)

### A. 1-Line Quick-Log Bar (Fastest)
Type naturally and press **Enter**:
- `"chai 250 cash"` → Expense Rs. 250 · Food & Dining · Cash Pocket
- `"fuel 1.5k #trip"` → Expense Rs. 1,500 · Transport & Fuel · `#trip`
- `"+freelance 25k bank #client"` → Income Rs. 25,000 · Freelance · Main Bank · `#client`
- Supports `k` shorthand (`1.5k` = 1,500), `#tags`, wallet name matching, and instant **Undo**.

### B. Voice Quick-Log (`🎤`)
Tap **`🎤`** next to Quick-Log and speak *"chai 250 cash"* or *"groceries 3500 sadapay"*. Press **Log** to confirm.

### C. 1-Tap Presets
Tap any pinned chip (*Chai*, *Office Lunch*, *Fuel Refill*) to log instantly with 1 tap. Tap **`+ Preset`** to add your own daily habits.

### D. Full Entry Modal (`+ Add Entry` / Mobile `+` in the bottom bar / Keyboard `N`)
- Tap **`+100`, `+500`, `+1k`, `+5k`** quick-amount chips to build amounts quickly on mobile.
- **Split Categories:** Toggle *Split across multiple categories* (e.g., Imtiaz supermarket bill split across Groceries + Shopping).
- **Split with Friend (Auto-Khata):** Toggle *Split with Friend*, enter their name + share (or tap **50% Split**), and PaisaFlow automatically logs a linked *Owes you* Khata IOU.
- **Cross-Currency Transfers:** Pick two wallets with different currencies (e.g., Payoneer USD → Meezan PKR) and enter the exact **Received Amount** that landed — PaisaFlow shows the effective exchange rate and bank fee/spread.
- **Receipt Photo:** Tap **`📎 Attach Photo`** to snap/upload a bill photo (compressed automatically and stored offline).

---

## 3. Importing Bank SMS & CSV Statements

### Pakistani Bank & Wallet SMS Parser
Tap **`Paste SMS`** on Overview or Ledger and paste one or multiple alerts from **JazzCash, EasyPaisa, SadaPay, NayaPay, Meezan Bank, HBL, UBL, Alfalah**, etc.:
- Auto-extracts amount, debit/credit, date, matching wallet, and merchant.
- Skips OTPs, adverts, declined payments and balance alerts.
- Saves moves between your own wallets, and ATM cash, as a **Transfer**, so they don't count as spending. Check the "To" wallet in the preview.
- Runs your **Auto-Rules** (`"foodpanda" → Food & Dining`, `"upwork" → Freelance`) and skips duplicates.
- Imported entries are tagged **`Needs Review`** so you can approve them in one tap inside the Ledger.

### CSV Statement Importer
Open **Transactions → Import CSV**, upload any bank/wallet `.csv` file, confirm column mapping (supports both signed Amount and separate Debit/Credit columns), and import with duplicate protection.

---

## 4. Understanding Where Your Money Goes (Overview Tab)
- **Safe-to-Spend Daily Pace:** Divides remaining free cash (after reserving unlogged recurring bills) by days remaining in your cycle.
- **1-Tap Due Bills Banner:** Alerts you when recurring bills are due today, overdue, or within 3 days — tap **Log All Due** in one click (with Undo). A weekly bill has its own weekday and is listed once for each week not logged yet, going back up to 4 weeks.
- **Cashflow Map (Sankey):** Visually traces every income source on the left to expense categories and savings on the right.
- **6-Month Trend:** Click any month bar to jump straight into that month.
- **Spending Calendar Heatmap:** Green days = zero spend; tap any day to inspect or add entries on that date.
- **30-Day Cashflow Forecast:** Projects your wallet balance 30 days ahead using scheduled bills/salaries and optional average daily variable spend.
- **Category 6-Month Trends:** Tap any category under *Where It Went* to inspect its 6-month trend curve vs. 6-month average.
- **Top Places Leaderboard:** Tap any top merchant card to filter its transactions in the Ledger.
- **Reality Check Alerts:** Highlights your biggest drain, savings rate, **`+30%` spending spikes** vs. 3-month average, and **possible duplicate charges**.

---

## 5. Ledger, Wealth, Budgets & Khata Tabs
- **Transactions (Ledger):** Filter by search, type, wallet, category, or `#tag` (collapsed behind **`Filters`** on phones). Swipe left on any row on mobile to **Copy** or **Delete** (with Undo). Use **Select** for bulk category/tag/approve/delete edits.
- **Wallets & Wealth:** Track multi-currency wallets + custom **FX Rates**, use **Fix Actual Balance** to reconcile drift, add **Assets** (Gold tola, Mutual Funds, Stocks, Committee/BC), add **Debts/EMIs** to compare **Snowball vs. Avalanche** payoff, track **Savings Goals**, and run the **2.5% Zakat Estimator**.
- **Budgets & Subs:** Set monthly spending caps with optional **YNAB-style Rollover**, audit monthly/yearly subscription burn, and spot subscription price hikes (`+12% price`).
- **Lent & Borrowed (Khata):** Record partial repayments with progress bars and tap **Copy Msg** to send a polite WhatsApp reminder.

---

## 6. Payday Cycles, Reports, Backups & Shortcuts
- **Payday Cycle & Custom Ranges:** Tap the month label (or `📅`) in the header to set your salary start day (e.g., 25th → 24th) or switch to Last 30/90 Days, YTD, All Time, or custom dates.
- **Monthly Executive Report / PDF:** Tap **Report / PDF** for a clean statement with savings grade, Top 3 Money Leaks, MoM deltas, clipboard summary, and **Print / Save PDF**.
- **Encrypted Backup & PIN Lock:** Open **Backup / PIN** to download plain JSON, CSV ledger, or a passphrase-protected **AES-256 `.paisaflow`** vault, and optionally enable a **4-Digit PIN Lock**.
- **Desktop Keyboard Shortcuts:** `N` = New Entry · `P` = Toggle Privacy Blur · `Esc` = Close Modal.
