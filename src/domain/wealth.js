// @ts-check
/**
 * Pure wealth calculations: True Net Worth, Snowball/Avalanche debt payoff simulator,
 * and 2.5% Islamic Zakat estimator.
 */

import { iouRemaining } from './khata.js';
import { computeWalletBalances } from './ledger.js';

/**
 * Simulate Snowball (smallest balance first) or Avalanche (highest APR first) debt payoff.
 * @param {Array<{ name: string, balance: number, apr?: number, minPayment: number }>} debts
 * @param {number} extraMonthly
 * @param {'snowball' | 'avalanche'} strategy
 * @returns {{ months: number, totalInterest: number, order: string[], isPaidOff: boolean }} isPaidOff is
 *   false when debt is left after 30 years, usually because the payments don't cover the interest
 */
export function simulateDebtPayoff(debts, extraMonthly, strategy) {
  const items = (debts || [])
    .filter((d) => Number(d.balance) > 0)
    .map((d) => ({
      name: d.name,
      bal: Number(d.balance),
      apr: Number(d.apr) || 0,
      min: Math.max(1, Number(d.minPayment) || 1),
    }));
  if (!items.length) return { months: 0, totalInterest: 0, order: [], isPaidOff: true };

  let months = 0;
  let totalInterest = 0;
  /** @type {string[]} */
  const order = [];

  while (items.some((x) => x.bal > 0.01) && months < 360) {
    months += 1;
    items.forEach((x) => {
      if (x.bal <= 0) return;
      const interest = x.bal * (x.apr / 100 / 12);
      totalInterest += interest;
      x.bal += interest;
    });
    let pool = Math.max(0, Number(extraMonthly) || 0);
    items.forEach((x) => {
      if (x.bal <= 0) {
        pool += x.min;
        return;
      }
      const paid = Math.min(x.bal, x.min);
      x.bal -= paid;
      if (x.bal <= 0.01) {
        x.bal = 0;
        order.push(x.name);
      }
    });
    const active = items.filter((x) => x.bal > 0.01);
    active.sort((a, b) =>
      strategy === 'avalanche' ? b.apr - a.apr || a.bal - b.bal : a.bal - b.bal || b.apr - a.apr
    );
    for (const target of active) {
      if (pool <= 0.01) break;
      const extra = Math.min(target.bal, pool);
      target.bal -= extra;
      pool -= extra;
      if (target.bal <= 0.01) {
        target.bal = 0;
        if (!order.includes(target.name)) order.push(target.name);
      }
    }
  }
  const isPaidOff = items.every((x) => x.bal <= 0.01);
  return { months, totalInterest, order, isPaidOff };
}

/**
 * Compute Balance Sheet summary: Liquid Wallets + Assets - Debts = True Net Worth.
 * @param {any} state
 * @returns {{ balances: Record<string, any>, liquidTotal: number, assetsTotal: number, debtsTotal: number, trueNetWorth: number }}
 */
export function computeNetWorthSummary(state) {
  const balances = computeWalletBalances(state);
  const liquidTotal = Object.values(balances).reduce((s, x) => s + x.balancePrimary, 0);
  const assetsTotal = (state.assets || []).reduce((s, a) => s + (Number(a.value) || 0), 0);
  const debtsTotal = (state.debts || []).reduce((s, d) => s + (Number(d.balance) || 0), 0);
  return {
    balances,
    liquidTotal,
    assetsTotal,
    debtsTotal,
    trueNetWorth: liquidTotal + assetsTotal - debtsTotal,
  };
}

/**
 * Estimate annual 2.5% Zakat across liquid wallets, eligible assets, Khata receivables, minus debts.
 * @param {any} state
 * @param {number} [nisabOverride]
 * @returns {{ liquid: number, eligibleAssets: number, lentOpen: number, borrowedOpen: number, debtsTotal: number, netZakatable: number, nisab: number, eligible: boolean, zakatDue: number }}
 */
export function estimateZakat(state, nisabOverride) {
  const nisab = Math.max(0, Number(nisabOverride ?? state.zakatNisab ?? 180000) || 0);
  const liquid = Object.values(computeWalletBalances(state)).reduce(
    (s, x) => s + Math.max(0, x.balancePrimary),
    0
  );
  const eligibleAssets = (state.assets || [])
    .filter((a) => a.zakatEligible)
    .reduce((s, a) => s + (Number(a.value) || 0), 0);
  const lentOpen = (state.ious || [])
    .filter((x) => !x.settled && x.direction === 'lent')
    .reduce((s, x) => s + iouRemaining(x), 0);
  const borrowedOpen = (state.ious || [])
    .filter((x) => !x.settled && x.direction === 'borrowed')
    .reduce((s, x) => s + iouRemaining(x), 0);
  const debtsTotal = (state.debts || []).reduce((s, d) => s + (Number(d.balance) || 0), 0);
  const netZakatable = Math.max(0, liquid + eligibleAssets + lentOpen - debtsTotal - borrowedOpen);
  const eligible = netZakatable >= nisab;
  return {
    liquid,
    eligibleAssets,
    lentOpen,
    borrowedOpen,
    debtsTotal,
    netZakatable,
    nisab,
    eligible,
    zakatDue: eligible ? netZakatable * 0.025 : 0,
  };
}
