// @ts-check
/**
 * Shared DOM helpers: HTML escaping, modals, select population, toasts, file downloads,
 * and shared transaction row renderer.
 */

import { todayISO, uid } from '../domain/dates.js';
import { getCategories } from '../domain/ledger.js';
import { CURRENCIES } from '../config/constants.js';
import {
  formatMoney,
  formatMoneyIn,
  getWalletCurrency,
  getWalletName,
  txAmountPrimary,
} from '../domain/money.js';
import { store } from '../state/store.js';

/**
 * Safely escape text for HTML attribute and element interpolation.
 * @param {any} str
 * @returns {string}
 */
export function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const SYMBOLS = Object.values(CURRENCIES)
  .map((c) => c.symbol.replace('$', '\\$'))
  .join('|');
const MONEY_PATTERN = new RegExp(`[+-]?(?:${SYMBOLS})\\d[\\d,]*(?:\\.\\d+)?`, 'g');

/**
 * Escape a sentence for HTML and mark the amounts in it, so that privacy blur hides them.
 * @param {string} text
 * @returns {string}
 */
export function moneyText(text) {
  return escapeHTML(text).replace(MONEY_PATTERN, '<span class="money-val">$&</span>');
}

/**
 * Tooltips can't be blurred, so amounts in them are left out while privacy blur is on.
 * @param {string} text
 * @returns {string}
 */
export function privateTooltip(text) {
  return store.state.privacyBlur ? '' : escapeHTML(text);
}

/** @type {string[]} ids of the open modals, the top one last */
let openModals = [];
/** @type {() => void} */
let modalsChanged = () => {};
/** @type {Map<string, string>} each open modal's field values when it opened */
const openedValues = new Map();
/** Calculators, lists and settings: nothing in them is lost by closing. */
const NO_DRAFT_MODALS = new Set([
  'payoff-modal',
  'zakat-modal',
  'rules-modal',
  'category-modal',
  'period-modal',
  'data-modal',
]);

/** @param {string} id */
function fieldValues(id) {
  /** @type {NodeListOf<HTMLInputElement>} */
  const fields = document.querySelectorAll(
    `#${id} :is(input:not([type="file"]), select, textarea)`
  );
  return JSON.stringify([...fields].map((f) => (f.type === 'checkbox' ? f.checked : f.value)));
}

export const getOpenModals = () => [...openModals];

/** @param {() => void} fn called whenever a modal opens or closes */
export function onModalsChange(fn) {
  modalsChanged = fn;
}

/** @param {string} id */
export function openModal(id) {
  document.getElementById(id)?.classList.remove('hidden');
  openModals = [...openModals.filter((m) => m !== id), id];
  modalsChanged();
  // Some callers fill the form just after opening it, so record its starting values once they finish
  openedValues.delete(id);
  Promise.resolve().then(() => openedValues.set(id, fieldValues(id)));
}

/** @param {string} id */
export function closeModal(id) {
  document.getElementById(id)?.classList.add('hidden');
  openModals = openModals.filter((m) => m !== id);
  openedValues.delete(id);
  modalsChanged();
}

/**
 * Close a modal by a tap outside, a swipe, Escape or the back button. These are easy to do by
 * accident, so ask first if the person has typed something that is not saved.
 * @param {string} id
 * @returns {boolean} false if the person chose to keep it open
 */
export function requestCloseModal(id) {
  const opened = openedValues.get(id);
  const typed = opened !== undefined && opened !== fieldValues(id);
  if (typed && !NO_DRAFT_MODALS.has(id) && !confirm('Discard what you typed?')) return false;
  closeModal(id);
  return true;
}

/**
 * Populate a <select> with current wallets.
 * @param {HTMLSelectElement | null} selectEl
 * @param {string} [selectedId]
 */
export function populateWalletSelect(selectEl, selectedId) {
  if (!selectEl) return;
  selectEl.innerHTML = store.state.wallets
    .map((w) => `<option value="${escapeHTML(w.id)}">${escapeHTML(w.name)}</option>`)
    .join('');
  if (selectedId && store.state.wallets.some((w) => w.id === selectedId)) {
    selectEl.value = selectedId;
  }
}

/**
 * Populate a <select> with categories for a transaction type.
 * @param {HTMLSelectElement | null} selectEl
 * @param {string} type
 * @param {string} [selectedVal]
 */
