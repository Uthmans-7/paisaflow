// @ts-check
/**
 * Mobile-native interactions & PWA polish:
 * - Touch swipe-left on transaction rows to reveal Duplicate / Delete actions (with Undo)
 * - Touch swipe-down on bottom-sheet modal headers to dismiss
 * - iOS Safari "Add to Home Screen" guide banner
 * - Dynamic <meta name="theme-color"> sync for light/dark status bar
 * - Chart horizontal scroll hint fade-out
 */

import { deleteTransactionWithUndo, duplicateTransaction, requestCloseModal } from './dom.js';

const IOS_TIP_KEY = 'paisaflow_ios_tip_dismissed';
const SWIPE_ACTION_WIDTH = 136;

/**
 * Sync the browser/PWA status bar color with the active light/dark theme.
 * @param {string} [theme='light']
 */
export function syncThemeColorMeta(theme = 'light') {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#16181d' : '#f6f4ef');
  }
}

/**
 * Detect iOS Safari when not already installed as a standalone Home Screen app.
 * @param {string} [userAgent]
 * @param {boolean} [isStandalone]
 * @returns {boolean}
 */
export function isIosSafariNotInstalled(
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  isStandalone = typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)')?.matches ||
      /** @type {any} */ (navigator)?.standalone === true)
) {
  const isIOS = /iPhone|iPad|iPod/i.test(userAgent);
  const isSafari = /Safari/i.test(userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(userAgent);
  return isIOS && isSafari && !isStandalone;
}

/**
 * Close any currently open swipeable row except an optional one.
 * @param {Element | null} [exceptWrap=null]
 */
function closeOpenSwipeRows(exceptWrap = null) {
  document.querySelectorAll('.tx-swipe-wrap.swipe-open').forEach((wrap) => {
    if (wrap === exceptWrap) return;
    wrap.classList.remove('swipe-open');
    const row = /** @type {HTMLElement | null} */ (wrap.querySelector(':scope > .tx-row'));
    if (row) row.style.transform = '';
  });
}

function bindSwipeableRows() {
  /** @type {HTMLElement | null} */
  let activeWrap = null;
  /** @type {HTMLElement | null} */
  let activeRow = null;
  let startX = 0;
  let startY = 0;
  let baseOffset = 0;
  let currentOffset = 0;
  let lockedHorizontal = false;
  let lockedVertical = false;
  let suppressNextClickUntil = 0;

  document.addEventListener(
    'touchstart',
    (e) => {
      const target = /** @type {HTMLElement} */ (e.target);
      const wrap = /** @type {HTMLElement | null} */ (target.closest('.tx-swipe-wrap'));
      if (!wrap || target.closest('.tx-swipe-actions')) return;
      const row = /** @type {HTMLElement | null} */ (wrap.querySelector(':scope > .tx-row'));
      if (!row || e.touches.length !== 1) return;

      closeOpenSwipeRows(wrap);
      activeWrap = wrap;
      activeRow = row;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      baseOffset = wrap.classList.contains('swipe-open') ? -SWIPE_ACTION_WIDTH : 0;
      currentOffset = baseOffset;
      lockedHorizontal = false;
      lockedVertical = false;
    },
    { passive: true }
  );

  document.addEventListener(
    'touchmove',
    (e) => {
      if (!activeWrap || !activeRow || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;

      if (!lockedHorizontal && !lockedVertical) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          lockedVertical = true;
          return;
        }
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
          lockedHorizontal = true;
          activeWrap.classList.add('swiping');
        } else {
          return;
        }
      }
      if (!lockedHorizontal) return;

      currentOffset = Math.max(-SWIPE_ACTION_WIDTH, Math.min(0, baseOffset + dx));
      activeRow.style.transform = `translate3d(${currentOffset}px, 0, 0)`;
    },
    { passive: true }
  );

  const finishSwipe = () => {
    if (!activeWrap || !activeRow) return;
    activeWrap.classList.remove('swiping');
    if (lockedHorizontal) {
      const shouldOpen = currentOffset < -SWIPE_ACTION_WIDTH * 0.42;
      activeWrap.classList.toggle('swipe-open', shouldOpen);
      activeRow.style.transform = shouldOpen ? `translate3d(-${SWIPE_ACTION_WIDTH}px, 0, 0)` : '';
      suppressNextClickUntil = Date.now() + 260;
    }
    activeWrap = null;
    activeRow = null;
    lockedHorizontal = false;
    lockedVertical = false;
  };

  document.addEventListener('touchend', finishSwipe, { passive: true });
  document.addEventListener('touchcancel', finishSwipe, { passive: true });

  // Capture click to prevent accidental modal open right after a swipe gesture
  document.addEventListener(
    'click',
    (e) => {
      const target = /** @type {HTMLElement} */ (e.target);

      const dupBtn = target.closest('[data-swipe-dup]');
      if (dupBtn) {
        e.stopPropagation();
        closeOpenSwipeRows();
        duplicateTransaction(dupBtn.getAttribute('data-swipe-dup') || '');
        return;
      }

      const delBtn = target.closest('[data-swipe-del]');
      if (delBtn) {
        e.stopPropagation();
        closeOpenSwipeRows();
        deleteTransactionWithUndo(delBtn.getAttribute('data-swipe-del') || '');
        return;
      }

      if (Date.now() < suppressNextClickUntil) {
        e.stopPropagation();
        e.preventDefault();
        return;
      }

      if (!target.closest('.tx-swipe-wrap.swipe-open')) {
        closeOpenSwipeRows();
      }
    },
    true
  );
}

