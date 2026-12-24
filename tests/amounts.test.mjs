import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getDueBillPayments, getNextBillDue, isBillDueInMonth } from '../src/domain/budgets.js';
import { calendarMonthInCycle, cycleMonthFor, getActiveDateRange } from '../src/domain/dates.js';
import { buildKhataPaymentTx } from '../src/domain/khata.js';
import { computeWalletBalances, mergeWallet } from '../src/domain/ledger.js';
import { roundMoney, switchPrimaryCurrency } from '../src/domain/money.js';
import {
  guessCSVColumns,
  parseBankSMSBlock,
  parseCSVAmount,
  parseQuickLog,
} from '../src/domain/parsers.js';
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
    ['5,000 PKR withdrawn at ATM', 'transfer', 5000],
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

describe('Bug 8: CSV amounts and columns', () => {
  const cases = {
    'Rs. 1,500': 1500,
    'Rs.1,500.50': 1500.5,
    'PKR 2,000/-': 2000,
    '-4500': -4500,
    '-Rs. 300': -300,
    'Rs -300': -300,
    '(1,250.00)': -1250,
    '1,250.00-': -1250,
    '1,250 DR': -1250,
    '1,250 CR': 1250,
    0.75: 0.75,
    '.75': 0.75,
  };
  for (const [raw, value] of Object.entries(cases)) {
    it(raw, () => assert.equal(parseCSVAmount(raw), value));
  }
  it('has no amount in dates and empty cells', () => {
    for (const raw of ['2026-12-23', '23/12/2026', '', 'N/A']) {
      assert.ok(Number.isNaN(parseCSVAmount(raw)), raw);
    }
  });
  it('does not take "Value Date" or a balance as the amount', () => {
    const g = guessCSVColumns(['Value Date', 'Description', 'Balance Amount', 'Amount']);
    assert.deepEqual([g.date, g.note, g.amount, g.credit], [0, 1, 3, -1]);
    const h = guessCSVColumns(['Txn Date', 'Value Date', 'Details', 'Debit', 'Credit', 'Balance']);
    assert.deepEqual([h.date, h.amount, h.credit], [0, 3, 4]);
    assert.equal(guessCSVColumns(['Date', 'Note', 'Value']).amount, 2);
  });
});

describe('Bug 16: Quick-Log picks the price, not the first number', () => {
  const cases = {
    '2 burgers 500': [500, '2 burgers'],
    'chai 250': [250, 'Chai'],
    '3 kg sugar 450 cash': [450, '3 kg sugar'],
    'petrol 1,500 5 litre': [1500, 'Petrol 5 litre'],
    'iphone 15 cover rs 12': [12, 'Iphone 15 cover'],
    'laptop 500 gb 90k': [90000, 'Laptop 500 gb'],
    '2 samosa 80/-': [80, '2 samosa'],
  };
  for (const [text, [amount, note]] of Object.entries(cases)) {
    it(text, () => {
      const p = parseQuickLog(stateWith(), text);
      assert.deepEqual([p.amount, p.note], [amount, note]);
    });
  }
});

describe('Bug 9: changing the main currency converts the amounts', () => {
  it('converts everything kept in the main currency, and back exactly', () => {
    const state = stateWith({
      budgets: { Groceries: { limit: 27800, rollover: true }, Shopping: 5000 },
      goals: [{ id: 'g', target: 100000, saved: 12345.67 }],
      assets: [{ id: 'a', value: 420000 }],
      debts: [{ id: 'd', balance: 90000, apr: 24, minPayment: 3000 }],
      ious: [{ id: 'i', amount: 2500, paidAmount: 700, payments: [{ amount: 700 }] }],
      transactions: [{ id: 't', type: 'expense', amount: 100, walletId: 'w_cash' }],
      bills: [{ id: 'b', amount: 900, walletId: 'w_cash' }],
    });
    delete state.wallets[0].currency;
    const before = JSON.parse(JSON.stringify(state));
    switchPrimaryCurrency(state, 'USD');
    assert.equal(state.budgets.Groceries.limit, 100);
    assert.equal(roundMoney(state.assets[0].value), 1510.79);
    assert.equal(state.debts[0].apr, 24);
    assert.equal(state.transactions[0].amount, 100);
    assert.equal(state.bills[0].amount, 900);
    assert.equal(state.wallets[0].currency, 'PKR');
    switchPrimaryCurrency(state, 'PKR');
    before.wallets[0].currency = 'PKR';
    assert.deepEqual(state, before);
  });
});

describe('Bug 10: khata repayments are converted to the wallet currency', () => {
  it('adds $8.99, not $2,500, for a Rs. 2,500 repayment', () => {
    const state = stateWith();
    state.wallets.push({ id: 'w_usd', name: 'Payoneer', type: 'Bank', currency: 'USD' });
    const item = { direction: 'lent', person: 'Hamza' };
    const pay = { id: 'p', amount: 2500, date: '2026-12-23' };
    const usd = buildKhataPaymentTx(state, item, { ...pay, walletId: 'w_usd' });
    assert.deepEqual([usd.type, usd.amount], ['income', 8.99]);
    assert.equal(buildKhataPaymentTx(state, item, { ...pay, walletId: 'w_cash' }).amount, 2500);
  });
});