export function populateCategorySelect(selectEl, type, selectedVal) {
  if (!selectEl) return;
  const list = [...getCategories(store.state, type)];
  if (selectedVal && !list.includes(selectedVal)) list.push(selectedVal);
  selectEl.innerHTML = list
    .map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`)
    .join('');
  if (selectedVal && list.includes(selectedVal)) selectEl.value = selectedVal;
}

let toastTimer = null;

/**
 * Show a temporary toast message with an optional Undo action button.
 * @param {string} msg
 * @param {(() => void) | null} [undoFn=null]
 * @param {{ savesData?: boolean }} [opts] `savesData: false` for messages that stay true even if saving failed
 */
export function showToast(msg, undoFn = null, { savesData = true } = {}) {
  // Some callers announce success just before they commit, so wait until the save has run
  Promise.resolve().then(() => {
    if (savesData && store.saveFailed)
      renderToast('Not saved: browser storage is full or blocked.');
    else renderToast(msg, undoFn);
  });
}

/**
 * @param {string} msg
 * @param {(() => void) | null} [undoFn=null]
 */
function renderToast(msg, undoFn = null) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.innerHTML = '';
  const textSpan = document.createElement('span');
  textSpan.innerHTML = moneyText(msg);
  el.appendChild(textSpan);
  if (typeof undoFn === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-undo-btn';
    btn.textContent = 'Undo';
    btn.addEventListener('click', () => {
      undoFn();
      el.classList.add('hidden');
    });
    el.appendChild(btn);
  }
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), undoFn ? 5000 : 2400);
}

/**
 * Trigger a client-side file download.
 * @param {string} filename
 * @param {string} content
 * @param {string} mime
 */
export function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Duplicate a transaction to today's date with Undo toast.
 * @param {string} txId
 */
export function duplicateTransaction(txId) {
  const orig = store.state.transactions.find((t) => t.id === txId);
  if (!orig) return;
  const copy = {
    ...orig,
    id: uid(),
    date: todayISO(),
    tags: [...(orig.tags || [])],
    splits: orig.splits ? orig.splits.map((s) => ({ ...s })) : undefined,
    hasReceipt: undefined, // The photo belongs to the original purchase
  };
  store.state.transactions.push(copy);
  store.showCycleOf(copy.date);
  store.commit();
  showToast(`Duplicated "${copy.note || copy.category}" to today.`, () => {
    store.state.transactions = store.state.transactions.filter((t) => t.id !== copy.id);
    store.commit();
  });
}

/**
 * Remove an item from one of the state's lists, with an Undo toast that puts it back in place.
 * @param {'ious' | 'bills' | 'presets' | 'rules' | 'goals' | 'assets' | 'debts'} listKey
 * @param {string | null} id
 * @param {(item: any) => string} describe
 * @param {() => void} [afterChange] extra re-render, e.g. for an open modal
 */
export function removeWithUndo(listKey, id, describe, afterChange = () => {}) {
  const idx = store.state[listKey].findIndex((x) => x.id === id);
  if (idx === -1) return;
  const [removed] = store.state[listKey].splice(idx, 1);
  store.commit();
  afterChange();
  showToast(`Deleted ${describe(removed)}.`, () => {
    store.state[listKey].splice(idx, 0, removed);
    store.commit();
    afterChange();
  });
}

/**
 * Remember parts of the state, for an Undo that touches several lists.
 * @param {string[]} keys
 * @returns {() => void} puts them back and saves
 */
export function snapshotForUndo(keys) {
  const saved = JSON.stringify(keys.map((k) => store.state[k]));
  return () => {
    JSON.parse(saved).forEach((value, i) => (store.state[keys[i]] = value));
    store.commit();
  };
}

/**
 * Delete a transaction by ID with an Undo toast.
 * @param {string} txId
 */
export function deleteTransactionWithUndo(txId) {
  const removed = store.state.transactions.find((t) => t.id === txId);
  if (!removed) return;
  store.state.transactions = store.state.transactions.filter((t) => t.id !== txId);
  store.commit();
  showToast(`Deleted "${removed.note || removed.category}".`, () => {
    store.state.transactions.push(removed);
    store.commit();
  });
}

/**
 * Render a single transaction row (shared by Overview, Ledger, Heatmap, and Category Trend modal).
 * Wrapped in a mobile swipe-to-action shell for touch Duplicate / Delete.
 * @param {any} tx
 * @param {boolean} [inLedger=false]
 * @returns {string}
 */
export function renderTxRowHTML(tx, inLedger = false) {
  const { state, ui } = store;
  const isExp = tx.type === 'expense';
  const isInc = tx.type === 'income';
  const hasSplits = Array.isArray(tx.splits) && tx.splits.length > 1;
  const label = hasSplits
    ? `Split (${tx.splits.length})`
    : isExp
      ? tx.category
      : isInc
        ? tx.category
        : 'Transfer';
  const wCur = getWalletCurrency(state, tx.walletId);
  const walletDesc =
    tx.type === 'transfer'
      ? `${getWalletName(state, tx.walletId)} → ${getWalletName(state, tx.toWalletId)}`
      : getWalletName(state, tx.walletId);
  const nativeDisplay = isExp
    ? `-${formatMoneyIn(tx.amount, wCur)}`
    : isInc
      ? `+${formatMoneyIn(tx.amount, wCur)}`
      : formatMoneyIn(tx.amount, wCur);
  const toCur = tx.toWalletId ? getWalletCurrency(state, tx.toWalletId) : wCur;
  const convertedHint =
    tx.type === 'transfer' && Number(tx.toAmount) > 0 && toCur !== wCur
      ? `<div class="item-sub money-val">→ ${escapeHTML(formatMoneyIn(tx.toAmount, toCur))}</div>`
      : wCur !== (state.currency || 'PKR')
        ? `<div class="item-sub money-val">≈ ${escapeHTML(formatMoney(state, txAmountPrimary(state, tx)))}</div>`
        : '';
  const amtClass = isExp ? 'text-out' : isInc ? 'text-in' : 'text-transfer';
  const title = tx.note ? tx.note : label;
  const splitSummary = hasSplits
    ? `<span>&middot;</span><span>${tx.splits
        .map((s) => moneyText(`${s.category} ${formatMoneyIn(s.amount, wCur)}`))
        .join(', ')}</span>`
    : '';
  const tagsHTML = (tx.tags || [])
    .map(
      (tg) =>
        `<button type="button" class="tag-pill" data-filter-tag="${escapeHTML(tg)}">#${escapeHTML(tg)}</button>`
    )
    .join('');
  const reviewHTML = tx.needsReview
    ? `<span class="review-pill">Needs Review</span><button type="button" class="approve-btn" data-approve-tx="${escapeHTML(tx.id)}" title="Mark reviewed">✓</button>`
    : '';
  const receiptHTML = tx.hasReceipt
    ? `<span class="receipt-pill" title="Receipt attached">📎 Receipt</span>`
    : '';
  const bulkCheckbox =
    inLedger && ui.txBulkMode
      ? `<input type="checkbox" class="tx-bulk-check" data-bulk-check="${escapeHTML(tx.id)}" ${ui.txBulkSelected.has(tx.id) ? 'checked' : ''} aria-label="Select entry" />`
      : '';

  return `
    <div class="tx-swipe-wrap">
      <div class="tx-swipe-actions" aria-hidden="true">
        <button type="button" class="tx-swipe-btn tx-swipe-dup" data-swipe-dup="${escapeHTML(tx.id)}">Copy</button>
        <button type="button" class="tx-swipe-btn tx-swipe-del" data-swipe-del="${escapeHTML(tx.id)}">Delete</button>
      </div>
      <div class="tx-row" data-edit-tx="${escapeHTML(tx.id)}" role="button" tabindex="0">
        <div class="tx-left">
          ${bulkCheckbox}
          <span class="tx-tag ${escapeHTML(tx.type)}">${escapeHTML(label)}</span>
          <div class="tx-details">
            <div class="tx-title">${escapeHTML(title)}</div>
            <div class="tx-meta">
              <span>${escapeHTML(walletDesc)}</span>
              <span>&middot;</span>
              <span>${escapeHTML(tx.date)}</span>
              ${splitSummary}
              ${receiptHTML}
              ${reviewHTML}
              ${tagsHTML}
            </div>
          </div>
        </div>
        <div class="tx-right-group">
          <button type="button" class="tx-dup-btn" data-dup-tx="${escapeHTML(tx.id)}" title="Duplicate to today" aria-label="Duplicate to today">⧉</button>
          <div>
            <div class="tx-amount money-val ${amtClass}">${escapeHTML(nativeDisplay)}</div>
            ${convertedHint}
          </div>
        </div>
      </div>
    </div>
  `;
}
