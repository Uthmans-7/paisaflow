// @ts-check
/**
 * Utility & Importer Modal controllers:
 * - Pakistani Bank / Mobile Wallet SMS Parser Modal
 * - CSV Statement Importer + Column Mapper Modal
 * - Keyword Auto-Categorization Rules Modal
 * - Custom Categories Manager Modal
 * - 1-Tap Quick Presets Modal
 * - Payday Cycle & Custom Date Range Modal
 */

import { todayISO, uid } from '../../domain/dates.js';
import { getCategories } from '../../domain/ledger.js';
import {
  extractNoteAndTags,
  formatMoneyIn,
  getWalletCurrency,
  parseTags,
} from '../../domain/money.js';
import {
  guessCSVColumns,
  learnFromNote,
  normalizeCSVDate,
  parseBankSMSBlock,
  parseCSV,
  parseCSVAmount,
  parseSingleBankSMS,
  smsAmountInWallet,
  splitSMSBlock,
} from '../../domain/parsers.js';
import { store } from '../../state/store.js';
import {
  closeModal,
  escapeHTML,
  openModal,
  populateCategorySelect,
  populateWalletSelect,
  removeWithUndo,
  showToast,
} from '../dom.js';
import { getCurrentTxType } from './txModal.js';

let currentCatMgrType = 'expense';
/** @type {string[]} */
let csvParsedHeaders = [];
/** @type {string[][]} */
let csvParsedRows = [];
/** @type {any[]} */
let smsParsedEntries = [];
/** @type {string[]} */
let smsSkipped = [];

export function renderCategoryManager() {
  const wrap = document.getElementById('category-list-wrap');
  if (!wrap) return;
  const list = getCategories(store.state, currentCatMgrType);
  wrap.innerHTML = list
    .map(
      (cat) => `
        <span class="cat-chip">
          <span>${escapeHTML(cat)}</span>
          ${list.length > 1 ? `<button type="button" class="cat-chip-del" data-del-cat="${escapeHTML(cat)}" aria-label="Remove ${escapeHTML(cat)}">&times;</button>` : ''}
        </span>
      `
    )
    .join('');
}

export function openCategoryModal(type = 'expense') {
  currentCatMgrType = type === 'income' ? 'income' : 'expense';
  document.querySelectorAll('[data-cat-mgr-type]').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-cat-mgr-type') === currentCatMgrType);
  });
  const inp = /** @type {HTMLInputElement | null} */ (document.getElementById('category-new-name'));
  if (inp) inp.value = '';
  renderCategoryManager();
  openModal('category-modal');
}

export function openPresetModal() {
  /** @type {HTMLFormElement} */ (document.getElementById('preset-form')).reset();
  populateWalletSelect(/** @type {HTMLSelectElement} */ (document.getElementById('preset-wallet')));
  populateCategorySelect(
    /** @type {HTMLSelectElement} */ (document.getElementById('preset-category')),
    'expense'
  );
  openModal('preset-modal');
}

export function openPeriodModal() {
  const r = store.getActiveRange();
  const sEl = /** @type {HTMLInputElement | null} */ (document.getElementById('range-start-input'));
  const eEl = /** @type {HTMLInputElement | null} */ (document.getElementById('range-end-input'));
  const pEl = /** @type {HTMLInputElement | null} */ (
    document.getElementById('payday-start-input')
  );
  if (sEl) sEl.value = store.ui.customRangeStart || r.start || todayISO().slice(0, 8) + '01';
  if (eEl) eEl.value = store.ui.customRangeEnd || r.end || todayISO();
  if (pEl) pEl.value = String(store.state.paydayStartDay || 1);
  openModal('period-modal');
}

