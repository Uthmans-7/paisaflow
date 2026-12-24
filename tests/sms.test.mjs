import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseBankSMSBlock } from '../src/domain/parsers.js';
import { buildEmptyState } from '../src/storage/schema.js';

const WALLETS = [
  ['w_cash', 'Cash', 'Cash'],
  ['w_meezan', 'Meezan Bank', 'Bank'],
  ['w_hbl', 'HBL', 'Bank'],
  ['w_jazz', 'JazzCash', 'Mobile Wallet'],
  ['w_easy', 'Easypaisa', 'Mobile Wallet'],
  ['w_sada', 'SadaPay', 'Mobile Wallet'],
];
function stateWith(ids = WALLETS.map(([id]) => id)) {
  const state = buildEmptyState('PKR');
  state.wallets = WALLETS.filter(([id]) => ids.includes(id)).map(([id, name, type]) => ({
    id,
    name,
    type,
    currency: 'PKR',
    openingBalance: 0,
  }));
  return state;
}
/** Read one message, with "Cash" as the wallet picked on the form unless told otherwise. */
const read = (text, wallet = 'w_cash', state = stateWith()) =>
  parseBankSMSBlock(state, text, wallet)[0];

describe('SMS: dates', () => {
  const cases = {
    'on 2026-12-03': '2026-12-03',
    'on 2026/12/18': '2026-12-18',
    'on 18-12-26': '2026-12-18',
    'on 18/12/2026': '2026-12-18',
    'on 18-Dec-26 at 14:05': '2026-12-18',
    'on Dec 18, 2026': '2026-12-18',
  };
  for (const [when, date] of Object.entries(cases)) {
    it(when, () => assert.equal(read(`You paid PKR 500 at KFC ${when}.`).date, date));
  }
});
