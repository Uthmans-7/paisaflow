// @ts-check
/**
 * Wallets & Wealth tab renderer and modal controllers:
 * Balance Sheet KPIs, Multi-Currency Wallets + FX Rates, Assets, Debts + Snowball/Avalanche Payoff,
 * 2.5% Zakat Estimator, and Savings Goals.
 */

import { DEFAULT_FX_RATES } from '../config/constants.js';
import { todayISO, uid } from '../domain/dates.js';
import { computeWalletBalances, mergeWallet } from '../domain/ledger.js';
import {
  convertCurrency,
  formatMoney,
  formatMoneyIn,
  getWalletCurrency,
  roundMoney,
} from '../domain/money.js';
import { computeNetWorthSummary, estimateZakat, simulateDebtPayoff } from '../domain/wealth.js';
import { store } from '../state/store.js';
import { renderNetWorthChart } from './charts.js';
import {
  closeModal,
  escapeHTML,
  moneyText,
  openModal,
  removeWithUndo,
  showToast,
  snapshotForUndo,
} from './dom.js';

export function renderWalletsTab() {
  const { state } = store;
  const { balances, liquidTotal, assetsTotal, debtsTotal, trueNetWorth } =
    computeNetWorthSummary(state);

  const elLiq = document.getElementById('bs-liquid');
  const elAss = document.getElementById('bs-assets');
  const elAssSub = document.getElementById('bs-assets-sub');
  const elDeb = document.getElementById('bs-debts');
  const elDebSub = document.getElementById('bs-debts-sub');
  const elNw = document.getElementById('bs-networth');
  if (elLiq) elLiq.textContent = formatMoney(state, liquidTotal);
  if (elAss) elAss.textContent = formatMoney(state, assetsTotal);
  if (elAssSub) {
    elAssSub.textContent = `${(state.assets || []).length} asset${(state.assets || []).length === 1 ? '' : 's'}`;
  }
  if (elDeb) elDeb.textContent = formatMoney(state, debtsTotal);
  if (elDebSub) elDebSub.textContent = `${(state.debts || []).length} active`;
  if (elNw) {
    elNw.textContent = formatMoney(state, trueNetWorth);
    elNw.className = 'kpi-value money-val ' + (trueNetWorth >= 0 ? 'text-in' : 'text-out');
  }

  renderNetWorthChart(balances, assetsTotal - debtsTotal);

  const grid = document.getElementById('wallets-grid');
  if (state.wallets.length === 0) {
    grid.innerHTML = `<div class="empty-state">No wallets yet. Click <strong>+ Add Wallet</strong> to create one.</div>`;
  } else {
    grid.innerHTML = state.wallets
      .map((w) => {
        const info = balances[w.id];
        const isForeign = info.currency !== (state.currency || 'PKR');
        return `
          <article class="wallet-card">
            <div class="wallet-top">
              <h3 class="wallet-name">${escapeHTML(w.name)}</h3>
              <span class="wallet-type">${escapeHTML(w.type)} &middot; ${escapeHTML(info.currency)}</span>
            </div>
            <div class="wallet-balance money-val ${info.balance < 0 ? 'text-out' : ''}">${escapeHTML(formatMoneyIn(info.balance, info.currency))}</div>
            ${isForeign ? `<div class="kpi-meta money-val">≈ ${escapeHTML(formatMoney(state, info.balancePrimary))} (${escapeHTML(state.currency)})</div>` : ''}
            <div class="wallet-stats">
              <span>In: <strong class="text-in money-val">${escapeHTML(formatMoneyIn(info.inflow, info.currency))}</strong></span>
              <span>Out: <strong class="text-out money-val">${escapeHTML(formatMoneyIn(info.outflow, info.currency))}</strong></span>
            </div>
            <div class="wallet-actions">
              <button class="btn-secondary btn-sm" data-reconcile-wallet="${escapeHTML(w.id)}" type="button">Fix Actual Balance</button>
              <button class="btn-ghost btn-sm" data-edit-wallet="${escapeHTML(w.id)}" type="button">Edit</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  renderAssetsAndDebtsGrids();
  renderGoalsGrid();
}

function renderAssetsAndDebtsGrids() {
  const { state } = store;
  const aWrap = document.getElementById('assets-grid');
  if (aWrap) {
    if (!state.assets || state.assets.length === 0) {
      aWrap.innerHTML = `<div class="empty-state">No non-wallet assets tracked yet. Add Gold, Mutual Funds, Stocks, or a Committee (BC).</div>`;
    } else {
      aWrap.innerHTML = state.assets
        .map(
          (a) => `
          <div class="bill-item">
            <div class="item-top">
              <div>
                <div class="item-title">${escapeHTML(a.name)}</div>
                <div class="item-sub">${escapeHTML(a.kind)} ${a.zakatEligible ? '&middot; Zakat-eligible' : '&middot; Exempt'}</div>
              </div>
              <div class="item-actions">
                <strong class="money-val text-in">${escapeHTML(formatMoney(state, a.value))}</strong>
                <button class="btn-ghost btn-sm" data-edit-asset="${escapeHTML(a.id)}" type="button">Edit</button>
              </div>
            </div>
          </div>
        `
        )
        .join('');
    }
  }

  const dWrap = document.getElementById('debts-grid');
  if (dWrap) {
    if (!state.debts || state.debts.length === 0) {
      dWrap.innerHTML = `<div class="empty-state">Debt-free! Add any Credit Card balances, 0% EMIs, or loans to model payoff plans.</div>`;
    } else {
      dWrap.innerHTML = state.debts
        .map((d) => {
          const payoff = simulateDebtPayoff([d], 0, 'snowball');
          const timeLeft = !payoff.isPaidOff
            ? ' · over 30 years at this payment'
            : payoff.months
              ? ` · ~${payoff.months}m`
              : '';
          return `
            <div class="bill-item">
              <div class="item-top">
                <div>
                  <div class="item-title">${escapeHTML(d.name)}</div>
                  <div class="item-sub">${Number(d.apr) > 0 ? `${d.apr}% APR` : '0% Interest / EMI'} &middot; Min ${moneyText(formatMoney(state, d.minPayment))}/mo${escapeHTML(timeLeft)}</div>
                </div>
                <div class="item-actions">
                  <strong class="money-val text-out">-${escapeHTML(formatMoney(state, d.balance))}</strong>
                  <button class="btn-ghost btn-sm" data-edit-debt="${escapeHTML(d.id)}" type="button">Edit</button>
                </div>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }
}

function renderGoalsGrid() {
  const { state } = store;
  const wrap = document.getElementById('goals-grid');
  if (!wrap) return;
  if (!state.goals || state.goals.length === 0) {
    wrap.innerHTML = `<div class="empty-state">No savings goals yet. Add targets like Emergency Fund, New Laptop, or Travel.</div>`;
    return;
  }
  const now = new Date();
  wrap.innerHTML = state.goals
    .map((g) => {
      const target = Math.max(1, Number(g.target) || 1);
      const saved = Math.max(0, Number(g.saved) || 0);
      const pct = Math.min(100, Math.round((saved / target) * 100));
      const remaining = Math.max(0, target - saved);
      let paceText =
        remaining === 0 ? 'Goal reached!' : `${formatMoney(state, remaining)} left to target`;
      if (g.deadline && remaining > 0) {
        const end = new Date(g.deadline + 'T00:00:00');
        const monthsLeft = Math.max(
          1,
          (end.getFullYear() - now.getFullYear()) * 12 + (end.getMonth() - now.getMonth()) + 1
        );
        paceText = `Save ~${formatMoney(state, remaining / monthsLeft)}/mo · Target ${g.deadline}`;
      }
      return `
        <article class="goal-card">
          <div class="wallet-top">
            <h3 class="wallet-name">${escapeHTML(g.name)}</h3>
            <span class="status-pill ${pct >= 100 ? 'ok' : 'warn'}">${pct}%</span>
          </div>
          <div class="goal-amounts">
            <span class="goal-saved money-val ${pct >= 100 ? 'text-in' : ''}">${escapeHTML(formatMoney(state, saved))}</span>
            <span class="goal-target money-val">of ${escapeHTML(formatMoney(state, target))}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill ${pct >= 100 ? 'in' : 'time'}" style="width: ${pct}%"></div>
          </div>
          <div class="kpi-meta">${moneyText(paceText)}</div>
          <div class="wallet-actions">
            <button class="btn-secondary btn-sm" data-contrib-goal="${escapeHTML(g.id)}" type="button">+ Contribute</button>
            <button class="btn-ghost btn-sm" data-edit-goal="${escapeHTML(g.id)}" type="button">Edit</button>
          </div>
        </article>
      `;
    })
    .join('');
}

export function openWalletModal(existing = null) {
  const form = /** @type {HTMLFormElement} */ (document.getElementById('wallet-form'));
  form.reset();
  const curEl = /** @type {HTMLSelectElement | null} */ (
    document.getElementById('wallet-currency')
  );
  if (existing) {
    document.getElementById('wallet-modal-title').textContent = 'Edit Wallet';
    /** @type {HTMLInputElement} */ (document.getElementById('wallet-id')).value = existing.id;
    /** @type {HTMLInputElement} */ (document.getElementById('wallet-name')).value = existing.name;
    /** @type {HTMLSelectElement} */ (document.getElementById('wallet-type')).value = existing.type;
    if (curEl) curEl.value = existing.currency || store.state.currency || 'PKR';
    /** @type {HTMLInputElement} */ (document.getElementById('wallet-opening')).value = String(
      existing.openingBalance
    );
    document.getElementById('wallet-delete-btn').classList.remove('hidden');
  } else {
    document.getElementById('wallet-modal-title').textContent = 'Add Wallet';
    /** @type {HTMLInputElement} */ (document.getElementById('wallet-id')).value = '';
    if (curEl) curEl.value = store.state.currency || 'PKR';
    document.getElementById('wallet-delete-btn').classList.add('hidden');
  }
  openModal('wallet-modal');
}

export function openFxModal() {
  ['USD', 'EUR', 'GBP', 'AED', 'INR'].forEach((code) => {
    const el = /** @type {HTMLInputElement | null} */ (document.getElementById(`fx-${code}`));
    if (el) el.value = String(store.state.fxRates?.[code] || DEFAULT_FX_RATES[code]);
  });
  openModal('fx-modal');
}

export function openAssetModal(existing = null) {
  /** @type {HTMLFormElement} */ (document.getElementById('asset-form')).reset();
  if (existing) {
    document.getElementById('asset-modal-title').textContent = 'Edit Asset / Investment';
    /** @type {HTMLInputElement} */ (document.getElementById('asset-id')).value = existing.id;
    /** @type {HTMLInputElement} */ (document.getElementById('asset-name')).value = existing.name;
    /** @type {HTMLSelectElement} */ (document.getElementById('asset-kind')).value = existing.kind;
    /** @type {HTMLInputElement} */ (document.getElementById('asset-value')).value = String(
      roundMoney(existing.value)
    );
    /** @type {HTMLInputElement} */ (document.getElementById('asset-zakat')).checked =
      !!existing.zakatEligible;
    document.getElementById('asset-delete-btn').classList.remove('hidden');
  } else {
    document.getElementById('asset-modal-title').textContent = 'Add Asset / Investment';
    /** @type {HTMLInputElement} */ (document.getElementById('asset-id')).value = '';
    /** @type {HTMLInputElement} */ (document.getElementById('asset-zakat')).checked = true;
    document.getElementById('asset-delete-btn').classList.add('hidden');
  }
  openModal('asset-modal');
}

export function openDebtModal(existing = null) {
  /** @type {HTMLFormElement} */ (document.getElementById('debt-form')).reset();
  if (existing) {
    document.getElementById('debt-modal-title').textContent = 'Edit Debt / EMI';
    /** @type {HTMLInputElement} */ (document.getElementById('debt-id')).value = existing.id;
    /** @type {HTMLInputElement} */ (document.getElementById('debt-name')).value = existing.name;
    /** @type {HTMLInputElement} */ (document.getElementById('debt-balance')).value = String(
      roundMoney(existing.balance)
    );
    /** @type {HTMLInputElement} */ (document.getElementById('debt-apr')).value = String(
      existing.apr || 0
    );
    /** @type {HTMLInputElement} */ (document.getElementById('debt-min')).value = String(
      roundMoney(existing.minPayment)
    );
    document.getElementById('debt-delete-btn').classList.remove('hidden');
  } else {
    document.getElementById('debt-modal-title').textContent = 'Add Debt / EMI / Card Balance';
    /** @type {HTMLInputElement} */ (document.getElementById('debt-id')).value = '';
    /** @type {HTMLInputElement} */ (document.getElementById('debt-apr')).value = '0';
    document.getElementById('debt-delete-btn').classList.add('hidden');
  }
  openModal('debt-modal');
}

export function openGoalModal(existing = null) {
  /** @type {HTMLFormElement} */ (document.getElementById('goal-form')).reset();
  if (existing) {
    document.getElementById('goal-modal-title').textContent = 'Edit Savings Goal';
    /** @type {HTMLInputElement} */ (document.getElementById('goal-id')).value = existing.id;
    /** @type {HTMLInputElement} */ (document.getElementById('goal-name')).value = existing.name;
    /** @type {HTMLInputElement} */ (document.getElementById('goal-target')).value = String(
      roundMoney(existing.target)
    );
    /** @type {HTMLInputElement} */ (document.getElementById('goal-saved')).value = String(
      roundMoney(existing.saved)
    );
    /** @type {HTMLInputElement} */ (document.getElementById('goal-deadline')).value =
      existing.deadline || '';
    document.getElementById('goal-delete-btn').classList.remove('hidden');
  } else {
    document.getElementById('goal-modal-title').textContent = 'Add Savings Goal';
    /** @type {HTMLInputElement} */ (document.getElementById('goal-id')).value = '';
    /** @type {HTMLInputElement} */ (document.getElementById('goal-saved')).value = '0';
    document.getElementById('goal-delete-btn').classList.add('hidden');
  }
  openModal('goal-modal');
}

export function openGoalContribModal(goalId) {
  const g = store.state.goals.find((x) => x.id === goalId);
  if (!g) return;
  /** @type {HTMLFormElement} */ (document.getElementById('goal-contrib-form')).reset();
  /** @type {HTMLInputElement} */ (document.getElementById('goal-contrib-id')).value = g.id;
  document.getElementById('goal-contrib-desc').innerHTML = moneyText(
    `Adding toward "${g.name}" (${formatMoney(store.state, g.saved)} of ${formatMoney(store.state, g.target)}).`
  );
  const wSel = document.getElementById('goal-contrib-wallet');
  wSel.innerHTML =
    `<option value="none">Track progress only (don't move wallets)</option>` +
    store.state.wallets
      .map(
        (w) => `<option value="${escapeHTML(w.id)}">Transfer from ${escapeHTML(w.name)}</option>`
      )
      .join('');
  syncGoalTargetField();
  openModal('goal-contrib-modal');
}

/** Ask where the money goes once a wallet to take it from is chosen. */
function syncGoalTargetField() {
  const { wallets } = store.state;
  const fromId = /** @type {HTMLSelectElement} */ (document.getElementById('goal-contrib-wallet'))
    .value;
  const others = wallets.filter((w) => w.id !== fromId);
  const targetSel = /** @type {HTMLSelectElement} */ (
    document.getElementById('goal-contrib-target')
  );
  const savings = others.find((w) => w.type === 'Savings');
  targetSel.innerHTML =
    others
      .map((w) => `<option value="${escapeHTML(w.id)}">${escapeHTML(w.name)}</option>`)
      .join('') + `<option value="new">New "Savings" wallet</option>`;
  targetSel.value = savings ? savings.id : 'new';
  document.getElementById('goal-target-field')?.classList.toggle('hidden', fromId === 'none');
}

export function renderPayoffComparison() {
  const { state } = store;
  const wrap = document.getElementById('payoff-results');
  if (!wrap) return;
  const debts = (state.debts || []).filter((d) => Number(d.balance) > 0);
  if (!debts.length) {
    wrap.innerHTML = `<div class="empty-state">No active debts or EMIs. You're debt-free!</div>`;
    return;
  }
  const extra = Math.max(
    0,
    parseFloat(
      /** @type {HTMLInputElement} */ (document.getElementById('payoff-extra-input')).value
    ) || 0
  );
  const totalDebt = debts.reduce((s, d) => s + Number(d.balance), 0);
  const totalMin = debts.reduce((s, d) => s + Number(d.minPayment), 0);
  const snow = simulateDebtPayoff(debts, extra, 'snowball');
  const aval = simulateDebtPayoff(debts, extra, 'avalanche');
  const savedInt = Math.max(0, snow.totalInterest - aval.totalInterest);
  const fmtDate = (m) => {
    const dt = new Date();
    dt.setMonth(dt.getMonth() + m);
    return dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  };

  const resultHTML = (plan) =>
    plan.isPaidOff
      ? `<div>Debt-free in <strong>${plan.months} months</strong> (${escapeHTML(fmtDate(plan.months))})</div>
        <div>Total interest: <strong class="money-val text-out">${escapeHTML(formatMoney(state, plan.totalInterest))}</strong></div>`
      : `<div><strong class="text-out">Not paid off within 30 years.</strong> The payments barely cover the interest, or don't cover it. Raise the extra monthly payment.</div>`;

  wrap.innerHTML = `
    <div class="tx-summary-bar" style="margin:0">
      <span>Total Debt: <strong class="text-out money-val">${escapeHTML(formatMoney(state, totalDebt))}</strong></span>
      <span>Monthly Outflow: <strong class="money-val">${escapeHTML(formatMoney(state, totalMin + extra))}/mo</strong></span>
    </div>
    <div class="payoff-grid">
      <div class="payoff-card ${snow.isPaidOff && snow.totalInterest <= aval.totalInterest ? 'winner' : ''}">
        <strong>Snowball (Smallest Balance First)</strong>
        ${resultHTML(snow)}
        <div class="item-sub">Payoff order: ${escapeHTML(snow.order.join(' → ') || '—')}</div>
      </div>
      <div class="payoff-card ${aval.isPaidOff && aval.totalInterest <= snow.totalInterest ? 'winner' : ''}">
        <strong>Avalanche (Highest APR First)</strong>
        ${resultHTML(aval)}
        <div class="item-sub">${!aval.isPaidOff || !snow.isPaidOff ? '' : savedInt > 1 ? `Saves ${moneyText(formatMoney(state, savedInt))} vs Snowball` : 'Tied on interest (0% / low APR)'}</div>
      </div>
    </div>
  `;
}

export function renderZakatEstimator() {
  const { state } = store;
  const wrap = document.getElementById('zakat-results');
  if (!wrap) return;
  const nisab = Math.max(
    0,
    parseFloat(
      /** @type {HTMLInputElement} */ (document.getElementById('zakat-nisab-input')).value
    ) || 0
  );
  const z = estimateZakat(state, nisab);
  wrap.innerHTML = `
    <table class="csv-table">
      <tbody>
        <tr><td>Liquid Wallets</td><td class="money-val text-in">+${escapeHTML(formatMoney(state, z.liquid))}</td></tr>
        <tr><td>Zakat-Eligible Assets</td><td class="money-val text-in">+${escapeHTML(formatMoney(state, z.eligibleAssets))}</td></tr>
        <tr><td>Receivable Khata (Owed to you)</td><td class="money-val text-in">+${escapeHTML(formatMoney(state, z.lentOpen))}</td></tr>
        <tr><td>Less: Debts &amp; Payable Khata</td><td class="money-val text-out">-${escapeHTML(formatMoney(state, z.debtsTotal + z.borrowedOpen))}</td></tr>
        <tr><td><strong>Net Zakatable Wealth</strong></td><td class="money-val"><strong>${escapeHTML(formatMoney(state, z.netZakatable))}</strong></td></tr>
      </tbody>
    </table>
    <div class="security-card">
      <div>
        <strong>Estimated Annual Zakat (2.5%)</strong>
        <div class="item-sub">${moneyText(z.eligible ? `Above Nisab (${formatMoney(state, z.nisab)})` : `Below Nisab threshold (${formatMoney(state, z.nisab)})`)}</div>
      </div>
      <strong class="money-val ${z.eligible ? 'text-in' : ''}" style="font-size:18px">${escapeHTML(formatMoney(state, z.zakatDue))}</strong>
    </div>
  `;
}

export function bindWealthEvents() {
  document
    .getElementById('open-wallet-modal-btn')
    ?.addEventListener('click', () => openWalletModal());
  document.getElementById('open-fx-modal-btn')?.addEventListener('click', openFxModal);
  document
    .getElementById('open-asset-modal-btn')
    ?.addEventListener('click', () => openAssetModal());
  document.getElementById('open-debt-modal-btn')?.addEventListener('click', () => openDebtModal());
  document.getElementById('open-goal-modal-btn')?.addEventListener('click', () => openGoalModal());
  document.getElementById('open-payoff-modal-btn')?.addEventListener('click', () => {
    renderPayoffComparison();
    openModal('payoff-modal');
  });
  document.getElementById('open-zakat-modal-btn')?.addEventListener('click', () => {
    /** @type {HTMLInputElement} */ (document.getElementById('zakat-nisab-input')).value = String(
      roundMoney(store.state.zakatNisab) || 180000
    );
    renderZakatEstimator();
    openModal('zakat-modal');
  });

  document.getElementById('wallet-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = /** @type {HTMLInputElement} */ (document.getElementById('wallet-id')).value;
    const name = /** @type {HTMLInputElement} */ (
      document.getElementById('wallet-name')
    ).value.trim();
    const type = /** @type {HTMLSelectElement} */ (document.getElementById('wallet-type')).value;
    const currency =
      /** @type {HTMLSelectElement | null} */ (document.getElementById('wallet-currency'))?.value ||
      store.state.currency ||
      'PKR';
    const openingBalance =
      parseFloat(
        /** @type {HTMLInputElement} */ (document.getElementById('wallet-opening')).value
      ) || 0;
    if (!name) return;
    if (id) {
      const w = store.state.wallets.find((x) => x.id === id);
      if (w) Object.assign(w, { name, type, currency, openingBalance });
      showToast('Wallet updated.');
    } else {
      store.state.wallets.push({ id: uid(), name, type, currency, openingBalance });
      showToast('Wallet created.');
    }
    closeModal('wallet-modal');
    store.commit();
  });

  document.getElementById('wallet-delete-btn')?.addEventListener('click', () => {
    const id = /** @type {HTMLInputElement} */ (document.getElementById('wallet-id')).value;
    if (store.state.wallets.length <= 1) {
      showToast('You need at least one wallet.');
      return;
    }
    const { state } = store;
    const wallet = state.wallets.find((w) => w.id === id);
    if (!wallet) return;
    const entries = state.transactions.filter((t) => t.walletId === id || t.toWalletId === id);
    const inUse =
      entries.length > 0 ||
      Number(wallet.openingBalance) !== 0 ||
      [...state.bills, ...state.presets].some((x) => x.walletId === id);
    if (!inUse) {
      const undo = snapshotForUndo(['wallets']);
      state.wallets = state.wallets.filter((w) => w.id !== id);
      closeModal('wallet-modal');
      store.commit();
      showToast(`Deleted "${wallet.name}".`, undo);
      return;
    }
    const { balance, currency } = computeWalletBalances(state)[id];
    document.getElementById('wallet-move-text').innerHTML = moneyText(
      `"${wallet.name}" has ${formatMoneyIn(balance, currency)} and ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}. Choose a wallet to move them to, so your totals stay right.`
    );
    /** @type {HTMLSelectElement} */ (document.getElementById('wallet-move-target')).innerHTML =
      state.wallets
        .filter((w) => w.id !== id)
        .map((w) => `<option value="${escapeHTML(w.id)}">${escapeHTML(w.name)}</option>`)
        .join('');
    closeModal('wallet-modal');
    openModal('wallet-move-modal');
  });

  document.getElementById('wallet-move-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const { state } = store;
    const id = /** @type {HTMLInputElement} */ (document.getElementById('wallet-id')).value;
    const toId = /** @type {HTMLSelectElement} */ (document.getElementById('wallet-move-target'))
      .value;
    const from = state.wallets.find((w) => w.id === id);
    const to = state.wallets.find((w) => w.id === toId);
    if (!from || !to) return;
    const undo = snapshotForUndo(['wallets', 'transactions', 'bills', 'presets', 'ious']);
    mergeWallet(state, id, toId);
    closeModal('wallet-move-modal');
    store.commit();
    showToast(`Moved everything from "${from.name}" to "${to.name}".`, undo);
  });

  document.getElementById('fx-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    ['USD', 'EUR', 'GBP', 'AED', 'INR'].forEach((code) => {
      const v = parseFloat(
        /** @type {HTMLInputElement} */ (document.getElementById(`fx-${code}`)).value
      );
      if (v > 0) store.state.fxRates[code] = v;
    });
    store.state.fxRates.PKR = 1;
    closeModal('fx-modal');
    store.commit(false);
    showToast('Exchange rates updated.');
  });

  document.getElementById('asset-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = /** @type {HTMLInputElement} */ (document.getElementById('asset-id')).value;
    const name = /** @type {HTMLInputElement} */ (
      document.getElementById('asset-name')
    ).value.trim();
    const kind = /** @type {HTMLSelectElement} */ (document.getElementById('asset-kind')).value;
    const value =
      parseFloat(/** @type {HTMLInputElement} */ (document.getElementById('asset-value')).value) ||
      0;
    const zakatEligible = !!(
      /** @type {HTMLInputElement} */ (document.getElementById('asset-zakat')).checked
    );
    if (!name) return;
    if (id) {
      const a = store.state.assets.find((x) => x.id === id);
      if (a) Object.assign(a, { name, kind, value, zakatEligible });
      showToast('Asset updated.');
    } else {
      store.state.assets.push({ id: uid(), name, kind, value, zakatEligible });
      showToast('Asset added.');
    }
    closeModal('asset-modal');
    store.commit();
  });

  document.getElementById('asset-delete-btn')?.addEventListener('click', () => {
    const id = /** @type {HTMLInputElement} */ (document.getElementById('asset-id')).value;
    closeModal('asset-modal');
    removeWithUndo('assets', id, (x) => `"${x.name}"`);
  });

  document.getElementById('debt-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = /** @type {HTMLInputElement} */ (document.getElementById('debt-id')).value;
    const name = /** @type {HTMLInputElement} */ (
      document.getElementById('debt-name')
    ).value.trim();
    const balance =
      parseFloat(/** @type {HTMLInputElement} */ (document.getElementById('debt-balance')).value) ||
      0;
    const apr =
      parseFloat(/** @type {HTMLInputElement} */ (document.getElementById('debt-apr')).value) || 0;
    const minPayment =
      parseFloat(/** @type {HTMLInputElement} */ (document.getElementById('debt-min')).value) || 1;
    if (!name || balance <= 0) return;
    if (id) {
      const d = store.state.debts.find((x) => x.id === id);
      if (d) Object.assign(d, { name, balance, apr, minPayment });
      showToast('Debt updated.');
    } else {
      store.state.debts.push({ id: uid(), name, balance, apr, minPayment });
      showToast('Debt added.');
    }
    closeModal('debt-modal');
    store.commit();
  });

  document.getElementById('debt-delete-btn')?.addEventListener('click', () => {
    const id = /** @type {HTMLInputElement} */ (document.getElementById('debt-id')).value;
    closeModal('debt-modal');
    removeWithUndo('debts', id, (x) => `"${x.name}"`);
  });

  document.getElementById('payoff-extra-input')?.addEventListener('input', renderPayoffComparison);
  document.getElementById('zakat-nisab-input')?.addEventListener('input', (e) => {
    const v = parseFloat(/** @type {HTMLInputElement} */ (e.target).value);
    if (!Number.isNaN(v) && v >= 0) {
      store.state.zakatNisab = v;
      store.saveQuiet(false);
    }
    renderZakatEstimator();
  });

  document.getElementById('goal-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = /** @type {HTMLInputElement} */ (document.getElementById('goal-id')).value;
    const name = /** @type {HTMLInputElement} */ (
      document.getElementById('goal-name')
    ).value.trim();
    const target = parseFloat(
      /** @type {HTMLInputElement} */ (document.getElementById('goal-target')).value
    );
    const saved =
      parseFloat(/** @type {HTMLInputElement} */ (document.getElementById('goal-saved')).value) ||
      0;
    const deadline =
      /** @type {HTMLInputElement} */ (document.getElementById('goal-deadline')).value || '';
    if (!name || !target || target <= 0) return;
    if (id) {
      const g = store.state.goals.find((x) => x.id === id);
      if (g) Object.assign(g, { name, target, saved, deadline });
      showToast('Goal updated.');
    } else {
      store.state.goals.push({ id: uid(), name, target, saved, deadline });
      showToast(`Created goal "${name}".`);
    }
    closeModal('goal-modal');
    store.commit();
  });

  document.getElementById('goal-delete-btn')?.addEventListener('click', () => {
    const id = /** @type {HTMLInputElement} */ (document.getElementById('goal-id')).value;
    closeModal('goal-modal');
    removeWithUndo('goals', id, (x) => `"${x.name}"`);
  });

  document.getElementById('goal-contrib-wallet')?.addEventListener('change', syncGoalTargetField);
  document.getElementById('goal-contrib-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = /** @type {HTMLInputElement} */ (document.getElementById('goal-contrib-id')).value;
    const g = store.state.goals.find((x) => x.id === id);
    if (!g) return;
    const amt = parseFloat(
      /** @type {HTMLInputElement} */ (document.getElementById('goal-contrib-amount')).value
    );
    const fromWalletId = /** @type {HTMLSelectElement} */ (
      document.getElementById('goal-contrib-wallet')
    ).value;
    if (!amt || amt <= 0) return;
    const undo = snapshotForUndo(['goals', 'wallets', 'transactions']);
    g.saved = (Number(g.saved) || 0) + amt;
    let movedText = '';
    const from = store.state.wallets.find((w) => w.id === fromWalletId);
    if (from) {
      const targetId = /** @type {HTMLSelectElement} */ (
        document.getElementById('goal-contrib-target')
      ).value;
      const fromCur = getWalletCurrency(store.state, from.id);
      let to = store.state.wallets.find((w) => w.id === targetId);
      if (!to) {
        to = { id: uid(), name: 'Savings', type: 'Savings', currency: fromCur, openingBalance: 0 };
        store.state.wallets.push(to);
      }
      const mainCur = store.state.currency || 'PKR';
      // Goals are kept in the main currency
      const amount = roundMoney(convertCurrency(amt, mainCur, fromCur, store.state.fxRates));
      store.state.transactions.push({
        id: uid(),
        type: 'transfer',
        amount,
        date: todayISO(),
        walletId: from.id,
        toWalletId: to.id,
        category: 'Transfer',
        note: `Goal contribution: ${g.name}`,
        tags: ['goal'],
      });
      movedText = ` ${formatMoneyIn(amount, fromCur)} moved from ${from.name} to ${to.name}.`;
    }
    closeModal('goal-contrib-modal');
    store.commit();
    showToast(`Added ${formatMoney(store.state, amt)} toward "${g.name}"!${movedText}`, undo);
  });

  document.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const editWallet = target.closest('[data-edit-wallet]');
    if (editWallet) {
      const w = store.state.wallets.find(
        (x) => x.id === editWallet.getAttribute('data-edit-wallet')
      );
      if (w) openWalletModal(w);
      return;
    }

    const recWallet = target.closest('[data-reconcile-wallet]');
    if (recWallet) {
      const wId = recWallet.getAttribute('data-reconcile-wallet') || '';
      const info = computeWalletBalances(store.state)[wId];
      if (!info) return;
      const raw = prompt(
        `Actual balance right now in "${info.wallet.name}" (${info.currency})? (Currently shows ${info.balance})`,
        String(info.balance)
      );
      if (raw === null) return;
      const actual = parseFloat(raw);
      if (Number.isNaN(actual)) return;
      const diff = actual - info.balance;
      if (Math.abs(diff) < 0.01) {
        showToast('Balance already matches!');
        return;
      }
      // Not an entry: a correction is neither income nor spending, so reports must not count it
      const undo = snapshotForUndo(['wallets']);
      info.wallet.openingBalance = roundMoney((Number(info.wallet.openingBalance) || 0) + diff);
      store.commit();
      showToast(
        `Corrected ${info.wallet.name} by ${formatMoneyIn(diff, info.currency, true)}.`,
        undo
      );
      return;
    }

    const editAsset = target.closest('[data-edit-asset]');
    if (editAsset) {
      const a = (store.state.assets || []).find(
        (x) => x.id === editAsset.getAttribute('data-edit-asset')
      );
      if (a) openAssetModal(a);
      return;
    }

    const editDebt = target.closest('[data-edit-debt]');
    if (editDebt) {
      const d = (store.state.debts || []).find(
        (x) => x.id === editDebt.getAttribute('data-edit-debt')
      );
      if (d) openDebtModal(d);
      return;
    }

    const editGoal = target.closest('[data-edit-goal]');
    if (editGoal) {
      const g = store.state.goals.find((x) => x.id === editGoal.getAttribute('data-edit-goal'));
      if (g) openGoalModal(g);
      return;
    }

    const contribGoal = target.closest('[data-contrib-goal]');
    if (contribGoal) {
      openGoalContribModal(contribGoal.getAttribute('data-contrib-goal') || '');
    }
  });
}
