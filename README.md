# PaisaFlow — Offline Personal Finance & Cashflow Tracker (PWA)

A clean, zero-dependency, **100% offline installable PWA** built to answer one question clearly at the end of every month: **where did my money come from, and where did it go?**

PaisaFlow combines flagship international wealth features (**YNAB-style Rollover Budgets**, **Monarch-style Cashflow Maps**, **Snowball vs. Avalanche Debt Payoff**, **Multi-Currency FX**) with **Pakistan-native tools** (**Khata partial repayments + WhatsApp reminders**, **JazzCash/EasyPaisa/SadaPay/Meezan SMS parsing**, **Committee (BC) assets**, and a **2.5% Zakat Estimator**).

- **Live App (GitHub Pages):** https://uthmans-7.github.io/paisaflow/
- **Repository:** https://github.com/Uthmans-7/paisaflow
- **Stack:** Vanilla ES Modules · Modular CSS · Web Crypto (`AES-256-GCM` / `SHA-256`) · `localStorage` + `IndexedDB` · Offline Service Worker · Node 22 Built-In Tests

---

## Documentation Hub

| Document | What It Covers |
| :--- | :--- |
| [**User Guide**](docs/USER_GUIDE.md) | Step-by-step guide to Quick-Log, SMS/CSV import, Rollover Budgets, Khata, Zakat, FX, Reports & Mobile gestures. |
| [**Architecture**](docs/ARCHITECTURE.md) | 4-layer ES Module design (`domain/`, `storage/`, `state/`, `ui/`), CSS cascade, SW caching & future Cloud/Play Store path. |
| [**Data Schema**](docs/DATA_SCHEMA.md) | `schemaVersion: 2` JSON reference, all entity shapes, `IndexedDB` receipts, `.paisaflow` envelope & migrations. |
| [**Security & Privacy**](docs/SECURITY.md) | Zero-server privacy model, `SHA-256` PIN lock, `PBKDF2 + AES-256-GCM` encryption & XSS protections. |
| [**Contributing & Standards**](docs/CONTRIBUTING.md) | ESLint, Prettier, `.editorconfig`, JSDoc `@ts-check`, automated test commands & CI checks. |
| [**Changelog**](CHANGELOG.md) | Chronological release log with commit hashes. |
| [**Waves & Phases Archive**](docs/waves/README.md) | Dedicated milestone docs for every Wave & Phase shipped (listed below). |

### Release Waves & Phases

- [Wave 0 — Foundation & Offline PWA](docs/waves/wave-0-foundation.md) (`5aa9557`, `07374b4`)
- [Wave 1 — 2-Second Quick-Log, Presets, Auto-Categorize & `#Tags`](docs/waves/wave-1-quick-capture.md) (`e944c28`)
- [Wave 2 — Partial Khata, Split Transactions, Goals & CSV Importer](docs/waves/wave-2-khata-goals-csv.md) (`ce39e92`)
- [Wave 3 — Pakistani Bank SMS Parser, Executive PDF Reports, Heatmap, Forecast & PIN](docs/waves/wave-3-sms-reports-pin.md) (`cc3670a`)
- [Wave 4 — Multi-Currency FX, Balance Sheet, Debt Payoff, Zakat, Payday Cycles & Rollover](docs/waves/wave-4-wealth-fx-cycles.md) (`6e68aa9`)
- [Wave 5 — Top Places, Category Trends, Anomaly Alerts, Custom Transfer FX, AES-256 & Receipts](docs/waves/wave-5-polish-crypto.md) (`77d29a4`)
- [Phase 1 — Modular 4-Layer Architecture Refactor, Standards & Automated CI](docs/waves/phase-1-architecture.md) (`cda3911`)
- [Phase 2 — True Mobile-Native Overhaul (Bottom Sheets, 2×2 KPIs, Swipe Rows & iOS Polish)](docs/waves/phase-2-mobile-native.md) (`9648612`)

---

## Install on Your Phone (PWA)

