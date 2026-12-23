# Phase 2 — True Mobile-Native Overhaul

- **Commit:** `9648612`
- **Date:** 2026-12-23
- **Goal:** Transform the responsive web layout on phones (`≤ 720px` and `≤ 540px`) into a genuinely native-feeling mobile finance app on both Android and iOS Safari.

---

## Key Upgrades Delivered

1. **Native Bottom-Sheet Modals + Swipe-to-Dismiss + Sticky Save Footers:**
   - Modals slide up full-width from the bottom on mobile (`border-radius: 20px 20px 0 0`, `max-height: 92dvh`, top drag-handle pill, safe-area bottom inset).
   - Sticky `.modal-footer` keeps the primary **Save** button visible even when the mobile keyboard is open.
   - Dragging down on any modal header dismisses the sheet (`src/ui/mobile.js`).
2. **Compact 2×2 Mobile KPI Grid:**
   - Below `540px`, `.kpi-strip`, `.kpi-strip-2`, and `.report-kpi-grid` stay in a tight **2×2 grid** with fluid `clamp(15px, 4.4vw, 19px)` typography — cutting first-screen scroll height in half.
3. **Mobile Quick-Log Ergonomics & Horizontal Scroll Presets:**
   - Full-width Quick-Log input + `Log` button on row 1, with `🎤 Voice` and `Paste SMS` cleanly aligned in a 2-column row underneath.
   - Quick Presets scroll horizontally on a single sleek line instead of stacking across multiple rows.
4. **Touch Swipe-to-Action Transaction Rows:**
   - Swipe left on any transaction row (`.tx-swipe-wrap`) on touch devices to reveal **Copy** (duplicate to today) and **Delete** (with Undo toast) buttons without accidentally triggering tap-to-edit.
5. **Collapsible Ledger Filters + 1-Tap Quick-Amount Chips:**
   - Ledger filter dropdowns collapse behind a **`Filters` button with an active-count badge** next to search on phones so transactions appear immediately.
   - Inside *Add/Edit Entry*, tap **`+100`, `+500`, `+1k`, `+5k`, or `Clear`** chips to build amounts rapidly without typing.
6. **iOS Safari Polish, No Auto-Zoom, Chart Hints & Dynamic Theme Color:**
   - Set `font-size: 16px` on mobile inputs/selects (eliminates iOS Safari auto-zoom) and added `inputmode="decimal"` / `"numeric"` to all 25 numeric inputs.
   - Added `touch-action: manipulation` and `overscroll-behavior-y: contain`.
   - Added dismissible **iPhone Safari "Add to Home Screen" guide banner** (`#ios-install-banner`), dynamic `<meta name="theme-color">` light/dark sync, and `"Swipe chart →"` cues that fade once scrolled.

---

## Verification Summary
- ESLint: `0` errors, `0` warnings
- Prettier: `100%` formatted
- Node Unit Tests: `19/19` passed (added `sw.js` full module cache check, `inputmode` audit on all 25 number inputs, and `isIosSafariNotInstalled()` unit tests)
- Service Worker: bumped `sw.js` to `paisaflow-shell-v9` caching `src/ui/mobile.js`
- GitHub Actions CI & GitHub Pages: both verified **green / built** on `9648612`
