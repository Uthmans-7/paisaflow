// @ts-check
/**
 * Money Flow (Overview) tab renderer and event controller:
 * KPIs, Quick-Log + Voice, 1-Tap Presets, 1-Tap Due Bills Banner, Safe-to-Spend,
 * Category Breakdown, Top Merchants Leaderboard, Reality Check (Spikes + Duplicates), Tags.
 */

import { detectPossibleDuplicates, detectSpendingSpikes } from '../domain/analytics.js';
import { getBudgetCfg, getDueRecurringBills } from '../domain/budgets.js';
import { formatMonthLabel, monthKeyFromDate, todayISO, uid } from '../domain/dates.js';
import { computeWalletBalances, getTopMerchants, groupByCategory } from '../domain/ledger.js';
import { iouRemaining } from '../domain/khata.js';
import {
  convertCurrency,
  formatMoney,
  formatMoneyIn,
  getWalletCurrency,
  getWalletName,
  txAmountPrimary,
} from '../domain/money.js';
import { parseQuickLog } from '../domain/parsers.js';
import { store } from '../state/store.js';
import {
  openCategoryTrendModal,
  renderCashflowForecast,
  renderFlowSVG,
  renderSixMonthTrend,
  renderSpendingHeatmap,
} from './charts.js';
import { escapeHTML, removeWithUndo, renderTxRowHTML, showToast } from './dom.js';

/**
 * Render the entire Overview (Money Flow) tab.
 * @param {any[]} periodTxs
 */
export function renderOverview(periodTxs) {
  const { state } = store;
  const incomeTxs = periodTxs.filter((t) => t.type === 'income');
  const expenseTxs = periodTxs.filter((t) => t.type === 'expense');

  const totalIn = incomeTxs.reduce((s, t) => s + txAmountPrimary(state, t), 0);
  const totalOut = expenseTxs.reduce((s, t) => s + txAmountPrimary(state, t), 0);
  const net = totalIn - totalOut;
  const saveRate = totalIn > 0 ? Math.round((net / totalIn) * 100) : 0;

  const walletMap = computeWalletBalances(state);
  const totalBalance = Object.values(walletMap).reduce((s, x) => s + x.balancePrimary, 0);

  const openLent = state.ious
    .filter((x) => !x.settled && x.direction === 'lent')
    .reduce((s, x) => s + iouRemaining(x), 0);
  const openBorrowed = state.ious
    .filter((x) => !x.settled && x.direction === 'borrowed')
    .reduce((s, x) => s + iouRemaining(x), 0);
  const netIou = openLent - openBorrowed;

  document.getElementById('kpi-income').textContent = formatMoney(state, totalIn);
  document.getElementById('kpi-income-sub').textContent =
    `${incomeTxs.length} ${incomeTxs.length === 1 ? 'entry' : 'entries'}`;

  document.getElementById('kpi-expense').textContent = formatMoney(state, totalOut);
  document.getElementById('kpi-expense-sub').textContent =
    `${expenseTxs.length} ${expenseTxs.length === 1 ? 'entry' : 'entries'}`;

  const netEl = document.getElementById('kpi-net');
  netEl.textContent = formatMoney(state, net, true);
  netEl.className = 'kpi-value money-val ' + (net >= 0 ? 'text-in' : 'text-out');
  document.getElementById('kpi-net-sub').textContent =
    totalIn > 0
      ? net >= 0
        ? `${saveRate}% of income kept`
        : `Overspent by ${formatMoney(state, Math.abs(net))}`
      : 'Add income to see rate';

  document.getElementById('kpi-total-balance').textContent = formatMoney(state, totalBalance);
  document.getElementById('kpi-iou-sub').textContent =
    netIou === 0
      ? 'No open IOUs'
      : netIou > 0
        ? `+${formatMoney(state, netIou)} net owed to you`
        : `${formatMoney(state, netIou)} net you owe`;

  const inByCat = groupByCategory(state, incomeTxs);
  const outByCat = groupByCategory(state, expenseTxs);

  renderPresetsBar();
  renderDueBillsBanner();
  renderSafeToSpend(totalIn, totalOut);
  renderFlowSVG(inByCat, outByCat, totalIn, totalOut);
  renderSixMonthTrend();
  renderSpendingHeatmap();
  renderCashflowForecast(totalBalance);
  renderBreakdownList(
    'expense-breakdown-list',
    outByCat,
    totalOut,
    'out',
    'No expenses recorded for this period.'
  );
  renderBreakdownList(
    'income-breakdown-list',
    inByCat,
    totalIn,
    'in',
    'No income recorded for this period.'
  );
  renderInsights(outByCat, totalIn, totalOut, openLent, openBorrowed, periodTxs);
  renderTopMerchants(expenseTxs);
  renderOverviewTags(periodTxs);

  const recentWrap = document.getElementById('recent-tx-list');
  if (periodTxs.length === 0) {
    recentWrap.innerHTML = `<div class="empty-state">No entries for ${escapeHTML(store.getActiveRange().label)}. Click <strong>+ Add Entry</strong> to log your first movement.</div>`;
  } else {
    recentWrap.innerHTML = periodTxs
      .slice(0, 6)
      .map((t) => renderTxRowHTML(t, false))
      .join('');
  }
}

