// @ts-check
/**
 * Pluggable persistence repository (localStorage adapter today; swappable for IndexedDB/Cloud later).
 */

import { STORAGE_KEY } from '../config/constants.js';
import { buildSampleState, migrateState } from './schema.js';

export class LocalStorageRepository {
  /**
   * @param {string} [storageKey]
   */
  constructor(storageKey = STORAGE_KEY) {
    this.storageKey = storageKey;
  }

  load() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) {
        const sample = buildSampleState();
        this.save(sample);
        return sample;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.wallets)) throw new Error('Invalid state');
      return migrateState(parsed);
    } catch {
      const sample = buildSampleState();
      this.save(sample);
      return sample;
    }
  }

  /**
   * @param {any} state
   */
  save(state) {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(state));
    } catch {
      // Storage quota or private-mode restriction
    }
  }
}
