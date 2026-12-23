// @ts-check
/**
 * SVG data visualizations:
 * - Cashflow Sankey Diagram
 * - 6-Month Income vs Spending Bar Chart
 * - Monthly Spending Calendar Heatmap
 * - 30-Day Cashflow Forecast Curve
 * - 6-Month Net Worth Curve
 * - Category 6-Month Trend Drill-Down Modal
 */

import { billAmountPrimary, isBillDueInMonth } from '../domain/budgets.js';
import {
  formatDateHeading,
  formatMonthLabel,
  getMonthCycleBounds,
  monthKeyFromDate,
  shiftMonth,
  todayISO,
} from '../domain/dates.js';
import { formatCompact, formatMoney, txAmountPrimary, txCategorySlices } from '../domain/money.js';
import { store } from '../state/store.js';
import { escapeHTML, openModal, renderTxRowHTML } from './dom.js';

/**
 * Render Cashflow Sankey diagram (Income sources → Pool → Expenses + Savings).
 * @param {Array<{ name: string, amount: number }>} inList
 * @param {Array<{ name: string, amount: number }>} outList
 * @param {number} totalIn
 * @param {number} totalOut
 */
export function renderFlowSVG(inList, outList, totalIn, totalOut) {
  const { state } = store;
  const container = document.getElementById('flow-diagram-container');
  if (!container) return;
  if (totalIn === 0 && totalOut === 0) {
    container.innerHTML = `<div class="empty-state">Add at least one income or expense entry to visualize where your money came from and where it went.</div>`;
    return;
  }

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
  const hubH = Math.min(usableH, Math.max(90, usableH * 0.72));
  const hubY = (H - hubH) / 2;

  let paths = '';
  let labels = '';

  let hubLeftCursor = hubY;
  laidLeft.forEach((n) => {
    const segH = (n.amount / totalPool) * hubH;
    const y1 = n.y + n.h / 2;
    const y2 = hubLeftCursor + segH / 2;
    const strokeW = Math.max(3, Math.min(n.h, segH) * 0.72);
    const color = n.kind === 'savings-draw' ? 'var(--warn)' : 'var(--in)';
    paths += `<path d="M ${leftX + nodeW} ${y1} C ${leftX + nodeW + 70} ${y1}, ${midX - 70} ${y2}, ${midX - 8} ${y2}" fill="none" stroke="${color}" stroke-opacity="0.28" stroke-width="${strokeW}" />`;
    paths += `<rect x="${leftX}" y="${n.y}" width="${nodeW}" height="${n.h}" rx="3" fill="${color}" />`;
    labels += `
      <text x="${leftX - 10}" y="${y1 - 2}" text-anchor="end" font-size="12" font-weight="600" fill="var(--text)">${escapeHTML(n.name)}</text>
      <text x="${leftX - 10}" y="${y1 + 12}" text-anchor="end" font-size="11.5" fill="var(--text-muted)">${escapeHTML(formatMoney(state, n.amount))}</text>
    `;
    hubLeftCursor += segH;
  });

  let hubRightCursor = hubY;
  laidRight.forEach((n) => {
    const segH = (n.amount / totalPool) * hubH;
    const y1 = hubRightCursor + segH / 2;
    const y2 = n.y + n.h / 2;
    const strokeW = Math.max(3, Math.min(n.h, segH) * 0.72);
    const color = n.kind === 'save' ? 'var(--transfer)' : 'var(--out)';
    paths += `<path d="M ${midX + 8} ${y1} C ${midX + 70} ${y1}, ${rightX - 70} ${y2}, ${rightX} ${y2}" fill="none" stroke="${color}" stroke-opacity="0.28" stroke-width="${strokeW}" />`;
    paths += `<rect x="${rightX}" y="${n.y}" width="${nodeW}" height="${n.h}" rx="3" fill="${color}" />`;
    const pct = Math.round((n.amount / totalPool) * 100);
    labels += `
      <text x="${rightX + nodeW + 10}" y="${y2 - 2}" text-anchor="start" font-size="12" font-weight="600" fill="var(--text)">${escapeHTML(n.name)}</text>
      <text x="${rightX + nodeW + 10}" y="${y2 + 12}" text-anchor="start" font-size="11.5" fill="var(--text-muted)">${escapeHTML(formatMoney(state, n.amount))} (${pct}%)</text>
    `;
    hubRightCursor += segH;
  });

  const hubRect = `
    <rect x="${midX - 8}" y="${hubY}" width="16" height="${hubH}" rx="4" fill="var(--text)" fill-opacity="0.82" />
    <text x="${midX}" y="${hubY - 8}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--text-muted)">TOTAL POOL: ${escapeHTML(formatMoney(state, totalPool))}</text>
  `;

  container.innerHTML = `
    <svg class="flow-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cashflow diagram showing income sources flowing into expense categories and savings">
      ${paths}
      ${hubRect}
      ${labels}
    </svg>
  `;
}