export function renderPresetsBar() {
  const { state } = store;
  const wrap = document.getElementById('presets-list');
  if (!wrap) return;
  if (!state.presets || state.presets.length === 0) {
    wrap.innerHTML = `<span class="kpi-meta">Pin frequent expenses (Chai, Fuel, Lunch) for 1-tap logging</span>`;
    return;
  }
  wrap.innerHTML = state.presets
    .map(
      (p) => `
        <span class="preset-chip" data-run-preset="${escapeHTML(p.id)}" role="button" tabindex="0" title="Tap to log ${escapeHTML(p.label)} (${escapeHTML(formatMoneyIn(p.amount, getWalletCurrency(state, p.walletId)))})">
          <span>${p.type === 'income' ? '+' : ''}${escapeHTML(p.label)}</span>
          <span class="preset-chip-amt money-val">${escapeHTML(formatMoneyIn(p.amount, getWalletCurrency(state, p.walletId)))}</span>
          <button type="button" class="preset-del" data-del-preset="${escapeHTML(p.id)}" aria-label="Remove preset">&times;</button>
        </span>
      `
    )
    .join('');
}

export function renderDueBillsBanner() {
  const { state, ui } = store;
  const banner = document.getElementById('due-bills-banner');
  const text = document.getElementById('due-bills-text');
  if (!banner || !text) return;
  const dueList = getDueRecurringBills(state);
  if (!dueList.length || ui.dueBillsDismissed) {
    banner.classList.add('hidden');
    return;
  }
  const expTotal = dueList
    .filter((b) => b.type === 'expense')
    .reduce(
      (s, b) =>
        s +
        convertCurrency(
          Number(b.amount) || 0,
          getWalletCurrency(state, b.walletId),
          state.currency || 'PKR',
          state.fxRates
        ),
      0
    );
  const names =
    dueList
      .slice(0, 2)
      .map((b) => b.title)
      .join(', ') + (dueList.length > 2 ? ` +${dueList.length - 2} more` : '');
  text.innerHTML = `<strong>${dueList.length} recurring ${dueList.length === 1 ? 'item' : 'items'} due now/soon:</strong> ${escapeHTML(names)}${expTotal > 0 ? ` (<strong class="money-val">${escapeHTML(formatMoney(state, expTotal))}</strong>)` : ''}.`;
  banner.classList.remove('hidden');
}

function logAllDueBills() {
  const { state } = store;
  const dueList = getDueRecurringBills(state);
  if (!dueList.length) return;
  const curYm = todayISO().slice(0, 7);
  const createdIds = new Set();
  const prevMonths = dueList.map((b) => ({ id: b.id, prev: b.lastLoggedMonth }));
  dueList.forEach((b) => {
    const txId = uid();
    createdIds.add(txId);
    const dayStr = String(Math.min(Number(b.dueDay) || 1, 28)).padStart(2, '0');
    state.transactions.push({
      id: txId,
      type: b.type,
      amount: Number(b.amount) || 0,
      date: `${curYm}-${dayStr}`,
      walletId: b.walletId,
      category: b.category,
      note: b.title,
      tags: ['fixed'],
    });
    b.lastLoggedMonth = curYm;
  });
  store.commit();
  showToast(
    `Logged ${dueList.length} due recurring ${dueList.length === 1 ? 'item' : 'items'}!`,
    () => {
      store.state.transactions = store.state.transactions.filter((t) => !createdIds.has(t.id));
      prevMonths.forEach(({ id, prev }) => {
        const b = store.state.bills.find((x) => x.id === id);
        if (b) b.lastLoggedMonth = prev;
      });
      store.commit();
    }
  );
}

