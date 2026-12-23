// @ts-check
/**
 * Centralized application state store (persisted domain state + transient UI state)
 * with pub/sub reactivity and repository-backed persistence.
 */

import { cycleMonthFor, getActiveDateRange, todayISO } from '../domain/dates.js';
import { getPeriodTransactions } from '../domain/ledger.js';
import { LocalStorageRepository } from '../storage/repository.js';

const repo = new LocalStorageRepository();

/** @type {Set<() => void>} */
const listeners = new Set();

export const store = {
  state: repo.load(),
  ui: {
    selectedMonth: todayISO().slice(0, 7),
    periodMode: 'month',
    customRangeStart: '',
    customRangeEnd: '',
    activeTab: 'overview',
    selectedHeatmapDate: '',
    forecastIncludeAvgSpend: false,
    backupNudgeDismissed: false,
    dueBillsDismissed: false,
    txReviewOnly: false,
    txBulkMode: false,
    txBulkSelected: new Set(),
    /** @type {string[]} */
    lastFilteredTxIds: [],
  },

  /** True when the last save did not reach storage, so recent changes exist only in memory. */
  saveFailed: false,

  persist() {
    this.saveFailed = !repo.save(this.state);
    if (typeof document !== 'undefined') {
      document.getElementById('save-failed-banner')?.classList.toggle('hidden', !this.saveFailed);
    }
  },

  /**
   * Persist state and notify all subscribers.
   * @param {boolean} [markDirty=true]
   */
  commit(markDirty = true) {
    if (markDirty && !this.state.isDemo) {
      this.state.unsavedChanges = (Number(this.state.unsavedChanges) || 0) + 1;
    }
    this.persist();
    this.notify();
  },

  /**
   * Persist state without triggering a full re-render.
   * @param {boolean} [markDirty=true]
   */
  saveQuiet(markDirty = true) {
    if (markDirty && !this.state.isDemo) {
      this.state.unsavedChanges = (Number(this.state.unsavedChanges) || 0) + 1;
    }
    this.persist();
  },

  /**
   * Replace entire domain state (e.g. restore backup, load demo, reset empty).
   * @param {any} nextState
   */
  replaceState(nextState) {
    this.state = nextState;
    this.showCycleOf();
    this.persist();
    this.notify();
  },

  /**
   * Adopt changes saved by another tab or window, so this one never overwrites them.
   */
  syncFromStorage() {
    if (this.saveFailed) return; // Unsaved changes here would be lost
    const latest = repo.loadIfChanged();
    if (!latest) return;
    this.state = latest;
    this.notify();
  },

  /** Original text of saved data that could not be fully read. */
  getRecoveryCopies() {
    return repo.getRecoveryCopies();
  },

  clearRecoveryCopies() {
    repo.clearRecoveryCopies();
    this.commit(false);
  },

  /**
   * Subscribe to store updates.
   * @param {() => void} fn
   */
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  /**
   * Month whose cycle contains a date, today by default. Use this for `ui.selectedMonth`.
   * @param {string} [dateStr]
   */
  cycleMonth(dateStr = todayISO()) {
    return cycleMonthFor(dateStr, this.state.paydayStartDay || 1);
  },

  /** Move the view to the cycle that contains a date, unless it shows all time. */
  showCycleOf(dateStr = todayISO()) {
    if (this.ui.selectedMonth !== 'ALL') this.ui.selectedMonth = this.cycleMonth(dateStr);
  },

  notify() {
    listeners.forEach((fn) => fn());
  },

  getActiveRange() {
    return getActiveDateRange({
      periodMode: this.ui.periodMode,
      selectedMonth: this.ui.selectedMonth,
      customRangeStart: this.ui.customRangeStart,
      customRangeEnd: this.ui.customRangeEnd,
      paydayStartDay: this.state.paydayStartDay || 1,
    });
  },

  getPeriodTxs() {
    return getPeriodTransactions(this.state, {
      periodMode: this.ui.periodMode,
      selectedMonth: this.ui.selectedMonth,
      customRangeStart: this.ui.customRangeStart,
      customRangeEnd: this.ui.customRangeEnd,
    });
  },
};

store.showCycleOf(); // the payday setting is only known once the state is loaded
