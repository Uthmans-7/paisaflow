# PaisaFlow Architecture

PaisaFlow is a **zero-dependency, 100% client-side offline PWA** built with native browser ES Modules (`<script type="module">`), modular CSS, and zero build tooling. It is engineered with a strict **4-layer architecture** so financial math is completely decoupled from persistence and DOM rendering.

---

## 1. Layered Architecture Overview

```mermaid
flowchart TD
  UI["UI Layer (src/ui/* + src/main.js)"] --> Store["State Store (src/state/store.js)"]
  UI --> Domain["Pure Domain Layer (src/domain/*)"]
  Store --> Storage["Storage & Security Layer (src/storage/*)"]
  Store --> Domain
  Storage --> Config["Config & Constants (src/config/constants.js)"]
  Domain --> Config
```

### Layer Dependency Rules (Non-Negotiable)
1. **`src/config/`** depends on nothing. Holds currencies, default FX rates, default categories, and smart keyword hints.
2. **`src/domain/`** depends **only** on `src/config/` and other `src/domain/` modules. **Zero `window`, `document`, `localStorage`, or network calls.** Every financial formula is a pure function that runs identically in browsers, Node tests, or future native/cloud environments.
3. **`src/storage/`** owns schema migrations, persistence adapters (`LocalStorageRepository`), IndexedDB receipt blobs, and Web Crypto encryption. It never touches the DOM.
4. **`src/state/`** (`store.js`) is the single source of truth combining persisted domain state with transient UI state (`selectedMonth`, `periodMode`, `activeTab`, bulk selections) via a lightweight pub/sub (`subscribe` / `commit` / `notify`).
5. **`src/ui/`** contains thin view renderers, SVG charts, mobile touch gestures, and modal controllers. It calls `domain/` for math and mutates data through `store`.

---

## 2. Directory & Module Inventory

### Styles (`styles/`)
Loaded in strict cascade order via `styles/main.css`:

| File | Responsibility |
| :--- | :--- |
| `styles/tokens.css` | Light (`:root`) and Dark (`[data-theme="dark"]`) CSS custom properties (colors, surfaces, shadows, radii, fonts). |
| `styles/base.css` | CSS reset, base typography, buttons, inputs, selects, toast, `.hidden`, privacy blur, touch ergonomics (`overscroll-behavior-y`, `touch-action`). |
| `styles/layout.css` | `.app-shell`, `.topbar`, banners, tab navigation, grids, footer, mobile nav/FAB base containers. |
| `styles/components.css` | Feature components: Sankey diagram, breakdown bars, ledger rows + swipe shells, wallets, budgets, modals, heatmap, forecast, SMS/CSV tables, PIN overlay, Wave 5 & Phase 2 widgets. |
| `styles/responsive.css` | Breakpoints (`≤ 860px`, `≤ 720px`, `≤ 540px`): bottom-sheet modals, sticky mobile save footers, 2×2 mobile KPIs, horizontal presets, collapsible Ledger filters, 16px iOS no-zoom inputs. |
| `styles/print.css` | Clean A4/PDF `@media print` styling for the Monthly Executive Report. |

### JavaScript Modules (`src/`)

