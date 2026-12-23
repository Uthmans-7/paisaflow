// @ts-check
/**
 * Khata (Lent & Borrowed) tab renderer, partial repayment modal, and WhatsApp reminders.
 */

import { todayISO, uid } from '../domain/dates.js';
import { buildKhataReminderMessage, iouRemaining } from '../domain/khata.js';
import { formatMoney, roundMoney } from '../domain/money.js';
import { store } from '../state/store.js';
import { closeModal, escapeHTML, openModal, removeWithUndo, showToast } from './dom.js';

let currentIouDir = 'lent';

export function renderIousTab() {
  const { state } = store;
  const openLent = state.ious.filter((x) => !x.settled && x.direction === 'lent');
  const openBorrowed = state.ious.filter((x) => !x.settled && x.direction === 'borrowed');

  document.getElementById('iou-lent-total').textContent = formatMoney(
    state,
    openLent.reduce((s, x) => s + iouRemaining(x), 0)
  );
  document.getElementById('iou-lent-count').textContent = `${openLent.length} open`;
  document.getElementById('iou-borrowed-total').textContent = formatMoney(
    state,
    openBorrowed.reduce((s, x) => s + iouRemaining(x), 0)
  );
  document.getElementById('iou-borrowed-count').textContent = `${openBorrowed.length} open`;

  const wrap = document.getElementById('ious-list');
  if (!state.ious || state.ious.length === 0) {
    wrap.innerHTML = `<div class="empty-state">No lent or borrowed records. Track split dinners or friend loans here so you never forget.</div>`;
    return;
  }

  const sorted = [...state.ious].sort(
    (a, b) => Number(a.settled) - Number(b.settled) || (b.date || '').localeCompare(a.date || '')
  );
  wrap.innerHTML = sorted
    .map((item) => {
      const isLent = item.direction === 'lent';
      const total = Number(item.amount) || 0;
      const paid = Number(item.paidAmount) || 0;
      const rem = iouRemaining(item);
      const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 100;
      const historyHTML = (item.payments || []).length
        ? `<div class="iou-history">${item.payments
            .map(
              (p) =>
                `<span class="iou-pay-chip">${escapeHTML(p.date)}: ${escapeHTML(formatMoney(state, p.amount))}${p.note ? ' · ' + escapeHTML(p.note) : ''}</span>`
            )
            .join('')}</div>`
        : '';
      return `
        <div class="iou-item" style="${item.settled ? 'opacity: 0.65' : ''}">
          <div class="item-top">
            <div>
              <div class="item-title">
                ${escapeHTML(item.person)}
                <span class="status-pill ${item.settled ? 'ok' : isLent ? 'ok' : 'over'}" style="margin-left:6px">
                  ${item.settled ? 'Settled' : isLent ? 'Owes you' : 'You owe'}
                </span>
              </div>
              <div class="item-sub">${escapeHTML(item.note || 'No note')} &middot; ${escapeHTML(item.date)}${paid > 0 && !item.settled ? ` &middot; Paid ${escapeHTML(formatMoney(state, paid))} of ${escapeHTML(formatMoney(state, total))}` : ''}</div>
            </div>
            <div class="item-actions">
              <strong class="money-val ${isLent ? 'text-in' : 'text-out'}">${escapeHTML(formatMoney(state, item.settled ? total : rem))}</strong>
              ${
                !item.settled
                  ? `<button class="btn-secondary btn-sm" data-pay-iou="${escapeHTML(item.id)}" type="button">Record Payment</button>
                     <button class="btn-ghost btn-sm" data-copy-iou="${escapeHTML(item.id)}" type="button" title="Copy WhatsApp reminder">Copy Msg</button>`
                  : ''
              }
              <button class="btn-ghost btn-sm" data-delete-iou="${escapeHTML(item.id)}" type="button" title="Delete">&times;</button>
            </div>
          </div>
          ${paid > 0 && !item.settled ? `<div class="bar-track"><div class="bar-fill in" style="width: ${pct}%"></div></div>` : ''}
          ${historyHTML}
        </div>
      `;
    })
    .join('');
}

export function openIouPayModal(iouId) {
  const { state } = store;
  const item = state.ious.find((x) => x.id === iouId);
  if (!item) return;
  const rem = roundMoney(iouRemaining(item));
  /** @type {HTMLFormElement} */ (document.getElementById('iou-pay-form')).reset();
  /** @type {HTMLInputElement} */ (document.getElementById('iou-pay-id')).value = item.id;
  const amtEl = /** @type {HTMLInputElement} */ (document.getElementById('iou-pay-amount'));
  amtEl.value = String(rem);
  amtEl.max = String(rem);
  /** @type {HTMLInputElement} */ (document.getElementById('iou-pay-date')).value = todayISO();
  document.getElementById('iou-pay-desc').textContent =
    item.direction === 'lent'
      ? `${item.person} still owes you ${formatMoney(state, rem)} (of ${formatMoney(state, item.amount)}). Enter a partial or full return.`
      : `You still owe ${item.person} ${formatMoney(state, rem)} (of ${formatMoney(state, item.amount)}). Enter a partial or full payment.`;
  const wSel = document.getElementById('iou-pay-wallet');
  wSel.innerHTML =
    state.wallets
      .map((w) => `<option value="${escapeHTML(w.id)}">${escapeHTML(w.name)}</option>`)
      .join('') + `<option value="none">Don't update any wallet</option>`;
  openModal('iou-pay-modal');
  setTimeout(() => amtEl.focus(), 40);
}

