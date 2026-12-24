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

describe('SMS: adverts are not spending', () => {
  for (const text of [
    'Get an instant loan of up to Rs 50,000 on JazzCash! Apply now in the app.',
    'Win up to Rs. 100,000 with easypaisa lucky draw this December!',
    'JazzCash: Get 10% cashback on every Rs. 1,000 spent this week.',
    'You are eligible for a pre-approved loan of PKR 200,000. Visit any HBL branch.',
    'Flat Rs. 500 discount at Daraz with your HBL card.',
  ]) {
    it(text, () => assert.equal(read(text), undefined));
  }
  it('keeps real payments that mention an offer', () => {
    assert.equal(read('PKR 900 paid at KFC. You saved Rs. 100 with this offer.').amount, 900);
    assert.equal(read('Cashback of PKR 100 added to your JazzCash account.').type, 'income');
  });
});
