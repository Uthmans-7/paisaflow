// @ts-check
/**
 * Add / Edit Transaction Modal controller:
 * Expense / Income / Transfer, Split Categories, Cross-Currency Received Amount (toAmount),
 * Split with Friend (Auto-Khata), Offline Receipt Photos (IndexedDB), Smart Note Memory & Tags.
 */

import { CURRENCIES } from '../../config/constants.js';
import { todayISO, uid } from '../../domain/dates.js';
import { getAllTags, getCategories } from '../../domain/ledger.js';
import {
  convertCurrency,
  extractNoteAndTags,
  formatMoney,
  formatMoneyIn,
  getWalletCurrency,
  parseTags,
} from '../../domain/money.js';
import { getNoteSuggestions, learnFromNote } from '../../domain/parsers.js';
import { store } from '../../state/store.js';
import {
  compressImageToDataUrl,
  deleteReceipt,
  getReceipt,
  saveReceipt,
} from '../../storage/receipts.js';
import {
  closeModal,
  duplicateTransaction,
  escapeHTML,
  openModal,
  populateCategorySelect,
  populateWalletSelect,
  showToast,
} from '../dom.js';

let currentTxType = 'expense';
let userPickedCategory = false;
/** @type {string | null} */
let pendingReceiptDataUrl = null;
let pendingReceiptRemoved = false;

export function getCurrentTxType() {
  return currentTxType;
}

function renderNoteSuggestions() {
  const wrap = document.getElementById('note-suggestions');
  if (!wrap || currentTxType === 'transfer') {
    if (wrap) wrap.classList.add('hidden');
    return;
  }
  const query = /** @type {HTMLInputElement} */ (document.getElementById('tx-note')).value;
  const suggestions = getNoteSuggestions(
    store.state,
    query,
    currentTxType === 'income' ? 'income' : 'expense'
  );
  if (!suggestions.length) {
    wrap.classList.add('hidden');
    return;
  }
  wrap.classList.remove('hidden');
  wrap.innerHTML = suggestions
    .map(
      (s) =>
        `<button type="button" class="suggestion-chip" data-pick-note="${escapeHTML(s.note)}" data-pick-cat="${escapeHTML(s.category)}" data-pick-wallet="${escapeHTML(s.walletId)}" data-pick-tags="${escapeHTML((s.tags || []).join(', '))}">${escapeHTML(s.note)} &middot; ${escapeHTML(s.category)}</button>`
    )
    .join('');
}

function renderTxTagChips() {
  const wrap = document.getElementById('tx-tag-chips');
  if (!wrap) return;
  const all = getAllTags(store.state).slice(0, 8);
  wrap.innerHTML = all
    .map(
      (tg) =>
        `<button type="button" class="suggestion-chip" data-toggle-tx-tag="${escapeHTML(tg)}">#${escapeHTML(tg)}</button>`
    )
    .join('');
}

function renderSplitRows(rows = []) {
  const wrap = document.getElementById('tx-splits-rows');
  if (!wrap) return;
  const cats = getCategories(store.state, currentTxType);
  const list =
    rows.length >= 2
      ? rows
      : [
          { category: cats[0] || 'Other Expense', amount: '' },
          { category: cats[1] || cats[0] || 'Other Expense', amount: '' },
        ];
  wrap.innerHTML = list
    .map((r, i) => {
      const opts = [...new Set([...cats, r.category].filter(Boolean))]
        .map(
          (c) =>
            `<option value="${escapeHTML(c)}" ${c === r.category ? 'selected' : ''}>${escapeHTML(c)}</option>`
        )
        .join('');
      return `
        <div class="split-row">
          <select class="select split-cat">${opts}</select>
          <input class="input split-amt" type="number" step="0.01" min="0" placeholder="Amount" value="${r.amount !== '' && r.amount !== undefined ? escapeHTML(r.amount) : ''}" />
          ${list.length > 2 ? `<button type="button" class="btn-ghost btn-sm" data-del-split="${i}" aria-label="Remove split">&times;</button>` : '<span></span>'}
        </div>
      `;
    })
    .join('');
  updateSplitStatus();
}

