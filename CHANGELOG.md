# Changelog

All notable releases, feature waves, and architecture phases for **PaisaFlow** are documented here. See [`docs/waves/`](./docs/waves/README.md) for detailed breakdowns of each milestone.

---

## [SMS Reading] — 2026-12-24
- Dates such as `2026-12-18` keep their day (they were all saved as the 20th).
- Adverts, loan offers and lucky draws are skipped.
- An alert goes to the wallet it came from, so Easypaisa and SadaPay no longer land in JazzCash. If the bank it names has no wallet here, the fallback wallet is used.
- Moves between your own wallets, and ATM cash when there is a Cash wallet, are saved as transfers. The preview has a Transfer type, and the second alert about the same transfer is marked as a duplicate.
- Entries are named after the shop or person.
- Tried with 84 made-up messages: prize scams, charges that will apply later and scheduled payments are skipped, Roman Urdu payments are read, and bills, phone load and bank charges get their own names.
- The preview can show the skipped messages, so a real payment that was missed can be spotted.
- Expanded automated tests to 224.

## [QA Fixes: Phone Screens & Smaller Issues] — 2026-12-23
- Phones: the `+` button sits in the bottom bar and messages show above an open form, so neither covers content. "Print / Save PDF" fits on the report, and entries no longer show coloured corner marks.
- Entries: a new split starts empty, "Split with Friend" asks for a missing name or share, and a copied entry no longer shows a receipt it doesn't have.
- Wealth: "Fix Actual Balance" corrects the wallet without counting as income or expense, the debt planner says when a debt is not paid off within 30 years, and the zakat nisab starts at the 2026 official figure (`schemaVersion` 3).
- Reality Check counts rollover before saying a category is over budget.
- Sample data: every wallet has money in it, and removing it keeps your own entries, with Undo (`demoIds`).
- Keyboard: Enter opens the selected entry.
- Expanded automated tests to 97.

## [QA Fixes: Weekly Bills, Privacy & PIN] — 2026-12-23
- Bills: a weekly bill has a weekday (`dueWeekday`) and comes due every week in the due banner, Safe-to-Spend and the forecast.
- Privacy blur hides every amount, including the ones in charts, insights, tooltips and messages.
- PIN lock: from the 5th wrong PIN in a row the keypad locks for 30 seconds or more, and the keyboard can't reach the app behind it.
- "Reset Everything" also deletes receipt photos.
- A changed backup file can't run code: number fields are checked on restore, and a Content Security Policy allows only the app's own files.
- Expanded automated tests to 89.

## [QA Fixes: Right Amounts] — 2026-12-23
- Imports: SMS messages with no payment (OTP, declined, balance only) are skipped, and the amount, direction and currency of the rest are read correctly. CSV reads `Rs. 1,500` as 1,500 and no longer takes a date column as the amount. Quick-Log takes the price in `2 burgers 500`.
- Currency: changing the main currency converts budgets, goals, assets, debts, khata and nisab, with Undo. Khata repayments and goal transfers are converted for foreign wallets.
- Bills: quarterly and yearly bills have a due month (`dueMonth`) and come due only then.
- Payday cycles: the app shows the cycle that contains today.
- Deleting a wallet moves its balance and entries to another wallet. A goal contribution always moves the money. Bulk "Set Category" changes only entries of the same type. All three have Undo.
- Expanded automated tests to 81.

## [QA Fixes: Data Safety & Phone Use] — 2026-12-23
- Data safety: two open tabs no longer overwrite each other, data that cannot be read is kept for download instead of being replaced by demo data, and a full or blocked storage shows a warning.
- Deleting a Khata record, bill, preset, rule, goal, asset or debt offers Undo. Restoring a backup asks first and offers Undo. A CSV export no longer counts as a backup.
- Phones: Khata and bill cards fit the screen, the Flow tab no longer scrolls sideways on small phones, and the back button closes the open form or tab (`src/ui/backNav.js`).
- A half-typed form asks before it is thrown away by a tap outside, a swipe, Escape or the back button.
- Bumped Service Worker cache to `paisaflow-shell-v10` and expanded automated tests to 24.

## [Phase 2 — Mobile-Native Overhaul] (`9648612`) — 2026-12-23
- Added slide-up mobile bottom-sheet modals with top drag handle, swipe-down header dismissal, and sticky Save footers (`src/ui/mobile.js`, `styles/responsive.css`).
- Upgraded mobile KPI strips to a compact **2×2 grid** with fluid `clamp()` sizing.
- Added touch **swipe-left transaction row actions** (`Copy` and `Delete` with Undo toast).
- Added collapsible **Ledger Filters drawer** with active-filter count badge and **1-tap quick-amount chips** (`+100`, `+500`, `+1k`, `+5k`, `Clear`).
- Added single-line horizontal-scroll Quick Presets, 2-row mobile Quick-Log layout, `16px` iOS no-zoom inputs, `inputmode="decimal"`/`"numeric"` across all 25 numeric fields, dynamic `<meta name="theme-color">`, chart scroll hints, and an iOS Safari Home Screen install guide.
- Bumped Service Worker cache to `paisaflow-shell-v9` and expanded automated tests to 19/19 passing.
- Full notes: [docs/waves/phase-2-mobile-native.md](./docs/waves/phase-2-mobile-native.md)

