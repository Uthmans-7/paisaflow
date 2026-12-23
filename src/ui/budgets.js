// @ts-check
/**
 * Budgets & Recurring Subscriptions tab renderer and modal controllers.
 */

import {
  billMonthlyEquivalent,
  billOccurrences,
  computeBudgetUsage,
  getBillDueMonth,
  getBillDueWeekday,
  getBudgetCfg,
  getNextBillDue,
  isBillLogged,
  markBillLogged,
} from '../domain/budgets.js';
import {
  addDays,
  calendarMonthInCycle,
  formatDateHeading,
  formatMonthLabel,
  todayISO,
  uid,
} from '../domain/dates.js';
import {
  formatMoney,
  formatMoneyIn,
  getWalletCurrency,
  getWalletName,
  roundMoney,
} from '../domain/money.js';
import { store } from '../state/store.js';
import {
  closeModal,
  escapeHTML,
  moneyText,
  privateTooltip,
  openModal,
  populateCategorySelect,
  populateWalletSelect,
  removeWithUndo,
  showToast,
} from './dom.js';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Render Budgets (with Rollover Envelopes) & Recurring Subscriptions Audit tab.
 * @param {any[]} periodTxs
 */
export function renderBudgetsAndBillsTab(periodTxs) {
  const { state, ui } = store;
  const budgetWrap = document.getElementById('budgets-list');
  const usages = computeBudgetUsage(state, periodTxs, ui.selectedMonth);

  if (usages.length === 0) {
    budgetWrap.innerHTML = `<div class="empty-state">No monthly limits set yet. Click <strong>+ Set Limit</strong> to cap a spending category.</div>`;
  } else {
    budgetWrap.innerHTML = usages
      .map((u) => {
        const barW = Math.min(100, u.pct);
        let statusCls = 'ok';
        let fillCls = 'in';
        let statusTxt = `${formatMoney(state, u.effectiveLimit - u.spent)} left`;
        if (u.pct >= 100) {
          statusCls = 'over';
          fillCls = 'out';
          statusTxt = `Over by ${formatMoney(state, u.spent - u.effectiveLimit)}`;
        } else if (u.pct >= 80) {
          statusCls = 'warn';
          fillCls = 'warn';
          statusTxt = `${u.pct}% used`;
        }
        return `
          <div class="budget-item">
            <div class="item-top">
              <div>
                <div class="item-title">${escapeHTML(u.category)} ${u.rollover ? '<span class="status-pill ok">Rollover</span>' : ''}</div>
                <div class="item-sub money-val">${escapeHTML(formatMoney(state, u.spent))} of ${escapeHTML(formatMoney(state, u.effectiveLimit))}${u.rolloverBonus > 0 ? ` (incl. +${escapeHTML(formatMoney(state, u.rolloverBonus))} rolled over)` : ''}</div>
              </div>
              <div class="item-actions">
                <span class="status-pill ${statusCls}">${moneyText(statusTxt)}</span>
                <button class="btn-ghost btn-sm" data-delete-budget="${escapeHTML(u.category)}" type="button" title="Remove budget">&times;</button>
              </div>
            </div>
            <div class="bar-track">
              <div class="bar-fill ${fillCls}" style="width: ${barW}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  const auditBar = document.getElementById('subs-audit-bar');
  const expBills = (state.bills || []).filter((b) => b.type === 'expense');
  const monthlyBurn = expBills.reduce((s, b) => s + billMonthlyEquivalent(state, b), 0);
  const yearlyBurn = monthlyBurn * 12;
  const nextDueBill = expBills
    .map((b) => ({ b, inDays: getNextBillDue(b).inDays }))
    .sort((a, b) => a.inDays - b.inDays)[0];
  if (auditBar) {
    auditBar.innerHTML = `
      <span>Monthly Burn: <strong class="text-out money-val">${escapeHTML(formatMoney(state, monthlyBurn))}</strong></span>
      <span>Yearly Total: <strong class="text-out money-val">${escapeHTML(formatMoney(state, yearlyBurn))}</strong></span>
      ${nextDueBill ? `<span>Next Due: <strong>${escapeHTML(nextDueBill.b.title)}</strong> (${nextDueBill.inDays === 0 ? 'today' : `in ${nextDueBill.inDays}d`})</span>` : ''}
    `;
  }

  const billWrap = document.getElementById('bills-list');
  const cycleLabel = {
    weekly: 'Weekly',
    monthly: 'Monthly',
    quarterly: 'Quarterly',
    yearly: 'Yearly',
  };
  if (!state.bills || state.bills.length === 0) {
    billWrap.innerHTML = `<div class="empty-state">No recurring bills or subscriptions yet. Add rent, fiber, or streaming services to track burn and price hikes.</div>`;
  } else {
    billWrap.innerHTML = state.bills
      .map((b) => {
        const isLogged = isBillLogged(b, billDateInView(b));
        const hist = b.priceHistory || [];
        let hikePill = '';
        if (hist.length >= 2) {
          const first = Number(hist[0].amount) || 0;
          const latest = Number(b.amount) || 0;
          if (first > 0 && Math.abs(latest - first) >= 1) {
            const pctDiff = Math.round(((latest - first) / first) * 100);
            hikePill = `<span class="status-pill ${pctDiff > 0 ? 'over' : 'ok'}" title="${privateTooltip(`Was ${formatMoneyIn(first, getWalletCurrency(state, b.walletId))} on ${hist[0].date}`)}">${pctDiff > 0 ? '+' : ''}${pctDiff}% price</span>`;
          }
        }
        const isLongCycle = b.cycle === 'quarterly' || b.cycle === 'yearly';
        const dueText = isLongCycle
          ? `Next due ${formatDateHeading(getNextBillDue(b).date)}`
          : b.cycle === 'weekly'
            ? `Every ${WEEKDAYS[getBillDueWeekday(b)]}`
            : `Day ${b.dueDay}`;
        const eqMo =
          b.cycle && b.cycle !== 'monthly'
            ? ` · ${formatMoney(state, billMonthlyEquivalent(state, b))}/mo`
            : '';
        return `
          <div class="bill-item">
            <div class="item-top">
              <div>
                <div class="item-title">${escapeHTML(b.title)} <span class="wallet-type">${escapeHTML(cycleLabel[b.cycle || 'monthly'] || 'Monthly')}</span> ${hikePill}</div>
                <div class="item-sub">${escapeHTML(dueText)} &middot; ${escapeHTML(b.category)} &middot; ${escapeHTML(getWalletName(state, b.walletId))}${moneyText(eqMo)}</div>
              </div>
              <div class="item-actions">
                <strong class="money-val ${b.type === 'income' ? 'text-in' : 'text-out'}">${b.type === 'income' ? '+' : '-'}${escapeHTML(formatMoneyIn(b.amount, getWalletCurrency(state, b.walletId)))}</strong>
                ${
                  isLogged
                    ? `<span class="status-pill ok">Logged</span>`
                    : `<button class="btn-secondary btn-sm" data-log-bill="${escapeHTML(b.id)}" type="button">Log</button>`
                }
                <button class="btn-ghost btn-sm" data-edit-bill="${escapeHTML(b.id)}" type="button">Edit</button>
                <button class="btn-ghost btn-sm" data-delete-bill="${escapeHTML(b.id)}" type="button" title="Delete">&times;</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }
}

/**
 * Date of the payment that the Log button is for: the oldest unpaid week of a weekly bill,
 * otherwise the due day in the month or payday cycle on screen.
 * @param {any} bill
 * @returns {string}
 */
function billDateInView(bill) {
  const { state, ui } = store;
  const today = todayISO();
  if (bill.cycle === 'weekly') {
    const week = billOccurrences(bill, addDays(today, -27), addDays(today, 6));
    return week.find((date) => !isBillLogged(bill, date)) || week.at(-1) || today;
  }
  const ym =
    ui.selectedMonth === 'ALL'
      ? today.slice(0, 7)
      : calendarMonthInCycle(ui.selectedMonth, bill.dueDay, state.paydayStartDay || 1);
  return `${ym}-${String(Math.min(bill.dueDay, 28)).padStart(2, '0')}`;
}

/** Weekly bills need a weekday, the others a day, and quarterly and yearly ones also a month. */
function syncBillDueFields() {
  const cycle = /** @type {HTMLSelectElement} */ (document.getElementById('bill-cycle')).value;
  document
    .getElementById('bill-month-field')
    ?.classList.toggle('hidden', cycle !== 'quarterly' && cycle !== 'yearly');
  document.getElementById('bill-day-field')?.classList.toggle('hidden', cycle === 'weekly');
  document.getElementById('bill-weekday-field')?.classList.toggle('hidden', cycle !== 'weekly');
}

export function openBillModal(existing = null) {
  /** @type {HTMLFormElement} */ (document.getElementById('bill-form')).reset();
  populateWalletSelect(
    /** @type {HTMLSelectElement} */ (document.getElementById('bill-wallet')),
    existing?.walletId
  );
  const titleEl = document.getElementById('bill-modal-title');
  const idEl = /** @type {HTMLInputElement | null} */ (document.getElementById('bill-id'));
  const cycEl = /** @type {HTMLSelectElement | null} */ (document.getElementById('bill-cycle'));
  if (existing) {
    if (titleEl) titleEl.textContent = 'Edit Recurring / Subscription';
    if (idEl) idEl.value = existing.id;
    /** @type {HTMLInputElement} */ (document.getElementById('bill-title')).value = existing.title;
    /** @type {HTMLSelectElement} */ (document.getElementById('bill-type')).value = existing.type;
    if (cycEl) cycEl.value = existing.cycle || 'monthly';
    /** @type {HTMLInputElement} */ (document.getElementById('bill-amount')).value = String(
      existing.amount
    );
    /** @type {HTMLInputElement} */ (document.getElementById('bill-day')).value = String(
      existing.dueDay || 1
    );
    populateCategorySelect(
      /** @type {HTMLSelectElement} */ (document.getElementById('bill-category')),
      existing.type,
      existing.category
    );
  } else {
    if (titleEl) titleEl.textContent = 'Add Recurring / Subscription';
    if (idEl) idEl.value = '';
    if (cycEl) cycEl.value = 'monthly';
    populateCategorySelect(
      /** @type {HTMLSelectElement} */ (document.getElementById('bill-category')),
      'expense'
    );
  }
  /** @type {HTMLSelectElement} */ (document.getElementById('bill-month')).value = String(
    (existing && getBillDueMonth(existing)) || Number(todayISO().slice(5, 7))
  );
  /** @type {HTMLSelectElement} */ (document.getElementById('bill-weekday')).value = String(
    existing?.cycle === 'weekly' ? getBillDueWeekday(existing) : new Date().getDay()
  );
  syncBillDueFields();
  openModal('bill-modal');
}

export function bindBudgetsEvents() {
  document.getElementById('open-budget-modal-btn')?.addEventListener('click', () => {
    const catSel = /** @type {HTMLSelectElement} */ (document.getElementById('budget-category'));
    populateCategorySelect(catSel, 'expense');
    const firstCat = catSel.value;
    const existing = store.state.budgets?.[firstCat]
      ? getBudgetCfg(store.state.budgets[firstCat])
      : null;
    /** @type {HTMLInputElement} */ (document.getElementById('budget-limit')).value = String(
      roundMoney(existing?.limit) || ''
    );
    const rollEl = /** @type {HTMLInputElement | null} */ (
      document.getElementById('budget-rollover')
    );
    if (rollEl) rollEl.checked = !!existing?.rollover;
    openModal('budget-modal');
  });

  document.getElementById('budget-category')?.addEventListener('change', (e) => {
    const cat = /** @type {HTMLSelectElement} */ (e.target).value;
    const cfg = getBudgetCfg(store.state.budgets?.[cat]);
    /** @type {HTMLInputElement} */ (document.getElementById('budget-limit')).value = String(
      roundMoney(cfg.limit) || ''
    );
    const rollEl = /** @type {HTMLInputElement | null} */ (
      document.getElementById('budget-rollover')
    );
    if (rollEl) rollEl.checked = !!cfg.rollover;
  });

  document.getElementById('budget-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const cat = /** @type {HTMLSelectElement} */ (document.getElementById('budget-category')).value;
    const limit = parseFloat(
      /** @type {HTMLInputElement} */ (document.getElementById('budget-limit')).value
    );
    const rollover = !!(
      /** @type {HTMLInputElement | null} */ (document.getElementById('budget-rollover'))?.checked
    );
    if (!limit || limit <= 0) return;
    store.state.budgets[cat] = { limit, rollover };
    closeModal('budget-modal');
    store.commit();
    showToast(`Budget set for ${cat}${rollover ? ' (Rollover on)' : ''}.`);
  });

  document.getElementById('open-bill-modal-btn')?.addEventListener('click', () => openBillModal());
  document.getElementById('bill-cycle')?.addEventListener('change', syncBillDueFields);
  document.getElementById('bill-type')?.addEventListener('change', (e) => {
    populateCategorySelect(
      /** @type {HTMLSelectElement} */ (document.getElementById('bill-category')),
      /** @type {HTMLSelectElement} */ (e.target).value
    );
  });

  document.getElementById('bill-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const id =
      /** @type {HTMLInputElement | null} */ (document.getElementById('bill-id'))?.value || '';
    const title = /** @type {HTMLInputElement} */ (
      document.getElementById('bill-title')
    ).value.trim();
    const type = /** @type {HTMLSelectElement} */ (document.getElementById('bill-type')).value;
    const cycle =
      /** @type {HTMLSelectElement | null} */ (document.getElementById('bill-cycle'))?.value ||
      'monthly';
    const amount = parseFloat(
      /** @type {HTMLInputElement} */ (document.getElementById('bill-amount')).value
    );
    const dueDay =
      parseInt(/** @type {HTMLInputElement} */ (document.getElementById('bill-day')).value, 10) ||
      1;
    const dueMonth = Number(
      /** @type {HTMLSelectElement} */ (document.getElementById('bill-month')).value
    );
    const dueWeekday = Number(
      /** @type {HTMLSelectElement} */ (document.getElementById('bill-weekday')).value
    );
    const walletId = /** @type {HTMLSelectElement} */ (document.getElementById('bill-wallet'))
      .value;
    const category = /** @type {HTMLSelectElement} */ (document.getElementById('bill-category'))
      .value;
    if (!title || !amount || amount <= 0) return;

    if (id) {
      const existing = store.state.bills.find((b) => b.id === id);
      if (existing) {
        if (Math.abs((Number(existing.amount) || 0) - amount) >= 1) {
          existing.priceHistory = existing.priceHistory || [
            { date: todayISO(), amount: Number(existing.amount) || amount },
          ];
          existing.priceHistory.push({ date: todayISO(), amount });
        }
        Object.assign(existing, {
          title,
          type,
          cycle,
          amount,
          dueDay,
          dueMonth,
          dueWeekday,
          walletId,
          category,
        });
      }
      showToast('Recurring item updated.');
    } else {
      store.state.bills.push({
        id: uid(),
        title,
        type,
        cycle,
        amount,
        dueDay,
        dueMonth,
        dueWeekday,
        walletId,
        category,
        lastLoggedMonth: '',
        priceHistory: [{ date: todayISO(), amount }],
      });
      showToast('Recurring item added.');
    }
    closeModal('bill-modal');
    store.commit();
  });

  document.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);

    const delBudget = target.closest('[data-delete-budget]');
    if (delBudget) {
      const cat = delBudget.getAttribute('data-delete-budget') || '';
      const removed = store.state.budgets[cat];
      delete store.state.budgets[cat];
      store.commit();
      showToast(`Removed budget for "${cat}".`, () => {
        store.state.budgets[cat] = removed;
        store.commit();
      });
      return;
    }

    const editBill = target.closest('[data-edit-bill]');
    if (editBill) {
      const b = (store.state.bills || []).find(
        (x) => x.id === editBill.getAttribute('data-edit-bill')
      );
      if (b) openBillModal(b);
      return;
    }

    const logBill = target.closest('[data-log-bill]');
    if (logBill) {
      const b = store.state.bills.find((x) => x.id === logBill.getAttribute('data-log-bill'));
      if (!b) return;
      const dateStr = billDateInView(b);
      store.state.transactions.push({
        id: uid(),
        type: b.type,
        amount: b.amount,
        date: dateStr,
        walletId: b.walletId,
        category: b.category,
        note: b.title,
        tags: ['fixed'],
      });
      markBillLogged(b, dateStr);
      store.commit();
      showToast(
        `Logged "${b.title}" ${b.cycle === 'weekly' ? `for ${formatDateHeading(dateStr)}` : `into ${formatMonthLabel(dateStr.slice(0, 7))}`}.`
      );
      return;
    }

    const delBill = target.closest('[data-delete-bill]');
    if (delBill) {
      removeWithUndo('bills', delBill.getAttribute('data-delete-bill'), (x) => `"${x.title}"`);
    }
  });
}