function readSplitRows() {
  /** @type {Array<{ category: string, amount: number }>} */
  const rows = [];
  document.querySelectorAll('#tx-splits-rows .split-row').forEach((row) => {
    const category = /** @type {HTMLSelectElement} */ (row.querySelector('.split-cat')).value;
    const amount =
      parseFloat(/** @type {HTMLInputElement} */ (row.querySelector('.split-amt')).value) || 0;
    if (amount > 0) rows.push({ category, amount });
  });
  return rows;
}

function updateSplitStatus() {
  const statusEl = document.getElementById('tx-splits-status');
  if (!statusEl) return;
  const total =
    parseFloat(/** @type {HTMLInputElement} */ (document.getElementById('tx-amount')).value) || 0;
  const alloc = readSplitRows().reduce((s, r) => s + r.amount, 0);
  const diff = total - alloc;
  if (total > 0 && Math.abs(diff) < 0.01) {
    statusEl.innerHTML = `<strong class="text-in">Balanced: ${escapeHTML(formatMoney(store.state, alloc))}</strong>`;
  } else {
    statusEl.innerHTML = `Allocated: <strong>${escapeHTML(formatMoney(store.state, alloc))}</strong> / ${escapeHTML(formatMoney(store.state, total))} (${diff >= 0 ? formatMoney(store.state, diff) + ' left' : 'over by ' + formatMoney(store.state, Math.abs(diff))})`;
  }
}

function syncSplitVisibility() {
  const isTransfer = currentTxType === 'transfer';
  const toggle = /** @type {HTMLInputElement | null} */ (
    document.getElementById('tx-split-toggle')
  );
  const toggleRow = document.getElementById('tx-split-toggle-row');
  const splitsWrap = document.getElementById('tx-splits-wrap');
  const catField = document.getElementById('tx-category-field');
  if (!toggle || !toggleRow || !splitsWrap || !catField) return;
  toggleRow.classList.toggle('hidden', isTransfer);
  const isSplit = !isTransfer && toggle.checked;
  splitsWrap.classList.toggle('hidden', !isSplit);
  catField.classList.toggle('hidden', isTransfer || isSplit);
  if (isSplit) updateSplitStatus();
}

function renderTxReceiptPreview(dataUrl) {
  const wrap = document.getElementById('tx-receipt-preview-wrap');
  const img = /** @type {HTMLImageElement | null} */ (document.getElementById('tx-receipt-img'));
  const status = document.getElementById('tx-receipt-status');
  if (!wrap || !img || !status) return;
  if (dataUrl) {
    img.src = dataUrl;
    wrap.classList.remove('hidden');
    const kb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
    status.textContent = `Receipt attached (~${kb} KB compressed offline)`;
  } else {
    img.removeAttribute('src');
    wrap.classList.add('hidden');
    status.textContent = 'Receipt / Bill Photo (saved offline in browser)';
  }
}

function syncTransferFxField(preserveUserValue = false) {
  const field = document.getElementById('tx-to-amount-field');
  const label = document.getElementById('tx-to-amount-label');
  const input = /** @type {HTMLInputElement | null} */ (document.getElementById('tx-to-amount'));
  const hint = document.getElementById('tx-fx-hint');
  if (!field || !input) return;

  if (currentTxType !== 'transfer') {
    field.classList.add('hidden');
    return;
  }
  const fromId = /** @type {HTMLSelectElement} */ (document.getElementById('tx-wallet')).value;
  const toId = /** @type {HTMLSelectElement} */ (document.getElementById('tx-to-wallet')).value;
  const fromCur = getWalletCurrency(store.state, fromId);
  const toCur = getWalletCurrency(store.state, toId);
  if (fromCur === toCur) {
    field.classList.add('hidden');
    input.value = '';
    return;
  }
  field.classList.remove('hidden');
  if (label) label.textContent = `Received Amount (${toCur})`;
  const amt =
    parseFloat(/** @type {HTMLInputElement} */ (document.getElementById('tx-amount')).value) || 0;
  const expected = convertCurrency(amt, fromCur, toCur, store.state.fxRates);
  if (!preserveUserValue) {
    input.value = amt > 0 ? String(Number(expected.toFixed(CURRENCIES[toCur]?.decimals ?? 2))) : '';
  }
  const actual = parseFloat(input.value) || 0;
  if (hint) {
    if (amt > 0 && actual > 0) {
      const effRate = actual / amt;
      const diff = actual - expected;
      const feeTxt =
        Math.abs(diff) >= 0.5
          ? ` (${diff < 0 ? 'fee/spread ' : '+'}${formatMoneyIn(Math.abs(diff), toCur)})`
          : '';
      hint.textContent = `1 ${fromCur} = ${effRate.toFixed(2)} ${toCur}${feeTxt}`;
    } else {
      hint.textContent = `Default FX: 1 ${fromCur} ≈ ${convertCurrency(1, fromCur, toCur, store.state.fxRates).toFixed(2)} ${toCur}`;
    }
  }
}

