// @ts-check
/**
 * Offline receipt photo storage using IndexedDB + on-device canvas JPEG compression.
 */

import { RECEIPT_DB_NAME, RECEIPT_STORE } from '../config/constants.js';

function receiptDbOpen() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(RECEIPT_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(RECEIPT_STORE)) db.createObjectStore(RECEIPT_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Save compressed JPEG data URL for a transaction ID.
 * @param {string} txId
 * @param {string} dataUrl
 */
export async function saveReceipt(txId, dataUrl) {
  try {
    const db = await receiptDbOpen();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(RECEIPT_STORE, 'readwrite');
      tx.objectStore(RECEIPT_STORE).put(dataUrl, txId);
      tx.oncomplete = () => resolve(undefined);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // IndexedDB unavailable
  }
}

/**
 * Load compressed JPEG data URL for a transaction ID.
 * @param {string} txId
 * @returns {Promise<string | null>}
 */
export async function getReceipt(txId) {
  try {
    const db = await receiptDbOpen();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(RECEIPT_STORE, 'readonly');
      const req = tx.objectStore(RECEIPT_STORE).get(txId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

/**
 * Delete stored receipt image for a transaction ID.
 * @param {string} txId
 */
export async function deleteReceipt(txId) {
  try {
    const db = await receiptDbOpen();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(RECEIPT_STORE, 'readwrite');
      tx.objectStore(RECEIPT_STORE).delete(txId);
      tx.oncomplete = () => resolve(undefined);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // IndexedDB unavailable
  }
}

/**
 * Delete every stored receipt image.
 * @returns {Promise<boolean>} whether they are really gone
 */
export async function clearReceipts() {
  try {
    const db = await receiptDbOpen();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(RECEIPT_STORE, 'readwrite');
      tx.objectStore(RECEIPT_STORE).clear();
      tx.oncomplete = () => resolve(undefined);
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Resize and compress a local image file to a lightweight JPEG data URL.
 * @param {File} file
 * @param {number} [maxSide=900]
 * @param {number} [quality=0.72]
 * @returns {Promise<string>}
 */
export function compressImageToDataUrl(file, maxSide = 900, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxSide || h > maxSide) {
          if (w >= h) {
            h = Math.round((h * maxSide) / w);
            w = maxSide;
          } else {
            w = Math.round((w * maxSide) / h);
            h = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