/**
 * Render interactive 6-Month Income vs Spending bar chart.
 */
export function renderSixMonthTrend() {
  const { state, ui } = store;
  const container = document.getElementById('trend-chart-container');
  const readoutEl = document.getElementById('trend-readout');
  if (!container || !readoutEl) return;

  const anchorYm = ui.selectedMonth === 'ALL' ? store.cycleMonth() : ui.selectedMonth;
  const months = [];
  for (let i = -5; i <= 0; i++) {
    const ym = shiftMonth(anchorYm, i);
    const { start, end } = getMonthCycleBounds(ym, state.paydayStartDay || 1);
    const txs = state.transactions.filter((t) => t.date >= start && t.date <= end);
    const inc = txs
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + txAmountPrimary(state, t), 0);
    const exp = txs
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + txAmountPrimary(state, t), 0);
    const [y, m] = ym.split('-').map(Number);
    const shortLabel = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' });
    months.push({ ym, shortLabel, fullLabel: formatMonthLabel(ym), inc, exp, net: inc - exp });
  }

  const maxVal = Math.max(...months.map((m) => Math.max(m.inc, m.exp)), 1);
  if (!months.some((m) => m.inc > 0 || m.exp > 0)) {
    readoutEl.innerHTML = '';
    container.innerHTML = `<div class="empty-state">Add entries across months to see your 6-month Income vs. Spending trend.</div>`;
    return;
  }

  const activeMonth = months.find((m) => m.ym === ui.selectedMonth) || months[months.length - 1];
  readoutEl.innerHTML = `
    <span><strong>${escapeHTML(activeMonth.fullLabel)}</strong></span>
    <span>In: <strong class="text-in">${escapeHTML(formatMoney(state, activeMonth.inc))}</strong></span>
    <span>Out: <strong class="text-out">${escapeHTML(formatMoney(state, activeMonth.exp))}</strong></span>
    <span>Net: <strong class="${activeMonth.net >= 0 ? 'text-in' : 'text-out'}">${escapeHTML(formatMoney(state, activeMonth.net, true))}</strong></span>
  `;

  const W = 720;
  const H = 215;
  const padL = 16;
  const padR = 16;
  const padT = 22;
  const padB = 34;
  const chartH = H - padT - padB;
  const colW = (W - padL - padR) / months.length;
  const barW = Math.min(28, colW * 0.25);
  const barGap = 6;

  let grid = '';
  [0.5, 1].forEach((ratio) => {
    const y = padT + chartH * (1 - ratio);
    grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="3 4" />`;
    grid += `<text x="${padL + 2}" y="${y - 4}" font-size="11" fill="var(--text-faint)">${escapeHTML(formatCompact(maxVal * ratio))}</text>`;
  });
  grid += `<line x1="${padL}" y1="${padT + chartH}" x2="${W - padR}" y2="${padT + chartH}" stroke="var(--border-strong)" />`;

  let cols = '';
  months.forEach((m, idx) => {
    const x0 = padL + idx * colW;
    const cx = x0 + colW / 2;
    const inH = m.inc > 0 ? Math.max(4, (m.inc / maxVal) * chartH) : 0;
    const outH = m.exp > 0 ? Math.max(4, (m.exp / maxVal) * chartH) : 0;
    const isSelected = m.ym === ui.selectedMonth;
    const netColor = m.net >= 0 ? 'var(--in)' : 'var(--out)';
    cols += `
      <g class="trend-col" data-jump-month="${escapeHTML(m.ym)}" role="button" tabindex="0" aria-label="${escapeHTML(m.fullLabel)}: Income ${escapeHTML(formatMoney(state, m.inc))}, Expense ${escapeHTML(formatMoney(state, m.exp))}">
        <rect class="trend-col-bg" x="${x0 + 4}" y="${padT - 6}" width="${colW - 8}" height="${chartH + 34}" rx="8" fill="${isSelected ? 'var(--surface-subtle)' : 'transparent'}" />
        <rect x="${cx - barW - barGap / 2}" y="${padT + chartH - inH}" width="${barW}" height="${inH}" rx="4" fill="var(--in)" fill-opacity="${isSelected ? '0.95' : '0.72'}" />
        <rect x="${cx + barGap / 2}" y="${padT + chartH - outH}" width="${barW}" height="${outH}" rx="4" fill="var(--out)" fill-opacity="${isSelected ? '0.95' : '0.72'}" />
        <text x="${cx}" y="${padT + chartH + 17}" text-anchor="middle" font-size="12" font-weight="${isSelected ? '700' : '500'}" fill="${isSelected ? 'var(--text)' : 'var(--text-muted)'}">${escapeHTML(m.shortLabel)}</text>
        ${m.inc > 0 || m.exp > 0 ? `<text x="${cx}" y="${padT + chartH - Math.max(inH, outH) - 6}" text-anchor="middle" font-size="11" font-weight="600" fill="${netColor}">${m.net >= 0 ? '+' : '-'}${escapeHTML(formatCompact(Math.abs(m.net)))}</text>` : ''}
      </g>
    `;
  });

  container.innerHTML = `
    <svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="6-month income versus expense trend chart">
      ${grid}
      ${cols}
    </svg>
  `;
}

/**
 * Render Monthly Spending Calendar Heatmap + Day Drill-Down drawer.
 */
export function renderSpendingHeatmap() {
  const { state, ui } = store;
  const wrap = document.getElementById('calendar-heatmap-container');
  const detailWrap = document.getElementById('heatmap-day-detail');
  const badgeEl = document.getElementById('heatmap-nospend-badge');
  const subEl = document.getElementById('heatmap-subtitle');
  if (!wrap) return;

  // The heatmap is a calendar page: for the running payday cycle, show the page with today on it
  const targetYm = ['ALL', store.cycleMonth()].includes(ui.selectedMonth)
    ? todayISO().slice(0, 7)
    : ui.selectedMonth;
  const [y, m] = targetYm.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const firstDow = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const todayStr = todayISO();

  /** @type {Record<string, { out: number, inAmt: number, txs: any[] }>} */
  const dayMap = {};
  state.transactions.forEach((t) => {
    if (monthKeyFromDate(t.date) !== targetYm) return;
    const d = t.date;
    if (!dayMap[d]) dayMap[d] = { out: 0, inAmt: 0, txs: [] };
    if (t.type === 'expense') dayMap[d].out += txAmountPrimary(state, t);
    else if (t.type === 'income') dayMap[d].inAmt += txAmountPrimary(state, t);
    dayMap[d].txs.push(t);
  });

  const dailyOuts = Object.values(dayMap)
    .map((x) => x.out)
    .filter((v) => v > 0);
  const maxOut = dailyOuts.length ? Math.max(...dailyOuts) : 0;

  let noSpendCount = 0;
  const cells = [];
  for (let b = 0; b < firstDow; b++) {
    cells.push('<div class="heatmap-cell empty" aria-hidden="true"></div>');
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${targetYm}-${String(d).padStart(2, '0')}`;
    const info = dayMap[iso] || { out: 0, inAmt: 0, txs: [] };
    const isFuture = iso > todayStr;
    const isToday = iso === todayStr;

    let cls = 'heatmap-cell';
    if (info.out > 0 && maxOut > 0) {
      const ratio = info.out / maxOut;
      cls += ratio > 0.72 ? ' lvl-4' : ratio > 0.45 ? ' lvl-3' : ratio > 0.2 ? ' lvl-2' : ' lvl-1';
    } else if (!isFuture) {
      cls += ' no-spend';
      noSpendCount += 1;
    }
    if (isToday) cls += ' today';
    if (ui.selectedHeatmapDate === iso) cls += ' selected';

    const amtText = info.out > 0 ? formatCompact(info.out) : !isFuture ? '0' : '';
    cells.push(`
      <button type="button" class="${cls}" data-heatmap-day="${iso}" title="${escapeHTML(iso)}: Spent ${escapeHTML(formatMoney(state, info.out))}${info.inAmt > 0 ? `, In ${escapeHTML(formatMoney(state, info.inAmt))}` : ''}">
        ${info.inAmt > 0 ? '<span class="heatmap-in-dot" title="Income recorded"></span>' : ''}
        <span class="heatmap-day-num">${d}</span>
        <span class="heatmap-amt money-val">${escapeHTML(amtText)}</span>
      </button>
    `);
  }

  if (badgeEl) {
    badgeEl.textContent = `${noSpendCount} no-spend ${noSpendCount === 1 ? 'day' : 'days'}`;
    badgeEl.className =
      'status-pill ' + (noSpendCount >= 8 ? 'ok' : noSpendCount >= 3 ? 'warn' : 'over');
  }
  if (subEl) {
    subEl.textContent =
      ui.selectedMonth === 'ALL'
        ? `Showing ${formatMonthLabel(targetYm)}. Tap any day to inspect entries.`
        : `Tap any day in ${formatMonthLabel(targetYm)} to inspect entries. Green = zero spend.`;
  }

  wrap.innerHTML = `
    <div class="heatmap-weekdays">
      <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
    </div>
    <div class="heatmap-grid">${cells.join('')}</div>
    <div class="heatmap-legend">
      <span><span class="dot dot-in" style="margin-right:4px"></span>Green dot = Income day</span>
      <span class="heatmap-swatches">
        <span>No-spend</span>
        <i class="heatmap-swatch" style="background:var(--in-soft)"></i>
        <i class="heatmap-swatch" style="background:rgba(182,73,53,0.11)"></i>
        <i class="heatmap-swatch" style="background:rgba(182,73,53,0.24)"></i>
        <i class="heatmap-swatch" style="background:rgba(182,73,53,0.40)"></i>
        <i class="heatmap-swatch" style="background:rgba(182,73,53,0.62)"></i>
        <span>Heavy</span>
      </span>
    </div>
  `;

  if (detailWrap) {
    if (ui.selectedHeatmapDate && monthKeyFromDate(ui.selectedHeatmapDate) === targetYm) {
      const info = dayMap[ui.selectedHeatmapDate] || { out: 0, inAmt: 0, txs: [] };
      detailWrap.classList.remove('hidden');
      detailWrap.innerHTML = `
        <div class="heatmap-day-header">
          <strong>${escapeHTML(formatDateHeading(ui.selectedHeatmapDate))} &middot; Spent <span class="text-out money-val">${escapeHTML(formatMoney(state, info.out))}</span>${info.inAmt > 0 ? ` &middot; In <span class="text-in money-val">${escapeHTML(formatMoney(state, info.inAmt))}</span>` : ''}</strong>
          <button type="button" class="inline-link-btn" data-add-on-day="${ui.selectedHeatmapDate}">+ Add on this day</button>
        </div>
        ${info.txs.length ? info.txs.map((t) => renderTxRowHTML(t, false)).join('') : '<div class="item-sub">Clean zero-spend day! No transactions recorded.</div>'}
      `;
    } else {
      detailWrap.classList.add('hidden');
    }
  }
}