function syncKhataSplitUI() {
  const row = document.getElementById('tx-khata-row');
  const wrap = document.getElementById('tx-khata-wrap');
  const toggle = /** @type {HTMLInputElement | null} */ (
    document.getElementById('tx-khata-toggle')
  );
  if (!row || !wrap || !toggle) return;
  const isEdit = !!(/** @type {HTMLInputElement} */ (document.getElementById('tx-id')).value);
  const show = currentTxType === 'expense' && !isEdit;
  row.classList.toggle('hidden', !show);
  if (!show) toggle.checked = false;
  wrap.classList.toggle('hidden', !show || !toggle.checked);
}

export function syncTxTypeUI(type, existingCat) {
  currentTxType = type;
  document.querySelectorAll('[data-tx-type]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-tx-type') === type);
  });
  const isTransfer = type === 'transfer';
  document.getElementById('tx-wallet-label').textContent = isTransfer ? 'From Wallet' : 'Wallet';
  document.getElementById('tx-to-wallet-field').classList.toggle('hidden', !isTransfer);
  if (!isTransfer) {
    populateCategorySelect(
      /** @type {HTMLSelectElement} */ (document.getElementById('tx-category')),
      type,
      existingCat
    );
  }
  syncSplitVisibility();
  syncTransferFxField(false);
  syncKhataSplitUI();
  renderNoteSuggestions();
}

export function openTxModal(existingTx = null) {
  const { state } = store;
  if (state.wallets.length === 0) {
    showToast('Create at least one wallet first.');
    return;
  }
  /** @type {HTMLFormElement} */ (document.getElementById('tx-form')).reset();
  userPickedCategory = !!existingTx;
  pendingReceiptDataUrl = null;
  pendingReceiptRemoved = false;
  renderTxReceiptPreview(null);
  document.getElementById('tx-auto-hint')?.classList.add('hidden');
  const splitToggle = /** @type {HTMLInputElement | null} */ (
    document.getElementById('tx-split-toggle')
  );
  const khataToggle = /** @type {HTMLInputElement | null} */ (
    document.getElementById('tx-khata-toggle')
  );
  if (khataToggle) khataToggle.checked = false;
  // Not part of the form reset, so the last entry's split would come back
  document.getElementById('tx-splits-rows')?.replaceChildren();

  populateWalletSelect(
    /** @type {HTMLSelectElement} */ (document.getElementById('tx-wallet')),
    existingTx?.walletId || state.wallets[0].id
  );
  populateWalletSelect(
    /** @type {HTMLSelectElement} */ (document.getElementById('tx-to-wallet')),
    existingTx?.toWalletId || (state.wallets[1] ? state.wallets[1].id : state.wallets[0].id)
  );

  if (existingTx) {
    document.getElementById('tx-modal-title').textContent = 'Edit Entry';
    /** @type {HTMLInputElement} */ (document.getElementById('tx-id')).value = existingTx.id;
    /** @type {HTMLInputElement} */ (document.getElementById('tx-amount')).value = String(
      existingTx.amount
    );
    /** @type {HTMLInputElement} */ (document.getElementById('tx-date')).value = existingTx.date;
    /** @type {HTMLInputElement} */ (document.getElementById('tx-note')).value =
      existingTx.note || '';
    /** @type {HTMLInputElement} */ (document.getElementById('tx-tags')).value = (
      existingTx.tags || []
    )
      .map((t) => `#${t}`)
      .join(' ');
    document.getElementById('tx-delete-btn').classList.remove('hidden');
    document.getElementById('tx-duplicate-btn')?.classList.remove('hidden');
    const hasSplits = Array.isArray(existingTx.splits) && existingTx.splits.length > 1;
    if (splitToggle) splitToggle.checked = hasSplits;
    syncTxTypeUI(existingTx.type, existingTx.category);
    if (existingTx.type === 'transfer' && Number(existingTx.toAmount) > 0) {
      const toAmtEl = /** @type {HTMLInputElement | null} */ (
        document.getElementById('tx-to-amount')
      );
      if (toAmtEl) toAmtEl.value = String(existingTx.toAmount);
      syncTransferFxField(true);
    }
    if (hasSplits) renderSplitRows(existingTx.splits);
    if (existingTx.hasReceipt) {
      getReceipt(existingTx.id).then((url) => {
        const curId = /** @type {HTMLInputElement} */ (document.getElementById('tx-id')).value;
        if (url && curId === existingTx.id) renderTxReceiptPreview(url);
      });
    }
  } else {
    document.getElementById('tx-modal-title').textContent = 'Add Entry';
    /** @type {HTMLInputElement} */ (document.getElementById('tx-id')).value = '';
    /** @type {HTMLInputElement} */ (document.getElementById('tx-date')).value = todayISO();
    /** @type {HTMLInputElement} */ (document.getElementById('tx-tags')).value = '';
    document.getElementById('tx-delete-btn').classList.add('hidden');
    document.getElementById('tx-duplicate-btn')?.classList.add('hidden');
    if (splitToggle) splitToggle.checked = false;
    syncTxTypeUI('expense');
  }
  renderTxTagChips();
  openModal('tx-modal');
  setTimeout(() => document.getElementById('tx-amount')?.focus(), 40);
}