| Layer | Module | Responsibility |
| :--- | :--- | :--- |
| **Entry** | `src/main.js` | Bootstraps store subscription, shell navigation (desktop + mobile bottom nav + FAB), keyboard shortcuts (`N`, `P`, `Esc`, PIN keypad), PWA install prompt, and Service Worker registration. |
| **Config** | `src/config/constants.js` | `STORAGE_KEY`, `SCHEMA_VERSION`, `CURRENCIES`, `DEFAULT_FX_RATES`, `DEFAULT_CATEGORIES`, `KEYWORD_HINTS`. |
| **Domain** | `src/domain/dates.js` | `uid`, ISO date formatting, month shifting, custom payday cycle bounds (`25th → 24th`), active range resolver (`month`, `30d`, `90d`, `ytd`, `custom`, `all`). |
| **Domain** | `src/domain/money.js` | Multi-currency conversion (PKR pivot), wallet currency lookup, split category slicing, money & compact formatting, `#tag` parsing. |
| **Domain** | `src/domain/ledger.js` | Multi-currency wallet balances (respecting custom cross-currency `tx.toAmount`), period filtering, category grouping, Top Merchants leaderboard. |
| **Domain** | `src/domain/budgets.js` | Legacy + rollover budget config normalization, rollover bonus calculation, weekly/monthly/quarterly/yearly subscription burn, due bills detection. |
| **Domain** | `src/domain/wealth.js` | Balance Sheet / True Net Worth, Snowball vs. Avalanche debt payoff simulator, 2.5% Islamic Zakat estimator. |
| **Domain** | `src/domain/khata.js` | Open remaining balance math and polite WhatsApp reminder message generator. |
| **Domain** | `src/domain/parsers.js` | Quick-Log NLP parser, Auto-Categorizer (Rules → History → Built-in Hints), RFC-4180 CSV parser, Pakistani Bank/Wallet SMS alert parser. |
| **Domain** | `src/domain/analytics.js` | `+30%` spending spike detector (vs. 3-month average), possible duplicate charge detector, Monthly Executive Report aggregator. |
| **Storage** | `src/storage/schema.js` | `buildEmptyState`, `buildSampleState` (6 months of demo data), and versioned `migrateState()`. |
| **Storage** | `src/storage/repository.js` | `LocalStorageRepository` adapter (`load`, `save`). Designed as a swappable persistence interface. |
| **Storage** | `src/storage/crypto.js` | `SHA-256` PIN hashing and `PBKDF2-SHA256` + `AES-256-GCM` encrypted `.paisaflow` backup vault. |
| **Storage** | `src/storage/receipts.js` | `IndexedDB` receipt photo CRUD + `<canvas>` JPEG image compressor. |
| **State** | `src/state/store.js` | Reactive store (`state`, `ui`, `commit`, `saveQuiet`, `replaceState`, `subscribe`, `notify`). |
| **UI** | `src/ui/dom.js` | HTML escaping, modal helpers, select population, Undo toast, client downloads, swipeable transaction row renderer. |
| **UI** | `src/ui/charts.js` | Zero-dependency SVG charts: Cashflow Sankey, 6-Month Bars, Calendar Heatmap, 30-Day Forecast, Net Worth Curve, Category 6-Month Trend modal. |
| **UI** | `src/ui/backNav.js` | Phone back button: one history entry per open layer (tab, modals), so back closes the top layer instead of leaving the app. |
| **UI** | `src/ui/mobile.js` | Touch swipe-to-action rows (Copy/Delete), swipe-down bottom sheets, iOS Home Screen install tip, dynamic `<meta name="theme-color">`, chart scroll hints. |
| **UI** | `src/ui/overview.js` | Money Flow tab: KPIs, Quick-Log + Voice, Presets, 1-Tap Due Bills Banner, Safe-to-Spend, Breakdowns, Top Merchants, Reality Check, Tags. |
| **UI** | `src/ui/ledger.js` | Transactions tab: search, collapsible filter drawer + count badge, Needs Review queue, Bulk Edit bar, date-grouped ledger. |
| **UI** | `src/ui/wealth.js` | Wallets & Wealth tab: Balance Sheet KPIs, Wallets + Reconcile, FX Rates, Assets, Debts + Payoff comparison, Zakat Estimator, Savings Goals. |
| **UI** | `src/ui/budgets.js` | Budgets & Subs tab: Rollover Envelopes, Subscription Burn Audit, Price-Hike detection, 1-tap Bill logging. |
| **UI** | `src/ui/khata.js` | Lent & Borrowed tab: Partial Khata repayments, payment history chips, WhatsApp reminder copy. |
| **Modals** | `src/ui/modals/txModal.js` | Add/Edit Entry modal: Quick-Amount chips, Splits, Cross-Currency `toAmount`, Split with Friend (Auto-Khata), Receipt Photos, Note autocomplete. |
| **Modals** | `src/ui/modals/importModals.js` | SMS Parser, CSV Mapper, Keyword Auto-Rules, Category Manager, Quick Presets, Period/Payday modals. |
| **Modals** | `src/ui/modals/securityReport.js` | Monthly Executive Report + Print/PDF, Backup Health Nudge, JSON/CSV/AES-256 export & restore, 4-Digit PIN Lock gate. |

---

## 3. Offline PWA Caching Strategy (`sw.js`)

- `sw.js` precaches every HTML, CSS, JS, icon, and manifest asset under a versioned cache key (currently `paisaflow-shell-v10`).
- Fetch uses **Network-First with Cache Fallback** for same-origin GET requests: GitHub Pages updates arrive immediately when online, while offline launches serve the complete app shell directly from local cache.
- Automated test coverage in `tests/storage-crypto.test.mjs` guarantees that **every `.js` file under `src/` is listed in `sw.js` `CORE_ASSETS`** and exists on disk.

---

## 4. Future Evolution Path (Play Store / App Store / Cloud Sync)

Because `src/domain/` and `src/storage/` are cleanly isolated ES Modules:
- **Cloud Sync / Multi-Device Accounts:** Implement a `CloudSyncRepository` conforming to the same `load()` / `save()` contract in `src/storage/repository.js` (e.g., Supabase, Firebase, or custom REST API) without rewriting domain math or UI views.
- **Native Android & iOS Apps:** Drop in **Vite + Capacitor** on top of the existing `src/` tree to produce `.aab` / `.ipa` store builds with zero rewrite of the financial engine.
