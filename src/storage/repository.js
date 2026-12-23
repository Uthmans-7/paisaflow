// @ts-check
/**
 * Pluggable persistence repository (localStorage adapter today; swappable for IndexedDB/Cloud later).
 */

import { STORAGE_KEY } from '../config/constants.js';
import { buildEmptyState, buildSampleState, hasDamagedRows, migrateState } from './schema.js';

const RECOVERY_SUFFIX = '_recovery_';

export class LocalStorageRepository {
  /**
   * @param {string} [storageKey]
   */
  constructor(storageKey = STORAGE_KEY) {
    this.storageKey = storageKey;
    /** Raw JSON this tab last read or wrote, used to spot changes made by another tab. */
    this.lastRaw = '';
    /** True while unreadable data is still in place and must not be overwritten. */
    this.readOnly = false;
  }

  load() {
    let raw = null;
    try {
      raw = localStorage.getItem(this.storageKey);
    } catch {
      // Storage blocked by the browser: run in memory only
    }
    if (!raw) {
      const sample = buildSampleState();
      this.save(sample);
      return sample;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.wallets)) throw new Error('Invalid state');
      // Damaged rows are skipped by the migration, so keep the original before that happens
      if (hasDamagedRows(parsed)) this.keepRecoveryCopy(raw);
      const state = migrateState(parsed);
      this.lastRaw = raw;
      return state;
    } catch {
      // Never overwrite data we could not read: set it aside, and refuse to save if that fails
      this.readOnly = !this.keepRecoveryCopy(raw);
      this.lastRaw = raw;
      return buildEmptyState();
    }
  }

  /**
   * Set unreadable saved data aside under its own key.
   * @param {string} raw
   * @returns {boolean} whether a copy is safely stored
   */
  keepRecoveryCopy(raw) {
    try {
      if (this.recoveryKeys().some((k) => localStorage.getItem(k) === raw)) return true;
      localStorage.setItem(`${this.storageKey}${RECOVERY_SUFFIX}${Date.now()}`, raw);
      return true;
    } catch {
      return false;
    }
  }

  /** @returns {string[]} */
  recoveryKeys() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(this.storageKey + RECOVERY_SUFFIX)) keys.push(k);
    }
    return keys.sort();
  }

  /**
   * Original text of saved data that could not be fully read, newest last.
   * @returns {string[]}
   */
  getRecoveryCopies() {
    try {
      const copies = this.recoveryKeys().map((k) => localStorage.getItem(k) || '');
      if (this.readOnly) copies.push(this.lastRaw);
      return copies;
    } catch {
      return [];
    }
  }

  clearRecoveryCopies() {
    this.recoveryKeys().forEach((k) => localStorage.removeItem(k));
    this.readOnly = false;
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
   * @returns {boolean} whether the state was really stored
   */
  save(state) {
    if (this.readOnly) return false;
    try {
      const raw = JSON.stringify(state);
      localStorage.setItem(this.storageKey, raw);
      this.lastRaw = raw;
      return true;
    } catch {
      // Storage quota or private-mode restriction
      return false;
    }
  }
}