function bindBottomSheetDismiss() {
  /** @type {HTMLElement | null} */
  let sheetCard = null;
  /** @type {HTMLElement | null} */
  let backdrop = null;
  let startY = 0;
  let deltaY = 0;

  document.addEventListener(
    'touchstart',
    (e) => {
      if (window.innerWidth > 720 || e.touches.length !== 1) return;
      const target = /** @type {HTMLElement} */ (e.target);
      const header = target.closest('.modal-header');
      if (!header) return;
      sheetCard = /** @type {HTMLElement | null} */ (header.closest('.modal-card'));
      backdrop = /** @type {HTMLElement | null} */ (header.closest('.modal-backdrop'));
      if (!sheetCard || !backdrop) return;
      startY = e.touches[0].clientY;
      deltaY = 0;
      sheetCard.style.transition = 'none';
    },
    { passive: true }
  );

  document.addEventListener(
    'touchmove',
    (e) => {
      if (!sheetCard || e.touches.length !== 1) return;
      deltaY = Math.max(0, e.touches[0].clientY - startY);
      if (deltaY > 4) {
        sheetCard.style.transform = `translate3d(0, ${deltaY}px, 0)`;
      }
    },
    { passive: true }
  );

  const endSheetDrag = () => {
    if (!sheetCard || !backdrop) return;
    sheetCard.style.transition = '';
    sheetCard.style.transform = '';
    if (deltaY > 88) requestCloseModal(backdrop.id);
    sheetCard = null;
    backdrop = null;
    deltaY = 0;
  };

  document.addEventListener('touchend', endSheetDrag, { passive: true });
  document.addEventListener('touchcancel', endSheetDrag, { passive: true });
}

function bindIosInstallBanner() {
  const banner = document.getElementById('ios-install-banner');
  const dismissBtn = document.getElementById('ios-install-dismiss-btn');
  if (!banner) return;

  let dismissed = false;
  try {
    dismissed = localStorage.getItem(IOS_TIP_KEY) === '1';
  } catch {
    dismissed = false;
  }

  if (!dismissed && isIosSafariNotInstalled()) {
    banner.classList.remove('hidden');
  }

  dismissBtn?.addEventListener('click', () => {
    banner.classList.add('hidden');
    try {
      localStorage.setItem(IOS_TIP_KEY, '1');
    } catch {
      // Ignore storage error
    }
  });
}

function bindChartScrollHints() {
  document.querySelectorAll('.chart-scroll-shell .flow-diagram-wrap').forEach((el) => {
    el.addEventListener(
      'scroll',
      () => {
        if (el.scrollLeft > 12) {
          el.closest('.chart-scroll-shell')?.classList.add('scrolled');
        }
      },
      { passive: true }
    );
  });
}

/**
 * Initialize all Phase 2 mobile-native enhancements.
 */
export function bindMobileExperience() {
  bindSwipeableRows();
  bindBottomSheetDismiss();
  bindIosInstallBanner();
  bindChartScrollHints();
}
