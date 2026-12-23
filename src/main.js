// @ts-check
/**
 * PaisaFlow Entry Point:
 * Wires the centralized store, tab views, modal controllers, global navigation,
 * keyboard shortcuts, PWA install prompt, Service Worker, and PIN lock gate.
 */

import { shiftMonth } from './domain/dates.js';
import { convertCurrency, roundMoney, switchPrimaryCurrency } from './domain/money.js';
import { store } from './state/store.js';
import { countOwnRows, removeSampleData } from './storage/schema.js';
import { bindBudgetsEvents, renderBudgetsAndBillsTab } from './ui/budgets.js';
import { bindBackNavigation, scheduleHistorySync } from './ui/backNav.js';
import {
  closeModal,
  duplicateTransaction,
  getOpenModals,
  requestCloseModal,
  showToast,
} from './ui/dom.js';
import { bindKhataEvents, renderIousTab } from './ui/khata.js';
import { bindLedgerEvents, renderTransactionsTab } from './ui/ledger.js';
import { bindMobileExperience, syncThemeColorMeta } from './ui/mobile.js';
import { bindImportModalEvents, openCategoryModal } from './ui/modals/importModals.js';
import {
  bindSecurityReportEvents,
  handlePinBackspace,
  handlePinDigit,
  initPinGate,
  renderBackupAndSecurityUI,
} from './ui/modals/securityReport.js';
import { bindTxModalEvents, openTxModal } from './ui/modals/txModal.js';
import { bindOverviewEvents, renderOverview } from './ui/overview.js';
import { bindWealthEvents, renderWalletsTab } from './ui/wealth.js';

function renderDemoBanner() {
  const { state } = store;
  document.getElementById('demo-banner')?.classList.toggle('hidden', !state.isDemo);
  const text = document.getElementById('demo-banner-text');
  if (!text || !state.isDemo) return;
  const own = countOwnRows(state);
  text.textContent = own
    ? `your ${own === 1 ? 'own item is' : `own ${own} items are`} mixed in with it. Remove the sample data to see only yours. Nothing you added is lost.`
    : "explore how your income, expenses, wallets, assets, and IOUs connect, then remove it when you're ready to track your own money.";
}

function renderAll() {
  const { state } = store;
  const activeTheme = state.theme || 'light';
  document.documentElement.setAttribute('data-theme', activeTheme);
  syncThemeColorMeta(activeTheme);
  document.documentElement.classList.toggle('privacy-blur', !!state.privacyBlur);
  document
    .getElementById('privacy-toggle-btn')
    ?.classList.toggle('active-toggle', !!state.privacyBlur);
  const curSel = /** @type {HTMLSelectElement | null} */ (
    document.getElementById('currency-select')
  );
  if (curSel) curSel.value = state.currency || 'PKR';
  const monthLabel = document.getElementById('current-month-label');
  if (monthLabel) monthLabel.textContent = store.getActiveRange().label;
  renderDemoBanner();

  const periodTxs = store.getPeriodTxs();
  const txBadge = document.getElementById('tx-count-badge');
  if (txBadge) txBadge.textContent = String(periodTxs.length);
  const openIous = state.ious.filter((x) => !x.settled);
  const iouBadge = document.getElementById('iou-count-badge');
  if (iouBadge) iouBadge.textContent = String(openIous.length);
  document.getElementById('mobile-iou-dot')?.classList.toggle('hidden', openIous.length === 0);

  renderOverview(periodTxs);
  renderTransactionsTab(periodTxs);
  renderWalletsTab();
  renderBudgetsAndBillsTab(periodTxs);
  renderIousTab();
  renderBackupAndSecurityUI();
}