- Open **https://uthmans-7.github.io/paisaflow/** on your phone or desktop.
- **Android (Chrome / Edge):** Tap **Install App** in the top bar (or browser menu → *Add to Home screen*).
- **iPhone (Safari):** Tap **Share** (`↑`) → **Add to Home Screen** (automatic guide banner included).
- Works **100% offline** via `sw.js` (`paisaflow-shell-v10`) with all data saved privately on your device.

---

## Feature Highlights

- **Ultra-Fast Logging:** 1-line Quick-Log (`"chai 250 cash"`, `"fuel 1.5k #trip"`, `"+freelance 25k bank"`), **`🎤` Voice Quick-Log**, 1-tap Presets, quick-amount chips (`+100/+500/+1k/+5k`), Split Categories, Receipt Photos (`IndexedDB`), and **Split with Friend (Auto-Khata)**.
- **Pakistan-Native Imports & Khata:** Paste SMS alerts from **JazzCash, EasyPaisa, SadaPay, NayaPay, Meezan, HBL, UBL, Alfalah** (plus CSV statements), auto-categorize with **Keyword Auto-Rules**, review via **Needs Review** + **Bulk Edit**, and track partial **Khata** repayments with 1-click **WhatsApp Reminder** messages.
- **Visual Cashflow & Deep Insights:** **Cashflow Map (Sankey)**, **Safe-to-Spend Daily Pace**, **6-Month Trend**, **Spending Calendar Heatmap**, **30-Day Cashflow Forecast**, **Top Places Leaderboard**, clickable **Category 6-Month Trend** modals, **`+30%` spending spike** alerts, and **possible duplicate charge** warnings.
- **Wealth, Multi-Currency & Zakat:** Native multi-currency wallets (`PKR`, `USD`, `EUR`, `GBP`, `AED`, `INR`) with editable FX & custom cross-currency transfer received amounts (`toAmount`), **True Net Worth** balance sheet (Gold, Mutual Funds, Stocks, Committee/BC, Credit Cards & EMIs), **Snowball vs. Avalanche** payoff planner, **Savings Goals**, and **2.5% Zakat Estimator**.
- **Budgets, Subscriptions & Reports:** **YNAB-style Rollover Budgets**, **Custom Payday Cycles** (`1–28`), **1-Tap Due Bills Banner**, **Subscription Burn Audit + Price-Hike detection**, and clean **Monthly Executive Report + Print / Save PDF**.
- **Security & Mobile-Native UX:** **AES-256-GCM encrypted backups (`.paisaflow`)**, local `SHA-256` **4-Digit PIN Lock**, **Privacy Blur (`P`)**, Light/Dark mode, **Bottom-Sheet Modals** with swipe-to-dismiss & sticky Save footers, **2×2 mobile KPIs**, **Swipeable Rows** (`Copy`/`Delete` + Undo), and collapsible Ledger filters.

---

## Architecture & Local Development

```text
styles/          # Modular CSS cascade (tokens, base, layout, components, responsive, print)
src/
├── main.js      # App bootstrap, tab/mobile nav wiring, shortcuts, PWA & Service Worker
├── config/      # Currencies, default FX rates, categories, keyword hints
├── domain/      # Pure DOM-free financial engine (dates, money, ledger, budgets, wealth, khata, parsers, analytics)
├── storage/     # Versioned schema migrations, repository adapter, IndexedDB receipts, AES-256-GCM crypto
├── state/       # Centralized reactive store
└── ui/          # Tab renderers, SVG charts, mobile touch gestures, and modal controllers
tests/           # Automated Node unit & integrity tests (node --test)
docs/            # Full technical docs, user guide, and per-wave release notes
```

Serve locally (required for native ES Modules & Service Worker):

```bash
python3 -m http.server 8080
```

Run tests, linter, and formatter:

```bash
npm test          # Run 19 automated unit & integrity tests (node --test)
npm run lint      # Strict ESLint checks
npm run format    # Format code with Prettier
npm run check     # Lint + unit tests
```