/**
 * Bind all Transaction Modal events.
 * @param {{ openCategoryModal: (type: string) => void }} deps
 */
export function bindTxModalEvents({ openCategoryModal }) {
  document.getElementById('open-add-btn')?.addEventListener('click', () => openTxModal());
  document.getElementById('mobile-add-btn')?.addEventListener('click', () => openTxModal());
  document.getElementById('tx-add-cat-btn')?.addEventListener('click', () => {
    openCategoryModal(currentTxType === 'income' ? 'income' : 'expense');
  });

  document.querySelectorAll('[data-tx-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      userPickedCategory = false;
      syncTxTypeUI(btn.getAttribute('data-tx-type') || 'expense');
    });
  });

  document.getElementById('tx-category')?.addEventListener('change', () => {
    userPickedCategory = true;
    document.getElementById('tx-auto-hint')?.classList.add('hidden');
  });

  document.getElementById('tx-note')?.addEventListener('input', (e) => {
    renderNoteSuggestions();
    if (currentTxType === 'transfer' || userPickedCategory) return;
    const learned = learnFromNote(
      store.state,
      /** @type {HTMLInputElement} */ (e.target).value,
      currentTxType === 'income' ? 'income' : 'expense'
    );
    const hintEl = document.getElementById('tx-auto-hint');
    if (learned) {
      /** @type {HTMLSelectElement} */ (document.getElementById('tx-category')).value =
        learned.category;
      if (learned.walletId && store.state.wallets.some((w) => w.id === learned.walletId)) {
        /** @type {HTMLSelectElement} */ (document.getElementById('tx-wallet')).value =
          learned.walletId;
      }
      if (hintEl) {
        hintEl.textContent =
          learned.source === 'history'
            ? `Auto-picked from history: ${learned.category}`
            : `Smart suggestion: ${learned.category}`;
        hintEl.classList.remove('hidden');
      }
    } else if (hintEl) {
      hintEl.classList.add('hidden');
    }
  });

  document.getElementById('tx-split-toggle')?.addEventListener('change', (e) => {
    syncSplitVisibility();
    const checked = /** @type {HTMLInputElement} */ (e.target).checked;
    if (checked && document.querySelectorAll('#tx-splits-rows .split-row').length < 2) {
      const total =
        parseFloat(/** @type {HTMLInputElement} */ (document.getElementById('tx-amount')).value) ||
        0;
      const cats = getCategories(store.state, currentTxType);
      const curCat = /** @type {HTMLSelectElement} */ (document.getElementById('tx-category'))
        .value;
      const half = total > 0 ? Math.round((total / 2) * 100) / 100 : '';
      const rest = total > 0 ? Math.round((total - Number(half)) * 100) / 100 : '';
      renderSplitRows([
        { category: curCat || cats[0], amount: half },
        { category: cats.find((c) => c !== curCat) || cats[0], amount: rest },
      ]);
    }
  });

  document.getElementById('tx-amount')?.addEventListener('input', () => {
    updateSplitStatus();
    syncTransferFxField(false);
  });

  document.getElementById('tx-quick-amounts')?.addEventListener('click', (e) => {
    const chip = /** @type {HTMLElement} */ (e.target).closest('[data-quick-amt]');
    if (!chip) return;
    const delta = parseFloat(chip.getAttribute('data-quick-amt') || '0');
    const amtEl = /** @type {HTMLInputElement | null} */ (document.getElementById('tx-amount'));
    if (!amtEl) return;
    if (delta === 0) {
      amtEl.value = '';
    } else {
      const cur = parseFloat(amtEl.value) || 0;
      amtEl.value = String(Math.round((cur + delta) * 100) / 100);
    }
    amtEl.dispatchEvent(new Event('input'));
  });
  document.getElementById('tx-splits-rows')?.addEventListener('input', updateSplitStatus);
  document.getElementById('tx-add-split-btn')?.addEventListener('click', () => {
    const cur = [];
    document.querySelectorAll('#tx-splits-rows .split-row').forEach((row) => {
      cur.push({
        category: /** @type {HTMLSelectElement} */ (row.querySelector('.split-cat')).value,
        amount: /** @type {HTMLInputElement} */ (row.querySelector('.split-amt')).value,
      });
    });
    cur.push({
      category: getCategories(store.state, currentTxType)[0] || 'Other Expense',
      amount: '',
    });
    renderSplitRows(cur);
  });

  document
    .getElementById('tx-wallet')
    ?.addEventListener('change', () => syncTransferFxField(false));
  document
    .getElementById('tx-to-wallet')
    ?.addEventListener('change', () => syncTransferFxField(false));
  document
    .getElementById('tx-to-amount')
    ?.addEventListener('input', () => syncTransferFxField(true));

  document.getElementById('tx-khata-toggle')?.addEventListener('change', () => {
    syncKhataSplitUI();
    const checked = /** @type {HTMLInputElement} */ (document.getElementById('tx-khata-toggle'))
      .checked;
    if (checked) {
      const amt =
        parseFloat(/** @type {HTMLInputElement} */ (document.getElementById('tx-amount')).value) ||
        0;
      const shareInp = /** @type {HTMLInputElement | null} */ (
        document.getElementById('tx-khata-share')
      );
      if (shareInp && !shareInp.value && amt > 0) {
        shareInp.value = String(Math.round((amt / 2) * 100) / 100);
      }
    }
  });

  document.getElementById('tx-khata-half-btn')?.addEventListener('click', () => {
    const amt =
      parseFloat(/** @type {HTMLInputElement} */ (document.getElementById('tx-amount')).value) || 0;
    if (amt > 0) {
      /** @type {HTMLInputElement} */ (document.getElementById('tx-khata-share')).value = String(
        Math.round((amt / 2) * 100) / 100
      );
    }
  });

  document.getElementById('tx-receipt-input')?.addEventListener('change', async (e) => {
    const input = /** @type {HTMLInputElement} */ (e.target);
    const file = input.files?.[0];
    if (!file) return;
    try {
      pendingReceiptDataUrl = await compressImageToDataUrl(file);
      pendingReceiptRemoved = false;
      renderTxReceiptPreview(pendingReceiptDataUrl);
      showToast('Receipt photo compressed & ready to save.');
    } catch {
      showToast('Could not read image file.');
    }
    input.value = '';
  });

  document.getElementById('tx-receipt-remove-btn')?.addEventListener('click', () => {
    pendingReceiptDataUrl = null;
    pendingReceiptRemoved = true;
    renderTxReceiptPreview(null);
  });

  document.getElementById('tx-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = /** @type {HTMLInputElement} */ (document.getElementById('tx-id')).value;
    const amount = parseFloat(
      /** @type {HTMLInputElement} */ (document.getElementById('tx-amount')).value
    );
    const date = /** @type {HTMLInputElement} */ (document.getElementById('tx-date')).value;
    const walletId = /** @type {HTMLSelectElement} */ (document.getElementById('tx-wallet')).value;
    const toWalletId = /** @type {HTMLSelectElement} */ (document.getElementById('tx-to-wallet'))
      .value;
    const isSplit =
      currentTxType !== 'transfer' &&
      !!(
        /** @type {HTMLInputElement | null} */ (document.getElementById('tx-split-toggle'))?.checked
      );
    let category =
      currentTxType === 'transfer'
        ? 'Transfer'
        : /** @type {HTMLSelectElement} */ (document.getElementById('tx-category')).value;

    if (!amount || amount <= 0) return;
    if (currentTxType === 'transfer' && walletId === toWalletId) {
      showToast('Pick two different wallets for a transfer.');
      return;
    }

    let splits;
    if (isSplit) {
      splits = readSplitRows();
      if (splits.length < 2) {
        showToast('Add at least 2 non-zero split rows.');
        return;
      }
      const sumSplits = splits.reduce((s, r) => s + r.amount, 0);
      if (Math.abs(sumSplits - amount) > 0.02) {
        showToast(
          `Split rows (${formatMoney(store.state, sumSplits)}) must equal total (${formatMoney(store.state, amount)}).`
        );
        return;
      }
      category = 'Split';
    }

    const isFriendSplit =
      !id &&
      currentTxType === 'expense' &&
      /** @type {HTMLInputElement} */ (document.getElementById('tx-khata-toggle')).checked;
    const personEl = /** @type {HTMLInputElement} */ (document.getElementById('tx-khata-person'));
    const shareEl = /** @type {HTMLInputElement} */ (document.getElementById('tx-khata-share'));
    const friendName = personEl.value.trim();
    const friendShare = parseFloat(shareEl.value) || 0;
    if (isFriendSplit && !friendName) {
      showToast("Enter your friend's name, or switch off the friend split.");
      personEl.focus();
      return;
    }
    if (isFriendSplit && (friendShare <= 0 || friendShare > amount)) {
      showToast("Enter your friend's share, up to the full amount.");
      shareEl.focus();
      return;
    }

    let toAmount;
    if (
      currentTxType === 'transfer' &&
      getWalletCurrency(store.state, walletId) !== getWalletCurrency(store.state, toWalletId)
    ) {
      const parsedTo = parseFloat(
        /** @type {HTMLInputElement | null} */ (document.getElementById('tx-to-amount'))?.value ||
          ''
      );
      if (parsedTo > 0) toAmount = parsedTo;
    }

    const rawNote = /** @type {HTMLInputElement} */ (
      document.getElementById('tx-note')
    ).value.trim();
    const rawTags =
      /** @type {HTMLInputElement | null} */ (document.getElementById('tx-tags'))?.value || '';
    const { note, tags } = extractNoteAndTags(rawNote, rawTags);
    const txId = id || uid();
    const existing = id ? store.state.transactions.find((t) => t.id === id) : null;

    let hasReceipt = existing?.hasReceipt ? true : false;
    if (pendingReceiptDataUrl) {
      await saveReceipt(txId, pendingReceiptDataUrl);
      hasReceipt = true;
    } else if (pendingReceiptRemoved) {
      await deleteReceipt(txId);
      hasReceipt = false;
    }

    const payload = {
      id: txId,
      type: currentTxType,
      amount,
      date,
      walletId,
      toWalletId: currentTxType === 'transfer' ? toWalletId : undefined,
      toAmount,
      category,
      note,
      tags,
      splits: isSplit ? splits : undefined,
      hasReceipt: hasReceipt || undefined,
    };

    let khataCreated = null;
    if (isFriendSplit) {
      khataCreated = {
        id: uid(),
        direction: 'lent',
        person: friendName,
        amount: convertCurrency(
          friendShare,
          getWalletCurrency(store.state, walletId),
          store.state.currency || 'PKR',
          store.state.fxRates
        ),
        paidAmount: 0,
        payments: [],
        date,
        note: note || `${category} split`,
        settled: false,
      };
      store.state.ious.push(khataCreated);
    }

    if (id) {
      const idx = store.state.transactions.findIndex((t) => t.id === id);
      if (idx !== -1) store.state.transactions[idx] = payload;
      showToast('Entry updated.');
    } else {
      store.state.transactions.push(payload);
      if (store.ui.periodMode === 'month' && store.ui.selectedMonth !== 'ALL') {
        store.showCycleOf(date);
      }
      showToast(
        khataCreated
          ? `Saved + added ${formatMoney(store.state, khataCreated.amount)} Khata for ${khataCreated.person}!`
          : 'Entry saved.'
      );
    }

    pendingReceiptDataUrl = null;
    pendingReceiptRemoved = false;
    closeModal('tx-modal');
    store.commit();
  });

  document.getElementById('tx-duplicate-btn')?.addEventListener('click', () => {
    const id = /** @type {HTMLInputElement} */ (document.getElementById('tx-id')).value;
    if (!id) return;
    closeModal('tx-modal');
    duplicateTransaction(id);
  });

  document.getElementById('tx-delete-btn')?.addEventListener('click', () => {
    const id = /** @type {HTMLInputElement} */ (document.getElementById('tx-id')).value;
    if (!id) return;
    const removed = store.state.transactions.find((t) => t.id === id);
    store.state.transactions = store.state.transactions.filter((t) => t.id !== id);
    closeModal('tx-modal');
    store.commit();
    showToast('Entry deleted.', () => {
      if (removed) {
        store.state.transactions.push(removed);
        store.commit();
      }
    });
  });

  document.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);

    const delSplit = target.closest('[data-del-split]');
    if (delSplit) {
      const idx = parseInt(delSplit.getAttribute('data-del-split') || '-1', 10);
      const cur = [];
      document.querySelectorAll('#tx-splits-rows .split-row').forEach((row, i) => {
        if (i !== idx) {
          cur.push({
            category: /** @type {HTMLSelectElement} */ (row.querySelector('.split-cat')).value,
            amount: /** @type {HTMLInputElement} */ (row.querySelector('.split-amt')).value,
          });
        }
      });
      renderSplitRows(cur);
      return;
    }

    const pickNote = target.closest('[data-pick-note]');
    if (pickNote) {
      /** @type {HTMLInputElement} */ (document.getElementById('tx-note')).value =
        pickNote.getAttribute('data-pick-note') || '';
      const pickCat = pickNote.getAttribute('data-pick-cat');
      if (pickCat && currentTxType !== 'transfer') {
        populateCategorySelect(
          /** @type {HTMLSelectElement} */ (document.getElementById('tx-category')),
          currentTxType,
          pickCat
        );
      }
      const pickWal = pickNote.getAttribute('data-pick-wallet');
      if (pickWal && store.state.wallets.some((w) => w.id === pickWal)) {
        /** @type {HTMLSelectElement} */ (document.getElementById('tx-wallet')).value = pickWal;
      }
      const pickTags = pickNote.getAttribute('data-pick-tags');
      if (pickTags) {
        /** @type {HTMLInputElement} */ (document.getElementById('tx-tags')).value = parseTags(
          pickTags
        )
          .map((t) => `#${t}`)
          .join(' ');
      }
      document.getElementById('note-suggestions')?.classList.add('hidden');
      return;
    }

    const toggleTag = target.closest('[data-toggle-tx-tag]');
    if (toggleTag) {
      const tg = toggleTag.getAttribute('data-toggle-tx-tag') || '';
      const input = /** @type {HTMLInputElement} */ (document.getElementById('tx-tags'));
      const cur = parseTags(input.value);
      const next = cur.includes(tg) ? cur.filter((x) => x !== tg) : [...cur, tg];
      input.value = next.map((x) => `#${x}`).join(' ');
    }
  });
}
