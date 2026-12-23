// @ts-check
/**
 * Pure currency conversion, money formatting, tag parsing, and split slice helpers.
 */

import { CURRENCIES, DEFAULT_FX_RATES } from '../config/constants.js';

/**
 * Convert an amount between two currency codes using state's FX rates (PKR pivot).
 * @param {number} amount
 * @param {string} fromCur
 * @param {string} toCur
 * @param {Record<string, number>} [fxRates]
 * @returns {number}
 */
export function convertCurrency(amount, fromCur, toCur, fxRates = DEFAULT_FX_RATES) {
  const val = Number(amount) || 0;
  const f = fromCur || toCur;
  if (f === toCur) return val;
  const rates = fxRates || DEFAULT_FX_RATES;
  const inPkr = val * (Number(rates[f]) || 1);
  return inPkr / (Number(rates[toCur]) || 1);
}

/**
 * Convert an amount for storage, dropping float noise so switching there and back is exact.
 * @param {any} amount
 * @param {string} fromCur
 * @param {string} toCur
 * @param {Record<string, number>} [fxRates]
 * @returns {number}
 */
function convertStored(amount, fromCur, toCur, fxRates) {
  const val = convertCurrency(Number(amount) || 0, fromCur, toCur, fxRates);
  const rounded = roundMoney(val);
  return Math.abs(rounded - val) < 1e-6 ? rounded : val;
}

/**
 * Round to two decimals, for form fields and new entries.
 * @param {any} amount
 * @returns {number}
 */
export function roundMoney(amount) {
  return Math.round((Number(amount) || 0) * 100) / 100;
}

/**
 * Change the main currency. Budgets, goals, assets, debts, khata and nisab are kept in the main
 * currency, so convert them. Wallets, entries and bills keep their own currency.
 * @param {any} state mutated in place
 * @param {string} toCur
 */
export function switchPrimaryCurrency(state, toCur) {
  const fromCur = state.currency || 'PKR';
  if (fromCur === toCur) return;
  /** @param {any} item @param {string[]} keys */
  const convert = (item, keys) => {
    for (const key of keys) {
      if (item[key] !== undefined && item[key] !== null) {
        item[key] = convertStored(item[key], fromCur, toCur, state.fxRates);
      }
    }
  };
  // A wallet with no currency of its own follows the main one, so pin it first
  (state.wallets || []).forEach((w) => (w.currency = w.currency || fromCur));
  Object.entries(state.budgets || {}).forEach(([category, cfg]) => {
    if (typeof cfg === 'number') {
      state.budgets[category] = convertStored(cfg, fromCur, toCur, state.fxRates);
    } else convert(cfg, ['limit']);
  });
  (state.goals || []).forEach((g) => convert(g, ['target', 'saved']));
  (state.assets || []).forEach((a) => convert(a, ['value']));
  (state.debts || []).forEach((d) => convert(d, ['balance', 'minPayment']));
  (state.ious || []).forEach((x) => {
    convert(x, ['amount', 'paidAmount']);
    (x.payments || []).forEach((p) => convert(p, ['amount']));
  });
  convert(state, ['zakatNisab']);
  state.currency = toCur;
}

/**
 * Look up a wallet's currency code, falling back to state primary currency.
 * @param {any} state
 * @param {string} walletId
 * @returns {string}
 */
export function getWalletCurrency(state, walletId) {
  const w = state?.wallets?.find((x) => x.id === walletId);
  return w?.currency || state?.currency || 'PKR';
}

/**
 * Look up a wallet's display name.
 * @param {any} state
 * @param {string} walletId
 * @returns {string}
 */
export function getWalletName(state, walletId) {
  const w = state?.wallets?.find((x) => x.id === walletId);
  return w ? w.name : 'Unknown Wallet';
}

/**
 * Conversion multiplier from a transaction's wallet currency to state primary currency.
 * @param {any} state
 * @param {any} tx
 * @returns {number}
 */
export function txCurrencyScale(state, tx) {
  const wCur = getWalletCurrency(state, tx.walletId);
  const pCur = state?.currency || 'PKR';
  if (wCur === pCur) return 1;
  return convertCurrency(1, wCur, pCur, state?.fxRates);
}

/**
 * Transaction amount expressed in the state's primary currency.
 * @param {any} state
 * @param {any} tx
 * @returns {number}
 */
export function txAmountPrimary(state, tx) {
  return (Number(tx.amount) || 0) * txCurrencyScale(state, tx);
}

/**
 * Break a transaction into split category slices (or single category) in primary currency.
 * @param {any} state
 * @param {any} tx
 * @returns {Array<{ category: string, amount: number }>}
 */
export function txCategorySlices(state, tx) {
  const scale = txCurrencyScale(state, tx);
  if (Array.isArray(tx.splits) && tx.splits.length > 0) {
    return tx.splits.map((s) => ({
      category: s.category || 'Uncategorized',
      amount: (Number(s.amount) || 0) * scale,
    }));
  }
  return [{ category: tx.category || 'Uncategorized', amount: (Number(tx.amount) || 0) * scale }];
}

/**
 * Format an amount in a specific currency code.
 * @param {number} amount
 * @param {string} currencyCode
 * @param {boolean} [signed=false]
 * @returns {string}
 */
export function formatMoneyIn(amount, currencyCode, signed = false) {
  const cfg = CURRENCIES[currencyCode] || CURRENCIES.PKR;
  const abs = Math.abs(Number(amount) || 0);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  });
  if (signed) {
    if (amount > 0) return `+${cfg.symbol}${formatted}`;
    if (amount < 0) return `-${cfg.symbol}${formatted}`;
  } else if (amount < 0) {
    return `-${cfg.symbol}${formatted}`;
  }
  return `${cfg.symbol}${formatted}`;
}

/**
 * Format an amount in the state's primary currency.
 * @param {any} state
 * @param {number} amount
 * @param {boolean} [signed=false]
 * @returns {string}
 */
export function formatMoney(state, amount, signed = false) {
  return formatMoneyIn(amount, state?.currency || 'PKR', signed);
}

/**
 * Format large numbers compactly for chart axis labels (e.g. 145k, 1.2M).
 * @param {number} val
 * @returns {string}
 */
export function formatCompact(val) {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}k`;
  return `${sign}${Math.round(abs)}`;
}

/**
 * Normalize a string or array of #tags into deduplicated lowercase slugs.
 * @param {string | string[] | null | undefined} raw
 * @returns {string[]}
 */
export function parseTags(raw) {
  if (!raw) return [];
  const tokens = Array.isArray(raw) ? raw : String(raw).split(/[\s,]+/);
  const seen = new Set();
  const out = [];
  tokens.forEach((t) => {
    const clean = String(t)
      .trim()
      .replace(/^#+/, '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  });
  return out;
}

/**
 * Extract inline #tags from a note string and merge with explicit tag input.
 * @param {string} noteStr
 * @param {string} [explicitTagsStr='']
 * @returns {{ note: string, tags: string[] }}
 */
export function extractNoteAndTags(noteStr, explicitTagsStr = '') {
  const inlineTags = [];
  const cleanNote = String(noteStr || '')
    .replace(/(^|\s)#([a-zA-Z0-9_-]+)/g, (_, pre, tag) => {
      inlineTags.push(tag);
      return pre;
    })
    .replace(/\s+/g, ' ')
    .trim();
  return {
    note: cleanNote,
    tags: parseTags([...parseTags(explicitTagsStr), ...inlineTags]),
  };
}
