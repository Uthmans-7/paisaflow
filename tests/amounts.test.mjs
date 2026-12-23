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
