import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { SCHEMA_VERSION } from '../src/config/constants.js';
import {
  decryptBlobToState,
  encryptStateToBlob,
  hashPin,
  pinWaitMs,
} from '../src/storage/crypto.js';
import { computeWalletBalances } from '../src/domain/ledger.js';
import {
  buildEmptyState,
  buildSampleState,
  countOwnRows,
  migrateState,
  removeSampleData,
} from '../src/storage/schema.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('Storage: Schema Migrations & AES-256-GCM Vault', () => {
  it('migrates legacy v1 state safely without data loss', () => {
    const legacy = {
      currency: 'PKR',
      wallets: [{ id: 'w1', name: 'Cash', type: 'Cash', openingBalance: 5000 }],
      transactions: [
        {
          id: 't1',
          type: 'expense',
          amount: 250,
          date: '2026-12-01',
          walletId: 'w1',
          category: 'Food & Dining',
        },
      ],
      ious: [{ id: 'i1', direction: 'lent', person: 'Bilal', amount: 3000, settled: true }],
      bills: [
        {
          id: 'b1',
          title: 'Internet',
          type: 'expense',
          amount: 4500,
          dueDay: 10,
          walletId: 'w1',
          category: 'Bills & Utilities',
        },
      ],
    };
    const migrated = migrateState(legacy);
    assert.equal(migrated.schemaVersion, SCHEMA_VERSION);
    assert.equal(migrated.wallets[0].currency, 'PKR');
    assert.deepEqual(migrated.transactions[0].tags, []);
    assert.equal(migrated.ious[0].paidAmount, 3000);
    assert.equal(migrated.bills[0].cycle, 'monthly');
    assert.equal(migrated.bills[0].priceHistory.length, 1);
  });

  it('hashes 4-digit PINs deterministically via SHA-256', async () => {
    const h1 = await hashPin('1234');
    const h2 = await hashPin('1234');
    const h3 = await hashPin('4321');
    assert.equal(h1.length, 64);
    assert.equal(h1, h2);
    assert.notEqual(h1, h3);
  });

  it('encrypts and decrypts state with AES-256-GCM and rejects wrong passphrases', async () => {
    const state = buildEmptyState('PKR');
    state.transactions.push({
      id: 'tx_secret',
      type: 'transfer',
      amount: 50,
      toAmount: 13650,
      date: '2026-12-22',
      walletId: 'w_bank',
      toWalletId: 'w_cash',
      category: 'Transfer',
      note: 'FX transfer',
      tags: ['fx'],
    });
    const blob = await encryptStateToBlob(state, 'strong-pass-2026');
    const envelope = JSON.parse(blob);
    assert.equal(envelope.format, 'paisaflow-encrypted-v1');
    assert.equal(envelope.alg, 'AES-256-GCM');

    const restored = await decryptBlobToState(blob, 'strong-pass-2026');
    assert.equal(restored.transactions[0].toAmount, 13650);
    assert.equal(restored.schemaVersion, SCHEMA_VERSION);

    await assert.rejects(() => decryptBlobToState(blob, 'wrong-passphrase'));
  });
});

describe('App Integrity: DOM IDs & Offline Service Worker Assets', () => {
  it('verifies every getElementById() call in src/ matches an id in index.html', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));

    const jsFiles = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.js')) jsFiles.push(full);
      }
    };
    walk(path.join(ROOT, 'src'));

    const missing = [];
    for (const file of jsFiles) {
      const code = fs.readFileSync(file, 'utf8');
      for (const m of code.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)) {
        if (!htmlIds.has(m[1])) missing.push(`${path.relative(ROOT, file)} -> #${m[1]}`);
      }
    }
    assert.deepEqual(missing, []);
  });

  it('verifies every file in sw.js CORE_ASSETS exists on disk and caches every src/ module', () => {
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const listBlock = sw.match(/CORE_ASSETS\s*=\s*\[([\s\S]*?)\]/)?.[1] || '';
    const assets = [...listBlock.matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
    assert.ok(assets.length > 20);
    const missing = assets.filter((rel) => {
      if (rel === './') return false;
      return !fs.existsSync(path.join(ROOT, rel.replace(/^\.\//, '')));
    });
    assert.deepEqual(missing, []);

    const assetSet = new Set(assets);
    const uncachedModules = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.js')) {
          const rel = './' + path.relative(ROOT, full).replace(/\\/g, '/');
          if (!assetSet.has(rel)) uncachedModules.push(rel);
        }
      }
    };
    walk(path.join(ROOT, 'src'));
    assert.deepEqual(uncachedModules, []);
  });

  it('verifies all number inputs in index.html set inputmode for mobile keyboards', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const bad = [];
    for (const m of html.matchAll(/<input\b[^>]*\btype="number"[^>]*>/g)) {
      if (!/\binputmode="(decimal|numeric)"/.test(m[0])) bad.push(m[0]);
    }
    assert.deepEqual(bad, []);
  });

  it('detects iOS Safari (non-standalone) accurately for install guidance', async () => {
    const { isIosSafariNotInstalled } = await import('../src/ui/mobile.js');
    const iosSafari =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
    const iosChrome =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/119.0.0.0 Mobile/15E148 Safari/604.1';
    const androidChrome =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

    assert.equal(isIosSafariNotInstalled(iosSafari, false), true);
    assert.equal(isIosSafariNotInstalled(iosSafari, true), false);
    assert.equal(isIosSafariNotInstalled(iosChrome, false), false);
    assert.equal(isIosSafariNotInstalled(androidChrome, false), false);
  });
});

