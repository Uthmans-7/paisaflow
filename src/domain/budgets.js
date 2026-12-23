// @ts-check
/**
 * Pure rollover budget, subscription monthly-equivalent burn, and due-bill helpers.
 */

import {
  addDays,
  cycleMonthFor,
  daysBetween,
  getMonthCycleBounds,
  shiftMonth,
  todayISO,
} from './dates.js';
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

/** @param {any} bill @returns {string} date the bill was added, if known */
const billAddedOn = (bill) => bill.priceHistory?.[0]?.date || '';

/** @param {string} iso @returns {number} 0 (Sunday) to 6 (Saturday) */
const weekdayOf = (iso) => new Date(Date.parse(iso)).getUTCDay();

/**
 * Weekday a weekly bill falls on. Bills saved before this field existed use the weekday they
 * were added.
 * @param {any} bill
 * @returns {number} 0 (Sunday) to 6 (Saturday)
 */
export function getBillDueWeekday(bill) {
  const saved = bill.dueWeekday;
  if (Number.isInteger(saved) && saved >= 0 && saved <= 6) return saved;
  return weekdayOf(billAddedOn(bill)) || 0;
}

/**
 * Every date a bill falls due in a period, both ends included.
 * @param {any} bill
 * @param {string} start
 * @param {string} end
 * @returns {string[]}
 */
export function billOccurrences(bill, start, end) {
  const dates = [];
  if (bill.cycle === 'weekly') {
    const added = billAddedOn(bill);
    const from = added > start ? added : start;
    const wait = (getBillDueWeekday(bill) - weekdayOf(from) + 7) % 7;
    for (let d = addDays(from, wait); d <= end; d = addDays(d, 7)) dates.push(d);
    return dates;
  }
  for (let ym = start.slice(0, 7); ym <= end.slice(0, 7); ym = shiftMonth(ym, 1)) {
    const lastDay = Number(getMonthCycleBounds(ym).end.slice(8));
    const day = Math.min(Number(bill.dueDay) || 1, lastDay);
    const date = `${ym}-${String(day).padStart(2, '0')}`;
    if (date >= start && date <= end && isBillDueInMonth(bill, ym)) dates.push(date);
  }
  return dates;
}

/**
 * Whether the payment due on a date is already in the ledger.
 * @param {any} bill
 * @param {string} date
 * @returns {boolean}
 */
export function isBillLogged(bill, date) {
  if (bill.cycle !== 'weekly') return bill.lastLoggedMonth === date.slice(0, 7);
  // Weekly bills used to be logged once a month, on their day of the month
  const legacy = bill.lastLoggedMonth
    ? `${bill.lastLoggedMonth}-${String(bill.dueDay || 1).padStart(2, '0')}`
    : '';
  return date <= (bill.lastLoggedDate || legacy);
}

/**
 * Remember that the payment due on a date was logged.
 * @param {any} bill mutated in place
 * @param {string} date
 */
export function markBillLogged(bill, date) {
  bill.lastLoggedMonth = date.slice(0, 7);
  if (bill.cycle === 'weekly') bill.lastLoggedDate = date;
}

/**
 * Next due date of a bill, today included.
 * @param {any} bill
 * @param {Date} [now]
 * @returns {{ date: string, inDays: number }}
 */
export function getNextBillDue(bill, now = new Date()) {
  const today = todayISO(now);
  const date = billOccurrences(bill, today, addDays(today, 366))[0];
  return { date, inDays: daysBetween(today, date) };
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
 * Bill payments that are not logged yet and are overdue or due within 3 days. Looks at this
 * month, or at the last 4 weeks for weekly bills, which can have several.
 * @param {any} state
 * @param {Date} [now]
 * @returns {Array<{ bill: any, date: string }>}
 */
export function getDueBillPayments(state, now = new Date()) {
  const today = todayISO(now);
  const soon = addDays(today, 3);
  const { start, end } = getMonthCycleBounds(today.slice(0, 7));
  return (state.bills || []).flatMap((bill) => {
    const isWeekly = bill.cycle === 'weekly';
    const from = isWeekly ? addDays(today, -27) : start;
    const to = isWeekly || soon < end ? soon : end;
    return billOccurrences(bill, from, to)
      .filter((date) => !isBillLogged(bill, date))
      .map((date) => ({ bill, date }));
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
