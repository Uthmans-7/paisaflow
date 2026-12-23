// @ts-check
/**
 * Pure analytics: anomaly spike detector (+30% vs 3-month average),
 * duplicate charge detector, and Monthly Executive Report data aggregator.
 */

import { getActiveDateRange, getMonthCycleBounds, shiftMonth, todayISO } from './dates.js';
import { iouRemaining } from './khata.js';
import { computeWalletBalances, getPeriodTransactions, groupByCategory } from './ledger.js';
import { txAmountPrimary, txCategorySlices } from './money.js';

/**
 * Detect expense categories spiking >= 30% above the prior 3-month average.
 * @param {any} state
 * @param {Array<{ name: string, amount: number }>} outByCat
 * @param {string} selectedMonth
 * @returns {Array<{ name: string, amount: number, avg3: number, pctUp: number }>}
 */
export function detectSpendingSpikes(state, outByCat, selectedMonth) {
  if (!selectedMonth || selectedMonth === 'ALL' || !outByCat.length) return [];
  /** @type {Record<string, number>} */
  const priorTotals = {};
  for (let i = -3; i <= -1; i++) {
    const b = getMonthCycleBounds(shiftMonth(selectedMonth, i), state.paydayStartDay || 1);
    (state.transactions || [])
      .filter((t) => t.type === 'expense' && (t.date || '') >= b.start && (t.date || '') <= b.end)
      .forEach((t) =>
        txCategorySlices(state, t).forEach((s) => {
          priorTotals[s.category] = (priorTotals[s.category] || 0) + s.amount;
        })
      );
  }
  return outByCat
    .map((c) => {
      const avg3 = (priorTotals[c.name] || 0) / 3;
      const pctUp = avg3 >= 500 ? Math.round(((c.amount - avg3) / avg3) * 100) : 0;
      return { name: c.name, amount: c.amount, avg3, pctUp };
    })
    .filter((x) => x.pctUp >= 30)
    .sort((a, b) => b.pctUp - a.pctUp);
}

/**
 * Detect possible double charges (same date, exact amount, and wallet on expenses).
 * @param {any[]} periodTxs
 * @returns {any[]}
 */
export function detectPossibleDuplicates(periodTxs) {
  const seen = new Map();
  /** @type {any[]} */
  const dupHits = [];
  (periodTxs || [])
    .filter((t) => t.type === 'expense')
    .forEach((t) => {
      const key = `${t.date}|${Number(t.amount).toFixed(2)}|${t.walletId}`;
      if (seen.has(key)) dupHits.push(t);
      else seen.set(key, t);
    });
  return dupHits;
}

/**
 * Build complete structured data for the Monthly Executive Report / Print PDF view.
 * @param {any} state
 * @param {{ periodMode: string, selectedMonth: string, customRangeStart?: string, customRangeEnd?: string, now?: Date }} periodOpts
 */
export function buildMonthlyReportData(state, periodOpts) {
  const now = periodOpts.now || new Date();
  const activeRange = getActiveDateRange({
    ...periodOpts,
    paydayStartDay: state.paydayStartDay || 1,
    now,
  });
  const targetYm = periodOpts.selectedMonth;
  const isAll = activeRange.mode !== 'month';
  const curTxs = getPeriodTransactions(state, { ...periodOpts, now });
  const curIn = curTxs
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + txAmountPrimary(state, t), 0);
  const curOut = curTxs
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + txAmountPrimary(state, t), 0);
  const net = curIn - curOut;
  const saveRate = curIn > 0 ? Math.round((net / curIn) * 100) : 0;

  const outByCat = groupByCategory(
    state,
    curTxs.filter((t) => t.type === 'expense')
  );
  const inByCat = groupByCategory(
    state,
    curTxs.filter((t) => t.type === 'income')
  );
  const biggestExpense = curTxs
    .filter((t) => t.type === 'expense')
    .sort((a, b) => txAmountPrimary(state, b) - txAmountPrimary(state, a))[0];

  let prevOut = 0;
  let prevIn = 0;
  /** @type {Record<string, number>} */
  const prevOutMap = {};
  let prevLabel = '';
  if (!isAll) {
    const prevYm = shiftMonth(targetYm, -1);
    const prevBounds = getMonthCycleBounds(prevYm, state.paydayStartDay || 1);
    prevLabel = prevBounds.label;
    const prevTxs = (state.transactions || []).filter(
      (t) => (t.date || '') >= prevBounds.start && (t.date || '') <= prevBounds.end
    );
    prevIn = prevTxs
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + txAmountPrimary(state, t), 0);
    prevOut = prevTxs
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + txAmountPrimary(state, t), 0);
    groupByCategory(
      state,
      prevTxs.filter((t) => t.type === 'expense')
    ).forEach(({ name, amount }) => {
      prevOutMap[name] = amount;
    });
  }

  let daysSpan = 30;
  let noSpendDays = 0;
  if (!isAll) {
    const [y, m] = targetYm.split('-').map(Number);
    const totalD = new Date(y, m, 0).getDate();
    const todayStr = todayISO(now);
    const isCur = targetYm === todayStr.slice(0, 7);
    daysSpan = isCur ? Math.max(1, now.getDate()) : totalD;
    const spendDates = new Set(curTxs.filter((t) => t.type === 'expense').map((t) => t.date));
    for (let d = 1; d <= daysSpan; d++) {
      const iso = `${targetYm}-${String(d).padStart(2, '0')}`;
      if (!spendDates.has(iso)) noSpendDays += 1;
    }
  }

  const walletMap = computeWalletBalances(state);
  const liquidTotal = Object.values(walletMap).reduce((s, x) => s + x.balancePrimary, 0);
  const assetsTotal = (state.assets || []).reduce((s, a) => s + (Number(a.value) || 0), 0);
  const debtsTotal = (state.debts || []).reduce((s, d) => s + (Number(d.balance) || 0), 0);
  const totalNetWorth = liquidTotal + assetsTotal - debtsTotal;
  const openLent = (state.ious || [])
    .filter((x) => !x.settled && x.direction === 'lent')
    .reduce((s, x) => s + iouRemaining(x), 0);
  const openBorrowed = (state.ious || [])
    .filter((x) => !x.settled && x.direction === 'borrowed')
    .reduce((s, x) => s + iouRemaining(x), 0);

  let grade = { label: 'Balanced', cls: 'ok' };
  if (curIn === 0 && curOut === 0) grade = { label: 'No activity', cls: 'warn' };
  else if (net < 0) grade = { label: 'Overspent', cls: 'over' };
  else if (saveRate >= 30) grade = { label: 'Strong Saver', cls: 'ok' };
  else if (saveRate >= 15) grade = { label: 'Healthy Pace', cls: 'ok' };
  else grade = { label: 'Tight Margin', cls: 'warn' };

  return {
    periodLabel: activeRange.label,
    isAll,
    curIn,
    curOut,
    net,
    saveRate,
    grade,
    outByCat,
    inByCat,
    biggestExpense,
    prevIn,
    prevOut,
    prevOutMap,
    prevLabel,
    avgDailySpend: curOut / Math.max(1, daysSpan),
    noSpendDays,
    daysSpan,
    walletMap,
    totalNetWorth,
    openLent,
    openBorrowed,
  };
}