## [Phase 1 — Modular Architecture Refactor] (`cda3911`) — 2026-12-23
- Replaced legacy monoliths (`app.js`, `styles.css`) with a **4-layer native ES Module architecture** (25 modules under `src/`) and **7 modular stylesheets** under `styles/`.
- Isolated all financial formulas into pure DOM-free modules under `src/domain/` and introduced versioned schema migrations (`schemaVersion: 2`) + swappable `LocalStorageRepository` under `src/storage/`.
- Added strict code standards: `eslint.config.mjs`, `.prettierrc`, `.editorconfig`, `jsconfig.json` (`// @ts-check`), `package.json`, Node built-in unit tests (`tests/*.test.mjs`), and GitHub Actions CI (`.github/workflows/ci.yml`).
- Full notes: [docs/waves/phase-1-architecture.md](./docs/waves/phase-1-architecture.md)

## [Wave 5 — Polish, Insights & Encrypted Vault] (`77d29a4`) — 2026-12-23
- Added mobile sticky bottom nav bar, floating `+` Quick-Add FAB, and collapsible header tools tray.
- Added **Top Places Leaderboard**, clickable **Category 6-Month Trend** SVG drill-down modal, `+30%` spending spike alerts, and possible double-charge detection.
- Added **Custom Cross-Currency Transfer Received Amount (`toAmount`)** with effective FX rate & fee/spread readout, plus **1-Tap Due Bills Banner** (`Log All Due` with Undo).
- Added **AES-256-GCM password-encrypted backups (`.paisaflow`)**, offline compressed **Receipt Photos (`IndexedDB`)**, and **Split with Friend (Auto-Khata)** inside *Add Entry*.
- Full notes: [docs/waves/wave-5-polish-crypto.md](./docs/waves/wave-5-polish-crypto.md)

## [Wave 4 — Multi-Currency, Balance Sheet & Rollover Budgets] (`6e68aa9`) — 2026-12-23
- Added **Multi-Currency Wallets** (`PKR`, `USD`, `EUR`, `GBP`, `AED`, `INR`) with editable FX rates and automatic primary-currency rollup.
- Added **Full Balance Sheet** (*Assets*: Gold, Mutual Funds, PSX/Stocks, Crypto, Committee/BC; *Debts*: Credit Cards & 0% EMIs), **Snowball vs. Avalanche** payoff simulator, and **2.5% Zakat Estimator**.
- Added **Custom Payday Cycle** (`1–28`) & flexible date ranges (Last 30/90d, YTD, All Time, Custom).
- Added **Subscription Burn Audit** (weekly/monthly/quarterly/yearly + price-hike badges), **YNAB-style Rollover Budgets**, **Needs Review** inbox, **Bulk Ledger Edit**, and **`🎤` Voice Quick-Log**.
- Full notes: [docs/waves/wave-4-wealth-fx-cycles.md](./docs/waves/wave-4-wealth-fx-cycles.md)

## [Wave 3 — SMS Parser, Executive Reports, Heatmap, Forecast & PIN] (`cc3670a`) — 2026-12-23
- Added **Pakistani Bank & Wallet SMS Paste Parser** (JazzCash, EasyPaisa, SadaPay, NayaPay, Meezan, HBL, UBL, Alfalah, etc.).
- Added **Monthly Executive Report + Print / Save PDF** with savings grade, Top 3 Money Leaks, MoM deltas, and clipboard summary.
- Added **Spending Calendar Heatmap** with day drill-down, **30-Day Cashflow Forecast**, **Local 4-Digit `SHA-256` PIN Lock**, and **Backup Health Nudge**.
- Full notes: [docs/waves/wave-3-sms-reports-pin.md](./docs/waves/wave-3-sms-reports-pin.md)

## [Wave 2 — Partial Khata, Splits, Goals & CSV Importer] (`ce39e92`) — 2026-12-23
- Added **Partial Khata Repayments** with payment history and 1-click **WhatsApp Reminder Copy**.
- Added **Split Transactions** across multiple categories.
- Added **6-Month Net Worth Curve**, **Savings Goals** with monthly pace & contributions, **RFC-4180 CSV Statement Importer**, and **Keyword Auto-Rules**.
- Full notes: [docs/waves/wave-2-khata-goals-csv.md](./docs/waves/wave-2-khata-goals-csv.md)

## [Wave 1 — 2-Second Daily Capture] (`e944c28`) — 2026-12-23
- Added **1-Line Natural-Language Quick-Log**, **1-Tap Quick Presets** with Undo, **Smart Title Memory**, **Custom Categories Manager**, **`#Tags`**, and **1-Tap Duplicate (`⧉`)**.
- Full notes: [docs/waves/wave-1-quick-capture.md](./docs/waves/wave-1-quick-capture.md)

## [Foundation & Offline PWA] (`5aa9557`, `07374b4`) — 2026-12-22
- Initial 100% offline personal finance & cashflow tracker with Cashflow Sankey Map, 5 tabs, wallet reconciliation, JSON/CSV backup, Safe-to-Spend daily pace, 6-Month Trend chart, Light/Dark themes, Privacy Blur, and installable PWA Service Worker.
- Full notes: [docs/waves/wave-0-foundation.md](./docs/waves/wave-0-foundation.md)
