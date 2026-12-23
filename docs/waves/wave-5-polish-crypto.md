# Wave 5 — Mobile Nav + FAB, Deep Spending Insights, Custom Transfer FX, Encrypted Backups & Auto-Khata

- **Commit:** `77d29a4`
- **Date:** 2026-12-23
- **Goal:** Close the final usability, security, and analytical gaps for daily real-world usage.

---

## Key Capabilities Delivered

1. **Mobile Sticky Bottom Nav + Floating `+` FAB + Collapsible Header Tools:**
   - 5-tab mobile bottom bar (`Flow`, `Ledger`, `Wealth`, `Subs`, `Khata` with a live open-IOU dot), floating quick-add `+` FAB, and a collapsible header tools drawer on phone screens (`≤ 720px`).
2. **Top Places Leaderboard + Category 6-Month Trends + Smart Anomaly Alerts:**
   - **Top Places Your Money Goes:** Ranked merchant/description cards showing total spend, entry count, and share of spending; clicking any card filters the Ledger to that merchant.
   - **Category 6-Month Trend Drill-Down:** Tap any expense category under *Where It Went* to open a dedicated 6-month SVG curve with a dashed 6-month average benchmark, period/avg/total stats, and recent transactions.
   - **Smart Reality Check Alerts:** Automatically detects expense categories spiking **`+30%` or more** above their prior 3-month average and spots **possible duplicate charges** (same date, exact amount, and wallet).
3. **Custom Cross-Currency Transfer Received Amount (`toAmount`) + 1-Tap Due Bills Banner:**
   - When transferring between wallets of different currencies (e.g., Payoneer USD → Meezan PKR), enter the **exact amount that landed** in the destination wallet. Displays effective exchange rate and bank fee/spread while keeping balances penny-exact.
   - Smart **Due Recurring Bills Banner** on Overview detects unlogged bills due today, overdue, or within 3 days and provides a **1-Tap "Log All Due"** action with full Undo.
4. **AES-256 Password-Encrypted Backups (`.paisaflow`) + Offline Compressed Receipt Photos:**
   - Client-side `PBKDF2-SHA256` (100k iterations) + `AES-256-GCM` backup export and restore via Web Crypto API — safe for cloud/WhatsApp backup storage.
   - Attach bill/receipt photos inside *Add/Edit Entry* — automatically resized (`≤ 900px`) and JPEG-compressed via `<canvas>` into `IndexedDB` (`paisaflow_receipts_v1`), displayed with a `📎 Receipt` badge on rows.
5. **Split with Friend (Auto-Khata) in Add Entry:**
   - Toggle **Split with Friend** while logging any new expense, enter their name + share (with 1-click **50% Split**), and automatically generate a linked open `lent` Khata record in the same save action.

---

## Current Modular Ownership
- Anomaly & Duplicate Detection: `src/domain/analytics.js`
- Top Merchants & Due Bills: `src/domain/ledger.js`, `src/domain/budgets.js`, `src/ui/overview.js`
- Category 6-Month Trend: `src/ui/charts.js` (`openCategoryTrendModal`)
- Custom Transfer FX, Auto-Khata & Receipts UI: `src/ui/modals/txModal.js`
- AES-256 Vault & IndexedDB Receipts: `src/storage/crypto.js`, `src/storage/receipts.js`