function bindShellEvents() {
  function syncMobileNavActive(tabName) {
    document.querySelectorAll('[data-mobile-tab]').forEach((mb) => {
      mb.classList.toggle('active', mb.getAttribute('data-mobile-tab') === tabName);
    });
  }

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-tab') || 'overview';
      store.ui.activeTab = tab;
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document
        .querySelectorAll('.tab-panel')
        .forEach((p) => p.classList.toggle('active', p.id === `tab-${tab}`));
      syncMobileNavActive(tab);
      scheduleHistorySync();
    });
  });

  document.querySelectorAll('[data-mobile-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-mobile-tab') || 'overview';
      /** @type {HTMLElement | null} */ (
        document.querySelector(`.tab-btn[data-tab="${target}"]`)
      )?.click();
      syncMobileNavActive(target);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  document.getElementById('mobile-tools-btn')?.addEventListener('click', () => {
    document.getElementById('topbar-extra-tools')?.classList.toggle('open');
  });

  document.getElementById('view-all-tx-btn')?.addEventListener('click', () => {
    /** @type {HTMLElement | null} */ (
      document.querySelector('.tab-btn[data-tab="transactions"]')
    )?.click();
  });

  document.getElementById('prev-month-btn')?.addEventListener('click', () => {
    store.ui.periodMode = 'month';
    store.ui.selectedMonth = shiftMonth(store.ui.selectedMonth, -1);
    store.notify();
  });

  document.getElementById('next-month-btn')?.addEventListener('click', () => {
    store.ui.periodMode = 'month';
    store.ui.selectedMonth = shiftMonth(store.ui.selectedMonth, 1);
    store.notify();
  });

  document.getElementById('currency-select')?.addEventListener('change', (e) => {
    const from = store.state.currency || 'PKR';
    const to = /** @type {HTMLSelectElement} */ (e.target).value;
    switchPrimaryCurrency(store.state, to);
    store.commit();
    const rate = roundMoney(convertCurrency(1, from, to, store.state.fxRates));
    const rateText =
      rate >= 0.1
        ? `1 ${from} = ${rate} ${to}`
        : `1 ${to} = ${roundMoney(convertCurrency(1, to, from, store.state.fxRates))} ${from}`;
    showToast(`Budgets, goals, assets and khata converted at ${rateText}.`, () => {
      switchPrimaryCurrency(store.state, from);
      store.commit();
    });
  });

  document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
    store.state.theme = store.state.theme === 'dark' ? 'light' : 'dark';
    store.commit(false);
  });

  document.getElementById('privacy-toggle-btn')?.addEventListener('click', () => {
    store.state.privacyBlur = !store.state.privacyBlur;
    store.commit(false);
    showToast(store.state.privacyBlur ? 'Privacy blur on.' : 'Amounts visible.');
  });

  document.getElementById('clear-demo-btn')?.addEventListener('click', () => {
    const previous = store.state;
    const own = countOwnRows(previous);
    const message = own
      ? `Remove the sample data? The ${own === 1 ? 'item' : `${own} items`} you added will stay.`
      : 'Remove the sample data and start fresh with your own Cash & Bank wallets?';
    if (!confirm(message)) return;
    store.replaceState(removeSampleData(previous));
    showToast('Sample data removed. Add your wallet balances or an entry.', () =>
      store.replaceState(previous)
    );
  });

  document.querySelectorAll('.close-modal').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close') || ''));
  });
  document.querySelectorAll('.modal-backdrop').forEach((bg) => {
    bg.addEventListener('click', (e) => {
      if (e.target === bg) requestCloseModal(bg.id);
    });
  });

  // Shared transaction row click actions (duplicate, filter tag, bulk checkbox, approve review, edit)
  document.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);

    const dupTx = target.closest('[data-dup-tx]');
    if (dupTx) {
      e.stopPropagation();
      duplicateTransaction(dupTx.getAttribute('data-dup-tx') || '');
      return;
    }

    const tagBtn = target.closest('[data-filter-tag]');
    if (tagBtn) {
      e.stopPropagation();
      const tg = tagBtn.getAttribute('data-filter-tag') || 'all';
      /** @type {HTMLElement | null} */ (
        document.querySelector('.tab-btn[data-tab="transactions"]')
      )?.click();
      const tagSel = /** @type {HTMLSelectElement | null} */ (
        document.getElementById('tx-filter-tag')
      );
      if (tagSel) {
        tagSel.value = tg;
        renderTransactionsTab();
      }
      return;
    }

    const bulkChk = target.closest('[data-bulk-check]');
    if (bulkChk) {
      e.stopPropagation();
      const id = bulkChk.getAttribute('data-bulk-check') || '';
      if (/** @type {HTMLInputElement} */ (bulkChk).checked) store.ui.txBulkSelected.add(id);
      else store.ui.txBulkSelected.delete(id);
      const cEl = document.getElementById('tx-bulk-count');
      if (cEl) cEl.innerHTML = `<strong>${store.ui.txBulkSelected.size}</strong> selected`;
      return;
    }

    const approveTx = target.closest('[data-approve-tx]');
    if (approveTx) {
      e.stopPropagation();
      const tx = store.state.transactions.find(
        (t) => t.id === approveTx.getAttribute('data-approve-tx')
      );
      if (tx) {
        delete tx.needsReview;
        store.commit();
        showToast('Marked as reviewed.');
      }
      return;
    }

    const txEl = target.closest('[data-edit-tx]');
    if (txEl) {
      const id = txEl.getAttribute('data-edit-tx') || '';
      if (store.ui.txBulkMode && store.ui.activeTab === 'transactions') {
        if (store.ui.txBulkSelected.has(id)) store.ui.txBulkSelected.delete(id);
        else store.ui.txBulkSelected.add(id);
        renderTransactionsTab();
        return;
      }
      const tx = store.state.transactions.find((t) => t.id === id);
      if (tx) openTxModal(tx);
    }
  });

  // Keyboard shortcuts + PIN keyboard support
  document.addEventListener('keydown', (e) => {
    const pinOverlay = document.getElementById('pin-lock-overlay');
    if (pinOverlay && !pinOverlay.classList.contains('hidden')) {
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        handlePinDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handlePinBackspace();
      }
      return;
    }

    // Entries, presets and chart months act as buttons, so Enter and Space must press them
    const target = /** @type {HTMLElement} */ (e.target);
    if ((e.key === 'Enter' || e.key === ' ') && target.matches?.('[role="button"]')) {
      e.preventDefault();
      target.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      return;
    }

    const inField = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName || '');
    const hasModal = !!document.querySelector('.modal-backdrop:not(.hidden)');
    if (e.key === 'Escape') {
      const top = getOpenModals().at(-1);
      if (top) requestCloseModal(top);
    } else if ((e.key === 'n' || e.key === 'N') && !inField && !hasModal) {
      e.preventDefault();
      openTxModal();
    } else if ((e.key === 'p' || e.key === 'P') && !inField && !hasModal) {
      e.preventDefault();
      store.state.privacyBlur = !store.state.privacyBlur;
      store.commit(false);
      showToast(store.state.privacyBlur ? 'Privacy blur on.' : 'Amounts visible.');
    }
  });

  // PWA Install Prompt
  let deferredPrompt = null;
  const installBtn = document.getElementById('install-pwa-btn');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.classList.remove('hidden');
  });
  installBtn?.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    deferredPrompt = null;
    installBtn.classList.add('hidden');
    if (choice && choice.outcome === 'accepted') showToast('PaisaFlow installed!');
  });
  window.addEventListener('appinstalled', () => {
    if (installBtn) installBtn.classList.add('hidden');
    showToast('PaisaFlow installed on your device!');
  });
}

/**
 * Keep every open tab or window on the same data. `storage` fires in the other open tabs;
 * the focus events cover a tab that was frozen in the background and missed it.
 */
function bindCrossTabSync() {
  const sync = () => store.syncFromStorage();
  window.addEventListener('storage', sync);
  window.addEventListener('focus', sync);
  window.addEventListener('pageshow', sync);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sync();
  });
}

function registerServiceWorker() {
  if (
    'serviceWorker' in navigator &&
    (location.protocol === 'https:' || location.hostname === 'localhost')
  ) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

store.subscribe(renderAll);
bindShellEvents();
bindOverviewEvents({ openTxModal, renderLedgerTab: () => renderTransactionsTab() });
bindLedgerEvents();
bindWealthEvents();
bindBudgetsEvents();
bindKhataEvents();
bindTxModalEvents({ openCategoryModal });
bindImportModalEvents();
bindSecurityReportEvents();
bindMobileExperience();
bindBackNavigation();
bindCrossTabSync();
registerServiceWorker();
renderAll();
initPinGate();
