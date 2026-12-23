// @ts-check
/**
 * Executive Monthly Report (Print / PDF), Offline Backup (JSON / CSV / AES-256 .paisaflow),
 * Backup Safety Nudge, and Local 4-Digit PIN Lock Gate.
 */

import { PIN_SESSION_KEY, PIN_TRIES_KEY } from '../../config/constants.js';
import { buildMonthlyReportData } from '../../domain/analytics.js';
import { todayISO } from '../../domain/dates.js';
import {
  formatMoney,
  formatMoneyIn,
  getWalletCurrency,
  getWalletName,
} from '../../domain/money.js';
import { store } from '../../state/store.js';
import {
  decryptBlobToState,
  encryptStateToBlob,
  hashPin,
  pinWaitMs,
} from '../../storage/crypto.js';
import { clearReceipts } from '../../storage/receipts.js';
import { buildEmptyState, buildSampleState, migrateState } from '../../storage/schema.js';
import { closeModal, downloadFile, escapeHTML, moneyText, openModal, showToast } from '../dom.js';

let pinBuffer = '';

export function openReportModal() {
  const { state, ui } = store;
  const r = buildMonthlyReportData(state, {
    periodMode: ui.periodMode,
    selectedMonth: ui.selectedMonth,
    customRangeStart: ui.customRangeStart,
    customRangeEnd: ui.customRangeEnd,
  });
  const outDeltaPct = r.prevOut > 0 ? Math.round(((r.curOut - r.prevOut) / r.prevOut) * 100) : null;
  const inDeltaPct = r.prevIn > 0 ? Math.round(((r.curIn - r.prevIn) / r.prevIn) * 100) : null;

  const top3Leaks = r.outByCat.slice(0, 3);
  const leaksHTML = top3Leaks.length
    ? top3Leaks
        .map(({ name: cat, amount: amt }, idx) => {
          const pct = r.curOut > 0 ? Math.round((amt / r.curOut) * 100) : 0;
          const prevVal = r.prevOutMap[cat] || 0;
          const diffStr =
            !r.isAll && prevVal > 0
              ? `${amt >= prevVal ? '+' : ''}${Math.round(((amt - prevVal) / prevVal) * 100)}% vs ${r.prevLabel}`
              : `${pct}% of total spend`;
          return `
            <div class="report-leak-card">
              <span class="report-rank">#${idx + 1} Biggest Outflow</span>
              <strong>${escapeHTML(cat)}</strong>
              <div class="money-val text-out" style="font-size:16px;font-weight:700">${escapeHTML(formatMoney(state, amt))}</div>
              <span class="item-sub">${escapeHTML(diffStr)}</span>
            </div>
          `;
        })
        .join('')
    : `<div class="item-sub">No expenses recorded in this period.</div>`;

  const catRows = r.outByCat
    .map(({ name: cat, amount: amt }) => {
      const pct = r.curOut > 0 ? Math.round((amt / r.curOut) * 100) : 0;
      return `<tr><td>${escapeHTML(cat)}</td><td class="money-val text-out">${escapeHTML(formatMoney(state, amt))}</td><td>${pct}%</td></tr>`;
    })
    .join('');

  const walletRows = Object.values(r.walletMap)
    .map(
      ({ wallet, currency, balance, balancePrimary }) =>
        `<tr><td>${escapeHTML(wallet.name)} <span class="item-sub">(${escapeHTML(currency)})</span></td><td class="money-val" style="font-weight:600">${escapeHTML(formatMoneyIn(balance, currency))}${currency !== state.currency ? ` <span class="item-sub">(≈ ${escapeHTML(formatMoney(state, balancePrimary))})</span>` : ''}</td></tr>`
    )
    .join('');

  const container = document.getElementById('report-printable');
  container.innerHTML = `
    <div class="report-header">
      <div>
        <h3 class="report-title">PaisaFlow Statement — ${escapeHTML(r.periodLabel)}</h3>
        <div class="report-meta">Generated locally on ${escapeHTML(todayISO())} &middot; Currency: ${escapeHTML(state.currency)} &middot; 100% Offline</div>
      </div>
      <span class="status-pill ${r.grade.cls}">${escapeHTML(r.grade.label)} (${r.saveRate}% saved)</span>
    </div>

    <div class="report-kpi-grid">
      <div class="report-kpi">
        <span>Total Income</span>
        <strong class="text-in money-val">${escapeHTML(formatMoney(state, r.curIn))}</strong>
        <span class="item-sub">${inDeltaPct !== null ? `${inDeltaPct >= 0 ? '+' : ''}${inDeltaPct}% vs ${escapeHTML(r.prevLabel)}` : 'Period inflow'}</span>
      </div>
      <div class="report-kpi">
        <span>Total Expenses</span>
        <strong class="text-out money-val">${escapeHTML(formatMoney(state, r.curOut))}</strong>
        <span class="item-sub">${outDeltaPct !== null ? `${outDeltaPct >= 0 ? '+' : ''}${outDeltaPct}% vs ${escapeHTML(r.prevLabel)}` : 'Period outflow'}</span>
      </div>
      <div class="report-kpi">
        <span>Net Leftover</span>
        <strong class="money-val ${r.net >= 0 ? 'text-in' : 'text-out'}">${escapeHTML(formatMoney(state, r.net, true))}</strong>
        <span class="item-sub">${r.saveRate}% savings rate</span>
      </div>
      <div class="report-kpi">
        <span>True Net Worth</span>
        <strong class="money-val">${escapeHTML(formatMoney(state, r.totalNetWorth))}</strong>
        <span class="item-sub">Khata net: ${moneyText(formatMoney(state, r.openLent - r.openBorrowed, true))}</span>
      </div>
    </div>

    <div>
      <h4 class="report-section-title">Top 3 Money Leaks</h4>
      <div class="report-leaks-grid">${leaksHTML}</div>
    </div>

    <div class="tx-summary-bar" style="margin:0">
      <span>Avg Daily Spend: <strong class="money-val">${escapeHTML(formatMoney(state, r.avgDailySpend))}</strong></span>
      ${!r.isAll ? `<span>No-Spend Days: <strong>${r.noSpendDays} / ${r.daysSpan}</strong></span>` : ''}
      ${r.biggestExpense ? `<span>Biggest Single Expense: <strong class="money-val">${escapeHTML(formatMoney(state, r.biggestExpense.amount))}</strong> (${escapeHTML(r.biggestExpense.note || r.biggestExpense.category)})</span>` : ''}
    </div>

    <div class="report-two-col">
      <div>
        <h4 class="report-section-title">Where It Went (By Category)</h4>
        <table class="csv-table">
          <thead><tr><th>Category</th><th>Amount</th><th>Share</th></tr></thead>
          <tbody>${catRows || '<tr><td colspan="3">No expenses</td></tr>'}</tbody>
        </table>
      </div>
      <div>
        <h4 class="report-section-title">Wallet Balances Snapshot</h4>
        <table class="csv-table">
          <thead><tr><th>Wallet</th><th>Balance</th></tr></thead>
          <tbody>${walletRows}</tbody>
        </table>
      </div>
    </div>
  `;
  openModal('report-modal');
}

