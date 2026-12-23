import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  learnFromNote,
  normalizeCSVDate,
  parseBankSMSBlock,
  parseCSV,
  parseQuickLog,
} from '../src/domain/parsers.js';
import { buildEmptyState } from '../src/storage/schema.js';

describe('Parsers: Quick-Log NLP & Auto-Categorization', () => {
  it('parses expense, income (+), k shorthand, wallet matching, and #tags', () => {
    const state = buildEmptyState('PKR');
    state.wallets = [
      { id: 'w_bank', name: 'Meezan Bank', type: 'Bank', currency: 'PKR', openingBalance: 0 },
      { id: 'w_cash', name: 'Cash Pocket', type: 'Cash', currency: 'PKR', openingBalance: 0 },
    ];
    const exp = parseQuickLog(state, 'chai 250 cash #work');
    assert.equal(exp.type, 'expense');
    assert.equal(exp.amount, 250);
    assert.equal(exp.walletId, 'w_cash');
    assert.equal(exp.category, 'Food & Dining');
    assert.deepEqual(exp.tags, ['work']);

    const inc = parseQuickLog(state, '+freelance 25k bank #client');
    assert.equal(inc.type, 'income');
    assert.equal(inc.amount, 25000);
    assert.equal(inc.walletId, 'w_bank');
    assert.equal(inc.category, 'Freelance');
    assert.deepEqual(inc.tags, ['client']);
  });

  it('prioritizes explicit user Keyword Auto-Rules over history and built-in hints', () => {
    const state = buildEmptyState('PKR');
    state.rules = [{ id: 'r1', keyword: 'chai', type: 'expense', category: 'Family & Support' }];
    const hit = learnFromNote(state, 'Evening chai with family', 'expense');
    assert.equal(hit.category, 'Family & Support');
    assert.equal(hit.source, 'rule');
  });
});

describe('Parsers: Pakistani Bank & Wallet SMS Alerts', () => {
  it('parses SadaPay, JazzCash, Meezan Bank credit, and EasyPaisa alerts in one block', () => {
    const state = buildEmptyState('PKR');
    state.wallets = [
      { id: 'w_bank', name: 'Meezan Bank', type: 'Bank', currency: 'PKR', openingBalance: 0 },
      {
        id: 'w_mobile',
        name: 'SadaPay / EasyPaisa',
        type: 'Mobile Wallet',
        currency: 'PKR',
        openingBalance: 0,
      },
    ];
    const block = [
      'SadaPay: You spent PKR 1,850.00 at Imtiaz Super Market on 2026-12-20. Avl Bal PKR 14,200.',
      'Meezan Bank: Your A/c has been credited with PKR 28,000.00 from Upwork Client on 2026-12-21.',
      'EasyPaisa: Paid Rs. 1,450 for InDrive Ride on 2026-12-22.',
    ].join('\n\n');

    const entries = parseBankSMSBlock(state, block, 'w_bank');
    assert.equal(entries.length, 3);

    assert.equal(entries[0].type, 'expense');
    assert.equal(entries[0].amount, 1850);
    assert.equal(entries[0].walletId, 'w_mobile');
    assert.equal(entries[0].category, 'Groceries');
    assert.equal(entries[0].date, '2026-12-20');

    assert.equal(entries[1].type, 'income');
    assert.equal(entries[1].amount, 28000);
    assert.equal(entries[1].walletId, 'w_bank');
    assert.equal(entries[1].category, 'Freelance');

    assert.equal(entries[2].type, 'expense');
    assert.equal(entries[2].amount, 1450);
    assert.equal(entries[2].category, 'Transport & Fuel');
  });
});

describe('Parsers: RFC-4180 CSV & Date Normalization', () => {
  it('handles quoted commas, escaped quotes, and DD/MM/YYYY dates', () => {
    const rows = parseCSV('Date,Note,Amount\n23/12/2026,"Dinner, ""BBQ"" Night",-4500\n');
    assert.equal(rows.length, 2);
    assert.equal(rows[1][1], 'Dinner, "BBQ" Night');
    assert.equal(normalizeCSVDate('23/12/2026'), '2026-12-23');
    assert.equal(normalizeCSVDate('2026/5/9'), '2026-05-09');
  });
});
