// @ts-check
/**
 * Phone back button and back gesture support. Each layer on top of the Flow tab (another tab,
 * then every open modal) gets one browser history entry, so going back closes the top layer
 * and only leaves the app from the Flow tab.
 */

import { store } from '../state/store.js';
import { closeModal, getOpenModals, onModalsChange } from './dom.js';

let scheduled = false;
let traversing = false;
let traverseTimer = 0;

/** @returns {number} layers the current history entry stands for */
const entryDepth = () => Number(window.history.state?.depth) || 0;

const layerCount = () => getOpenModals().length + (store.ui.activeTab === 'overview' ? 0 : 1);

/**
 * Close the top layer.
 * @returns {boolean} false if it had to stay open
 */
function dismissTopLayer() {
  const modal = getOpenModals().at(-1);
  if (modal) {
    closeModal(modal);
    return true;
  }
  /** @type {HTMLElement | null} */ (
    document.querySelector('.tab-btn[data-tab="overview"]')
  )?.click();
  return true;
}

/** Add or drop history entries until they match what is on screen. */
function syncHistory() {
  if (traversing) return; // the popstate that is on its way calls this again
  const layers = layerCount();
  const depth = entryDepth();
  for (let d = depth + 1; d <= layers; d++) window.history.pushState({ depth: d }, '');
  if (depth > layers) {
    traversing = true;
    traverseTimer = window.setTimeout(endTraverse, 1000);
    window.history.go(layers - depth);
  }
}

function endTraverse() {
  clearTimeout(traverseTimer);
  traversing = false;
  syncHistory();
}

/** Sync once the current event handler is done, so closing one modal to open another costs nothing. */
export function scheduleHistorySync() {
  if (scheduled) return;
  scheduled = true;
  Promise.resolve().then(() => {
    scheduled = false;
    syncHistory();
  });
}

export function bindBackNavigation() {
  onModalsChange(scheduleHistorySync);
  window.addEventListener('popstate', () => {
    if (traversing) {
      endTraverse();
      return;
    }
    while (layerCount() > entryDepth() && dismissTopLayer());
    scheduleHistorySync();
  });
  scheduleHistorySync(); // a reload keeps the old entry but starts on the Flow tab
}