export function renderBackupAndSecurityUI() {
  const { state, ui } = store;
  document
    .getElementById('recovery-banner')
    ?.classList.toggle('hidden', store.getRecoveryCopies().length === 0);
  const dot = document.getElementById('backup-dot');
  const banner = document.getElementById('backup-nudge-banner');
  const nudgeText = document.getElementById('backup-nudge-text');
  const statusText = document.getElementById('backup-status-text');
  const statusPill = document.getElementById('backup-status-pill');

  const lastAt = state.lastBackupAt ? new Date(state.lastBackupAt) : null;
  const daysSince =
    lastAt && !Number.isNaN(lastAt.getTime())
      ? Math.floor((Date.now() - lastAt.getTime()) / 86400000)
      : null;
  const unsaved = Number(state.unsavedChanges) || 0;
  const realUser = !state.isDemo && state.transactions.length > 0;
  const needsBackup =
    realUser &&
    (daysSince === null
      ? state.transactions.length >= 5 || unsaved >= 5
      : daysSince >= 7 || unsaved >= 15);

  if (dot) dot.classList.toggle('hidden', !needsBackup);

  if (banner && nudgeText) {
    if (needsBackup && !ui.backupNudgeDismissed) {
      nudgeText.innerHTML =
        daysSince === null
          ? `<strong>Backup reminder:</strong> You have ${state.transactions.length} local entries and no backup yet. Download a quick JSON copy to stay safe.`
          : `<strong>Last backed up ${daysSince === 0 ? 'earlier today' : `${daysSince} day${daysSince === 1 ? '' : 's'} ago`}</strong> (${unsaved} new changes). Download a quick JSON backup to protect your data.`;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }

  if (statusText && statusPill) {
    if (daysSince === null) {
      statusText.textContent = state.isDemo
        ? 'Sample data active — no personal backup needed yet'
        : 'Never backed up yet';
      statusPill.textContent = state.isDemo ? 'Demo' : 'Not backed up';
      statusPill.className = 'status-pill warn';
    } else if (daysSince === 0 && unsaved < 15) {
      statusText.textContent = `Backed up today (${lastAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
      statusPill.textContent = 'Up to date';
      statusPill.className = 'status-pill ok';
    } else {
      statusText.textContent = `Last backed up ${daysSince} day${daysSince === 1 ? '' : 's'} ago (${unsaved} unsaved changes)`;
      statusPill.textContent = needsBackup ? 'Backup soon' : 'Recent';
      statusPill.className = 'status-pill ' + (needsBackup ? 'warn' : 'ok');
    }
  }

  const hasPin = !!state.pinHash;
  const lockBtn = document.getElementById('lock-now-btn');
  const pinStatusText = document.getElementById('pin-status-text');
  const pinStatusPill = document.getElementById('pin-status-pill');
  const pinNewLabel = document.getElementById('pin-new-label');
  const pinSaveBtn = document.getElementById('pin-save-btn');
  const pinTestBtn = document.getElementById('pin-lock-test-btn');
  const pinRemoveBtn = document.getElementById('pin-remove-btn');

  if (lockBtn) lockBtn.classList.toggle('hidden', !hasPin);
  if (pinStatusText) {
    pinStatusText.textContent = hasPin
      ? 'Active — PIN required whenever PaisaFlow opens in a new session'
      : 'Off — anyone on this device can open PaisaFlow';
  }
  if (pinStatusPill) {
    pinStatusPill.textContent = hasPin ? 'Active' : 'Off';
    pinStatusPill.className = 'status-pill ' + (hasPin ? 'ok' : 'warn');
  }
  if (pinNewLabel) pinNewLabel.textContent = hasPin ? 'Change 4-Digit PIN' : 'Set 4-Digit PIN';
  if (pinSaveBtn) pinSaveBtn.textContent = hasPin ? 'Update PIN' : 'Enable PIN Lock';
  if (pinTestBtn) pinTestBtn.classList.toggle('hidden', !hasPin);
  if (pinRemoveBtn) pinRemoveBtn.classList.toggle('hidden', !hasPin);
}

export function updatePinDotsUI(isError = false) {
  document.querySelectorAll('#pin-dots .pin-dot').forEach((dot, idx) => {
    dot.classList.toggle('filled', idx < pinBuffer.length);
    dot.classList.toggle('error', isError);
  });
}

/** Wrong PINs in a row, saved so that closing the app does not reset them. */
let pinTries = { wrong: 0, lastAt: 0 };

function readPinTries() {
  try {
    const saved = JSON.parse(localStorage.getItem(PIN_TRIES_KEY) || 'null');
    if (saved) pinTries = { wrong: Number(saved.wrong) || 0, lastAt: Number(saved.lastAt) || 0 };
  } catch {
    // Storage blocked: keep counting in this session
  }
  return pinTries;
}

function savePinTries(wrong) {
  pinTries = { wrong, lastAt: Date.now() };
  try {
    localStorage.setItem(PIN_TRIES_KEY, JSON.stringify(pinTries));
  } catch {
    // Storage blocked: keep counting in this session
  }
}

/** @returns {number} milliseconds until the next PIN can be tried */
function pinWaitLeft() {
  const { wrong, lastAt } = readPinTries();
  const wait = pinWaitMs(wrong);
  // The minimum stops a clock that was moved back from making the wait longer
  return Math.max(0, Math.min(wait, lastAt + wait - Date.now()));
}

const PIN_PROMPT = 'Enter your 4-digit PIN to view your finances';

function setPinMessage(text) {
  const msg = document.getElementById('pin-lock-msg');
  if (msg) msg.textContent = text;
}

/** @type {ReturnType<typeof setTimeout> | undefined} */
let pinWaitTimer;

/** Switch the keypad off and count down while there is a wait. */
function syncPinWait() {
  clearTimeout(pinWaitTimer);
  const seconds = Math.ceil(pinWaitLeft() / 1000);
  /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('.pin-key')).forEach(
    (key) => (key.disabled = seconds > 0)
  );
  if (seconds > 0) {
    const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    setPinMessage(`Too many wrong tries. Try again in ${clock}.`);
    pinWaitTimer = setTimeout(syncPinWait, 1000);
  } else {
    setPinMessage(PIN_PROMPT);
  }
}

/** @type {HTMLElement | null} what had the focus when the app was locked */
let focusBeforeLock = null;

/**
 * Show or hide the lock screen. Everything behind it is inert while it shows, so the keyboard
 * and screen readers can't reach it either.
 * @param {boolean} isLocked
 */
function showLockScreen(isLocked) {
  const overlay = document.getElementById('pin-lock-overlay');
  if (!overlay) return;
  if (isLocked && overlay.classList.contains('hidden')) {
    focusBeforeLock = /** @type {HTMLElement | null} */ (document.activeElement);
  }
  overlay.classList.toggle('hidden', !isLocked);
  for (const el of document.body.children) {
    if (el !== overlay) el.toggleAttribute('inert', isLocked);
  }
  if (isLocked) overlay.focus();
  else focusBeforeLock?.focus();
}

export function lockApp() {
  if (!store.state.pinHash) return;
  sessionStorage.removeItem(PIN_SESSION_KEY);
  pinBuffer = '';
  updatePinDotsUI(false);
  showLockScreen(true);
  syncPinWait();
}

export function unlockApp() {
  sessionStorage.setItem(PIN_SESSION_KEY, '1');
  savePinTries(0);
  pinBuffer = '';
  updatePinDotsUI(false);
  showLockScreen(false);
}

export async function handlePinDigit(digit) {
  if (pinBuffer.length >= 4 || pinWaitLeft() > 0) return;
  pinBuffer += String(digit);
  updatePinDotsUI(false);
  if (pinBuffer.length === 4) {
    const h = await hashPin(pinBuffer);
    if (h === store.state.pinHash) {
      unlockApp();
    } else {
      const wrong = readPinTries().wrong + 1;
      savePinTries(wrong);
      updatePinDotsUI(true);
      if (pinWaitLeft() > 0) syncPinWait();
      else if (pinWaitMs(wrong + 1) > 0)
        setPinMessage('Incorrect PIN. One more wrong try locks the keypad for 30 seconds.');
      else setPinMessage('Incorrect PIN — try again');
      setTimeout(() => {
        pinBuffer = '';
        updatePinDotsUI(false);
      }, 420);
    }
  }
}

export function handlePinBackspace() {
  pinBuffer = pinBuffer.slice(0, -1);
  updatePinDotsUI(false);
}

export function initPinGate() {
  if (store.state.pinHash && sessionStorage.getItem(PIN_SESSION_KEY) !== '1') {
    lockApp();
  }
}

/**
 * Replace current data with a restored backup, after asking, and with an Undo.
 * @param {any} restored
 * @param {string} doneMsg
 */
function applyRestoredState(restored, doneMsg) {
  const previous = store.state;
  const count = (n) => `${n} ${n === 1 ? 'entry' : 'entries'}`;
  if (
    !previous.isDemo &&
    !confirm(
      `Replace everything in PaisaFlow with this backup?\n\nNow: ${count(previous.transactions.length)}\nBackup: ${count(restored.transactions.length)}`
    )
  ) {
    return;
  }
  closeModal('data-modal');
  store.replaceState(restored);
  showToast(doneMsg, () => store.replaceState(previous));
}

export function bindSecurityReportEvents() {
  document
    .getElementById('data-menu-btn')
    ?.addEventListener('click', () => openModal('data-modal'));
  document.getElementById('open-report-btn')?.addEventListener('click', openReportModal);
  document.getElementById('reality-open-report-btn')?.addEventListener('click', openReportModal);
  document.getElementById('report-print-btn')?.addEventListener('click', () => window.print());

  document.getElementById('report-copy-btn')?.addEventListener('click', async () => {
    const { state, ui } = store;
    const r = buildMonthlyReportData(state, {
      periodMode: ui.periodMode,
      selectedMonth: ui.selectedMonth,
      customRangeStart: ui.customRangeStart,
      customRangeEnd: ui.customRangeEnd,
    });
    const topLeaks = r.outByCat
      .slice(0, 3)
      .map(({ name: c, amount: v }, i) => `  ${i + 1}. ${c}: ${formatMoney(state, v)}`)
      .join('\n');
    const summary = [
      `PaisaFlow Report — ${r.periodLabel} (${r.grade.label})`,
      `Income: ${formatMoney(state, r.curIn)} | Expenses: ${formatMoney(state, r.curOut)}`,
      `Net Saved: ${formatMoney(state, r.net, true)} (${r.saveRate}%)`,
      `True Net Worth: ${formatMoney(state, r.totalNetWorth)}`,
      topLeaks ? `Top Money Leaks:\n${topLeaks}` : '',
      !r.isAll
        ? `No-Spend Days: ${r.noSpendDays}/${r.daysSpan} | Avg Daily Spend: ${formatMoney(state, r.avgDailySpend)}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      showToast('Report summary copied to clipboard!');
    } catch {
      showToast('Copy not supported here — use Print / Save PDF.');
    }
  });

  const triggerJsonBackup = () => {
    store.state.lastBackupAt = new Date().toISOString();
    store.state.unsavedChanges = 0;
    store.saveQuiet(false);
    downloadFile(
      `paisaflow-backup-${todayISO()}.json`,
      JSON.stringify(store.state, null, 2),
      'application/json'
    );
    renderBackupAndSecurityUI();
    showToast('JSON backup downloaded.', null, { savesData: false });
  };

  document.getElementById('recovery-download-btn')?.addEventListener('click', () => {
    store.getRecoveryCopies().forEach((raw, i) => {
      downloadFile(`paisaflow-original-${todayISO()}-${i + 1}.json`, raw, 'application/json');
    });
  });
  document.getElementById('recovery-remove-btn')?.addEventListener('click', () => {
    if (!confirm('Remove the kept copy? Anything that could not be read is then gone for good.')) {
      return;
    }
    store.clearRecoveryCopies();
  });

  document.getElementById('backup-nudge-now-btn')?.addEventListener('click', triggerJsonBackup);
  document.getElementById('save-failed-backup-btn')?.addEventListener('click', triggerJsonBackup);
  document.getElementById('backup-nudge-dismiss-btn')?.addEventListener('click', () => {
    store.ui.backupNudgeDismissed = true;
    renderBackupAndSecurityUI();
  });
  document.getElementById('export-json-btn')?.addEventListener('click', triggerJsonBackup);

  document.getElementById('export-csv-btn')?.addEventListener('click', () => {
    const { state } = store;
    const header = [
      'Date',
      'Type',
      'Category',
      'Amount',
      'Currency',
      'From Wallet',
      'To Wallet',
      'Tags',
      'Note',
    ];
    const rows = state.transactions.map((t) => [
      t.date,
      t.type,
      t.category,
      t.amount,
      getWalletCurrency(state, t.walletId),
      getWalletName(state, t.walletId),
      t.toWalletId ? getWalletName(state, t.toWalletId) : '',
      `"${(t.tags || []).map((tg) => '#' + tg).join(' ')}"`,
      `"${String(t.note || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadFile(`paisaflow-ledger-${todayISO()}.csv`, csv, 'text/csv');
    showToast('CSV ledger exported.', null, { savesData: false });
  });

  document.getElementById('import-json-input')?.addEventListener('change', (e) => {
    const input = /** @type {HTMLInputElement} */ (e.target);
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || !Array.isArray(parsed.wallets) || !Array.isArray(parsed.transactions)) {
          throw new Error('Invalid backup format');
        }
        applyRestoredState(migrateState(parsed), 'Backup restored successfully!');
      } catch {
        showToast('Could not read backup file.');
      }
    };
    reader.readAsText(file);
    input.value = '';
  });

  document.getElementById('export-enc-btn')?.addEventListener('click', async () => {
    const pass = /** @type {HTMLInputElement | null} */ (
      document.getElementById('enc-passphrase-input')?.value || ''
    ).trim();
    if (pass.length < 4) {
      showToast('Enter a passphrase of at least 4 characters.');
      return;
    }
    try {
      const encrypted = await encryptStateToBlob(store.state, pass);
      store.state.lastBackupAt = new Date().toISOString();
      store.state.unsavedChanges = 0;
      store.saveQuiet(false);
      downloadFile(`paisaflow-encrypted-${todayISO()}.paisaflow`, encrypted, 'application/json');
      renderBackupAndSecurityUI();
      showToast('AES-256 encrypted backup downloaded!', null, { savesData: false });
    } catch {
      showToast('Encryption unavailable in this browser context.');
    }
  });

  document.getElementById('import-enc-input')?.addEventListener('change', (e) => {
    const input = /** @type {HTMLInputElement} */ (e.target);
    const file = input.files?.[0];
    if (!file) return;
    const pass = /** @type {HTMLInputElement | null} */ (
      document.getElementById('enc-passphrase-input')?.value || ''
    ).trim();
    if (!pass) {
      showToast('Enter your backup passphrase first, then choose the .paisaflow file.');
      input.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const restored = await decryptBlobToState(String(reader.result || ''), pass);
        applyRestoredState(restored, 'Encrypted backup decrypted & restored!');
      } catch {
        showToast('Wrong passphrase or invalid .paisaflow file.');
      }
    };
    reader.readAsText(file);
    input.value = '';
  });

  document.getElementById('load-sample-btn')?.addEventListener('click', () => {
    if (!confirm('Replace current data with sample demo data?')) return;
    store.ui.periodMode = 'month';
    store.ui.selectedMonth = store.cycleMonth();
    closeModal('data-modal');
    store.replaceState(buildSampleState());
    showToast('Sample data loaded.');
  });

  document.getElementById('wipe-all-btn')?.addEventListener('click', async () => {
    if (
      !confirm(
        'Delete all entries, budgets, bills, IOUs, and receipt photos? This cannot be undone unless you downloaded a backup, and backups do not include the photos.'
      )
    ) {
      return;
    }
    closeModal('data-modal');
    store.clearRecoveryCopies();
    store.replaceState(buildEmptyState(store.state.currency, store.state.theme));
    showToast(
      (await clearReceipts())
        ? 'All data cleared.'
        : 'Entries cleared, but the receipt photos could not be removed.'
    );
  });

  document.getElementById('lock-now-btn')?.addEventListener('click', lockApp);
  document.getElementById('pin-lock-test-btn')?.addEventListener('click', () => {
    closeModal('data-modal');
    lockApp();
  });

  document.getElementById('pin-setup-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const p1El = /** @type {HTMLInputElement} */ (document.getElementById('pin-new-input'));
    const p2El = /** @type {HTMLInputElement} */ (document.getElementById('pin-confirm-input'));
    const p1 = p1El.value.trim();
    const p2 = p2El.value.trim();
    if (!/^\d{4}$/.test(p1)) {
      showToast('PIN must be exactly 4 digits (0–9).');
      return;
    }
    if (p1 !== p2) {
      showToast('Both PIN fields must match.');
      return;
    }
    store.state.pinHash = await hashPin(p1);
    sessionStorage.setItem(PIN_SESSION_KEY, '1');
    store.saveQuiet(false);
    p1El.value = '';
    p2El.value = '';
    renderBackupAndSecurityUI();
    showToast('4-digit PIN lock saved!');
  });

  document.getElementById('pin-remove-btn')?.addEventListener('click', () => {
    if (!confirm('Remove your 4-digit PIN lock?')) return;
    store.state.pinHash = '';
    sessionStorage.removeItem(PIN_SESSION_KEY);
    store.saveQuiet(false);
    renderBackupAndSecurityUI();
    showToast('PIN lock removed.');
  });

  document.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const pinDigitBtn = target.closest('[data-pin-digit]');
    if (pinDigitBtn) {
      handlePinDigit(pinDigitBtn.getAttribute('data-pin-digit') || '');
      return;
    }
    const pinActionBtn = target.closest('[data-pin-action]');
    if (pinActionBtn) {
      const act = pinActionBtn.getAttribute('data-pin-action');
      if (act === 'clear') pinBuffer = '';
      else if (act === 'back') pinBuffer = pinBuffer.slice(0, -1);
      updatePinDotsUI(false);
    }
  });
}