describe('Bug 11: yearly and quarterly bills come due only in their month', () => {
  const yearly = { id: 'y', cycle: 'yearly', dueDay: 20, dueMonth: 3 };
  const quarterly = { id: 'q', cycle: 'quarterly', dueDay: 5, dueMonth: 11 };
  it('knows the due months', () => {
    const months = (bill) =>
      Array.from({ length: 12 }, (_, i) => i + 1).filter((m) =>
        isBillDueInMonth(bill, `2026-${String(m).padStart(2, '0')}`)
      );
    assert.deepEqual(months(yearly), [3]);
    assert.deepEqual(months(quarterly), [2, 5, 8, 11]);
    assert.equal(months({ cycle: 'monthly' }).length, 12);
  });
  it('is left out of Log All Due in other months', () => {
    const state = stateWith({ bills: [yearly, { id: 'm', cycle: 'monthly', dueDay: 20 }] });
    const ids = (date) => getDueBillPayments(state, date).map((d) => d.bill.id);
    assert.deepEqual(ids(new Date(2026, 11, 23)), ['m']);
    assert.deepEqual(ids(new Date(2027, 2, 23)), ['y', 'm']);
  });
  it('finds the next due date', () => {
    const next = (bill, ...d) => getNextBillDue(bill, new Date(...d)).date;
    assert.equal(next(yearly, 2026, 11, 23), '2027-03-20');
    assert.equal(next(yearly, 2027, 2, 20), '2027-03-20');
    assert.equal(next({ cycle: 'monthly', dueDay: 31 }, 2027, 1, 3), '2027-02-28');
  });
  it('uses the month an older bill was added', () => {
    const old = { cycle: 'yearly', priceHistory: [{ date: '2026-06-02' }] };
    assert.ok(isBillDueInMonth(old, '2027-06'));
    assert.ok(!isBillDueInMonth(old, '2027-07'));
  });
});

describe('Bug 12: the payday cycle on screen contains today', () => {
  it('moves to the next cycle on payday', () => {
    assert.equal(cycleMonthFor('2026-12-24', 25), '2026-12');
    assert.equal(cycleMonthFor('2026-12-25', 25), '2027-01');
    assert.equal(cycleMonthFor('2026-12-31', 1), '2026-12');
    for (let d = 1; d <= 31; d++) {
      const date = `2026-12-${String(d).padStart(2, '0')}`;
      const { start, end } = getActiveDateRange({
        periodMode: 'month',
        selectedMonth: cycleMonthFor(date, 25),
        paydayStartDay: 25,
      });
      assert.ok(start <= date && date <= end, date);
    }
  });
  it('places bills in the right calendar month of a cycle', () => {
    assert.equal(calendarMonthInCycle('2027-01', 28, 25), '2026-12');
    assert.equal(calendarMonthInCycle('2027-01', 5, 25), '2027-01');
    assert.equal(calendarMonthInCycle('2027-01', 28, 1), '2027-01');
  });
});

describe('Bug 13: deleting a wallet moves its money instead of losing it', () => {
  const total = (state) =>
    Object.values(computeWalletBalances(state)).reduce((s, w) => s + w.balancePrimary, 0);
  const build = () =>
    stateWith({
      wallets: [
        { id: 'cash', name: 'Cash', currency: 'PKR', openingBalance: 1000 },
        { id: 'bank', name: 'Bank', currency: 'PKR', openingBalance: 50000 },
        { id: 'usd', name: 'Payoneer', currency: 'USD', openingBalance: 240 },
      ],
      transactions: [
        { id: '1', type: 'income', amount: 100, walletId: 'usd' },
        {
          id: '2',
          type: 'expense',
          amount: 30,
          walletId: 'usd',
          splits: [{ amount: 10.01 }, { amount: 19.99 }],
        },
        { id: '3', type: 'transfer', amount: 50, walletId: 'usd', toWalletId: 'bank' },
        { id: '4', type: 'transfer', amount: 20, walletId: 'usd', toWalletId: 'cash' },
        {
          id: '5',
          type: 'transfer',
          amount: 2800,
          toAmount: 9.9,
          walletId: 'cash',
          toWalletId: 'usd',
        },
        { id: '6', type: 'expense', amount: 300, walletId: 'cash' },
      ],
      bills: [{ id: 'b', amount: 20, walletId: 'usd' }],
    });
  for (const [from, to] of [
    ['usd', 'bank'],
    ['usd', 'cash'],
    ['cash', 'bank'],
    ['bank', 'usd'],
  ]) {
    it(`keeps the total when ${from} moves into ${to}`, () => {
      const state = build();
      const others = state.wallets.map((w) => w.id).filter((id) => id !== from && id !== to);
      const before = total(state);
      const otherBefore = computeWalletBalances(state)[others[0]].balance;
      mergeWallet(state, from, to);
      // Half a cent of rounding in a dollar wallet is up to Rs. 1.4
      assert.ok(Math.abs(total(state) - before) < (to === 'usd' ? 1.5 : 0.01));
      assert.ok(Math.abs(computeWalletBalances(state)[others[0]].balance - otherBefore) < 0.01);
      assert.ok(!state.transactions.some((t) => t.walletId === from || t.toWalletId === from));
    });
  }
  it('converts dollar entries and bills to rupees', () => {
    const state = build();
    mergeWallet(state, 'usd', 'bank');
    assert.equal(state.transactions.find((t) => t.id === '1').amount, 27800);
    assert.equal(state.bills[0].amount, 5560);
  });
});
