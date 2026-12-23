// @ts-check
/**
 * Pure rollover budget, subscription monthly-equivalent burn, and due-bill helpers.
 */

import { cycleMonthFor, getMonthCycleBounds, shiftMonth, todayISO } from './dates.js';
import { convertCurrency, getWalletCurrency, txCategorySlices } from './money.js';

/**
 * Normalize legacy numeric or Wave 4+ rollover budget config.
 * @param {number | { limit?: number, rollover?: boolean } | null | undefined} raw
 * @returns {{ limit: number, rollover: boolean }}
 */
export function getBudgetCfg(raw) {
  if (typeof raw === 'number') return { limit: raw, rollover: false };
  if (raw && typeof raw === 'object') {
    return { limit: Number(raw.limit) || 0, rollover: !!raw.rollover };
  }
  return { limit: 0, rollover: false };
}

/**
 * One payment of a recurring bill, in the main currency.
 * @param {any} state
 * @param {any} bill
 * @returns {number}
 */
export function billAmountPrimary(state, bill) {
  return convertCurrency(
    Number(bill.amount) || 0,
    getWalletCurrency(state, bill.walletId),
    state?.currency || 'PKR',
    state?.fxRates
  );
}

/**
 * Month (1 to 12) that a quarterly or yearly bill falls in. Bills saved before this field
 * existed use the month they were added.
 * @param {any} bill
 * @returns {number} 0 if unknown
 */
export function getBillDueMonth(bill) {
  const saved = Number(bill.dueMonth);
  if (saved >= 1 && saved <= 12) return saved;
  const from = bill.priceHistory?.[0]?.date || bill.lastLoggedMonth || '';
  return Number(String(from).slice(5, 7)) || 0;
}

/**
 * True if a bill has a payment in the given month.
 * @param {any} bill
 * @param {string} ym
 * @returns {boolean}
 */
export function isBillDueInMonth(bill, ym) {
  const step = bill.cycle === 'yearly' ? 12 : bill.cycle === 'quarterly' ? 3 : 1;
  const dueMonth = getBillDueMonth(bill);
  if (step === 1 || !dueMonth) return true;
  return (Number(ym.slice(5, 7)) - dueMonth + 12) % step === 0;
}

/**
 * Next due date of a bill, today included.
 * @param {any} bill
 * @param {Date} [now]
 * @returns {{ date: string, inDays: number }}
 */
export function getNextBillDue(bill, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (let i = 0; ; i++) {
    const lastDay = new Date(now.getFullYear(), now.getMonth() + i + 1, 0).getDate();
    const due = new Date(
      now.getFullYear(),
      now.getMonth() + i,
      Math.min(Number(bill.dueDay) || 1, lastDay)
    );
    const date = todayISO(due);
    if (due >= today && isBillDueInMonth(bill, date.slice(0, 7))) {
      return { date, inDays: Math.round((due.getTime() - today.getTime()) / 86400000) };
    }
  }
}

/**
 * Monthly equivalent amount of a recurring bill/subscription in primary currency.
 * @param {any} state
 * @param {any} bill
 * @returns {number}
 */
export function billMonthlyEquivalent(state, bill) {
  const amt = billAmountPrimary(state, bill);
  if (bill.cycle === 'weekly') return (amt * 52) / 12;
  if (bill.cycle === 'quarterly') return amt / 3;
  if (bill.cycle === 'yearly') return amt / 12;
  return amt;
}

/**
 * Recurring bills/subscriptions unlogged this month and due now, overdue, or within 3 days.
 * @param {any} state
 * @param {Date} [now]
 * @returns {any[]}
 */
export function getDueRecurringBills(state, now = new Date()) {
  const curYm = todayISO(now).slice(0, 7);
  const todayDom = now.getDate();
  return (state.bills || []).filter((b) => {
    if (b.lastLoggedMonth === curYm || !isBillDueInMonth(b, curYm)) return false;
    const due = Math.min(Number(b.dueDay) || 1, 28);
    return due <= todayDom + 3;
  });
}

/**
 * Compute budget usage including optional previous-cycle rollover surplus.
 * @param {any} state
 * @param {any[]} periodTxs
 * @param {string} selectedMonth
 * @returns {Array<{ category: string, limit: number, rollover: boolean, rolloverBonus: number, effectiveLimit: number, spent: number, pct: number }>}
 */
export function computeBudgetUsage(state, periodTxs, selectedMonth) {
  /** @type {Record<string, number>} */
  const outByCat = {};
  periodTxs
    .filter((t) => t.type === 'expense')
    .forEach((t) => {
      txCategorySlices(state, t).forEach((s) => {
        outByCat[s.category] = (outByCat[s.category] || 0) + s.amount;
      });
    });

  /** @type {Record<string, number>} */
  const prevOutByCat = {};
  const payday = state.paydayStartDay || 1;
  const anchorYm = selectedMonth === 'ALL' ? cycleMonthFor(todayISO(), payday) : selectedMonth;
  const prevBounds = getMonthCycleBounds(shiftMonth(anchorYm, -1), payday);
  (state.transactions || [])
    .filter(
      (t) =>
        t.type === 'expense' &&
        (t.date || '') >= prevBounds.start &&
        (t.date || '') <= prevBounds.end
    )
    .forEach((t) => {
      txCategorySlices(state, t).forEach((s) => {
        prevOutByCat[s.category] = (prevOutByCat[s.category] || 0) + s.amount;
      });
    });

  return Object.entries(state.budgets || {}).map(([category, rawCfg]) => {
    const cfg = getBudgetCfg(rawCfg);
    const rolloverBonus = cfg.rollover ? Math.max(0, cfg.limit - (prevOutByCat[category] || 0)) : 0;
    const effectiveLimit = cfg.limit + rolloverBonus;
    const spent = outByCat[category] || 0;
    const pct = effectiveLimit > 0 ? Math.round((spent / effectiveLimit) * 100) : 0;
    return {
      category,
      limit: cfg.limit,
      rollover: cfg.rollover,
      rolloverBonus,
      effectiveLimit,
      spent,
      pct,
    };
  });
}
