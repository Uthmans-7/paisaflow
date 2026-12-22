/* ============================================================
   PaisaFlow — 100% Offline Personal Finance & Cashflow Engine
   Zero dependencies. Stores all data privately in localStorage.
   ============================================================ */

(() => {
  'use strict';

  const STORAGE_KEY = 'paisaflow_v1_state';

  const CURRENCIES = {
    PKR: { symbol: 'Rs. ', decimals: 0 },
    USD: { symbol: '$', decimals: 2 },
    EUR: { symbol: '€', decimals: 2 },
    GBP: { symbol: '£', decimals: 2 },
    AED: { symbol: 'AED ', decimals: 2 },
    INR: { symbol: '₹', decimals: 0 },
  };

  const CATEGORIES = {
    expense: [
      'Food & Dining',
      'Groceries',
      'Rent & Housing',
      'Bills & Utilities',
      'Transport & Fuel',
      'Shopping',
      'Health & Medical',
      'Subscriptions',
      'Family & Support',
      'Entertainment',
      'Education',
      'Other Expense',
    ],
    income: [
      'Salary',
      'Freelance',
      'Business',
      'Bonus / Gift',
      'Refund / Cashback',
      'Investment Return',
      'Other Income',
    ],
  };

  const uid = () =>
    'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);

  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const monthKeyFromDate = (dateStr) => (dateStr ? dateStr.slice(0, 7) : todayISO().slice(0, 7));

  const formatMonthLabel = (ym) => {
    if (ym === 'ALL') return 'All Time';
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  };

  const shiftMonth = (ym, delta) => {
    const base = ym === 'ALL' ? todayISO().slice(0, 7) : ym;
    const [y, m] = base.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };

  const escapeHTML = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  function buildSampleState() {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const day = (n) => `${ym}-${String(Math.min(n, 28)).padStart(2, '0')}`;

    const wBank = 'w_bank';
    const wCash = 'w_cash';
    const wMobile = 'w_mobile';
    const wSavings = 'w_savings';

    return {
      isDemo: true,
      currency: 'PKR',
      theme: 'light',
      wallets: [
        { id: wBank, name: 'Main Bank Account', type: 'Bank', openingBalance: 42000 },
        { id: wMobile, name: 'SadaPay / EasyPaisa', type: 'Mobile Wallet', openingBalance: 8500 },
        { id: wCash, name: 'Cash Pocket', type: 'Cash', openingBalance: 4500 },
        { id: wSavings, name: 'Emergency Savings', type: 'Savings', openingBalance: 65000 },
      ],
      transactions: [
        { id: uid(), type: 'income', amount: 145000, date: day(1), walletId: wBank, category: 'Salary', note: 'Monthly salary credit' },
        { id: uid(), type: 'income', amount: 32000, date: day(9), walletId: wBank, category: 'Freelance', note: 'UI design landing page milestone' },
        { id: uid(), type: 'income', amount: 4500, date: day(14), walletId: wMobile, category: 'Refund / Cashback', note: 'Order refund & card cashback' },
        { id: uid(), type: 'transfer', amount: 25000, date: day(2), walletId: wBank, toWalletId: wMobile, category: 'Transfer', note: 'Monthly wallet top-up' },
        { id: uid(), type: 'transfer', amount: 12000, date: day(3), walletId: wBank, toWalletId: wCash, category: 'Transfer', note: 'ATM withdrawal for daily cash' },
        { id: uid(), type: 'transfer', amount: 20000, date: day(4), walletId: wBank, toWalletId: wSavings, category: 'Transfer', note: 'Monthly savings stash' },
        { id: uid(), type: 'expense', amount: 38000, date: day(2), walletId: wBank, category: 'Rent & Housing', note: 'Apartment rent share' },
        { id: uid(), type: 'expense', amount: 14200, date: day(5), walletId: wBank, category: 'Bills & Utilities', note: 'Electricity, gas & fiber internet' },
        { id: uid(), type: 'expense', amount: 18500, date: day(6), walletId: wMobile, category: 'Groceries', note: 'Monthly groceries & essentials' },
        { id: uid(), type: 'expense', amount: 6400, date: day(8), walletId: wCash, category: 'Transport & Fuel', note: 'Fuel refill & rides' },
        { id: uid(), type: 'expense', amount: 4200, date: day(10), walletId: wMobile, category: 'Food & Dining', note: 'Dinner with friends' },
        { id: uid(), type: 'expense', amount: 15000, date: day(11), walletId: wBank, category: 'Family & Support', note: 'Sent home' },
        { id: uid(), type: 'expense', amount: 3100, date: day(13), walletId: wCash, category: 'Food & Dining', note: 'Office lunches & chai' },
        { id: uid(), type: 'expense', amount: 2900, date: day(15), walletId: wMobile, category: 'Subscriptions', note: 'Cloud storage, Spotify & mobile package' },
        { id: uid(), type: 'expense', amount: 7800, date: day(17), walletId: wMobile, category: 'Shopping', note: 'Winter jacket & earphones' },
        { id: uid(), type: 'expense', amount: 3650, date: day(19), walletId: wCash, category: 'Food & Dining', note: 'Weekend takeout & coffee' },
        { id: uid(), type: 'expense', amount: 2400, date: day(21), walletId: wCash, category: 'Transport & Fuel', note: 'Bike maintenance & fuel' },
      ],
      budgets: {
        'Food & Dining': 15000,
        'Groceries': 22000,
        'Transport & Fuel': 12000,
        'Shopping': 10000,
        'Bills & Utilities': 16000,
      },
      bills: [
        { id: uid(), title: 'Apartment Rent', type: 'expense', amount: 38000, dueDay: 2, walletId: wBank, category: 'Rent & Housing', lastLoggedMonth: ym },
        { id: uid(), title: 'Fiber Internet', type: 'expense', amount: 4500, dueDay: 10, walletId: wMobile, category: 'Bills & Utilities', lastLoggedMonth: '' },
        { id: uid(), title: 'Gym Membership', type: 'expense', amount: 5000, dueDay: 15, walletId: wCash, category: 'Health & Medical', lastLoggedMonth: '' },
        { id: uid(), title: 'Monthly Salary', type: 'income', amount: 145000, dueDay: 1, walletId: wBank, category: 'Salary', lastLoggedMonth: ym },
      ],
      ious: [
        { id: uid(), direction: 'lent', person: 'Hamza', amount: 4500, date: day(10), note: 'BBQ dinner split', settled: false },
        { id: uid(), direction: 'lent', person: 'Bilal', amount: 3000, date: day(16), note: 'Concert tickets', settled: false },
        { id: uid(), direction: 'borrowed', person: 'Usman', amount: 2000, date: day(18), note: 'Covered fuel when ATM was down', settled: false },
      ],
    };
  }

  function buildEmptyState(currency = 'PKR', theme = 'light') {
    return {
      isDemo: false,
      currency,
      theme,
      wallets: [
        { id: 'w_cash', name: 'Cash', type: 'Cash', openingBalance: 0 },
        { id: 'w_bank', name: 'Bank Account', type: 'Bank', openingBalance: 0 },
      ],
      transactions: [],
      budgets: {},
      bills: [],
      ious: [],
    };
  }

  // Application State
  let state = loadState();
  let selectedMonth = todayISO().slice(0, 7);
  let activeTab = 'overview';
  let currentTxType = 'expense';
  let currentIouDir = 'lent';

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const sample = buildSampleState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sample));
        return sample;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.wallets)) throw new Error('Invalid state');
      return parsed;
    } catch {
      const sample = buildSampleState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sample));
      return sample;
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function formatMoney(amount, signed = false) {
    const cfg = CURRENCIES[state.currency] || CURRENCIES.PKR;
    const abs = Math.abs(Number(amount) || 0);
    const formatted = abs.toLocaleString('en-US', {
      minimumFractionDigits: cfg.decimals,
      maximumFractionDigits: cfg.decimals,
    });
    if (signed) {
      if (amount > 0) return `+${cfg.symbol}${formatted}`;
      if (amount < 0) return `-${cfg.symbol}${formatted}`;
    } else if (amount < 0) {
      return `-${cfg.symbol}${formatted}`;
    }
    return `${cfg.symbol}${formatted}`;
  }

  function getWalletName(id) {
    const w = state.wallets.find((x) => x.id === id);
    return w ? w.name : 'Unknown Wallet';
  }

  function computeWalletBalances() {
    const map = {};
    state.wallets.forEach((w) => {
      map[w.id] = {
        wallet: w,
        balance: Number(w.openingBalance) || 0,
        inflow: 0,
        outflow: 0,
      };
    });
    state.transactions.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income' && map[tx.walletId]) {
        map[tx.walletId].balance += amt;
        map[tx.walletId].inflow += amt;
      } else if (tx.type === 'expense' && map[tx.walletId]) {
        map[tx.walletId].balance -= amt;
        map[tx.walletId].outflow += amt;
      } else if (tx.type === 'transfer') {
        if (map[tx.walletId]) {
          map[tx.walletId].balance -= amt;
          map[tx.walletId].outflow += amt;
        }
        if (map[tx.toWalletId]) {
          map[tx.toWalletId].balance += amt;
          map[tx.toWalletId].inflow += amt;
        }
      }
    });
    return map;
  }

  function getPeriodTransactions() {
    const list =
      selectedMonth === 'ALL'
        ? [...state.transactions]
        : state.transactions.filter((t) => monthKeyFromDate(t.date) === selectedMonth);
    return list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  // ============================================================
  // RENDERING
  // ============================================================
  function renderAll() {
    document.documentElement.setAttribute('data-theme', state.theme || 'light');
    document.getElementById('currency-select').value = state.currency || 'PKR';
    document.getElementById('current-month-label').textContent = formatMonthLabel(selectedMonth);
    document.getElementById('demo-banner').classList.toggle('hidden', !state.isDemo);

    const periodTxs = getPeriodTransactions();
    document.getElementById('tx-count-badge').textContent = periodTxs.length;
    const openIous = state.ious.filter((x) => !x.settled);
    document.getElementById('iou-count-badge').textContent = openIous.length;

    renderOverview(periodTxs);
    renderTransactionsTab(periodTxs);
    renderWalletsTab();
    renderBudgetsAndBillsTab(periodTxs);
    renderIousTab();
  }

  function renderOverview(periodTxs) {
    const incomeTxs = periodTxs.filter((t) => t.type === 'income');
    const expenseTxs = periodTxs.filter((t) => t.type === 'expense');

    const totalIn = incomeTxs.reduce((s, t) => s + Number(t.amount), 0);
    const totalOut = expenseTxs.reduce((s, t) => s + Number(t.amount), 0);
    const net = totalIn - totalOut;
    const saveRate = totalIn > 0 ? Math.round((net / totalIn) * 100) : 0;

    const walletMap = computeWalletBalances();
    const totalBalance = Object.values(walletMap).reduce((s, x) => s + x.balance, 0);

    const openLent = state.ious.filter((x) => !x.settled && x.direction === 'lent').reduce((s, x) => s + Number(x.amount), 0);
    const openBorrowed = state.ious.filter((x) => !x.settled && x.direction === 'borrowed').reduce((s, x) => s + Number(x.amount), 0);
    const netIou = openLent - openBorrowed;

    document.getElementById('kpi-income').textContent = formatMoney(totalIn);
    document.getElementById('kpi-income-sub').textContent = `${incomeTxs.length} ${incomeTxs.length === 1 ? 'entry' : 'entries'}`;

    document.getElementById('kpi-expense').textContent = formatMoney(totalOut);
    document.getElementById('kpi-expense-sub').textContent = `${expenseTxs.length} ${expenseTxs.length === 1 ? 'entry' : 'entries'}`;

    const netEl = document.getElementById('kpi-net');
    netEl.textContent = formatMoney(net, true);
    netEl.className = 'kpi-value ' + (net >= 0 ? 'text-in' : 'text-out');
    document.getElementById('kpi-net-sub').textContent =
      totalIn > 0
        ? net >= 0
          ? `${saveRate}% of income kept`
          : `Overspent by ${formatMoney(Math.abs(net))}`
        : 'Add income to see rate';

    document.getElementById('kpi-total-balance').textContent = formatMoney(totalBalance);
    document.getElementById('kpi-iou-sub').textContent =
      netIou === 0
        ? 'No open IOUs'
        : netIou > 0
          ? `+${formatMoney(netIou)} net owed to you`
          : `${formatMoney(netIou)} net you owe`;

    // Group categories
    const inByCat = groupByCategory(incomeTxs);
    const outByCat = groupByCategory(expenseTxs);

    renderFlowSVG(inByCat, outByCat, totalIn, totalOut);
    renderBreakdownList('expense-breakdown-list', outByCat, totalOut, 'out', 'No expenses recorded for this period.');
    renderBreakdownList('income-breakdown-list', inByCat, totalIn, 'in', 'No income recorded for this period.');
    renderInsights(inByCat, outByCat, totalIn, totalOut, openLent, openBorrowed);

    const recentWrap = document.getElementById('recent-tx-list');
    if (periodTxs.length === 0) {
      recentWrap.innerHTML = `<div class="empty-state">No entries for ${escapeHTML(formatMonthLabel(selectedMonth))}. Click <strong>+ Add Entry</strong> to log your first movement.</div>`;
    } else {
      recentWrap.innerHTML = periodTxs.slice(0, 6).map(renderTxRowHTML).join('');
    }
  }

  function groupByCategory(txs) {
    const map = {};
    txs.forEach((t) => {
      const k = t.category || 'Uncategorized';
      map[k] = (map[k] || 0) + Number(t.amount);
    });
    return Object.entries(map)
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);
  }

  function renderFlowSVG(inList, outList, totalIn, totalOut) {
    const container = document.getElementById('flow-diagram-container');
    if (totalIn === 0 && totalOut === 0) {
      container.innerHTML = `<div class="empty-state">Add at least one income or expense entry to visualize where your money came from and where it went.</div>`;
      return;
    }

    // Build Left Nodes (Sources) & Right Nodes (Destinations)
    const leftNodes = [...inList];
    if (totalOut > totalIn) {
      leftNodes.push({ name: 'From Past Savings', amount: totalOut - totalIn, kind: 'savings-draw' });
    }

    const rightNodes = [];
    const MAX_CATS = 6;
    if (outList.length > MAX_CATS) {
      const top = outList.slice(0, MAX_CATS - 1);
      const restSum = outList.slice(MAX_CATS - 1).reduce((s, x) => s + x.amount, 0);
      rightNodes.push(...top.map((x) => ({ ...x, kind: 'out' })));
      rightNodes.push({ name: 'Other Expenses', amount: restSum, kind: 'out' });
    } else {
      rightNodes.push(...outList.map((x) => ({ ...x, kind: 'out' })));
    }
    if (totalIn > totalOut) {
      rightNodes.push({ name: 'Unspent / Saved', amount: totalIn - totalOut, kind: 'save' });
    }

    const totalPool = Math.max(totalIn, totalOut, 1);
    const W = 760;
    const rowCount = Math.max(leftNodes.length, rightNodes.length, 2);
    const H = Math.max(220, rowCount * 42 + 44);
    const padY = 26;
    const usableH = H - padY * 2;
    const gap = 8;

    const leftX = 160;
    const midX = W / 2;
    const rightX = W - 180;
    const nodeW = 12;

    const layoutNodes = (nodes) => {
      const avail = usableH - gap * Math.max(0, nodes.length - 1);
      let y = padY;
      return nodes.map((n) => {
        const h = Math.max(18, (n.amount / totalPool) * avail);
        const item = { ...n, y, h };
        y += h + gap;
        return item;
      });
    };

    const laidLeft = layoutNodes(leftNodes);
    const laidRight = layoutNodes(rightNodes);

    // Center hub spans total usable height proportionally
    const hubH = Math.min(usableH, Math.max(90, usableH * 0.72));
    const hubY = (H - hubH) / 2;

    let paths = '';
    let labels = '';

    // Left -> Center curves
    let hubLeftCursor = hubY;
    laidLeft.forEach((n) => {
      const segH = (n.amount / totalPool) * hubH;
      const y1 = n.y + n.h / 2;
      const y2 = hubLeftCursor + segH / 2;
      const strokeW = Math.max(3, Math.min(n.h, segH) * 0.72);
      const color = n.kind === 'savings-draw' ? 'var(--warn)' : 'var(--in)';
      const c1 = leftX + nodeW + 70;
      const c2 = midX - 70;
      paths += `<path d="M ${leftX + nodeW} ${y1} C ${c1} ${y1}, ${c2} ${y2}, ${midX - 8} ${y2}" fill="none" stroke="${color}" stroke-opacity="0.28" stroke-width="${strokeW}" />`;
      paths += `<rect x="${leftX}" y="${n.y}" width="${nodeW}" height="${n.h}" rx="3" fill="${color}" />`;
      labels += `
        <text x="${leftX - 10}" y="${y1 - 2}" text-anchor="end" font-size="12" font-weight="600" fill="var(--text)">${escapeHTML(n.name)}</text>
        <text x="${leftX - 10}" y="${y1 + 12}" text-anchor="end" font-size="11.5" fill="var(--text-muted)">${escapeHTML(formatMoney(n.amount))}</text>
      `;
      hubLeftCursor += segH;
    });

    // Center -> Right curves
    let hubRightCursor = hubY;
    laidRight.forEach((n) => {
      const segH = (n.amount / totalPool) * hubH;
      const y1 = hubRightCursor + segH / 2;
      const y2 = n.y + n.h / 2;
      const strokeW = Math.max(3, Math.min(n.h, segH) * 0.72);
      const color = n.kind === 'save' ? 'var(--transfer)' : 'var(--out)';
      const c1 = midX + 70;
      const c2 = rightX - 70;
      paths += `<path d="M ${midX + 8} ${y1} C ${c1} ${y1}, ${c2} ${y2}, ${rightX} ${y2}" fill="none" stroke="${color}" stroke-opacity="0.28" stroke-width="${strokeW}" />`;
      paths += `<rect x="${rightX}" y="${n.y}" width="${nodeW}" height="${n.h}" rx="3" fill="${color}" />`;
      const pct = Math.round((n.amount / totalPool) * 100);
      labels += `
        <text x="${rightX + nodeW + 10}" y="${y2 - 2}" text-anchor="start" font-size="12" font-weight="600" fill="var(--text)">${escapeHTML(n.name)}</text>
        <text x="${rightX + nodeW + 10}" y="${y2 + 12}" text-anchor="start" font-size="11.5" fill="var(--text-muted)">${escapeHTML(formatMoney(n.amount))} (${pct}%)</text>
      `;
      hubRightCursor += segH;
    });

    // Center hub
    const hubRect = `
      <rect x="${midX - 8}" y="${hubY}" width="16" height="${hubH}" rx="4" fill="var(--text)" fill-opacity="0.82" />
      <text x="${midX}" y="${hubY - 8}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--text-muted)">TOTAL POOL: ${escapeHTML(formatMoney(totalPool))}</text>
    `;

    container.innerHTML = `
      <svg class="flow-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cashflow diagram showing income sources flowing into expense categories and savings">
        ${paths}
        ${hubRect}
        ${labels}
      </svg>
    `;
  }

  function renderBreakdownList(targetId, items, total, fillClass, emptyText) {
    const el = document.getElementById(targetId);
    if (!items.length || total === 0) {
      el.innerHTML = `<div class="empty-state">${escapeHTML(emptyText)}</div>`;
      return;
    }
    el.innerHTML = items
      .map((item) => {
        const pct = Math.round((item.amount / total) * 100);
        return `
          <div class="breakdown-row">
            <div class="breakdown-top">
              <span class="breakdown-name">${escapeHTML(item.name)}</span>
              <span class="breakdown-amount">${escapeHTML(formatMoney(item.amount))}<span class="breakdown-pct">${pct}%</span></span>
            </div>
            <div class="bar-track">
              <div class="bar-fill ${fillClass}" style="width: ${Math.max(2, pct)}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderInsights(inByCat, outByCat, totalIn, totalOut, openLent, openBorrowed) {
    const el = document.getElementById('insights-list');
    const lines = [];

    if (outByCat.length > 0 && totalOut > 0) {
      const top = outByCat[0];
      const pct = Math.round((top.amount / totalOut) * 100);
      lines.push(`<strong>Biggest drain:</strong> ${escapeHTML(top.name)} took <strong>${formatMoney(top.amount)}</strong> (${pct}% of all spending).`);
    }

    if (totalIn > 0) {
      const spentPct = Math.round((totalOut / totalIn) * 100);
      if (totalOut <= totalIn) {
        lines.push(`<strong>Cashflow health:</strong> You spent <strong>${spentPct}%</strong> of your income and kept <strong>${formatMoney(totalIn - totalOut)}</strong>.`);
      } else {
        lines.push(`<strong>Warning:</strong> Spending exceeded income by <strong>${formatMoney(totalOut - totalIn)}</strong> (${spentPct}% of income).`);
      }
    } else if (totalOut > 0) {
      lines.push(`<strong>Heads up:</strong> You logged <strong>${formatMoney(totalOut)}</strong> in expenses, with no income logged yet for this period.`);
    }

    if (openLent > 0 || openBorrowed > 0) {
      const parts = [];
      if (openLent > 0) parts.push(`<strong>${formatMoney(openLent)}</strong> is owed to you`);
      if (openBorrowed > 0) parts.push(`you owe <strong>${formatMoney(openBorrowed)}</strong>`);
      lines.push(`<strong>Friends / Khata:</strong> ${parts.join(' and ')}.`);
    }

    // Check over-budget categories
    const overBudgets = [];
    Object.entries(state.budgets || {}).forEach(([cat, limit]) => {
      const spent = (outByCat.find((x) => x.name === cat) || { amount: 0 }).amount;
      if (spent > limit) overBudgets.push(cat);
    });
    if (overBudgets.length > 0) {
      lines.push(`<strong>Over budget:</strong> ${escapeHTML(overBudgets.join(', '))} crossed your monthly limit.`);
    }

    if (lines.length === 0) {
      lines.push('Start adding your income and expenses — plain-English insights will appear here automatically.');
    }

    el.innerHTML = lines.map((l) => `<li class="insight-item">${l}</li>`).join('');
  }

  function renderTxRowHTML(tx) {
    const isExp = tx.type === 'expense';
    const isInc = tx.type === 'income';
    const label = isExp ? tx.category : isInc ? tx.category : 'Transfer';
    const walletDesc =
      tx.type === 'transfer'
        ? `${getWalletName(tx.walletId)} → ${getWalletName(tx.toWalletId)}`
        : getWalletName(tx.walletId);
    const amountDisplay = isExp
      ? `-${formatMoney(tx.amount)}`
      : isInc
        ? `+${formatMoney(tx.amount)}`
        : formatMoney(tx.amount);
    const amtClass = isExp ? 'text-out' : isInc ? 'text-in' : 'text-transfer';
    const title = tx.note ? tx.note : label;

    return `
      <div class="tx-row" data-edit-tx="${escapeHTML(tx.id)}" role="button" tabindex="0">
        <div class="tx-left">
          <span class="tx-tag ${tx.type}">${escapeHTML(label)}</span>
          <div class="tx-details">
            <div class="tx-title">${escapeHTML(title)}</div>
            <div class="tx-meta">
              <span>${escapeHTML(walletDesc)}</span>
              <span>&middot;</span>
              <span>${escapeHTML(tx.date)}</span>
            </div>
          </div>
        </div>
        <div class="tx-amount ${amtClass}">${escapeHTML(amountDisplay)}</div>
      </div>
    `;
  }

  function renderTransactionsTab(periodTxs) {
    // Populate wallet and category filter options while preserving selection
    const walletSel = document.getElementById('tx-filter-wallet');
    const prevW = walletSel.value;
    walletSel.innerHTML =
      `<option value="all">All Wallets</option>` +
      state.wallets.map((w) => `<option value="${escapeHTML(w.id)}">${escapeHTML(w.name)}</option>`).join('');
    walletSel.value = [...walletSel.options].some((o) => o.value === prevW) ? prevW : 'all';

    const catSel = document.getElementById('tx-filter-category');
    const prevC = catSel.value;
    const allCats = [...new Set([...CATEGORIES.expense, ...CATEGORIES.income, 'Transfer'])];
    catSel.innerHTML =
      `<option value="all">All Categories</option>` +
      allCats.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
    catSel.value = [...catSel.options].some((o) => o.value === prevC) ? prevC : 'all';

    const q = (document.getElementById('tx-search').value || '').trim().toLowerCase();
    const typeF = document.getElementById('tx-filter-type').value;
    const walletF = walletSel.value;
    const catF = catSel.value;

    const filtered = periodTxs.filter((tx) => {
      if (typeF !== 'all' && tx.type !== typeF) return false;
      if (walletF !== 'all' && tx.walletId !== walletF && tx.toWalletId !== walletF) return false;
      if (catF !== 'all' && tx.category !== catF) return false;
      if (q) {
        const hay = `${tx.note || ''} ${tx.category || ''} ${getWalletName(tx.walletId)} ${getWalletName(tx.toWalletId)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const fIn = filtered.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0);
    const fOut = filtered.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
    document.getElementById('tx-summary-bar').innerHTML = `
      <span>Showing <strong>${filtered.length}</strong> entries</span>
      <span>In: <strong class="text-in">${formatMoney(fIn)}</strong></span>
      <span>Out: <strong class="text-out">${formatMoney(fOut)}</strong></span>
      <span>Net: <strong>${formatMoney(fIn - fOut, true)}</strong></span>
    `;

    const container = document.getElementById('full-tx-list');
    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-state">No matching transactions found.</div>`;
      return;
    }

    // Group by date
    const groups = {};
    filtered.forEach((tx) => {
      const d = tx.date || 'No date';
      if (!groups[d]) groups[d] = [];
      groups[d].push(tx);
    });

    container.innerHTML = Object.entries(groups)
      .map(([date, rows]) => {
        const dayNet = rows.reduce((s, t) => {
          if (t.type === 'income') return s + Number(t.amount);
          if (t.type === 'expense') return s - Number(t.amount);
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
              <span>${dayNet !== 0 ? escapeHTML(formatMoney(dayNet, true)) : 'Transfers only'}</span>
            </div>
            ${rows.map(renderTxRowHTML).join('')}
          </div>
        `;
      })
      .join('');
  }

  function renderWalletsTab() {
    const grid = document.getElementById('wallets-grid');
    const balances = computeWalletBalances();
    if (state.wallets.length === 0) {
      grid.innerHTML = `<div class="empty-state">No wallets yet. Click <strong>+ Add Wallet</strong> to create one.</div>`;
      return;
    }

    grid.innerHTML = state.wallets
      .map((w) => {
        const info = balances[w.id];
        return `
          <article class="wallet-card">
            <div class="wallet-top">
              <h3 class="wallet-name">${escapeHTML(w.name)}</h3>
              <span class="wallet-type">${escapeHTML(w.type)}</span>
            </div>
            <div class="wallet-balance ${info.balance < 0 ? 'text-out' : ''}">${escapeHTML(formatMoney(info.balance))}</div>
            <div class="wallet-stats">
              <span>In: <strong class="text-in">${escapeHTML(formatMoney(info.inflow))}</strong></span>
              <span>Out: <strong class="text-out">${escapeHTML(formatMoney(info.outflow))}</strong></span>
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

  function renderBudgetsAndBillsTab(periodTxs) {
    // Budgets
    const budgetWrap = document.getElementById('budgets-list');
    const outByCat = {};
    periodTxs
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        outByCat[t.category] = (outByCat[t.category] || 0) + Number(t.amount);
      });

    const budgetEntries = Object.entries(state.budgets || {});
    if (budgetEntries.length === 0) {
      budgetWrap.innerHTML = `<div class="empty-state">No monthly limits set yet. Click <strong>+ Set Limit</strong> to cap a spending category.</div>`;
    } else {
      budgetWrap.innerHTML = budgetEntries
        .map(([cat, limit]) => {
          const spent = outByCat[cat] || 0;
          const pct = Math.round((spent / limit) * 100);
          const barW = Math.min(100, pct);
          let statusCls = 'ok';
          let fillCls = 'in';
          let statusTxt = `${formatMoney(limit - spent)} left`;
          if (pct >= 100) {
            statusCls = 'over';
            fillCls = 'out';
            statusTxt = `Over by ${formatMoney(spent - limit)}`;
          } else if (pct >= 80) {
            statusCls = 'warn';
            fillCls = 'warn';
            statusTxt = `${pct}% used`;
          }
          return `
            <div class="budget-item">
              <div class="item-top">
                <div>
                  <div class="item-title">${escapeHTML(cat)}</div>
                  <div class="item-sub">${escapeHTML(formatMoney(spent))} of ${escapeHTML(formatMoney(limit))}</div>
                </div>
                <div class="item-actions">
                  <span class="status-pill ${statusCls}">${escapeHTML(statusTxt)}</span>
                  <button class="btn-ghost btn-sm" data-delete-budget="${escapeHTML(cat)}" type="button" title="Remove budget">&times;</button>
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

    // Recurring Bills
    const billWrap = document.getElementById('bills-list');
    const targetMonth = selectedMonth === 'ALL' ? todayISO().slice(0, 7) : selectedMonth;
    if (!state.bills || state.bills.length === 0) {
      billWrap.innerHTML = `<div class="empty-state">No recurring bills or income yet. Add rent, internet, or salary for 1-click monthly logging.</div>`;
    } else {
      billWrap.innerHTML = state.bills
        .map((b) => {
          const loggedThisMonth = b.lastLoggedMonth === targetMonth;
          return `
            <div class="bill-item">
              <div class="item-top">
                <div>
                  <div class="item-title">${escapeHTML(b.title)}</div>
                  <div class="item-sub">Day ${b.dueDay} &middot; ${escapeHTML(b.category)} &middot; ${escapeHTML(getWalletName(b.walletId))}</div>
                </div>
                <div class="item-actions">
                  <strong class="${b.type === 'income' ? 'text-in' : 'text-out'}">${b.type === 'income' ? '+' : '-'}${escapeHTML(formatMoney(b.amount))}</strong>
                  ${
                    loggedThisMonth
                      ? `<span class="status-pill ok">Logged</span>`
                      : `<button class="btn-secondary btn-sm" data-log-bill="${escapeHTML(b.id)}" type="button">Log Now</button>`
                  }
                  <button class="btn-ghost btn-sm" data-delete-bill="${escapeHTML(b.id)}" type="button" title="Delete">&times;</button>
                </div>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  function renderIousTab() {
    const openLent = state.ious.filter((x) => !x.settled && x.direction === 'lent');
    const openBorrowed = state.ious.filter((x) => !x.settled && x.direction === 'borrowed');

    document.getElementById('iou-lent-total').textContent = formatMoney(openLent.reduce((s, x) => s + Number(x.amount), 0));
    document.getElementById('iou-lent-count').textContent = `${openLent.length} open`;
    document.getElementById('iou-borrowed-total').textContent = formatMoney(openBorrowed.reduce((s, x) => s + Number(x.amount), 0));
    document.getElementById('iou-borrowed-count').textContent = `${openBorrowed.length} open`;

    const wrap = document.getElementById('ious-list');
    if (!state.ious || state.ious.length === 0) {
      wrap.innerHTML = `<div class="empty-state">No lent or borrowed records. Track split dinners or friend loans here so you never forget.</div>`;
      return;
    }

    const sorted = [...state.ious].sort((a, b) => Number(a.settled) - Number(b.settled) || (b.date || '').localeCompare(a.date || ''));
    wrap.innerHTML = sorted
      .map((item) => {
        const isLent = item.direction === 'lent';
        return `
          <div class="iou-item" style="${item.settled ? 'opacity: 0.62' : ''}">
            <div class="item-top">
              <div>
                <div class="item-title">
                  ${escapeHTML(item.person)}
                  <span class="status-pill ${item.settled ? 'ok' : isLent ? 'ok' : 'over'}" style="margin-left:6px">
                    ${item.settled ? 'Settled' : isLent ? 'Owes you' : 'You owe'}
                  </span>
                </div>
                <div class="item-sub">${escapeHTML(item.note || 'No note')} &middot; ${escapeHTML(item.date)}</div>
              </div>
              <div class="item-actions">
                <strong class="${isLent ? 'text-in' : 'text-out'}">${escapeHTML(formatMoney(item.amount))}</strong>
                ${
                  !item.settled
                    ? `<button class="btn-secondary btn-sm" data-settle-iou="${escapeHTML(item.id)}" type="button">Mark Settled</button>`
                    : ''
                }
                <button class="btn-ghost btn-sm" data-delete-iou="${escapeHTML(item.id)}" type="button" title="Delete">&times;</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // ============================================================
  // MODALS & FORM HELPERS
  // ============================================================
  function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
  }

  function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
  }

  function populateWalletSelect(selectEl, selectedId) {
    selectEl.innerHTML = state.wallets
      .map((w) => `<option value="${escapeHTML(w.id)}">${escapeHTML(w.name)}</option>`)
      .join('');
    if (selectedId && state.wallets.some((w) => w.id === selectedId)) {
      selectEl.value = selectedId;
    }
  }

  function populateCategorySelect(selectEl, type, selectedVal) {
    const list = type === 'income' ? CATEGORIES.income : CATEGORIES.expense;
    selectEl.innerHTML = list.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
    if (selectedVal && list.includes(selectedVal)) selectEl.value = selectedVal;
  }

  function syncTxTypeUI(type, existingCat) {
    currentTxType = type;
    document.querySelectorAll('[data-tx-type]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.txType === type);
    });
    const isTransfer = type === 'transfer';
    document.getElementById('tx-wallet-label').textContent = isTransfer ? 'From Wallet' : 'Wallet';
    document.getElementById('tx-to-wallet-field').classList.toggle('hidden', !isTransfer);
    document.getElementById('tx-category-field').classList.toggle('hidden', isTransfer);
    if (!isTransfer) {
      populateCategorySelect(document.getElementById('tx-category'), type, existingCat);
    }
  }

  function openTxModal(existingTx = null) {
    if (state.wallets.length === 0) {
      showToast('Create at least one wallet first.');
      return;
    }
    const form = document.getElementById('tx-form');
    form.reset();
    populateWalletSelect(document.getElementById('tx-wallet'), existingTx?.walletId || state.wallets[0].id);
    populateWalletSelect(
      document.getElementById('tx-to-wallet'),
      existingTx?.toWalletId || (state.wallets[1] ? state.wallets[1].id : state.wallets[0].id)
    );

    if (existingTx) {
      document.getElementById('tx-modal-title').textContent = 'Edit Entry';
      document.getElementById('tx-id').value = existingTx.id;
      document.getElementById('tx-amount').value = existingTx.amount;
      document.getElementById('tx-date').value = existingTx.date;
      document.getElementById('tx-note').value = existingTx.note || '';
      document.getElementById('tx-delete-btn').classList.remove('hidden');
      syncTxTypeUI(existingTx.type, existingTx.category);
    } else {
      document.getElementById('tx-modal-title').textContent = 'Add Entry';
      document.getElementById('tx-id').value = '';
      document.getElementById('tx-date').value = todayISO();
      document.getElementById('tx-delete-btn').classList.add('hidden');
      syncTxTypeUI('expense');
    }
    openModal('tx-modal');
    setTimeout(() => document.getElementById('tx-amount').focus(), 40);
  }

  function openWalletModal(existing = null) {
    document.getElementById('wallet-form').reset();
    if (existing) {
      document.getElementById('wallet-modal-title').textContent = 'Edit Wallet';
      document.getElementById('wallet-id').value = existing.id;
      document.getElementById('wallet-name').value = existing.name;
      document.getElementById('wallet-type').value = existing.type;
      document.getElementById('wallet-opening').value = existing.openingBalance;
      document.getElementById('wallet-delete-btn').classList.remove('hidden');
    } else {
      document.getElementById('wallet-modal-title').textContent = 'Add Wallet';
      document.getElementById('wallet-id').value = '';
      document.getElementById('wallet-delete-btn').classList.add('hidden');
    }
    openModal('wallet-modal');
  }

  // ============================================================
  // EVENT WIRING
  // ============================================================
  function bindEvents() {
    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${activeTab}`));
      });
    });

    document.getElementById('view-all-tx-btn').addEventListener('click', () => {
      document.querySelector('.tab-btn[data-tab="transactions"]').click();
    });

    // Month switcher
    document.getElementById('prev-month-btn').addEventListener('click', () => {
      selectedMonth = shiftMonth(selectedMonth, -1);
      renderAll();
    });
    document.getElementById('next-month-btn').addEventListener('click', () => {
      selectedMonth = shiftMonth(selectedMonth, 1);
      renderAll();
    });
    document.getElementById('current-month-label').addEventListener('click', () => {
      selectedMonth = selectedMonth === 'ALL' ? todayISO().slice(0, 7) : 'ALL';
      renderAll();
    });

    // Currency & Theme
    document.getElementById('currency-select').addEventListener('change', (e) => {
      state.currency = e.target.value;
      saveState();
      renderAll();
    });
    document.getElementById('theme-toggle-btn').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      saveState();
      renderAll();
    });

    // Clear Demo Data
    document.getElementById('clear-demo-btn').addEventListener('click', () => {
      if (!confirm('Clear sample data and start fresh with your own Cash & Bank wallets?')) return;
      state = buildEmptyState(state.currency, state.theme);
      saveState();
      renderAll();
      showToast('Started fresh! Add your wallet balances or first entry.');
    });

    // Open Modals
    document.getElementById('open-add-btn').addEventListener('click', () => openTxModal());
    document.getElementById('open-wallet-modal-btn').addEventListener('click', () => openWalletModal());
    document.getElementById('data-menu-btn').addEventListener('click', () => openModal('data-modal'));

    document.getElementById('open-budget-modal-btn').addEventListener('click', () => {
      populateCategorySelect(document.getElementById('budget-category'), 'expense');
      document.getElementById('budget-limit').value = '';
      openModal('budget-modal');
    });

    document.getElementById('open-bill-modal-btn').addEventListener('click', () => {
      document.getElementById('bill-form').reset();
      populateWalletSelect(document.getElementById('bill-wallet'));
      populateCategorySelect(document.getElementById('bill-category'), 'expense');
      openModal('bill-modal');
    });

    document.getElementById('bill-type').addEventListener('change', (e) => {
      populateCategorySelect(document.getElementById('bill-category'), e.target.value);
    });

    document.getElementById('open-iou-modal-btn').addEventListener('click', () => {
      document.getElementById('iou-form').reset();
      document.getElementById('iou-date').value = todayISO();
      currentIouDir = 'lent';
      document.querySelectorAll('[data-iou-dir]').forEach((b) => b.classList.toggle('active', b.dataset.iouDir === 'lent'));
      openModal('iou-modal');
    });

    // Close modal buttons & backdrop
    document.querySelectorAll('.close-modal').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) closeModal(bg.id);
      });
    });

    // Segmented controls
    document.querySelectorAll('[data-tx-type]').forEach((btn) => {
      btn.addEventListener('click', () => syncTxTypeUI(btn.dataset.txType));
    });
    document.querySelectorAll('[data-iou-dir]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentIouDir = btn.dataset.iouDir;
        document.querySelectorAll('[data-iou-dir]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    // Submit Transaction
    document.getElementById('tx-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('tx-id').value;
      const amount = parseFloat(document.getElementById('tx-amount').value);
      const date = document.getElementById('tx-date').value;
      const walletId = document.getElementById('tx-wallet').value;
      const toWalletId = document.getElementById('tx-to-wallet').value;
      const category = currentTxType === 'transfer' ? 'Transfer' : document.getElementById('tx-category').value;
      const note = document.getElementById('tx-note').value.trim();

      if (!amount || amount <= 0) return;
      if (currentTxType === 'transfer' && walletId === toWalletId) {
        showToast('Choose two different wallets for a transfer.');
        return;
      }

      const payload = {
        id: id || uid(),
        type: currentTxType,
        amount,
        date,
        walletId,
        toWalletId: currentTxType === 'transfer' ? toWalletId : undefined,
        category,
        note,
      };

      if (id) {
        const idx = state.transactions.findIndex((t) => t.id === id);
        if (idx !== -1) state.transactions[idx] = payload;
        showToast('Entry updated.');
      } else {
        state.transactions.push(payload);
        if (selectedMonth !== 'ALL') selectedMonth = monthKeyFromDate(date);
        showToast('Entry saved.');
      }

      saveState();
      closeModal('tx-modal');
      renderAll();
    });

    document.getElementById('tx-delete-btn').addEventListener('click', () => {
      const id = document.getElementById('tx-id').value;
      if (!id) return;
      state.transactions = state.transactions.filter((t) => t.id !== id);
      saveState();
      closeModal('tx-modal');
      renderAll();
      showToast('Entry deleted.');
    });

    // Submit Wallet
    document.getElementById('wallet-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('wallet-id').value;
      const name = document.getElementById('wallet-name').value.trim();
      const type = document.getElementById('wallet-type').value;
      const openingBalance = parseFloat(document.getElementById('wallet-opening').value) || 0;
      if (!name) return;

      if (id) {
        const w = state.wallets.find((x) => x.id === id);
        if (w) Object.assign(w, { name, type, openingBalance });
        showToast('Wallet updated.');
      } else {
        state.wallets.push({ id: uid(), name, type, openingBalance });
        showToast('Wallet created.');
      }
      saveState();
      closeModal('wallet-modal');
      renderAll();
    });

    document.getElementById('wallet-delete-btn').addEventListener('click', () => {
      const id = document.getElementById('wallet-id').value;
      if (state.wallets.length <= 1) {
        showToast('You need at least one wallet.');
        return;
      }
      if (!confirm('Delete this wallet? Existing transactions will keep their history.')) return;
      state.wallets = state.wallets.filter((w) => w.id !== id);
      saveState();
      closeModal('wallet-modal');
      renderAll();
      showToast('Wallet deleted.');
    });

    // Submit Budget
    document.getElementById('budget-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const cat = document.getElementById('budget-category').value;
      const limit = parseFloat(document.getElementById('budget-limit').value);
      if (!limit || limit <= 0) return;
      state.budgets[cat] = limit;
      saveState();
      closeModal('budget-modal');
      renderAll();
      showToast(`Budget set for ${cat}.`);
    });

    // Submit Recurring Bill
    document.getElementById('bill-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.bills.push({
        id: uid(),
        title: document.getElementById('bill-title').value.trim(),
        type: document.getElementById('bill-type').value,
        amount: parseFloat(document.getElementById('bill-amount').value),
        dueDay: parseInt(document.getElementById('bill-day').value, 10) || 1,
        walletId: document.getElementById('bill-wallet').value,
        category: document.getElementById('bill-category').value,
        lastLoggedMonth: '',
      });
      saveState();
      closeModal('bill-modal');
      renderAll();
      showToast('Recurring item added.');
    });

    // Submit IOU
    document.getElementById('iou-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.ious.push({
        id: uid(),
        direction: currentIouDir,
        person: document.getElementById('iou-person').value.trim(),
        amount: parseFloat(document.getElementById('iou-amount').value),
        date: document.getElementById('iou-date').value,
        note: document.getElementById('iou-note').value.trim(),
        settled: false,
      });
      saveState();
      closeModal('iou-modal');
      renderAll();
      showToast('Record saved.');
    });

    // Delegated clicks for dynamic rows & cards
    document.addEventListener('click', (e) => {
      const txEl = e.target.closest('[data-edit-tx]');
      if (txEl) {
        const tx = state.transactions.find((t) => t.id === txEl.dataset.editTx);
        if (tx) openTxModal(tx);
        return;
      }

      const editWallet = e.target.closest('[data-edit-wallet]');
      if (editWallet) {
        const w = state.wallets.find((x) => x.id === editWallet.dataset.editWallet);
        if (w) openWalletModal(w);
        return;
      }

      const recWallet = e.target.closest('[data-reconcile-wallet]');
      if (recWallet) {
        const wId = recWallet.dataset.reconcileWallet;
        const info = computeWalletBalances()[wId];
        const raw = prompt(`Actual balance right now in "${info.wallet.name}"? (Currently shows ${info.balance})`, String(info.balance));
        if (raw === null) return;
        const actual = parseFloat(raw);
        if (Number.isNaN(actual)) return;
        const diff = actual - info.balance;
        if (Math.abs(diff) < 0.01) {
          showToast('Balance already matches!');
          return;
        }
        state.transactions.push({
          id: uid(),
          type: diff > 0 ? 'income' : 'expense',
          amount: Math.abs(diff),
          date: todayISO(),
          walletId: wId,
          category: diff > 0 ? 'Other Income' : 'Other Expense',
          note: 'Balance adjustment (untracked difference)',
        });
        saveState();
        renderAll();
        showToast(`Adjusted ${info.wallet.name} by ${formatMoney(diff, true)}.`);
        return;
      }

      const delBudget = e.target.closest('[data-delete-budget]');
      if (delBudget) {
        delete state.budgets[delBudget.dataset.deleteBudget];
        saveState();
        renderAll();
        return;
      }

      const logBill = e.target.closest('[data-log-bill]');
      if (logBill) {
        const b = state.bills.find((x) => x.id === logBill.dataset.logBill);
        if (!b) return;
        const targetMonth = selectedMonth === 'ALL' ? todayISO().slice(0, 7) : selectedMonth;
        const dateStr = `${targetMonth}-${String(Math.min(b.dueDay, 28)).padStart(2, '0')}`;
        state.transactions.push({
          id: uid(),
          type: b.type,
          amount: b.amount,
          date: dateStr,
          walletId: b.walletId,
          category: b.category,
          note: b.title,
        });
        b.lastLoggedMonth = targetMonth;
        saveState();
        renderAll();
        showToast(`Logged "${b.title}" into ${formatMonthLabel(targetMonth)}.`);
        return;
      }

      const delBill = e.target.closest('[data-delete-bill]');
      if (delBill) {
        state.bills = state.bills.filter((x) => x.id !== delBill.dataset.deleteBill);
        saveState();
        renderAll();
        return;
      }

      const settleIou = e.target.closest('[data-settle-iou]');
      if (settleIou) {
        const item = state.ious.find((x) => x.id === settleIou.dataset.settleIou);
        if (!item) return;
        item.settled = true;
        if (state.wallets.length > 0 && confirm(`Also record ${formatMoney(item.amount)} in "${state.wallets[0].name}"?`)) {
          state.transactions.push({
            id: uid(),
            type: item.direction === 'lent' ? 'income' : 'expense',
            amount: item.amount,
            date: todayISO(),
            walletId: state.wallets[0].id,
            category: item.direction === 'lent' ? 'Other Income' : 'Other Expense',
            note: `Settled with ${item.person}${item.note ? ' (' + item.note + ')' : ''}`,
          });
        }
        saveState();
        renderAll();
        showToast(`Marked settled with ${item.person}.`);
        return;
      }

      const delIou = e.target.closest('[data-delete-iou]');
      if (delIou) {
        state.ious = state.ious.filter((x) => x.id !== delIou.dataset.deleteIou);
        saveState();
        renderAll();
        return;
      }
    });

    // Filters
    ['tx-search', 'tx-filter-type', 'tx-filter-wallet', 'tx-filter-category'].forEach((id) => {
      document.getElementById(id).addEventListener('input', () => renderTransactionsTab(getPeriodTransactions()));
      document.getElementById(id).addEventListener('change', () => renderTransactionsTab(getPeriodTransactions()));
    });

    // Export / Import / Reset
    document.getElementById('export-json-btn').addEventListener('click', () => {
      downloadFile(`paisaflow-backup-${todayISO()}.json`, JSON.stringify(state, null, 2), 'application/json');
      showToast('JSON backup downloaded.');
    });

    document.getElementById('export-csv-btn').addEventListener('click', () => {
      const header = ['Date', 'Type', 'Category', 'Amount', 'Currency', 'From Wallet', 'To Wallet', 'Note'];
      const rows = state.transactions.map((t) => [
        t.date,
        t.type,
        t.category,
        t.amount,
        state.currency,
        getWalletName(t.walletId),
        t.toWalletId ? getWalletName(t.toWalletId) : '',
        `"${String(t.note || '').replace(/"/g, '""')}"`,
      ]);
      const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
      downloadFile(`paisaflow-ledger-${todayISO()}.csv`, csv, 'text/csv');
      showToast('CSV ledger exported.');
    });

    document.getElementById('import-json-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || !Array.isArray(parsed.wallets) || !Array.isArray(parsed.transactions)) {
            throw new Error('Invalid backup format');
          }
          state = parsed;
          saveState();
          closeModal('data-modal');
          renderAll();
          showToast('Backup restored successfully!');
        } catch {
          showToast('Could not read backup file.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('load-sample-btn').addEventListener('click', () => {
      if (!confirm('Replace current data with sample demo data?')) return;
      state = buildSampleState();
      selectedMonth = todayISO().slice(0, 7);
      saveState();
      closeModal('data-modal');
      renderAll();
      showToast('Sample data loaded.');
    });

    document.getElementById('wipe-all-btn').addEventListener('click', () => {
      if (!confirm('Delete all entries, budgets, bills, and IOUs? This cannot be undone unless you downloaded a backup.')) return;
      state = buildEmptyState(state.currency, state.theme);
      saveState();
      closeModal('data-modal');
      renderAll();
      showToast('All data cleared.');
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach((m) => closeModal(m.id));
      } else if (
        (e.key === 'n' || e.key === 'N') &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) &&
        !document.querySelector('.modal-backdrop:not(.hidden)')
      ) {
        e.preventDefault();
        openTxModal();
      }
    });
  }

  function downloadFile(filename, content, mime) {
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

  bindEvents();
  renderAll();
})();