export function renderRulesList() {
  const wrap = document.getElementById('rules-list');
  if (!wrap) return;
  if (!store.state.rules || store.state.rules.length === 0) {
    wrap.innerHTML = `<div class="empty-state">No custom rules yet. Add keywords like "foodpanda" or "upwork" above.</div>`;
    return;
  }
  wrap.innerHTML = store.state.rules
    .map(
      (r) => `
        <div class="rule-item">
          <div>
            <strong>"${escapeHTML(r.keyword)}"</strong> &rarr;
            <span class="${r.type === 'income' ? 'text-in' : 'text-out'}">${escapeHTML(r.category)}</span>
            <span class="item-sub">(${escapeHTML(r.type)})</span>
          </div>
          <button type="button" class="btn-ghost btn-sm" data-del-rule="${escapeHTML(r.id)}" title="Delete rule">&times;</button>
        </div>
      `
    )
    .join('');
}

export function openRulesModal() {
  /** @type {HTMLFormElement} */ (document.getElementById('rule-add-form')).reset();
  populateCategorySelect(
    /** @type {HTMLSelectElement} */ (document.getElementById('rule-category')),
    'expense'
  );
  renderRulesList();
  openModal('rules-modal');
}

function parseCsvMappedRows() {
  const { state } = store;
  const dateIdx = parseInt(
    /** @type {HTMLSelectElement} */ (document.getElementById('csv-col-date')).value,
    10
  );
  const noteIdx = parseInt(
    /** @type {HTMLSelectElement} */ (document.getElementById('csv-col-note')).value,
    10
  );
  const amtIdx = parseInt(
    /** @type {HTMLSelectElement} */ (document.getElementById('csv-col-amount')).value,
    10
  );
  const creditIdx = parseInt(
    /** @type {HTMLSelectElement} */ (document.getElementById('csv-col-credit')).value,
    10
  );
  const typeIdx = parseInt(
    /** @type {HTMLSelectElement} */ (document.getElementById('csv-col-type')).value,
    10
  );
  const catIdx = parseInt(
    /** @type {HTMLSelectElement} */ (document.getElementById('csv-col-cat')).value,
    10
  );
  const skipDups = /** @type {HTMLInputElement} */ (document.getElementById('csv-skip-dups'))
    .checked;
  const walletId = /** @type {HTMLSelectElement} */ (document.getElementById('csv-wallet')).value;

  const existingKeys = new Set(
    state.transactions.map(
      (t) => `${t.date}|${Number(t.amount).toFixed(2)}|${(t.note || '').trim().toLowerCase()}`
    )
  );
  const parsed = [];
  let dupCount = 0;

  csvParsedRows.forEach((row) => {
    /** @type {'expense' | 'income'} */
    let type = 'expense';
    let amount = 0;
    if (creditIdx >= 0) {
      const debit = Math.abs(parseCSVAmount(amtIdx >= 0 ? row[amtIdx] : '')) || 0;
      const credit = Math.abs(parseCSVAmount(row[creditIdx])) || 0;
      if (credit > 0) {
        type = 'income';
        amount = credit;
      } else if (debit > 0) {
        type = 'expense';
        amount = debit;
      }
    } else {
      const val = parseCSVAmount(amtIdx >= 0 ? row[amtIdx] : '');
      const rawType = typeIdx >= 0 ? String(row[typeIdx] || '').toLowerCase() : '';
      if (!Number.isNaN(val) && val !== 0) {
        amount = Math.abs(val);
        if (rawType.includes('inc') || rawType.includes('cr') || rawType.includes('dep')) {
          type = 'income';
        } else if (rawType.includes('exp') || rawType.includes('dr') || rawType.includes('deb')) {
          type = 'expense';
        } else if (rawType.includes('trans')) return;
        else type = val < 0 ? 'expense' : 'income';
      }
    }
    if (!amount || amount <= 0) return;

    const date = normalizeCSVDate(dateIdx >= 0 ? row[dateIdx] : '');
    const rawNote = (noteIdx >= 0 ? row[noteIdx] : '') || 'CSV Import';
    const { note, tags } = extractNoteAndTags(rawNote);
    const dupKey = `${date}|${amount.toFixed(2)}|${note.toLowerCase()}`;
    if (skipDups && existingKeys.has(dupKey)) {
      dupCount += 1;
      return;
    }

    const cats = getCategories(state, type);
    const rawCat = catIdx >= 0 ? String(row[catIdx] || '').trim() : '';
    let category = rawCat && cats.includes(rawCat) ? rawCat : '';
    if (!category) {
      const learned = learnFromNote(state, note, type);
      category =
        learned?.category ||
        cats[cats.length - 1] ||
        (type === 'income' ? 'Other Income' : 'Other Expense');
    }
    parsed.push({
      id: uid(),
      type,
      amount,
      date,
      walletId,
      category,
      note,
      tags,
      needsReview: true,
    });
  });
  return { parsed, dupCount };
}