function copyIouReminder(iouId) {
  const item = store.state.ious.find((x) => x.id === iouId);
  if (!item) return;
  const msg = buildKhataReminderMessage(store.state, item);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(msg)
      .then(() => showToast('WhatsApp reminder copied!'))
      .catch(() => showToast(msg));
  } else {
    showToast('Copy failed — browser blocked clipboard.');
  }
}

export function bindKhataEvents() {
  document.getElementById('open-iou-modal-btn')?.addEventListener('click', () => {
    /** @type {HTMLFormElement} */ (document.getElementById('iou-form')).reset();
    /** @type {HTMLInputElement} */ (document.getElementById('iou-date')).value = todayISO();
    currentIouDir = 'lent';
    document.querySelectorAll('[data-iou-dir]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-iou-dir') === 'lent');
    });
    openModal('iou-modal');
  });

  document.querySelectorAll('[data-iou-dir]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentIouDir = btn.getAttribute('data-iou-dir') || 'lent';
      document
        .querySelectorAll('[data-iou-dir]')
        .forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.getElementById('iou-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const person = /** @type {HTMLInputElement} */ (
      document.getElementById('iou-person')
    ).value.trim();
    const amount = parseFloat(
      /** @type {HTMLInputElement} */ (document.getElementById('iou-amount')).value
    );
    const date = /** @type {HTMLInputElement} */ (document.getElementById('iou-date')).value;
    const note = /** @type {HTMLInputElement} */ (document.getElementById('iou-note')).value.trim();
    if (!person || !amount || amount <= 0) return;
    store.state.ious.push({
      id: uid(),
      direction: currentIouDir,
      person,
      amount,
      paidAmount: 0,
      payments: [],
      date,
      note,
      settled: false,
    });
    closeModal('iou-modal');
    store.commit();
    showToast('Khata record saved.');
  });

  document.getElementById('iou-pay-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = /** @type {HTMLInputElement} */ (document.getElementById('iou-pay-id')).value;
    const item = store.state.ious.find((x) => x.id === id);
    if (!item) return;
    const amt = parseFloat(
      /** @type {HTMLInputElement} */ (document.getElementById('iou-pay-amount')).value
    );
    const date = /** @type {HTMLInputElement} */ (document.getElementById('iou-pay-date')).value;
    const walletId = /** @type {HTMLSelectElement} */ (document.getElementById('iou-pay-wallet'))
      .value;
    const note = /** @type {HTMLInputElement} */ (
      document.getElementById('iou-pay-note')
    ).value.trim();
    if (!amt || amt <= 0) return;

    const applied = Math.min(amt, iouRemaining(item));
    item.paidAmount = (Number(item.paidAmount) || 0) + applied;
    item.payments = item.payments || [];
    item.payments.push({ id: uid(), amount: applied, date, walletId, note });
    item.settled = iouRemaining(item) <= 0.005;

    if (walletId && walletId !== 'none' && store.state.wallets.some((w) => w.id === walletId)) {
      store.state.transactions.push({
        id: uid(),
        type: item.direction === 'lent' ? 'income' : 'expense',
        amount: applied,
        date,
        walletId,
        category: item.direction === 'lent' ? 'Other Income' : 'Other Expense',
        note: `${item.direction === 'lent' ? 'Received from' : 'Paid to'} ${item.person}${item.note ? ' (' + item.note + ')' : ''}`,
        tags: ['khata'],
      });
    }
    closeModal('iou-pay-modal');
    store.commit();
    showToast(
      item.settled
        ? `Fully settled with ${item.person}!`
        : `Recorded ${formatMoney(store.state, applied)} payment (${formatMoney(store.state, iouRemaining(item))} left).`
    );
  });

  document.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const payIou = target.closest('[data-pay-iou]');
    if (payIou) {
      openIouPayModal(payIou.getAttribute('data-pay-iou') || '');
      return;
    }

    const copyIou = target.closest('[data-copy-iou]');
    if (copyIou) {
      copyIouReminder(copyIou.getAttribute('data-copy-iou') || '');
      return;
    }

    const delIou = target.closest('[data-delete-iou]');
    if (delIou) {
      removeWithUndo(
        'ious',
        delIou.getAttribute('data-delete-iou'),
        (x) => `khata record for "${x.person}"`
      );
    }
  });
}