function renderSafeToSpend(totalIn, totalOut) {
  const { state, ui } = store;
  const amtEl = document.getElementById('safe-daily-amount');
  const pillEl = document.getElementById('safe-status-pill');
  const descEl = document.getElementById('safe-formula-desc');
  const spentPctEl = document.getElementById('pace-spent-pct');
  const spentBarEl = document.getElementById('pace-spent-bar');
  const timePctEl = document.getElementById('pace-time-pct');
  const timeBarEl = document.getElementById('pace-time-bar');

  const now = new Date();
  const currentYm = todayISO().slice(0, 7);
  const budgetTotal = Object.values(state.budgets || {}).reduce(
    (s, v) => s + getBudgetCfg(v).limit,
    0
  );
  const base = totalIn > 0 ? totalIn : budgetTotal;
  const baseLabel = totalIn > 0 ? 'income' : 'monthly budgets';
  const activeRange = store.getActiveRange();

  if (activeRange.mode !== 'month') {
    const net = totalIn - totalOut;
    amtEl.textContent = formatMoney(state, net, true);
    amtEl.className = 'safe-amount money-val ' + (net >= 0 ? 'text-in' : 'text-out');
    pillEl.textContent = activeRange.label;
    pillEl.className = 'status-pill ' + (net >= 0 ? 'ok' : 'over');
    descEl.textContent = 'Switch to Monthly Cycle to see your live daily safe-to-spend allowance.';
    const spentPct = base > 0 ? Math.round((totalOut / base) * 100) : 0;
    spentPctEl.textContent = `${spentPct}%`;
    spentBarEl.style.width = `${Math.min(100, spentPct)}%`;
    spentBarEl.className = 'bar-fill ' + (spentPct > 100 ? 'out' : spentPct > 80 ? 'warn' : 'in');
    timePctEl.textContent = '—';
    timeBarEl.style.width = '0%';
    return;
  }

  const [y, m] = ui.selectedMonth.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const isCurrentMonth = ui.selectedMonth === currentYm;
  const isPastMonth = ui.selectedMonth < currentYm;
  const dayElapsed = isCurrentMonth ? now.getDate() : isPastMonth ? daysInMonth : 0;
  const daysLeft = isCurrentMonth
    ? Math.max(1, daysInMonth - dayElapsed + 1)
    : isPastMonth
      ? 0
      : daysInMonth;
  const timePct = Math.round((dayElapsed / daysInMonth) * 100);

  const upcomingBills = (state.bills || [])
    .filter((b) => b.type === 'expense' && b.lastLoggedMonth !== ui.selectedMonth)
    .reduce((s, b) => s + Number(b.amount || 0), 0);

  const committedOut = totalOut + (isPastMonth ? 0 : upcomingBills);
  const spentPct = base > 0 ? Math.round((committedOut / base) * 100) : 0;

  spentPctEl.textContent = `${spentPct}%`;
  spentBarEl.style.width = `${Math.min(100, spentPct)}%`;
  spentBarEl.className =
    'bar-fill ' + (spentPct > 100 ? 'out' : spentPct > timePct + 12 ? 'warn' : 'in');
  timePctEl.textContent = `${timePct}% (${dayElapsed}/${daysInMonth}d)`;
  timeBarEl.style.width = `${timePct}%`;

  if (base <= 0) {
    amtEl.textContent = 'Set income or budget';
    amtEl.className = 'safe-amount money-val';
    pillEl.textContent = 'Waiting';
    pillEl.className = 'status-pill warn';
    descEl.textContent =
      'Log your monthly income (or set category limits) to unlock your daily safe-to-spend pace.';
    return;
  }

  if (isPastMonth) {
    const avgDaily = totalOut / daysInMonth;
    const leftover = base - totalOut;
    amtEl.textContent = `${formatMoney(state, avgDaily)} / day avg`;
    amtEl.className = 'safe-amount money-val ' + (leftover >= 0 ? 'text-in' : 'text-out');
    pillEl.textContent = leftover >= 0 ? 'Finished under' : 'Overspent';
    pillEl.className = 'status-pill ' + (leftover >= 0 ? 'ok' : 'over');
    descEl.textContent = `${formatMonthLabel(ui.selectedMonth)} closed with ${formatMoney(state, leftover, true)} net across ${daysInMonth} days.`;
    return;
  }

  const available = base - totalOut - upcomingBills;
  if (available <= 0) {
    amtEl.textContent = `${formatMoney(state, 0)} / day`;
    amtEl.className = 'safe-amount money-val text-out';
    pillEl.textContent = 'Over pace';
    pillEl.className = 'status-pill over';
    descEl.textContent = `You're ${formatMoney(state, Math.abs(available))} past your ${baseLabel}${upcomingBills > 0 ? ` (including ${formatMoney(state, upcomingBills)} in unlogged bills)` : ''}.`;
  } else {
    const perDay = available / daysLeft;
    const aheadOfPace = spentPct > timePct + 12;
    amtEl.textContent = `${formatMoney(state, perDay)} / day`;
    amtEl.className = 'safe-amount money-val ' + (aheadOfPace ? '' : 'text-in');
    pillEl.textContent = aheadOfPace ? 'Tight pace' : 'On track';
    pillEl.className = 'status-pill ' + (aheadOfPace ? 'warn' : 'ok');
    descEl.textContent = `${formatMoney(state, available)} free${upcomingBills > 0 ? ` (after reserving ${formatMoney(state, upcomingBills)} for unlogged bills)` : ''} ÷ ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left.`;
  }
}

