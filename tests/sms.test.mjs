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

describe('SMS: the right wallet', () => {
  const cases = [
    [
      'Trx ID 1234567890. You have sent Rs. 20000.00 to SAMPLE NAME -03001234567. New Easypaisa account balance is Rs. 51229.62.',
      'w_easy',
    ],
    ['You spent PKR 1,250 at FOODPANDA with your SadaPay card.', 'w_sada'],
    ['Rs. 700 received in your Easy Paisa account from BILAL.', 'w_easy'],
    ['HBL: PKR 5,000 sent to SANA, Meezan Bank.', 'w_hbl'],
    ['PKR 5,000 sent to SANA JazzCash from your HBL A/C 1234.', 'w_hbl'],
    ['8079: PKR 2,450.00 is debited as KUICKPAY FROM MB from your A/C xxx1234.', 'w_meezan'],
    ['PKR 15,000.00 cash deposited in your Meezan Bank A/C xxx1234.', 'w_meezan'],
  ];
  for (const [text, wallet] of cases) {
    it(text, () => assert.equal(read(text).walletId, wallet));
  }
  it("does not take the other person's bank as yours", () => {
    const text = 'PKR 5,000 sent to SANA JazzCash from your A/C 1234.';
    assert.equal(read(text, 'w_hbl').walletId, 'w_hbl');
    assert.equal(read('Rs. 2,500 sent to Ali Ahmad via JazzCash.').walletId, 'w_jazz');
  });
  it('uses the picked wallet when a named bank has no wallet here', () => {
    const state = stateWith(['w_cash', 'w_jazz', 'w_hbl']);
    assert.equal(read('Easypaisa: Rs. 500 sent to ALI.', 'w_cash', state).walletId, 'w_cash');
  });
  it('knows a bank message without a name when there is only one bank', () => {
    const state = stateWith(['w_cash', 'w_meezan', 'w_jazz']);
    const text = 'PKR 312.40 credited to your A/C xxx1234 on 01-Dec-26';
    assert.equal(read(text, 'w_cash', state).walletId, 'w_meezan');
  });
  it('keeps the picked wallet when several banks fit', () => {
    assert.equal(read('PKR 45 deducted from your A/C xxx1234', 'w_hbl').walletId, 'w_hbl');
  });
});

describe('SMS: moves between your own wallets', () => {
  const bank =
    'PKR 20,000.00 transferred from your A/C xxx1234 to your JazzCash wallet on 21-Dec-26';
  const wallet =
    'JazzCash: You have received Rs 20,000.00 on 21-Dec-26. Your balance is Rs 24,000.';

  it('saves a transfer, not spending', () => {
    const e = read(bank, 'w_meezan');
    assert.deepEqual(
      [e.type, e.walletId, e.toWalletId, e.category],
      ['transfer', 'w_meezan', 'w_jazz', 'Transfer']
    );
  });
  it('moves ATM cash into the Cash wallet', () => {
    const e = read('HBL: PKR 5,000 withdrawn from ATM on 21-Dec-26.');
    assert.deepEqual([e.type, e.walletId, e.toWalletId], ['transfer', 'w_hbl', 'w_cash']);
  });
  it('keeps an ATM withdrawal as spending when there is no Cash wallet', () => {
    const state = stateWith(['w_hbl', 'w_jazz']);
    assert.equal(read('HBL: PKR 5,000 withdrawn from ATM.', 'w_hbl', state).type, 'expense');
  });
  it('keeps money sent to someone else as spending', () => {
    assert.equal(read('PKR 5,000 sent to ALI JazzCash from your HBL A/C 1234.').type, 'expense');
  });
  it('counts the move once when both alerts are pasted, or the transfer is already saved', () => {
    const state = stateWith();
    const both = parseBankSMSBlock(state, `${wallet}\n\n${bank}`, 'w_meezan');
    assert.deepEqual(
      both.map((e) => [e.type, e.isDup]),
      [
        ['income', true],
        ['transfer', false],
      ]
    );
    state.transactions = [both[1]];
    assert.equal(read(wallet, 'w_cash', state).isDup, true);
  });
});

describe('SMS: entry names', () => {
  const cases = {
    'PKR 2,450.00 is debited as KUICKPAY 10012345678 FROM MB from your A/C xxx1234': 'KUICKPAY',
    'PKR 28,000 received from THUNES 1234567890123456-abcdef to A/C xxx1234': 'THUNES',
    'You have sent Rs. 200.00 to SAMPLE NAME -03001234567. The fee of this transaction is Rs. 0.00.':
      'SAMPLE NAME',
    'PKR 3,200 has been debited from your HBL A/C 1234 at IMTIAZ SUPER MARKET on 14/12/2026':
      'IMTIAZ SUPER MARKET',
    'Your HBL debit card 1234 was used for PKR 1,750.00 at PSO PUMP on 16-12-26.': 'PSO PUMP',
    'Rs. 7,800 paid to K-Electric bill from your easypaisa account': 'K-Electric bill',
    'Reversal of PKR 1,200 for purchase at DARAZ credited to your A/C xxx1234': 'Refund from DARAZ',
    'PKR 45.00 SMS alert charges deducted from your A/C xxx1234': 'Bank Charges',
    'PKR 15,000 cash deposited in your A/C xxx1234 at SAMPLE ROAD BR': 'Cash Deposit',
    'Profit of PKR 312.40 credited to your A/C xxx1234 on 01-Dec-26': 'Bank Profit',
    'PKR 85,000 credited to your UBL A/C 1234 as SALARY on 01-DEC-2026': 'SALARY',
    'Ahmed sent you Rs. 2,000 on NayaPay.': 'Ahmed',
  };
  for (const [text, name] of Object.entries(cases)) {
    it(name, () => assert.equal(read(text).note, name));
  }
  it('does not file a payment under Education because of the word "Fee"', () => {
    assert.equal(read('Rs 500 sent to USMAN. Fee Rs 0.00.').category, 'Other Expense');
  });
});