/**
 * Render 30-Day Cashflow Forecast SVG curve and upcoming scheduled events.
 * @param {number} currentTotalBalance
 */
export function renderCashflowForecast(currentTotalBalance) {
  const { state, ui } = store;
  const chartEl = document.getElementById('forecast-chart-container');
  const eventsEl = document.getElementById('forecast-events-list');
  const pillEl = document.getElementById('forecast-status-pill');
  const modeBtn = document.getElementById('forecast-mode-btn');
  if (!chartEl || !eventsEl) return;

  if (modeBtn) modeBtn.textContent = `+ Avg Spend: ${ui.forecastIncludeAvgSpend ? 'On' : 'Off'}`;

  const curYm = todayISO().slice(0, 7);
  const now = new Date();
  const elapsedDays = Math.max(1, now.getDate());
  const curMonthVarOut = state.transactions
    .filter(
      (t) =>
        t.type === 'expense' &&
        monthKeyFromDate(t.date) === curYm &&
        !(t.tags || []).includes('fixed')
    )
    .reduce((s, t) => s + txAmountPrimary(state, t), 0);
  const avgDailyVar = curMonthVarOut / elapsedDays;

  const points = [];
  const upcomingEvents = [];
  let running = Number(currentTotalBalance) || 0;

  for (let offset = 0; offset <= 30; offset++) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const ym = iso.slice(0, 7);
    const dayOfMonth = dt.getDate();

    if (offset > 0) {
      if (ui.forecastIncludeAvgSpend && avgDailyVar > 0) running -= avgDailyVar;
      (state.bills || []).forEach((b) => {
        const daysInM = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
        const effectiveDue = Math.min(Number(b.dueDay) || 1, daysInM);
        if (effectiveDue === dayOfMonth && b.lastLoggedMonth !== ym && isBillDueInMonth(b, ym)) {
          const amount = billAmountPrimary(state, b);
          const delta = b.type === 'income' ? amount : -amount;
          running += delta;
          upcomingEvents.push({
            date: iso,
            shortDate: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            title: b.title,
            type: b.type,
            delta,
            balanceAfter: running,
          });
        }
      });
    }

    points.push({
      offset,
      iso,
      shortLabel: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      balance: running,
    });
  }

  const minBal = Math.min(...points.map((p) => p.balance));
  const maxBal = Math.max(...points.map((p) => p.balance));
  const endBal = points[points.length - 1].balance;

  if (pillEl) {
    if (minBal < 0) {
      pillEl.textContent = 'Shortfall risk';
      pillEl.className = 'status-pill over';
    } else if (minBal < currentTotalBalance * 0.25 && currentTotalBalance > 0) {
      pillEl.textContent = 'Tight cushion';
      pillEl.className = 'status-pill warn';
    } else {
      pillEl.textContent = 'Safe runway';
      pillEl.className = 'status-pill ok';
    }
  }

  const W = 520;
  const H = 175;
  const padL = 54;
  const padR = 16;
  const padT = 20;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const lowBound = Math.min(minBal, 0);
  const highBound = Math.max(maxBal, lowBound + 1);
  const range = Math.max(highBound - lowBound, 1);

  const xOf = (idx) => padL + (idx / 30) * plotW;
  const yOf = (val) => padT + plotH - ((val - lowBound) / range) * plotH;

  const coords = points.map((p, i) => ({ ...p, x: xOf(i), y: yOf(p.balance) }));
  const lineD = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  const zeroY = yOf(0);
  const strokeCol = minBal < 0 ? 'var(--out)' : 'var(--in)';

  const xLabels = [0, 10, 20, 30]
    .map(
      (idx) =>
        `<text x="${coords[idx].x.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--text-muted)">${escapeHTML(idx === 0 ? 'Today' : coords[idx].shortLabel)}</text>`
    )
    .join('');

  chartEl.innerHTML = `
    <svg class="flow-svg" style="min-width:340px" viewBox="0 0 ${W} ${H}" role="img" aria-label="30-day projected wallet balance">
      <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="var(--border)" stroke-dasharray="3 3" />
      <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="var(--border)" />
      ${minBal < 0 ? `<line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${W - padR}" y2="${zeroY.toFixed(1)}" stroke="var(--out)" stroke-dasharray="4 3" stroke-opacity="0.7" />` : ''}
      <path d="${areaD}" fill="${strokeCol}" fill-opacity="0.12"></path>
      <path d="${lineD}" fill="none" stroke="${strokeCol}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"></path>
      <circle cx="${coords[0].x.toFixed(1)}" cy="${coords[0].y.toFixed(1)}" r="3.5" fill="${strokeCol}"></circle>
      <circle cx="${coords[30].x.toFixed(1)}" cy="${coords[30].y.toFixed(1)}" r="4" fill="${strokeCol}"></circle>
      <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-size="10.5" fill="var(--text-muted)">${escapeHTML(formatCompact(highBound))}</text>
      <text x="${padL - 6}" y="${padT + plotH + 3}" text-anchor="end" font-size="10.5" fill="var(--text-muted)">${escapeHTML(formatCompact(lowBound))}</text>
      ${xLabels}
    </svg>
    <div class="tx-summary-bar" style="margin:6px 0 0">
      <span>Now: <strong class="money-val">${escapeHTML(formatMoney(state, currentTotalBalance))}</strong></span>
      <span>30d Low: <strong class="money-val ${minBal < 0 ? 'text-out' : ''}">${escapeHTML(formatMoney(state, minBal))}</strong></span>
      <span>In 30 Days: <strong class="money-val ${endBal >= currentTotalBalance ? 'text-in' : 'text-out'}">${escapeHTML(formatMoney(state, endBal))}</strong></span>
      ${ui.forecastIncludeAvgSpend ? `<span>Incl. ${escapeHTML(formatMoney(state, avgDailyVar))}/day avg spend</span>` : ''}
    </div>
  `;

  if (upcomingEvents.length === 0) {
    eventsEl.innerHTML = `<div class="item-sub">No unlogged recurring bills or salaries scheduled in the next 30 days. Add them in <strong>Budgets &amp; Bills</strong> to forecast automatically.</div>`;
  } else {
    eventsEl.innerHTML = upcomingEvents
      .slice(0, 5)
      .map(
        (ev) => `
        <div class="forecast-event-row">
          <div class="forecast-event-left">
            <span class="forecast-event-date">${escapeHTML(ev.shortDate)}</span>
            <strong>${escapeHTML(ev.title)}</strong>
          </div>
          <div class="forecast-event-right">
            <span class="money-val ${ev.delta >= 0 ? 'text-in' : 'text-out'}">${escapeHTML(formatMoney(state, ev.delta, true))}</span>
            <span class="item-sub money-val">&#8594; ${escapeHTML(formatMoney(state, ev.balanceAfter))}</span>
          </div>
        </div>
      `
      )
      .join('');
  }
}

/**
 * Render 6-Month True Net Worth growth curve.
 * @param {Record<string, any>} balances
 * @param {number} [netAssetsOffset=0]
 */
export function renderNetWorthChart(balances, netAssetsOffset = 0) {
  const { state } = store;
  const container = document.getElementById('networth-chart-container');
  const readout = document.getElementById('networth-readout');
  if (!container || !readout) return;

  const currentTotal =
    Object.values(balances).reduce((s, x) => s + x.balancePrimary, 0) + netAssetsOffset;
  const currentYm = todayISO().slice(0, 7);
  const points = [];

  for (let i = -5; i <= 0; i++) {
    const ym = shiftMonth(currentYm, i);
    const laterNet = state.transactions.reduce((sum, t) => {
      if (monthKeyFromDate(t.date) > ym) {
        if (t.type === 'income') return sum + txAmountPrimary(state, t);
        if (t.type === 'expense') return sum - txAmountPrimary(state, t);
      }
      return sum;
    }, 0);
    const val = currentTotal - laterNet;
    const [y, m] = ym.split('-').map(Number);
    const shortLabel = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' });
    points.push({ ym, shortLabel, val });
  }

  const delta = points[points.length - 1].val - points[0].val;
  readout.innerHTML = `
    <span>Now: <strong>${escapeHTML(formatMoney(state, currentTotal))}</strong></span>
    <span>6m change: <strong class="${delta >= 0 ? 'text-in' : 'text-out'}">${escapeHTML(formatMoney(state, delta, true))}</strong></span>
  `;

  const vals = points.map((p) => p.val);
  const minV = Math.min(...vals, 0);
  const maxV = Math.max(...vals, 1);
  const span = Math.max(maxV - minV, 1);

  const W = 720;
  const H = 185;
  const padL = 24;
  const padR = 24;
  const padT = 26;
  const padB = 30;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  const coords = points.map((p, idx) => ({
    ...p,
    x: padL + (idx / (points.length - 1)) * chartW,
    y: padT + chartH - ((p.val - minV) / span) * chartH,
  }));

  const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${padT + chartH} L ${coords[0].x} ${padT + chartH} Z`;
  const dots = coords
    .map(
      (c) => `
        <circle cx="${c.x}" cy="${c.y}" r="4.5" fill="var(--in)" stroke="var(--surface)" stroke-width="2" />
        <text x="${c.x}" y="${c.y - 9}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--text)">${escapeHTML(formatCompact(c.val))}</text>
        <text x="${c.x}" y="${padT + chartH + 18}" text-anchor="middle" font-size="12" fill="var(--text-muted)">${escapeHTML(c.shortLabel)}</text>
      `
    )
    .join('');

  container.innerHTML = `
    <svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="6-month net worth curve">
      <line x1="${padL}" y1="${padT + chartH}" x2="${W - padR}" y2="${padT + chartH}" stroke="var(--border)" />
      <path d="${areaPath}" fill="var(--in)" fill-opacity="0.12" />
      <path d="${linePath}" fill="none" stroke="var(--in)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
      ${dots}
    </svg>
  `;
}