function renderBreakdownList(targetId, items, total, fillClass, emptyText) {
  const { state } = store;
  const el = document.getElementById(targetId);
  if (!el) return;
  if (!items.length || total === 0) {
    el.innerHTML = `<div class="empty-state">${escapeHTML(emptyText)}</div>`;
    return;
  }
  const isClickable = targetId === 'expense-breakdown-list';
  el.innerHTML = items
    .map((item) => {
      const pct = Math.round((item.amount / total) * 100);
      return `
        <div class="breakdown-row${isClickable ? ' breakdown-row-clickable' : ''}"${isClickable ? ` data-cat-trend="${escapeHTML(item.name)}" role="button" tabindex="0" title="Click to view 6-month trend for ${escapeHTML(item.name)}"` : ''}>
          <div class="breakdown-top">
            <span class="breakdown-name">${escapeHTML(item.name)}${isClickable ? ' <span class="item-sub">↗</span>' : ''}</span>
            <span class="breakdown-amount">${escapeHTML(formatMoney(state, item.amount))}<span class="breakdown-pct">${pct}%</span></span>
          </div>
          <div class="bar-track">
            <div class="bar-fill ${fillClass}" style="width: ${Math.max(2, pct)}%"></div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderTopMerchants(expenseTxs) {
  const { state } = store;
  const panel = document.getElementById('top-merchants-panel');
  const wrap = document.getElementById('top-merchants-list');
  if (!panel || !wrap) return;
  const top = getTopMerchants(state, expenseTxs, 8);
  if (!top.length) {
    panel.classList.add('hidden');
    return;
  }
  panel.classList.remove('hidden');
  wrap.innerHTML = top
    .map(
      (m) => `
        <button type="button" class="merchant-card" data-filter-merchant="${escapeHTML(m.name)}">
          <div class="merchant-top">
            <span class="merchant-name">${escapeHTML(m.name)}</span>
            <strong class="money-val text-out">${escapeHTML(formatMoney(state, m.amount))}</strong>
          </div>
          <div class="merchant-meta">${m.count} ${m.count === 1 ? 'entry' : 'entries'} &middot; ${m.pct}% of spending</div>
        </button>
      `
    )
    .join('');
}

function renderInsights(outByCat, totalIn, totalOut, openLent, openBorrowed, periodTxs) {
  const { state, ui } = store;
  const el = document.getElementById('insights-list');
  if (!el) return;
  const lines = [];

  if (outByCat.length > 0 && totalOut > 0) {
    const top = outByCat[0];
    const pct = Math.round((top.amount / totalOut) * 100);
    lines.push(
      `<strong>Biggest drain:</strong> ${escapeHTML(top.name)} took <strong>${formatMoney(state, top.amount)}</strong> (${pct}% of all spending).`
    );
  }

  if (totalIn > 0) {
    const spentPct = Math.round((totalOut / totalIn) * 100);
    if (totalOut <= totalIn) {
      lines.push(
        `<strong>Cashflow health:</strong> You spent <strong>${spentPct}%</strong> of your income and kept <strong>${formatMoney(state, totalIn - totalOut)}</strong>.`
      );
    } else {
      lines.push(
        `<strong>Warning:</strong> Spending exceeded income by <strong>${formatMoney(state, totalOut - totalIn)}</strong> (${spentPct}% of income).`
      );
    }
  } else if (totalOut > 0) {
    lines.push(
      `<strong>Heads up:</strong> You logged <strong>${formatMoney(state, totalOut)}</strong> in expenses, with no income logged yet for this period.`
    );
  }

  if (ui.periodMode === 'month' && ui.selectedMonth !== 'ALL') {
    const spikes = detectSpendingSpikes(state, outByCat, ui.selectedMonth);
    if (spikes.length > 0) {
      const s = spikes[0];
      lines.push(
        `<strong>Spending spike:</strong> ${escapeHTML(s.name)} is <strong>+${s.pctUp}%</strong> above your 3-month average (${formatMoney(state, s.avg3)}/mo).`
      );
    }
  }

  const dupHits = detectPossibleDuplicates(periodTxs);
  if (dupHits.length > 0) {
    const d = dupHits[0];
    lines.push(
      `<strong>Possible duplicate charge:</strong> ${escapeHTML(d.note || d.category)} (${formatMoneyIn(d.amount, getWalletCurrency(state, d.walletId))}) appears twice on ${escapeHTML(d.date)}.`
    );
  }

  if (openLent > 0 || openBorrowed > 0) {
    const parts = [];
    if (openLent > 0) parts.push(`<strong>${formatMoney(state, openLent)}</strong> is owed to you`);
    if (openBorrowed > 0)
      parts.push(`you owe <strong>${formatMoney(state, openBorrowed)}</strong>`);
    lines.push(`<strong>Friends / Khata:</strong> ${parts.join(' and ')}.`);
  }

  const overBudgets = [];
  Object.entries(state.budgets || {}).forEach(([cat, rawVal]) => {
    const { limit } = getBudgetCfg(rawVal);
    const spent = (outByCat.find((x) => x.name === cat) || { amount: 0 }).amount;
    if (limit > 0 && spent > limit) overBudgets.push(cat);
  });
  if (overBudgets.length > 0) {
    lines.push(
      `<strong>Over budget:</strong> ${escapeHTML(overBudgets.join(', '))} crossed your monthly limit.`
    );
  }

  if (lines.length === 0) {
    lines.push(
      'Start adding your income and expenses — plain-English insights will appear here automatically.'
    );
  }

  el.innerHTML = lines.map((l) => `<li class="insight-item">${l}</li>`).join('');
}

function renderOverviewTags(periodTxs) {
  const { state } = store;
  const panel = document.getElementById('overview-tags-panel');
  const wrap = document.getElementById('overview-tags-list');
  if (!panel || !wrap) return;

  /** @type {Record<string, { tag: string, out: number, inAmt: number, count: number }>} */
  const map = {};
  periodTxs.forEach((t) => {
    if (t.type === 'transfer') return;
    (t.tags || []).forEach((tag) => {
      if (!map[tag]) map[tag] = { tag, out: 0, inAmt: 0, count: 0 };
      if (t.type === 'expense') map[tag].out += txAmountPrimary(state, t);
      else if (t.type === 'income') map[tag].inAmt += txAmountPrimary(state, t);
      map[tag].count += 1;
    });
  });

  const items = Object.values(map).sort((a, b) => b.out + b.inAmt - (a.out + a.inAmt));
  if (items.length === 0) {
    panel.classList.add('hidden');
    return;
  }
  panel.classList.remove('hidden');
  wrap.innerHTML = items
    .map((x) => {
      const netDisplay =
        x.out > 0 && x.inAmt > 0
          ? formatMoney(state, x.inAmt - x.out, true)
          : x.out > 0
            ? `-${formatMoney(state, x.out)}`
            : `+${formatMoney(state, x.inAmt)}`;
      const cls = x.out > x.inAmt ? 'text-out' : 'text-in';
      return `
        <button type="button" class="tag-summary-card" data-filter-tag="${escapeHTML(x.tag)}">
          <span class="tag-pill">#${escapeHTML(x.tag)}</span>
          <strong class="money-val ${cls}">${escapeHTML(netDisplay)}</strong>
          <span class="kpi-meta">${x.count} ${x.count === 1 ? 'entry' : 'entries'}</span>
        </button>
      `;
    })
    .join('');
}

let activeVoiceRec = null;

function startVoiceQuickLog() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = document.getElementById('voice-quicklog-btn');
  if (!SpeechRec) {
    showToast('Voice input is not supported in this browser — type directly in Quick-Log.');
    return;
  }
  if (activeVoiceRec) {
    activeVoiceRec.stop();
    return;
  }
  const rec = new SpeechRec();
  rec.lang = 'en-US';
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  activeVoiceRec = rec;
  if (btn) btn.classList.add('voice-listening');
  showToast('Listening... speak e.g. "chai 250 cash" or "fuel 1500"');
  rec.onresult = (ev) => {
    const spoken = ev.results?.[0]?.[0]?.transcript || '';
    if (spoken) {
      const inp = /** @type {HTMLInputElement | null} */ (
        document.getElementById('quicklog-input')
      );
      if (inp) {
        inp.value = spoken;
        inp.dispatchEvent(new Event('input'));
        inp.focus();
      }
      showToast(`Heard: "${spoken}" — press Log or Enter.`);
    }
  };
  rec.onerror = () => showToast('Could not hear clearly — try again or type.');
  rec.onend = () => {
    activeVoiceRec = null;
    if (btn) btn.classList.remove('voice-listening');
  };
  try {
    rec.start();
  } catch {
    activeVoiceRec = null;
    if (btn) btn.classList.remove('voice-listening');
  }
}

/**
 * Bind Overview tab event listeners.
 * @param {{ openTxModal: (tx?: any) => void, renderLedgerTab: () => void }} deps
 */
export function bindOverviewEvents({ openTxModal, renderLedgerTab }) {
  const qlInput = /** @type {HTMLInputElement | null} */ (
    document.getElementById('quicklog-input')
  );
  const qlPreview = document.getElementById('quicklog-preview');

  if (qlInput && qlPreview) {
    qlInput.addEventListener('input', () => {
      const parsed = parseQuickLog(store.state, qlInput.value);
      if (!parsed) {
        qlPreview.classList.add('hidden');
        return;
      }
      const wCur = getWalletCurrency(store.state, parsed.walletId || '');
      const typeTag =
        parsed.type === 'income'
          ? `<strong class="text-in">Income +${escapeHTML(formatMoneyIn(parsed.amount, wCur))}</strong>`
          : `<strong class="text-out">Expense -${escapeHTML(formatMoneyIn(parsed.amount, wCur))}</strong>`;
      const tagsStr = parsed.tags.length
        ? parsed.tags.map((tg) => `<span class="tag-pill">#${escapeHTML(tg)}</span>`).join(' ')
        : '';
      qlPreview.innerHTML = `${typeTag} &middot; <span>${escapeHTML(parsed.note)}</span> &middot; <span>${escapeHTML(parsed.category)}</span> &middot; <span>${escapeHTML(getWalletName(store.state, parsed.walletId || ''))}</span> ${tagsStr}`;
      qlPreview.classList.remove('hidden');
    });

    document.getElementById('quicklog-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (store.state.wallets.length === 0) {
        showToast('Create a wallet first.');
        return;
      }
      const parsed = parseQuickLog(store.state, qlInput.value);
      if (!parsed) {
        showToast('Include an amount, e.g. "chai 250" or "+freelance 25k bank".');
        return;
      }
      const entry = {
        id: uid(),
        type: parsed.type,
        amount: parsed.amount,
        date: todayISO(),
        walletId: parsed.walletId || store.state.wallets[0].id,
        category: parsed.category,
        note: parsed.note,
        tags: parsed.tags,
      };
      store.state.transactions.push(entry);
      if (store.ui.selectedMonth !== 'ALL') store.ui.selectedMonth = monthKeyFromDate(entry.date);
      qlInput.value = '';
      qlPreview.classList.add('hidden');
      store.commit();
      showToast(
        `Logged ${entry.note} (${formatMoneyIn(entry.amount, getWalletCurrency(store.state, entry.walletId))}).`,
        () => {
          store.state.transactions = store.state.transactions.filter((t) => t.id !== entry.id);
          store.commit();
        }
      );
    });
  }

  document.getElementById('voice-quicklog-btn')?.addEventListener('click', startVoiceQuickLog);
  document.getElementById('log-all-due-btn')?.addEventListener('click', logAllDueBills);
  document.getElementById('dismiss-due-btn')?.addEventListener('click', () => {
    store.ui.dueBillsDismissed = true;
    renderDueBillsBanner();
  });

  document.getElementById('forecast-mode-btn')?.addEventListener('click', () => {
    store.ui.forecastIncludeAvgSpend = !store.ui.forecastIncludeAvgSpend;
    const totalBalance = Object.values(computeWalletBalances(store.state)).reduce(
      (s, x) => s + x.balancePrimary,
      0
    );
    renderCashflowForecast(totalBalance);
  });

  document.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);

    const delPreset = target.closest('[data-del-preset]');
    if (delPreset) {
      e.stopPropagation();
      removeWithUndo(
        'presets',
        delPreset.getAttribute('data-del-preset'),
        (x) => `"${x.label}" preset`
      );
      return;
    }

    const runPreset = target.closest('[data-run-preset]');
    if (runPreset) {
      const p = store.state.presets.find((x) => x.id === runPreset.getAttribute('data-run-preset'));
      if (!p) return;
      const walletId = store.state.wallets.some((w) => w.id === p.walletId)
        ? p.walletId
        : store.state.wallets[0]?.id;
      if (!walletId) {
        showToast('Create a wallet first.');
        return;
      }
      const entry = {
        id: uid(),
        type: p.type,
        amount: Number(p.amount),
        date: todayISO(),
        walletId,
        category: p.category,
        note: p.label,
        tags: [...(p.tags || [])],
      };
      store.state.transactions.push(entry);
      if (store.ui.selectedMonth !== 'ALL') store.ui.selectedMonth = monthKeyFromDate(entry.date);
      store.commit();
      showToast(
        `Logged ${p.label} (${formatMoneyIn(entry.amount, getWalletCurrency(store.state, walletId))}).`,
        () => {
          store.state.transactions = store.state.transactions.filter((t) => t.id !== entry.id);
          store.commit();
        }
      );
      return;
    }

    const heatDay = target.closest('[data-heatmap-day]');
    if (heatDay) {
      const d = heatDay.getAttribute('data-heatmap-day') || '';
      store.ui.selectedHeatmapDate = store.ui.selectedHeatmapDate === d ? '' : d;
      renderSpendingHeatmap();
      return;
    }

    const addOnDay = target.closest('[data-add-on-day]');
    if (addOnDay) {
      openTxModal();
      const dateEl = /** @type {HTMLInputElement | null} */ (document.getElementById('tx-date'));
      if (dateEl) dateEl.value = addOnDay.getAttribute('data-add-on-day') || todayISO();
      return;
    }

    const catRow = target.closest('[data-cat-trend]');
    if (catRow) {
      openCategoryTrendModal(catRow.getAttribute('data-cat-trend') || '');
      return;
    }

    const merchBtn = target.closest('[data-filter-merchant]');
    if (merchBtn) {
      /** @type {HTMLElement | null} */ (
        document.querySelector('.tab-btn[data-tab="transactions"]')
      )?.click();
      const searchInp = /** @type {HTMLInputElement | null} */ (
        document.getElementById('tx-search')
      );
      if (searchInp) searchInp.value = merchBtn.getAttribute('data-filter-merchant') || '';
      renderLedgerTab();
      return;
    }

    const col = target.closest('[data-jump-month]');
    if (col) {
      store.ui.periodMode = 'month';
      store.ui.selectedMonth = col.getAttribute('data-jump-month') || todayISO().slice(0, 7);
      store.notify();
    }
  });
}
