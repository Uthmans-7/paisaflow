# Wave 1 — Ultra-Fast Daily Capture & Organization

- **Commit:** `e944c28`
- **Date:** 2026-12-23
- **Goal:** Make daily expense logging take **under 2 seconds** — eliminating the #1 reason people quit finance trackers (manual form fatigue).

---

## Key Capabilities Delivered

1. **1-Line Natural-Language Quick-Log Bar:**
   - Parse casual single-line text like `"chai 250 cash"`, `"fuel 1.5k #trip"`, or `"+freelance 25k bank #client"`.
   - Automatically detects direction (`+` for income, default expense), `k` shorthand (`1.5k` → `1500`), matching wallet, `#tags`, and predicted category, with a live preview bar before hitting Enter and an instant **Undo** toast.
2. **1-Tap Quick Presets:**
   - Pin everyday habits (*Chai*, *Office Lunch*, *Fuel Refill*, *Groceries Run*) as clickable pills right below Quick-Log for 1-tap entry with Undo.
3. **Smart Title Memory & Auto-Categorization:**
   - Typing a note in *Add Entry* learns from past transaction history (weighted by exact/prefix/substring match & recency) and built-in Pakistan-friendly keyword hints (*paratha, biryani, foodpanda, indrive, wapda, nayatel, imtiaz, daraz*).
   - Suggests frequent note chips for 1-tap autofill of note, category, wallet, and tags.
4. **Custom Categories Manager:**
   - Add or delete custom Income and Expense categories directly from Overview or inside *Add Entry*.
5. **Project & Event `#Tags`:**
   - Inline `#tag` extraction inside notes plus dedicated `#tag` filter in the Ledger and a *Projects & Events (#Tags)* summary panel on Overview.
6. **1-Tap Duplicate (`⧉`):**
   - Duplicate any recurring or repeated transaction to today's date in one click with Undo.

---

## Current Modular Ownership
- Quick-Log NLP & Auto-Categorization: `src/domain/parsers.js` (`parseQuickLog`, `learnFromNote`, `getNoteSuggestions`)
- Tag Parsing: `src/domain/money.js` (`parseTags`, `extractNoteAndTags`)
- Quick-Log, Presets & Tags UI: `src/ui/overview.js`, `src/ui/modals/importModals.js`
- Duplicate Action: `src/ui/dom.js` (`duplicateTransaction`)
