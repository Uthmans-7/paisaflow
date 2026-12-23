// @ts-check
/**
 * Pure rollover budget, subscription monthly-equivalent burn, and due-bill helpers.
 */

import { getMonthCycleBounds, shiftMonth, todayISO } from './dates.js';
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
 * Monthly equivalent amount of a recurring bill/subscription in primary currency.
 * @param {any} state
 * @param {any} bill
 * @returns {number}
 */
export function billMonthlyEquivalent(state, bill) {
  const amt = convertCurrency(
    Number(bill.amount) || 0,
    getWalletCurrency(state, bill.walletId),
    state?.currency || 'PKR',
    state?.fxRates
  );
  if (bill.cycle === 'weekly') return (amt * 52) / 12;
  if (bill.cycle === 'quarterly') return amt / 3;
  if (bill.cycle === 'yearly') return amt / 12;
  return amt;
}

/**
 * Calendar days remaining until a bill's next due day.
 * @param {number} dueDay
 * @param {Date} [now]
 * @returns {number}
 */
export function daysUntilNextDue(dueDay, now = new Date()) {
  const todayD = now.getDate();
  const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const target = Math.min(Number(dueDay) || 1, dim);
  if (target >= todayD) return target - todayD;
  return dim - todayD + target;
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
    if (b.lastLoggedMonth === curYm) return false;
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
  const anchorYm = selectedMonth === 'ALL' ? todayISO().slice(0, 7) : selectedMonth;
  const prevBounds = getMonthCycleBounds(shiftMonth(anchorYm, -1), state.paydayStartDay || 1);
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
