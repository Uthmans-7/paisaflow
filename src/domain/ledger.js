// @ts-check
/**
 * Pure ledger aggregations: wallet balances (with custom transfer FX), period filtering,
 * category grouping, tags, and top merchants leaderboard.
 */

import { DEFAULT_CATEGORIES } from '../config/constants.js';
import { getActiveDateRange } from './dates.js';
import { convertCurrency, txAmountPrimary, txCategorySlices } from './money.js';

/**
 * List available categories for income or expense.
 * @param {any} state
 * @param {string} type
 * @returns {string[]}
 */
export function getCategories(state, type) {
  const key = type === 'income' ? 'income' : 'expense';
  const list = state?.categories?.[key];
  return Array.isArray(list) && list.length ? list : DEFAULT_CATEGORIES[key];
}

/**
 * List all unique #tags ordered by usage frequency.
 * @param {any} state
 * @returns {string[]}
 */
export function getAllTags(state) {
  /** @type {Record<string, number>} */
  const counts = {};
  (state?.transactions || []).forEach((t) => {
    (t.tags || []).forEach((tag) => {
      counts[tag] = (counts[tag] || 0) + 1;
    });
  });
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag]) => tag);
}

/**
 * Compute per-wallet native balance, inflow, outflow, and primary-currency balance.
 * Respects custom cross-currency transfer `tx.toAmount` when provided.
 * @param {any} state
 * @returns {Record<string, { wallet: any, currency: string, balance: number, balancePrimary: number, inflow: number, outflow: number }>}
 */
export function computeWalletBalances(state) {
  /** @type {Record<string, { wallet: any, currency: string, balance: number, balancePrimary: number, inflow: number, outflow: number }>} */
  const map = {};
  const primaryCur = state?.currency || 'PKR';
  (state?.wallets || []).forEach((w) => {
    const cur = w.currency || primaryCur;
    map[w.id] = {
      wallet: w,
      currency: cur,
      balance: Number(w.openingBalance) || 0,
      balancePrimary: 0,
      inflow: 0,
      outflow: 0,
    };
  });

  (state?.transactions || []).forEach((tx) => {
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'income' && map[tx.walletId]) {
      map[tx.walletId].balance += amt;
      map[tx.walletId].inflow += amt;
    } else if (tx.type === 'expense' && map[tx.walletId]) {
      map[tx.walletId].balance -= amt;
      map[tx.walletId].outflow += amt;
    } else if (tx.type === 'transfer') {
      const fromInfo = map[tx.walletId];
      const toInfo = map[tx.toWalletId];
      if (fromInfo) {
        fromInfo.balance -= amt;
        fromInfo.outflow += amt;
      }
      if (toInfo) {
        const fromCur = fromInfo ? fromInfo.currency : primaryCur;
        const customReceived = Number(tx.toAmount);
        const converted =
          customReceived > 0
            ? customReceived
            : convertCurrency(amt, fromCur, toInfo.currency, state?.fxRates);
        toInfo.balance += converted;
        toInfo.inflow += converted;
      }
    }
  });

  Object.values(map).forEach((info) => {
    info.balancePrimary = convertCurrency(info.balance, info.currency, primaryCur, state?.fxRates);
  });
  return map;
}

/**
 * Filter and sort transactions for the active period range (newest first).
 * @param {any} state
 * @param {{ periodMode: string, selectedMonth: string, customRangeStart?: string, customRangeEnd?: string, now?: Date }} periodOpts
 * @returns {any[]}
 */
export function getPeriodTransactions(state, periodOpts) {
  const range = getActiveDateRange({ ...periodOpts, paydayStartDay: state?.paydayStartDay || 1 });
  const txs = state?.transactions || [];
  const list =
    !range.start || !range.end
      ? [...txs]
      : txs.filter((t) => (t.date || '') >= range.start && (t.date || '') <= range.end);
  return list.sort(
    (a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id)
  );
}

/**
 * Group a list of transactions by category (split-aware, primary currency).
 * @param {any} state
 * @param {any[]} txs
 * @returns {Array<{ name: string, amount: number }>}
 */
export function groupByCategory(state, txs) {
  /** @type {Record<string, number>} */
  const map = {};
  txs.forEach((t) => {
    txCategorySlices(state, t).forEach((slice) => {
      map[slice.category] = (map[slice.category] || 0) + slice.amount;
    });
  });
  return Object.entries(map)
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * Rank top merchants / expense descriptions by total spend.
 * @param {any} state
 * @param {any[]} expenseTxs
 * @param {number} [limit=8]
 * @returns {Array<{ name: string, amount: number, count: number, pct: number }>}
 */
export function getTopMerchants(state, expenseTxs, limit = 8) {
  /** @type {Record<string, { name: string, amount: number, count: number }>} */
  const map = {};
  const totalOut = expenseTxs.reduce((s, t) => s + txAmountPrimary(state, t), 0);
  expenseTxs.forEach((t) => {
    const raw = (t.note || t.category || 'Other').trim();
    const key = raw.toLowerCase();
    if (!map[key]) map[key] = { name: raw, amount: 0, count: 0 };
    map[key].amount += txAmountPrimary(state, t);
    map[key].count += 1;
  });
  return Object.values(map)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, limit)
    .map((m) => ({ ...m, pct: totalOut > 0 ? Math.round((m.amount / totalOut) * 100) : 0 }));
}
