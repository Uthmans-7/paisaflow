// @ts-check
/**
 * Pure date, calendar, payday cycle, and ID helpers.
 */

export const uid = () =>
  'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);

/**
 * Format a Date instance into YYYY-MM-DD in local time.
 * @param {Date} d
 * @returns {string}
 */
export function isoFromDateObj(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Whole days from one ISO date to another.
 * @param {string} fromIso
 * @param {string} toIso
 * @returns {number}
 */
export function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 86400000);
}

/**
 * Move an ISO date by whole days.
 * @param {string} iso
 * @param {number} days
 * @returns {string}
 */
export function addDays(iso, days) {
  return new Date(Date.parse(iso) + days * 86400000).toISOString().slice(0, 10);
}

/**
 * Today's date in YYYY-MM-DD format.
 * @param {Date} [now]
 * @returns {string}
 */
export function todayISO(now = new Date()) {
  return isoFromDateObj(now);
}

/**
 * Extract YYYY-MM month key from an ISO date string.
 * @param {string} [dateStr]
 * @returns {string}
 */
export function monthKeyFromDate(dateStr) {
  return dateStr ? dateStr.slice(0, 7) : todayISO().slice(0, 7);
}

/**
 * Format YYYY-MM (or 'ALL') as a short human label like "Dec 2026".
 * @param {string} ym
 * @returns {string}
 */
export function formatMonthLabel(ym) {
  if (ym === 'ALL') return 'All Time';
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

/**
 * Format YYYY-MM-DD as a friendly heading like "Wed, Dec 23".
 * @param {string} iso
 * @returns {string}
 */
export function formatDateHeading(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Shift a YYYY-MM month key by delta months.
 * @param {string} ym
 * @param {number} delta
 * @returns {string}
 */
export function shiftMonth(ym, delta) {
  const base = ym === 'ALL' ? todayISO().slice(0, 7) : ym;
  const [y, m] = base.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Compute start/end ISO date bounds for a month or custom payday cycle.
 * @param {string} ym
 * @param {number} [paydayStart=1]
 * @returns {{ start: string, end: string, label: string }}
 */
export function getMonthCycleBounds(ym, paydayStart = 1) {
  const [y, m] = ym.split('-').map(Number);
  if (paydayStart <= 1) {
    const lastDay = new Date(y, m, 0).getDate();
    return {
      start: `${ym}-01`,
      end: `${ym}-${String(lastDay).padStart(2, '0')}`,
      label: formatMonthLabel(ym),
    };
  }
  const prevYm = shiftMonth(ym, -1);
  const [py, pm] = prevYm.split('-').map(Number);
  const prevLastDay = new Date(py, pm, 0).getDate();
  const sDay = Math.min(paydayStart, prevLastDay);
  const startDate = new Date(py, pm - 1, sDay);
  const endDate = new Date(y, m - 1, paydayStart - 1);
  const fmtShort = (dt) => dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return {
    start: isoFromDateObj(startDate),
    end: isoFromDateObj(endDate),
    label: `${fmtShort(startDate)} – ${fmtShort(endDate)}`,
  };
}

/**
 * The month whose payday cycle contains a date. With payday on the 25th, 26 Dec belongs to
 * the January cycle (25 Dec to 24 Jan).
 * @param {string} dateStr
 * @param {number} [paydayStart=1]
 * @returns {string}
 */
export function cycleMonthFor(dateStr, paydayStart = 1) {
  const ym = monthKeyFromDate(dateStr);
  return paydayStart > 1 && Number(dateStr.slice(8, 10)) >= paydayStart ? shiftMonth(ym, 1) : ym;
}

/**
 * The calendar month in which a day of the month falls within a payday cycle.
 * @param {string} cycleYm
 * @param {number} day
 * @param {number} [paydayStart=1]
 * @returns {string}
 */
export function calendarMonthInCycle(cycleYm, day, paydayStart = 1) {
  return paydayStart > 1 && day >= paydayStart ? shiftMonth(cycleYm, -1) : cycleYm;
}

/**
 * Resolve active UI period mode into concrete ISO date range and display label.
 * @param {{ periodMode: string, selectedMonth: string, customRangeStart?: string, customRangeEnd?: string, paydayStartDay?: number, now?: Date }} opts
 * @returns {{ mode: string, start: string | null, end: string | null, label: string }}
 */
export function getActiveDateRange({
  periodMode,
  selectedMonth,
  customRangeStart = '',
  customRangeEnd = '',
  paydayStartDay = 1,
  now = new Date(),
}) {
  if (periodMode === 'all' || selectedMonth === 'ALL') {
    return { mode: 'all', start: null, end: null, label: 'All Time' };
  }
  const today = isoFromDateObj(now);
  if (periodMode === '30d') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
    return { mode: '30d', start: isoFromDateObj(start), end: today, label: 'Last 30 Days' };
  }
  if (periodMode === '90d') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 89);
    return { mode: '90d', start: isoFromDateObj(start), end: today, label: 'Last 90 Days' };
  }
  if (periodMode === 'ytd') {
    return {
      mode: 'ytd',
      start: `${now.getFullYear()}-01-01`,
      end: today,
      label: `YTD ${now.getFullYear()}`,
    };
  }
  if (periodMode === 'custom' && customRangeStart && customRangeEnd) {
    return {
      mode: 'custom',
      start: customRangeStart,
      end: customRangeEnd,
      label: `${customRangeStart.slice(5)} → ${customRangeEnd.slice(5)}`,
    };
  }
  const ym = selectedMonth === 'ALL' ? today.slice(0, 7) : selectedMonth;
  return { mode: 'month', ...getMonthCycleBounds(ym, paydayStartDay) };
}
