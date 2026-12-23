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
    /** Raw JSON this tab last read or wrote, used to spot changes made by another tab. */
    this.lastRaw = '';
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
      const state = migrateState(parsed);
      this.lastRaw = raw;
      return state;
    } catch {
      const sample = buildSampleState();
      this.save(sample);
      return sample;
    }
  }

  /**
   * State saved by another tab or window since this one last read or wrote, or null if unchanged.
   * @returns {any | null}
   */
  loadIfChanged() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw || raw === this.lastRaw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.wallets)) return null;
      const state = migrateState(parsed);
      this.lastRaw = raw;
      return state;
    } catch {
      return null;
    }
  }

  /**
   * @param {any} state
   */
  save(state) {
    try {
      const raw = JSON.stringify(state);
      localStorage.setItem(this.storageKey, raw);
      this.lastRaw = raw;
    } catch {
      // Storage quota or private-mode restriction
    }
  }
}
