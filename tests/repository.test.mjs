import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { LocalStorageRepository } from '../src/storage/repository.js';
import { buildEmptyState } from '../src/storage/schema.js';

/** Minimal in-memory localStorage shared by every "tab" in a test. */
class MemoryStorage {
  constructor() {
    this.map = new Map();
    this.full = false;
  }
  get length() {
    return this.map.size;
  }
  key(i) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    if (this.full) throw new Error('QuotaExceededError');
    this.map.set(k, String(v));
  }
  removeItem(k) {
    this.map.delete(k);
  }
}

const KEY = 'test_state';
const tx = (id, extra = {}) => ({
  id,
  type: 'expense',
  amount: 100,
  date: '2026-12-20',
  walletId: 'w_cash',
  category: 'Groceries',
  note: id,
  tags: [],
  ...extra,
});

beforeEach(() => {
  globalThis.localStorage = new MemoryStorage();
});

describe('Repository — damaged data', () => {
  it('keeps every readable entry when one is damaged, plus the original', () => {
    const state = buildEmptyState();
    state.transactions = [tx('a'), null, tx('b')];
    const raw = JSON.stringify(state);
    localStorage.setItem(KEY, raw);

    const repo = new LocalStorageRepository(KEY);
    const loaded = repo.load();
    assert.equal(loaded.isDemo, false);
    assert.deepEqual(
      loaded.transactions.map((t) => t.id),
      ['a', 'b']
    );
    assert.deepEqual(repo.getRecoveryCopies(), [raw]);
  });

  it('sets unreadable data aside instead of replacing it with the demo', () => {
    localStorage.setItem(KEY, '{"wallets":[{"id":"w_ca');
    const repo = new LocalStorageRepository(KEY);
    const loaded = repo.load();
    assert.equal(loaded.isDemo, false);
    assert.equal(loaded.transactions.length, 0);

    repo.save(loaded);
    assert.deepEqual(repo.getRecoveryCopies(), ['{"wallets":[{"id":"w_ca']);
    repo.clearRecoveryCopies();
    assert.deepEqual(repo.getRecoveryCopies(), []);
  });

  it('refuses to save over unreadable data when no copy could be kept', () => {
    localStorage.setItem(KEY, 'broken');
    localStorage.full = true;
    const repo = new LocalStorageRepository(KEY);
    const loaded = repo.load();
    localStorage.full = false;
    repo.save(loaded);
    assert.equal(localStorage.getItem(KEY), 'broken');
    assert.deepEqual(repo.getRecoveryCopies(), ['broken']);
  });
});

describe('Repository — full storage', () => {
  it('reports whether a save was really stored', () => {
    const repo = new LocalStorageRepository(KEY);
    const state = repo.load();
    assert.equal(repo.save(state), true);
    localStorage.full = true;
    assert.equal(repo.save(state), false);
  });
});

describe('Repository — several open tabs', () => {
  it('picks up what another tab saved, and only once', () => {
    localStorage.setItem(KEY, JSON.stringify(buildEmptyState()));
    const tabA = new LocalStorageRepository(KEY);
    const tabB = new LocalStorageRepository(KEY);
    const stateA = tabA.load();
    tabB.load();

    stateA.transactions.push(tx('from-a'));
    tabA.save(stateA);
    assert.equal(tabA.loadIfChanged(), null);

    const synced = tabB.loadIfChanged();
    assert.deepEqual(
      synced.transactions.map((t) => t.id),
      ['from-a']
    );
    assert.equal(tabB.loadIfChanged(), null);
  });
});