function buildCsvPreview() {
  if (!csvParsedRows.length) return;
  const { parsed, dupCount } = parseCsvMappedRows();
  const sumEl = document.getElementById('csv-preview-summary');
  const wrap = document.getElementById('csv-preview-wrap');
  const btn = document.getElementById('csv-import-confirm-btn');

  sumEl.textContent = `Ready to import ${parsed.length} rows${dupCount ? ` (${dupCount} duplicates skipped)` : ''}. Auto-categorized with your rules & history.`;
  btn.textContent = `Import ${parsed.length} Rows`;
  btn.classList.toggle('hidden', parsed.length === 0);

  if (!parsed.length) {
    wrap.innerHTML = `<div class="empty-state">No valid new rows matched these columns. Try adjusting the Amount/Credit mapping.</div>`;
    return;
  }
  wrap.innerHTML = `
    <table class="csv-table">
      <thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>Category</th><th>Note</th></tr></thead>
      <tbody>
        ${parsed
          .slice(0, 10)
          .map(
            (r) => `
          <tr>
            <td>${escapeHTML(r.date)}</td>
            <td>${escapeHTML(r.type)}</td>
            <td class="money-val ${r.type === 'income' ? 'text-in' : 'text-out'}">${r.type === 'income' ? '+' : '-'}${escapeHTML(formatMoneyIn(r.amount, getWalletCurrency(store.state, r.walletId)))}</td>
            <td>${escapeHTML(r.category)}</td>
            <td>${escapeHTML(r.note)}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
  `;
}

export function openCsvModal() {
  csvParsedHeaders = [];
  csvParsedRows = [];
  /** @type {HTMLInputElement} */ (document.getElementById('csv-file-input')).value = '';
  document.getElementById('csv-mapper-section').classList.add('hidden');
  document.getElementById('csv-import-confirm-btn').classList.add('hidden');
  populateWalletSelect(/** @type {HTMLSelectElement} */ (document.getElementById('csv-wallet')));
  openModal('csv-modal');
}

export function openSmsModal() {
  populateWalletSelect(
    /** @type {HTMLSelectElement} */ (document.getElementById('sms-default-wallet'))
  );
  /** @type {HTMLTextAreaElement} */ (document.getElementById('sms-input')).value = '';
  document.getElementById('sms-preview-summary').classList.add('hidden');
  document.getElementById('sms-preview-wrap').classList.add('hidden');
  document.getElementById('sms-import-confirm-btn').classList.add('hidden');
  smsParsedEntries = [];
  openModal('sms-modal');
}

/**
 * Other wallets an SMS entry can be moved to. Same currency only, so one amount fits both.
 * @param {any} entry
 * @returns {any[]}
 */
function transferTargets(entry) {
  const cur = getWalletCurrency(store.state, entry.walletId);
  return store.state.wallets.filter(
    (w) => w.id !== entry.walletId && getWalletCurrency(store.state, w.id) === cur
  );
}

/**
 * Change an SMS entry's type and keep its category and target wallet in step.
 * @param {any} entry
 * @param {string} type
 */
function setSmsType(entry, type) {
  if (type === 'transfer') {
    const targets = transferTargets(entry);
    if (!targets.length) {
      showToast('Add another wallet in the same currency to record a transfer.');
      return;
    }
    if (!targets.some((w) => w.id === entry.toWalletId)) entry.toWalletId = targets[0].id;
    entry.category = 'Transfer';
  } else {
    delete entry.toWalletId;
    const cats = getCategories(store.state, type);
    if (!cats.includes(entry.category)) entry.category = cats[0];
  }
  entry.type = type;
}

function renderSmsPreview() {
  const sumEl = document.getElementById('sms-preview-summary');
  const wrap = document.getElementById('sms-preview-wrap');
  const btn = document.getElementById('sms-import-confirm-btn');
  const skipDups = /** @type {HTMLInputElement} */ (document.getElementById('sms-skip-dups'))
    .checked;

  const skippedText = `Skipped ${smsSkipped.length} message${smsSkipped.length === 1 ? '' : 's'} with no payment in ${smsSkipped.length === 1 ? 'it' : 'them'} (such as an OTP, an advert, a declined payment or a balance alert).`;

  // Let the person check that nothing real was skipped
  const addSkippedList = () => {
    if (!smsSkipped.length) return;
    sumEl.insertAdjacentHTML(
      'beforeend',
      `<details><summary>See what was skipped</summary><ul>${smsSkipped
        .map((c) => `<li>${escapeHTML(c)}</li>`)
        .join('')}</ul></details>`
    );
  };

  const visible = smsParsedEntries.filter((e) => !(skipDups && e.isDup));
  if (!smsParsedEntries.length) {
    sumEl.textContent = smsSkipped.length
      ? `Nothing to import. ${skippedText}`
      : 'No recognizable amounts found. Make sure each alert includes PKR / Rs. and an amount.';
    addSkippedList();
    sumEl.classList.remove('hidden');
    wrap.classList.add('hidden');
    btn.classList.add('hidden');
    return;
  }

  const dupCount = smsParsedEntries.filter((e) => e.isDup).length;
  const selectedCount = visible.filter((e) => e.selected).length;
  sumEl.textContent = `Detected ${smsParsedEntries.length} alert${smsParsedEntries.length === 1 ? '' : 's'}${dupCount ? ` (${dupCount} duplicate${dupCount === 1 ? '' : 's'} ${skipDups ? 'skipped' : 'flagged'})` : ''} — ${selectedCount} selected to import.${smsSkipped.length ? ` ${skippedText}` : ''}`;
  addSkippedList();
  sumEl.classList.remove('hidden');

  if (!visible.length) {
    wrap.classList.add('hidden');
    btn.classList.add('hidden');
    return;
  }

  wrap.classList.remove('hidden');
  wrap.innerHTML = `
    <table class="csv-table">
      <thead>
        <tr><th>Use</th><th>Date</th><th>Type</th><th>Amount</th><th>Wallet</th><th>Category / To</th><th>Merchant / Note</th></tr>
      </thead>
      <tbody>
        ${visible
          .map((e) => {
            const catOpts = getCategories(store.state, e.type)
              .map(
                (c) =>
                  `<option value="${escapeHTML(c)}" ${c === e.category ? 'selected' : ''}>${escapeHTML(c)}</option>`
              )
              .join('');
            const walletOptions = (/** @type {any[]} */ list, /** @type {string} */ picked) =>
              list
                .map(
                  (w) =>
                    `<option value="${escapeHTML(w.id)}" ${w.id === picked ? 'selected' : ''}>${escapeHTML(w.name)}</option>`
                )
                .join('');
            const isTransfer = e.type === 'transfer';
            const sign = isTransfer ? '' : e.type === 'income' ? '+' : '-';
            const tone = isTransfer ? '' : e.type === 'income' ? 'text-in' : 'text-out';
            return `
              <tr>
                <td><input type="checkbox" data-sms-toggle="${e.id}" ${e.selected ? 'checked' : ''} /></td>
                <td>${escapeHTML(e.date)}</td>
                <td>
                  <select class="select sms-cell-select" data-sms-type="${e.id}">
                    <option value="expense" ${e.type === 'expense' ? 'selected' : ''}>Expense (-)</option>
                    <option value="income" ${e.type === 'income' ? 'selected' : ''}>Income (+)</option>
                    <option value="transfer" ${isTransfer ? 'selected' : ''}>Transfer</option>
                  </select>
                </td>
                <td class="money-val ${tone}">${sign}${escapeHTML(formatMoneyIn(e.amount, getWalletCurrency(store.state, e.walletId)))}</td>
                <td><select class="select sms-cell-select" data-sms-wallet="${e.id}">${walletOptions(store.state.wallets, e.walletId)}</select></td>
                <td>${
                  isTransfer
                    ? `<select class="select sms-cell-select" data-sms-to="${e.id}" aria-label="To wallet">${walletOptions(transferTargets(e), e.toWalletId)}</select>`
                    : `<select class="select sms-cell-select" data-sms-cat="${e.id}">${catOpts}</select>`
                }</td>
                <td>${escapeHTML(e.note)}${e.isDup ? ' <span class="status-pill warn">Dup</span>' : ''}</td>
              </tr>
            `;
          })
          .join('')}
      </tbody>
    </table>
  `;
  btn.textContent = `Import ${selectedCount} ${selectedCount === 1 ? 'Entry' : 'Entries'}`;
  btn.classList.toggle('hidden', selectedCount === 0);
}

export function bindImportModalEvents() {
  // Period & Payday modal
  document.getElementById('current-month-label')?.addEventListener('click', openPeriodModal);
  document.getElementById('open-period-modal-btn')?.addEventListener('click', openPeriodModal);

  document.getElementById('custom-range-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const s = /** @type {HTMLInputElement} */ (document.getElementById('range-start-input')).value;
    const en = /** @type {HTMLInputElement} */ (document.getElementById('range-end-input')).value;
    if (!s || !en || s > en) {
      showToast('Start date must be before or equal to End date.');
      return;
    }
    store.ui.customRangeStart = s;
    store.ui.customRangeEnd = en;
    store.ui.periodMode = 'custom';
    closeModal('period-modal');
    store.notify();
  });

  document.getElementById('payday-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const dayNum = Math.min(
      28,
      Math.max(
        1,
        parseInt(
          /** @type {HTMLInputElement} */ (document.getElementById('payday-start-input')).value,
          10
        ) || 1
      )
    );
    store.state.paydayStartDay = dayNum;
    store.ui.periodMode = 'month';
    store.ui.selectedMonth = store.cycleMonth();
    closeModal('period-modal');
    store.commit(false);
    showToast(
      dayNum === 1
        ? 'Calendar month cycle restored (1st–31st).'
        : `Payday cycle set to start on day ${dayNum}.`
    );
  });

  // Presets & Categories
  document.getElementById('open-preset-modal-btn')?.addEventListener('click', openPresetModal);
  document.getElementById('preset-type')?.addEventListener('change', (e) => {
    populateCategorySelect(
      /** @type {HTMLSelectElement} */ (document.getElementById('preset-category')),
      /** @type {HTMLSelectElement} */ (e.target).value
    );
  });
  document.getElementById('preset-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const label = /** @type {HTMLInputElement} */ (
      document.getElementById('preset-label')
    ).value.trim();
    const type = /** @type {HTMLSelectElement} */ (document.getElementById('preset-type')).value;
    const amount = parseFloat(
      /** @type {HTMLInputElement} */ (document.getElementById('preset-amount')).value
    );
    const walletId = /** @type {HTMLSelectElement} */ (document.getElementById('preset-wallet'))
      .value;
    const category = /** @type {HTMLSelectElement} */ (document.getElementById('preset-category'))
      .value;
    const tags = parseTags(
      /** @type {HTMLInputElement} */ (document.getElementById('preset-tag')).value
    );
    if (!label || !amount || amount <= 0) return;
    store.state.presets.push({ id: uid(), label, type, amount, walletId, category, tags });
    closeModal('preset-modal');
    store.commit();
    showToast(`Pinned "${label}" preset.`);
  });

  document
    .getElementById('open-category-modal-btn')
    ?.addEventListener('click', () => openCategoryModal('expense'));
  document.querySelectorAll('[data-cat-mgr-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentCatMgrType = btn.getAttribute('data-cat-mgr-type') || 'expense';
      document
        .querySelectorAll('[data-cat-mgr-type]')
        .forEach((b) => b.classList.toggle('active', b === btn));
      renderCategoryManager();
    });
  });

  document.getElementById('category-add-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = /** @type {HTMLInputElement} */ (document.getElementById('category-new-name'));
    const name = input.value.trim();
    if (!name) return;
    const list = store.state.categories[currentCatMgrType];
    if (list.some((c) => c.toLowerCase() === name.toLowerCase())) {
      showToast('Category already exists.');
      return;
    }
    list.push(name);
    input.value = '';
    store.commit();
    renderCategoryManager();
    if (
      !document.getElementById('tx-modal')?.classList.contains('hidden') &&
      getCurrentTxType() === currentCatMgrType
    ) {
      populateCategorySelect(
        /** @type {HTMLSelectElement} */ (document.getElementById('tx-category')),
        currentCatMgrType,
        name
      );
    }
    showToast(`Added "${name}" category.`);
  });

  // Auto-Rules
  document.getElementById('open-rules-modal-btn')?.addEventListener('click', openRulesModal);
  document.getElementById('data-open-rules-btn')?.addEventListener('click', () => {
    closeModal('data-modal');
    openRulesModal();
  });
  document.getElementById('csv-open-rules-btn')?.addEventListener('click', openRulesModal);
  document.getElementById('sms-open-rules-btn')?.addEventListener('click', openRulesModal);
  document.getElementById('rule-type')?.addEventListener('change', (e) => {
    populateCategorySelect(
      /** @type {HTMLSelectElement} */ (document.getElementById('rule-category')),
      /** @type {HTMLSelectElement} */ (e.target).value
    );
  });
  document.getElementById('rule-add-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const kwEl = /** @type {HTMLInputElement} */ (document.getElementById('rule-keyword'));
    const keyword = kwEl.value.trim().toLowerCase();
    const type = /** @type {HTMLSelectElement} */ (document.getElementById('rule-type')).value;
    const category = /** @type {HTMLSelectElement} */ (document.getElementById('rule-category'))
      .value;
    if (!keyword) return;
    store.state.rules.push({ id: uid(), keyword, type, category });
    kwEl.value = '';
    store.saveQuiet();
    renderRulesList();
    if (!document.getElementById('csv-modal')?.classList.contains('hidden')) buildCsvPreview();
    showToast(`Rule added: "${keyword}" → ${category}`);
  });

  // CSV Importer
  document.getElementById('open-csv-modal-btn')?.addEventListener('click', openCsvModal);
  document.getElementById('data-import-csv-btn')?.addEventListener('click', () => {
    closeModal('data-modal');
    openCsvModal();
  });
  document.getElementById('csv-file-input')?.addEventListener('change', (e) => {
    const file = /** @type {HTMLInputElement} */ (e.target).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rows = parseCSV(String(reader.result || ''));
      if (rows.length < 2) {
        showToast('CSV needs a header row and at least one data row.');
        return;
      }
      csvParsedHeaders = rows[0];
      csvParsedRows = rows.slice(1);
      const guess = guessCSVColumns(csvParsedHeaders);
      const fillCol = (selId, optional, idx) => {
        const sel = /** @type {HTMLSelectElement} */ (document.getElementById(selId));
        sel.innerHTML =
          (optional ? `<option value="-1">— None —</option>` : '') +
          csvParsedHeaders
            .map((h, i) => `<option value="${i}">${escapeHTML(h || 'Column ' + (i + 1))}</option>`)
            .join('');
        sel.value = String(idx);
      };
      fillCol('csv-col-date', false, guess.date);
      fillCol('csv-col-note', false, guess.note);
      fillCol('csv-col-amount', false, guess.amount);
      fillCol('csv-col-credit', true, guess.credit);
      fillCol('csv-col-type', true, guess.type);
      fillCol('csv-col-cat', true, guess.category);
      document.getElementById('csv-mapper-section').classList.remove('hidden');
      buildCsvPreview();
    };
    reader.readAsText(file);
  });

  [
    'csv-col-date',
    'csv-col-note',
    'csv-col-amount',
    'csv-col-credit',
    'csv-col-type',
    'csv-col-cat',
    'csv-skip-dups',
    'csv-wallet',
  ].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', buildCsvPreview);
  });

  document.getElementById('csv-import-confirm-btn')?.addEventListener('click', () => {
    const { parsed } = parseCsvMappedRows();
    if (!parsed.length) return;
    const importedIds = new Set(parsed.map((x) => x.id));
    store.state.transactions.push(...parsed);
    closeModal('csv-modal');
    store.commit();
    showToast(`Imported ${parsed.length} entries from CSV!`, () => {
      store.state.transactions = store.state.transactions.filter((t) => !importedIds.has(t.id));
      store.commit();
    });
  });

  // SMS Parser
  document.getElementById('quick-sms-btn')?.addEventListener('click', openSmsModal);
  document.getElementById('open-sms-modal-btn')?.addEventListener('click', openSmsModal);
  document.getElementById('data-paste-sms-btn')?.addEventListener('click', () => {
    closeModal('data-modal');
    openSmsModal();
  });

  const runSmsParse = () => {
    const raw = /** @type {HTMLTextAreaElement} */ (document.getElementById('sms-input')).value;
    const fallbackWallet = /** @type {HTMLSelectElement} */ (
      document.getElementById('sms-default-wallet')
    ).value;
    smsParsedEntries = parseBankSMSBlock(store.state, raw, fallbackWallet);
    smsSkipped = splitSMSBlock(raw).filter(
      (c) => !parseSingleBankSMS(store.state, c, fallbackWallet)
    );
    renderSmsPreview();
  };
  document.getElementById('sms-parse-btn')?.addEventListener('click', runSmsParse);
  document.getElementById('sms-skip-dups')?.addEventListener('change', renderSmsPreview);
  document.getElementById('sms-default-wallet')?.addEventListener('change', () => {
    if (/** @type {HTMLTextAreaElement} */ (document.getElementById('sms-input')).value.trim()) {
      runSmsParse();
    }
  });
  document.getElementById('sms-load-sample-btn')?.addEventListener('click', () => {
    const today = todayISO();
    /** @type {HTMLTextAreaElement} */ (document.getElementById('sms-input')).value = [
      `SadaPay: You spent PKR 1,850.00 at Imtiaz Super Market on ${today}. Avl Bal PKR 14,200.`,
      `JazzCash: Rs. 2,500.00 sent to Foodpanda Order on ${today}. TID 894120.`,
      `Meezan Bank: Your A/c has been credited with PKR 28,000.00 from Upwork Client on ${today}.`,
      `EasyPaisa: Paid Rs. 1,450 for InDrive Ride on ${today}.`,
    ].join('\n\n');
    runSmsParse();
  });

  document.getElementById('sms-preview-wrap')?.addEventListener('change', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const toggle = target.closest('[data-sms-toggle]');
    if (toggle) {
      const entry = smsParsedEntries.find((x) => x.id === toggle.getAttribute('data-sms-toggle'));
      if (entry) entry.selected = /** @type {HTMLInputElement} */ (toggle).checked;
      renderSmsPreview();
      return;
    }
    const typeSel = target.closest('[data-sms-type]');
    if (typeSel) {
      const entry = smsParsedEntries.find((x) => x.id === typeSel.getAttribute('data-sms-type'));
      if (entry) setSmsType(entry, /** @type {HTMLSelectElement} */ (typeSel).value);
      renderSmsPreview();
      return;
    }
    const walSel = target.closest('[data-sms-wallet]');
    if (walSel) {
      const entry = smsParsedEntries.find((x) => x.id === walSel.getAttribute('data-sms-wallet'));
      if (entry) {
        entry.walletId = /** @type {HTMLSelectElement} */ (walSel).value;
        entry.amount = smsAmountInWallet(store.state, entry, entry.walletId);
        if (entry.type === 'transfer') {
          setSmsType(entry, transferTargets(entry).length ? 'transfer' : 'expense');
        }
        renderSmsPreview();
      }
      return;
    }
    const toSel = target.closest('[data-sms-to]');
    if (toSel) {
      const entry = smsParsedEntries.find((x) => x.id === toSel.getAttribute('data-sms-to'));
      if (entry) entry.toWalletId = /** @type {HTMLSelectElement} */ (toSel).value;
      return;
    }
    const catSel = target.closest('[data-sms-cat]');
    if (catSel) {
      const entry = smsParsedEntries.find((x) => x.id === catSel.getAttribute('data-sms-cat'));
      if (entry) entry.category = /** @type {HTMLSelectElement} */ (catSel).value;
    }
  });

  document.getElementById('sms-import-confirm-btn')?.addEventListener('click', () => {
    const skipDups = /** @type {HTMLInputElement} */ (document.getElementById('sms-skip-dups'))
      .checked;
    const toImport = smsParsedEntries
      .filter((e) => e.selected && !(skipDups && e.isDup))
      .map((e) => ({
        id: uid(),
        type: e.type,
        amount: e.amount,
        date: e.date,
        walletId: e.walletId,
        ...(e.type === 'transfer' ? { toWalletId: e.toWalletId } : {}),
        category: e.category,
        note: e.note,
        tags: [...(e.tags || ['sms'])],
        needsReview: true,
      }));
    if (!toImport.length) return;
    const addedIds = new Set(toImport.map((x) => x.id));
    store.state.transactions.push(...toImport);
    closeModal('sms-modal');
    store.commit();
    showToast(
      `Imported ${toImport.length} SMS alert${toImport.length === 1 ? '' : 's'} (flagged Needs Review)!`,
      () => {
        store.state.transactions = store.state.transactions.filter((t) => !addedIds.has(t.id));
        store.commit();
      }
    );
  });

  // Delegated clicks for rule delete, category delete, period quick presets
  document.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);

    const delRule = target.closest('[data-del-rule]');
    if (delRule) {
      removeWithUndo(
        'rules',
        delRule.getAttribute('data-del-rule'),
        (r) => `rule "${r.keyword}"`,
        () => {
          renderRulesList();
          if (!document.getElementById('csv-modal')?.classList.contains('hidden')) {
            buildCsvPreview();
          }
        }
      );
      return;
    }

    const delCat = target.closest('[data-del-cat]');
    if (delCat) {
      const cat = delCat.getAttribute('data-del-cat');
      const list = store.state.categories[currentCatMgrType];
      if (list.length <= 1) return;
      const type = currentCatMgrType;
      const idx = list.indexOf(cat || '');
      if (idx === -1) return;
      store.state.categories[type] = list.filter((c) => c !== cat);
      store.commit();
      renderCategoryManager();
      showToast(`Deleted "${cat}" category.`, () => {
        if (!store.state.categories[type].includes(cat)) {
          store.state.categories[type].splice(idx, 0, cat);
        }
        store.commit();
        renderCategoryManager();
      });
      return;
    }

    const rangePresetBtn = target.closest('[data-range-preset]');
    if (rangePresetBtn) {
      const p = rangePresetBtn.getAttribute('data-range-preset') || 'month';
      store.ui.periodMode = p;
      if (p === 'all') store.ui.selectedMonth = 'ALL';
      else if (p === 'month' && store.ui.selectedMonth === 'ALL') {
        store.ui.selectedMonth = store.cycleMonth();
      }
      closeModal('period-modal');
      store.notify();
    }
  });
}