/**
 * Open and render the Category 6-Month Trend drill-down modal.
 * @param {string} categoryName
 */
export function openCategoryTrendModal(categoryName) {
  const { state, ui } = store;
  const titleEl = document.getElementById('cat-trend-title');
  const statsEl = document.getElementById('cat-trend-stats');
  const chartEl = document.getElementById('cat-trend-chart');
  const txsEl = document.getElementById('cat-trend-txs');
  if (!titleEl || !statsEl || !chartEl || !txsEl) return;

  titleEl.textContent = `${categoryName} — 6-Month Trend`;
  const anchor = ui.selectedMonth === 'ALL' ? store.cycleMonth() : ui.selectedMonth;
  const pts = [];
  for (let i = -5; i <= 0; i++) {
    const ym = shiftMonth(anchor, i);
    const b = getMonthCycleBounds(ym, state.paydayStartDay || 1);
    let amt = 0;
    state.transactions
      .filter((t) => t.type === 'expense' && (t.date || '') >= b.start && (t.date || '') <= b.end)
      .forEach((t) =>
        txCategorySlices(state, t).forEach((s) => {
          if (s.category === categoryName) amt += s.amount;
        })
      );
    const [y, m] = ym.split('-').map(Number);
    pts.push({
      ym,
      shortLabel: new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' }),
      amount: amt,
    });
  }

  const total6 = pts.reduce((s, p) => s + p.amount, 0);
  const avg6 = total6 / 6;
  const maxV = Math.max(...pts.map((p) => p.amount), 1);
  const latest = pts[pts.length - 1].amount;

  statsEl.innerHTML = `
    <span>This Period: <strong class="money-val text-out">${escapeHTML(formatMoney(state, latest))}</strong></span>
    <span>6-Mo Avg: <strong class="money-val">${escapeHTML(formatMoney(state, avg6))}/mo</strong></span>
    <span>6-Mo Total: <strong class="money-val">${escapeHTML(formatMoney(state, total6))}</strong></span>
  `;

  const W = 640;
  const H = 190;
  const padL = 24;
  const padR = 24;
  const padT = 26;
  const padB = 30;
  const cW = W - padL - padR;
  const cH = H - padT - padB;
  const coords = pts.map((p, idx) => ({
    ...p,
    x: padL + (idx / (pts.length - 1)) * cW,
    y: padT + cH - (p.amount / maxV) * cH,
  }));
  const avgY = padT + cH - (avg6 / maxV) * cH;
  const lineD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaD = `${lineD} L ${coords[coords.length - 1].x} ${padT + cH} L ${coords[0].x} ${padT + cH} Z`;
  const dots = coords
    .map(
      (c) => `
      <circle cx="${c.x}" cy="${c.y}" r="4.5" fill="var(--out)" stroke="var(--surface)" stroke-width="2" />
      <text x="${c.x}" y="${c.y - 9}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--text)">${escapeHTML(formatCompact(c.amount))}</text>
      <text x="${c.x}" y="${padT + cH + 18}" text-anchor="middle" font-size="12" fill="var(--text-muted)">${escapeHTML(c.shortLabel)}</text>
    `
    )
    .join('');

  chartEl.innerHTML = `
    <svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="6-month trend for ${escapeHTML(categoryName)}">
      <line x1="${padL}" y1="${avgY}" x2="${W - padR}" y2="${avgY}" stroke="var(--warn)" stroke-dasharray="4 4" />
      <line x1="${padL}" y1="${padT + cH}" x2="${W - padR}" y2="${padT + cH}" stroke="var(--border)" />
      <path d="${areaD}" fill="var(--out)" fill-opacity="0.12" />
      <path d="${lineD}" fill="none" stroke="var(--out)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
      ${dots}
    </svg>
  `;

  const recentCatTxs = state.transactions
    .filter(
      (t) =>
        t.type === 'expense' && txCategorySlices(state, t).some((s) => s.category === categoryName)
    )
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .slice(0, 6);
  txsEl.innerHTML = recentCatTxs.length
    ? recentCatTxs.map((t) => renderTxRowHTML(t, false)).join('')
    : `<div class="empty-state">No entries found for ${escapeHTML(categoryName)}.</div>`;
  openModal('cat-trend-modal');
}
