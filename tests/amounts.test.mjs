import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseBankSMSBlock } from '../src/domain/parsers.js';
import { buildEmptyState } from '../src/storage/schema.js';

function stateWith(wallets = {}) {
  const state = buildEmptyState('PKR');
  Object.assign(state, wallets);
  return state;
}
const sms = (text, state = stateWith()) => parseBankSMSBlock(state, text, 'w_bank');

describe('Bug 6: SMS messages that move no money are skipped', () => {
  for (const text of [
    'Your OTP for transaction of PKR 5,000 at Daraz is 482913',
    '482913 is your one-time password to pay Rs. 900 to Careem. Do not share it.',
    'HBL: Your transaction of PKR 3,200 at Shell was declined due to insufficient funds.',
    'JazzCash: Payment of Rs. 500 failed. Please try again.',
    'Meezan Bank: Your available balance is PKR 14,200.',
    'EasyPaisa: Avl. Bal: Rs. 900 as of 2026-12-20.',
    'Your K-Electric bill of Rs. 8,400 is due on 2026-12-28.',
  ]) {
    it(text, () => assert.deepEqual(sms(text), []));
  }

  it('keeps real alerts that warn about OTPs or refund a failed payment', () => {
    const [a] = sms('PKR 1,850 spent at Imtiaz on 2026-12-20. Never share your OTP with anyone.');
    assert.equal(a.amount, 1850);
    const [b] = sms('Your failed transaction of PKR 700 has been reversed to your account.');
    assert.equal(b.amount, 700);
  });
});

describe('Bug 7: SMS amount, direction and currency', () => {
  const cases = [
    ['Avl Bal PKR 14,200. You spent PKR 1,850 at Imtiaz.', 'expense', 1850],
    ['You spent PKR 1,850 at Imtiaz. Avl Bal PKR 14,200.', 'expense', 1850],
    ['Your balance after this transaction is Rs. 9,000. Rs. 700 debited.', 'expense', 700],
    ['Rs 14,200 is available. Rs 300 paid to Shell.', 'expense', 300],
    ['TID 894120 Rs. 2,500 sent to Foodpanda', 'expense', 2500],
    ['PKR 5,000 received from Ali, sent via Raast.', 'income', 5000],
    ['PKR 20,000 credited to your account, paid by Upwork.', 'income', 20000],
    ['Rs. 1,200 has been transferred to your account by Sara.', 'income', 1200],
    ['Ali sent you PKR 900.', 'income', 900],
    ['Rs. 1,200 transferred to Sara.', 'expense', 1200],
    ['PKR 500 debited from your account and credited to Ali.', 'expense', 500],
    ['Your payment of PKR 3,000 has been received by K-Electric.', 'expense', 3000],
    ['5,000 PKR withdrawn at ATM', 'expense', 5000],
  ];
  for (const [text, type, amount] of cases) {
    it(text, () => {
      const [e] = sms(text);
      assert.equal(e?.type, type);
      assert.equal(e?.amount, amount);
    });
  }

  it('converts a dollar charge on a rupee wallet and keeps the original in the note', () => {
    const [e] = sms('Bank card charged $20 at Netflix on 2026-12-20.');
    assert.equal(e.walletId, 'w_bank');
    assert.equal(e.amount, 5560);
    assert.match(e.note, /\$20\.00/);
  });

  it('puts dollars in a dollar wallet when no other wallet is named', () => {
    const state = stateWith();
    state.wallets.push({ id: 'w_usd', name: 'Payoneer', type: 'Bank', currency: 'USD' });
    const [e] = sms('You received USD 200 from Upwork.', state);
    assert.deepEqual([e.walletId, e.amount, e.type], ['w_usd', 200, 'income']);
  });
});
