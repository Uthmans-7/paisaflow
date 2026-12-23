# PaisaFlow Data Schema & Storage Reference

All financial data in PaisaFlow is stored locally on the user's device:
- **Primary State:** `localStorage` under key `paisaflow_v1_state` (JSON).
- **Receipt Photos:** `IndexedDB` database `paisaflow_receipts_v1`, object store `receipts` (keyed by transaction `id`, value = compressed JPEG `data:image/jpeg;base64,...`).
- **Session Unlock Flag:** `sessionStorage` key `paisaflow_pin_unlocked` (`"1"` when unlocked in current browser session).
- **iOS Install Tip Dismiss Flag:** `localStorage` key `paisaflow_ios_tip_dismissed` (`"1"` once dismissed).

---

## 1. Root State Object (`schemaVersion: 3`)

```json
{
  "schemaVersion": 3,
  "isDemo": false,
  "currency": "PKR",
  "theme": "light",
  "privacyBlur": false,
  "categories": {
    "expense": ["Food & Dining", "Groceries", "..."],
    "income": ["Salary", "Freelance", "..."]
  },
  "presets": [],
  "wallets": [],
  "transactions": [],
  "budgets": {},
  "bills": [],
  "ious": [],
  "goals": [],
  "assets": [],
  "debts": [],
  "rules": [],
  "fxRates": { "PKR": 1, "USD": 278, "EUR": 302, "GBP": 352, "AED": 75.7, "INR": 3.3 },
  "paydayStartDay": 1,
  "zakatNisab": 503529,
  "pinHash": "",
  "lastBackupAt": "",
  "unsavedChanges": 0
}
```

---

## 2. Core Entity Shapes

### Wallet
```json
{
  "id": "w_usd",
  "name": "Payoneer USD",
  "type": "Bank",
  "currency": "USD",
  "openingBalance": 240
}
```
- Supported `type`: `"Cash"`, `"Bank"`, `"Mobile Wallet"`, `"Card"`, `"Savings"`.
- Supported `currency`: `"PKR"`, `"USD"`, `"EUR"`, `"GBP"`, `"AED"`, `"INR"`.

### Transaction
```json
{
  "id": "id_m1a2b3_x9k2q",
  "type": "expense",
  "amount": 8200,
  "date": "2026-12-22",
  "walletId": "w_mobile",
  "toWalletId": "w_bank",
  "toAmount": 27450,
  "category": "Split",
  "note": "Imtiaz supermarket run",
  "tags": ["groceries", "monthly"],
  "splits": [
    { "category": "Groceries", "amount": 5400 },
    { "category": "Shopping", "amount": 2800 }
  ],
  "needsReview": true,
  "hasReceipt": true
}
```
- `type`: `"expense" | "income" | "transfer"`.
- `amount`: Stored in the **source wallet's native currency**.
- `toWalletId` (optional): Present only when `type === "transfer"`.
- `toAmount` (optional): Exact received amount in the destination wallet's currency on cross-currency transfers. When omitted, `computeWalletBalances()` falls back to `fxRates`.
- `splits` (optional): Array of `{ category, amount }` slices summing to `amount` (in source wallet currency).
- `needsReview` (optional): `true` for SMS/CSV imported entries awaiting 1-tap approval.
- `hasReceipt` (optional): `true` if a compressed receipt image is stored under this `id` in IndexedDB.

### Budget (Rollover Envelope)
Keyed by expense category name inside `state.budgets`:
```json
{
  "Groceries": { "limit": 22000, "rollover": true },
  "Food & Dining": { "limit": 15000, "rollover": false }
}
```
*(Legacy numeric entries like `"Groceries": 22000` are normalized automatically by `getBudgetCfg()`.)*

### Recurring Bill / Subscription
```json
{
  "id": "id_...",
  "title": "Fiber Internet",
  "type": "expense",
  "cycle": "monthly",
  "amount": 4500,
  "dueDay": 10,
  "dueMonth": 8,
  "walletId": "w_mobile",
  "category": "Bills & Utilities",
  "lastLoggedMonth": "2026-12",
  "priceHistory": [
    { "date": "2026-08-10", "amount": 4000 },
    { "date": "2026-12-01", "amount": 4500 }
  ]
}
```
- `cycle`: `"weekly" | "monthly" | "quarterly" | "yearly"`.
- `dueWeekday` (0 Sunday to 6 Saturday) and `lastLoggedDate`: used by weekly bills only. Older bills without `dueWeekday` use the weekday they were added.
- `dueMonth`: 1 to 12, used by quarterly and yearly bills only. Older bills without it use the month they were added.

### Khata / IOU Record
```json
{
  "id": "id_...",
  "direction": "lent",
  "person": "Hamza",
  "amount": 4500,
  "paidAmount": 2000,
  "payments": [
    { "id": "id_...", "amount": 2000, "date": "2026-12-15", "walletId": "w_mobile", "note": "SadaPay partial return" }
  ],
  "date": "2026-12-10",
  "note": "BBQ dinner split",
  "settled": false
}
```

### Asset, Debt, Goal, Preset & Auto-Rule
- **Asset:** `{ id, name, kind, value, zakatEligible }` (`kind`: Gold, Mutual Fund, Stocks / PSX, Crypto, Committee (BC), Property, Other).
- **Debt:** `{ id, name, balance, apr, minPayment }`.
- **Goal:** `{ id, name, target, saved, deadline }`.
- **Preset:** `{ id, label, type, amount, walletId, category, tags }`.
- **Rule:** `{ id, keyword, type, category }`.

---

## 3. Encrypted Backup Envelope (`.paisaflow`)

Exported via `src/storage/crypto.js` (`encryptStateToBlob`):

```json
{
  "format": "paisaflow-encrypted-v1",
  "kdf": "PBKDF2-SHA256-100k",
  "alg": "AES-256-GCM",
  "salt": "<base64 16-byte random salt>",
  "iv": "<base64 12-byte random IV>",
  "data": "<base64 AES-256-GCM ciphertext + auth tag>"
}
```

---

## 4. Safe Schema Migrations

`migrateState(raw)` in `src/storage/schema.js` runs on every app load and every backup restore (both JSON and encrypted `.paisaflow`):
- Version 3 replaces the old default `zakatNisab` of 180,000 with the 2026 official figure.
- `demoIds` lists the ids of the sample records while `isDemo` is true, so that removing them keeps the user's own.
- Upgrades legacy v1 backups cleanly to `schemaVersion: 3`.
- Backfills missing arrays (`presets`, `assets`, `debts`, `rules`, `goals`, `bills`, `ious`), default `fxRates` (`PKR: 1`), `paydayStartDay`, `zakatNisab`, wallet currencies, bill `cycle` + `priceHistory`, and Khata `paidAmount` + `payments`.
- Ensures zero user data loss across app updates.
