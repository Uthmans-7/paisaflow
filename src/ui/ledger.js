// @ts-check
/**
 * Transactions Ledger tab renderer & event controller:
 * Search/filter bar, Needs Review queue, Bulk Edit actions, and date-grouped rows.
 */

import { getAllTags, getCategories } from '../domain/ledger.js';
import {
  formatMoney,
  getWalletName,
  parseTags,
  txAmountPrimary,
  txCategorySlices,
} from '../domain/money.js';
import { store } from '../state/store.js';
import { escapeHTML, renderTxRowHTML, showToast, snapshotForUndo } from './dom.js';

/**
 * Render the Transactions Ledger tab.
 * @param {any[]} [periodTxs]
 */
export function renderTransactionsTab(periodTxs = store.getPeriodTxs()) {
  const { state, ui } = store;

  const reviewCount = state.transactions.filter((t) => t.needsReview).length;
  const revBtn = document.getElementById('tx-review-filter-btn');
  const revBadge = document.getElementById('tx-review-badge');
  if (revBtn && revBadge) {
    revBadge.textContent = String(reviewCount);
    revBtn.classList.toggle('hidden', reviewCount === 0 && !ui.txReviewOnly);
    revBtn.classList.toggle('active-toggle', ui.txReviewOnly);
  }

  const bulkBtn = document.getElementById('tx-bulk-toggle-btn');
  const bulkBar = document.getElementById('tx-bulk-bar');
  const bulkCountEl = document.getElementById('tx-bulk-count');
  const bulkCatSel = /** @type {HTMLSelectElement | null} */ (
    document.getElementById('tx-bulk-cat-select')
  );
  if (bulkBtn) bulkBtn.classList.toggle('active-toggle', ui.txBulkMode);
  if (bulkBar) bulkBar.classList.toggle('hidden', !ui.txBulkMode);
  if (bulkCountEl) bulkCountEl.innerHTML = `<strong>${ui.txBulkSelected.size}</strong> selected`;
  if (bulkCatSel && ui.txBulkMode) {
    const prevBC = bulkCatSel.value;
    bulkCatSel.innerHTML = ['expense', 'income']
      .map(
        (type) =>
          `<optgroup label="${type === 'income' ? 'Income' : 'Expense'}">${getCategories(
            state,
            type
          )
            .map((c) => `<option value="${escapeHTML(`${type}:${c}`)}">${escapeHTML(c)}</option>`)
            .join('')}</optgroup>`
      )
      .join('');
    if ([...bulkCatSel.options].some((o) => o.value === prevBC)) bulkCatSel.value = prevBC;
  }

  const walletSel = /** @type {HTMLSelectElement} */ (document.getElementById('tx-filter-wallet'));
  const prevW = walletSel.value;
  walletSel.innerHTML =
    `<option value="all">All Wallets</option>` +
    state.wallets
      .map((w) => `<option value="${escapeHTML(w.id)}">${escapeHTML(w.name)}</option>`)
      .join('');
  walletSel.value = [...walletSel.options].some((o) => o.value === prevW) ? prevW : 'all';

  const catSel = /** @type {HTMLSelectElement} */ (document.getElementById('tx-filter-category'));
  const prevC = catSel.value;
  const txCats = [];
  state.transactions.forEach((t) =>
    txCategorySlices(state, t).forEach((s) => txCats.push(s.category))
  );
  const allCats = [
    ...new Set([
      ...getCategories(state, 'expense'),
      ...getCategories(state, 'income'),
      ...txCats,
      'Transfer',
    ]),
  ];
  catSel.innerHTML =
    `<option value="all">All Categories</option>` +
    allCats.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
  catSel.value = [...catSel.options].some((o) => o.value === prevC) ? prevC : 'all';

  const tagSel = /** @type {HTMLSelectElement | null} */ (document.getElementById('tx-filter-tag'));
  const prevT = tagSel ? tagSel.value : 'all';
  if (tagSel) {
    const allTags = getAllTags(state);
    tagSel.innerHTML =
      `<option value="all">All #Tags</option>` +
      allTags.map((tg) => `<option value="${escapeHTML(tg)}">#${escapeHTML(tg)}</option>`).join('');
    tagSel.value = [...tagSel.options].some((o) => o.value === prevT) ? prevT : 'all';
  }

  const q = /** @type {HTMLInputElement} */ (document.getElementById('tx-search').value || '')
    .trim()
    .toLowerCase();
  const typeF = /** @type {HTMLSelectElement} */ (document.getElementById('tx-filter-type')).value;
  const walletF = walletSel.value;
  const catF = catSel.value;
  const tagF = tagSel ? tagSel.value : 'all';

  const activeFilterCount = [typeF, walletF, catF, tagF].filter((v) => v !== 'all').length;
  const filterCountBadge = document.getElementById('ledger-filter-count');
  if (filterCountBadge) {
    filterCountBadge.textContent = String(activeFilterCount);
    filterCountBadge.classList.toggle('hidden', activeFilterCount === 0);
  }

  const sourceList = ui.txReviewOnly ? state.transactions.filter((t) => t.needsReview) : periodTxs;
  const filtered = sourceList.filter((tx) => {
    if (typeF !== 'all' && tx.type !== typeF) return false;
    if (walletF !== 'all' && tx.walletId !== walletF && tx.toWalletId !== walletF) return false;
    if (catF !== 'all' && !txCategorySlices(state, tx).some((s) => s.category === catF))
      return false;
    if (tagF !== 'all' && !(tx.tags || []).includes(tagF)) return false;
    if (q) {
      const tagText = (tx.tags || []).map((tg) => `#${tg}`).join(' ');
      const splitText = txCategorySlices(state, tx)
        .map((s) => s.category)
        .join(' ');
      const hay =
        `${tx.note || ''} ${tx.category || ''} ${splitText} ${tagText} ${getWalletName(state, tx.walletId)} ${getWalletName(state, tx.toWalletId)}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  ui.lastFilteredTxIds = filtered.map((t) => t.id);

  const fIn = filtered
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + txAmountPrimary(state, t), 0);
  const fOut = filtered
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + txAmountPrimary(state, t), 0);
  document.getElementById('tx-summary-bar').innerHTML = `
    <span>Showing <strong>${filtered.length}</strong> ${ui.txReviewOnly ? 'unreviewed ' : ''}entries</span>
    <span>In: <strong class="text-in money-val">${formatMoney(state, fIn)}</strong></span>
    <span>Out: <strong class="text-out money-val">${formatMoney(state, fOut)}</strong></span>
    <span>Net: <strong class="money-val">${formatMoney(state, fIn - fOut, true)}</strong></span>
  `;

  const container = document.getElementById('full-tx-list');
  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state">${ui.txReviewOnly ? 'All caught up! No entries waiting for review.' : 'No matching transactions found.'}</div>`;
    return;
  }

  /** @type {Record<string, any[]>} */
  const groups = {};
  filtered.forEach((tx) => {
    const d = tx.date || 'No date';
    if (!groups[d]) groups[d] = [];
    groups[d].push(tx);
  });

  container.innerHTML = Object.entries(groups)
    .map(([date, rows]) => {
      const dayNet = rows.reduce((s, t) => {
        if (t.type === 'income') return s + txAmountPrimary(state, t);
        if (t.type === 'expense') return s - txAmountPrimary(state, t);
        return s;
      }, 0);
      const niceDate = new Date(date + 'T00:00:00').toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      return `
        <div class="tx-date-group">
          <div class="tx-date-header">
            <span>${escapeHTML(niceDate)}</span>
            <span class="money-val">${dayNet !== 0 ? escapeHTML(formatMoney(state, dayNet, true)) : 'Transfers only'}</span>
          </div>
          ${rows.map((r) => renderTxRowHTML(r, true)).join('')}
        </div>
      `;
    })
    .join('');
}

/**
 * Bind Ledger tab filter, review, and bulk-edit events.
 */
export function bindLedgerEvents() {
  document.getElementById('ledger-filter-toggle-btn')?.addEventListener('click', (e) => {
    const btn = /** @type {HTMLElement} */ (e.currentTarget);
    const drawer = document.getElementById('ledger-filters-drawer');
    if (!drawer) return;
    const isOpen = drawer.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(isOpen));
    btn.classList.toggle('active-toggle', isOpen);
  });

  [
    'tx-search',
    'tx-filter-type',
    'tx-filter-wallet',
    'tx-filter-category',
    'tx-filter-tag',
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => renderTransactionsTab());
    el.addEventListener('change', () => renderTransactionsTab());
  });

  document.getElementById('tx-review-filter-btn')?.addEventListener('click', () => {
    store.ui.txReviewOnly = !store.ui.txReviewOnly;
    renderTransactionsTab();
  });

  document.getElementById('tx-bulk-toggle-btn')?.addEventListener('click', () => {
    store.ui.txBulkMode = !store.ui.txBulkMode;
    if (!store.ui.txBulkMode) store.ui.txBulkSelected.clear();
    renderTransactionsTab();
  });

  document.getElementById('tx-bulk-cancel-btn')?.addEventListener('click', () => {
    store.ui.txBulkMode = false;
    store.ui.txBulkSelected.clear();
    renderTransactionsTab();
  });

  document.getElementById('tx-bulk-select-all-btn')?.addEventListener('click', () => {
    const allSelected =
      store.ui.lastFilteredTxIds.length > 0 &&
      store.ui.lastFilteredTxIds.every((id) => store.ui.txBulkSelected.has(id));
    if (allSelected) store.ui.txBulkSelected.clear();
    else store.ui.lastFilteredTxIds.forEach((id) => store.ui.txBulkSelected.add(id));
    renderTransactionsTab();
  });

  document.getElementById('tx-bulk-apply-cat-btn')?.addEventListener('click', () => {
    if (!store.ui.txBulkSelected.size) {
      showToast('Select at least one entry first.');
      return;
    }
    const picked = /** @type {HTMLSelectElement} */ (document.getElementById('tx-bulk-cat-select'))
      .value;
    const type = picked.slice(0, picked.indexOf(':'));
    const newCat = picked.slice(type.length + 1);
    const selected = store.state.transactions.filter((t) => store.ui.txBulkSelected.has(t.id));
    // An expense category on income (or the other way round) would distort the reports
    const matching = selected.filter((t) => t.type === type);
    const skipped = selected.length - matching.length;
    if (!matching.length) {
      showToast(`"${newCat}" is for ${type} entries, and none are selected.`);
      return;
    }
    const undo = snapshotForUndo(['transactions']);
    matching.forEach((t) => {
      t.category = newCat;
      delete t.splits;
    });
    store.commit();
    showToast(
      `Set "${newCat}" on ${matching.length} ${type} ${matching.length === 1 ? 'entry' : 'entries'}.${skipped ? ` Skipped ${skipped} of another type.` : ''}`,
      undo
    );
  });

  document.getElementById('tx-bulk-apply-tag-btn')?.addEventListener('click', () => {
    if (!store.ui.txBulkSelected.size) {
      showToast('Select at least one entry first.');
      return;
    }
    const input = /** @type {HTMLInputElement} */ (document.getElementById('tx-bulk-tag-input'));
    const newTags = parseTags(input.value);
    if (!newTags.length) {
      showToast('Enter a tag first, e.g. #work.');
      return;
    }
    let count = 0;
    store.state.transactions.forEach((t) => {
      if (store.ui.txBulkSelected.has(t.id)) {
        t.tags = parseTags([...(t.tags || []), ...newTags]);
        count += 1;
      }
    });
    input.value = '';
    store.commit();
    showToast(`Added ${newTags.map((x) => '#' + x).join(' ')} to ${count} entries.`);
  });

  document.getElementById('tx-bulk-approve-btn')?.addEventListener('click', () => {
    if (!store.ui.txBulkSelected.size) {
      showToast('Select entries to approve.');
      return;
    }
    let count = 0;
    store.state.transactions.forEach((t) => {
      if (store.ui.txBulkSelected.has(t.id) && t.needsReview) {
        delete t.needsReview;
        count += 1;
      }
    });
    store.ui.txBulkSelected.clear();
    store.commit();
    showToast(`Approved ${count} reviewed entr${count === 1 ? 'y' : 'ies'}.`);
  });

  document.getElementById('tx-bulk-delete-btn')?.addEventListener('click', () => {
    if (!store.ui.txBulkSelected.size) {
      showToast('Select entries to delete.');
      return;
    }
    const ids = new Set(store.ui.txBulkSelected);
    const removed = store.state.transactions.filter((t) => ids.has(t.id));
    store.state.transactions = store.state.transactions.filter((t) => !ids.has(t.id));
    store.ui.txBulkSelected.clear();
    store.ui.txBulkMode = false;
    store.commit();
    showToast(`Deleted ${removed.length} entries.`, () => {
      store.state.transactions.push(...removed);
      store.commit();
    });
  });
}