describe('PIN guesses', () => {
  it('waits longer after each wrong PIN from the 5th on', () => {
    assert.deepEqual(
      [0, 4, 5, 6, 7, 10, 500].map((n) => pinWaitMs(n) / 1000),
      [0, 0, 30, 60, 120, 900, 900]
    );
  });
});

describe('Changed backup files', () => {
  it('keeps code out of the number fields and settings', () => {
    const code = '5"><img src=x onerror=alert(1)>';
    const s = migrateState({
      wallets: [{ id: 'w', name: 'Cash', openingBalance: code }],
      transactions: [
        { id: 't', type: 'expense', amount: '250.5', splits: [{ category: 'Food', amount: code }] },
      ],
      bills: [{ id: 'b', dueDay: code, amount: code, priceHistory: [{ date: '', amount: code }] }],
      currency: code,
      theme: code,
    });
    assert.equal(s.transactions[0].amount, 250.5);
    assert.equal(s.bills[0].dueDay, 1);
    assert.equal(s.currency, 'PKR');
    assert.ok(!JSON.stringify(s).includes('onerror'));
  });
});

describe('Zakat nisab default', () => {
  const nisab = (raw) => migrateState({ wallets: [], ...raw }).zakatNisab;
  it('replaces the old default once and keeps a value the user chose', () => {
    assert.equal(nisab({ schemaVersion: 2, zakatNisab: 180000 }), 503529);
    assert.equal(nisab({ schemaVersion: 2, zakatNisab: 175000 }), 175000);
    assert.equal(nisab({ schemaVersion: SCHEMA_VERSION, zakatNisab: 180000 }), 180000);
  });
  it('is converted for another main currency', () => {
    assert.equal(buildEmptyState('USD').zakatNisab, 1811.26);
  });
});

describe('Sample data', () => {
  it('leaves money in every wallet', () => {
    for (const { wallet, balance } of Object.values(computeWalletBalances(buildSampleState()))) {
      assert.ok(balance > 0, `${wallet.name}: ${balance}`);
    }
  });

  const tx = { id: 'mine', type: 'expense', amount: 300, walletId: 'w_cash', category: 'Tea' };

  it('goes away without the entries the user added', () => {
    const demo = buildSampleState();
    demo.transactions.push(tx);
    demo.budgets.Tea = { limit: 900, rollover: false };
    demo.pinHash = 'hash';
    assert.equal(countOwnRows(demo), 1);
    const s = removeSampleData(demo);
    assert.deepEqual(s.transactions, [tx]);
    assert.deepEqual(Object.keys(s.budgets), ['Tea']);
    assert.deepEqual(
      s.wallets.map((w) => [w.id, w.openingBalance]),
      [['w_cash', 0]]
    );
    assert.deepEqual([s.bills, s.goals, s.isDemo, s.pinHash], [[], [], false, 'hash']);
  });

  it('keeps the balance of a wallet the user corrected', () => {
    const demo = buildSampleState();
    demo.transactions.push(tx);
    const cash = demo.wallets.find((w) => w.id === 'w_cash');
    cash.openingBalance += 5000;
    const shown = computeWalletBalances(demo).w_cash.balance;
    assert.equal(computeWalletBalances(removeSampleData(demo)).w_cash.balance, shown);
  });

  it('leaves Cash and Bank when the user added nothing', () => {
    const s = removeSampleData(buildSampleState());
    assert.deepEqual(s.wallets, buildEmptyState().wallets);
  });

  it('can tell the user entries apart in sample data saved by an older version', () => {
    const old = buildSampleState();
    delete old.demoIds;
    old.transactions.push({ ...tx, id: 'id_abc12345_xyz' });
    assert.equal(countOwnRows(migrateState(old)), 1);
  });
});
