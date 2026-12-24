import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseBankSMSBlock } from '../src/domain/parsers.js';
import { buildEmptyState } from '../src/storage/schema.js';
import { todayISO } from '../src/domain/dates.js';

// Made-up messages in the style of Pakistani banks and wallets, one per situation.
const E = 'expense';
const I = 'income';
const T = 'transfer';

/**
 * [situation, wallet picked on the form, message, expected]. `expected` is null when nothing should
 * be added, else [type, amount, wallet, date (null = today), name, category?, toWallet?].
 */
const MESSAGES = [
  [
    'Shopping and food',
    'w_mz',
    'PKR 4,560.00 spent at CARREFOUR DOLMEN MALL KHI using your Meezan Visa Debit Card ending 4411 on 23-Dec-2026 19:42.',
    [E, 4560, 'w_mz', '2026-12-23', /carrefour/i],
  ],
  [
    'Shopping and food',
    'w_cash',
    'Dear Customer, Your HBL DebitCard xx9012 has been charged PKR 2,199 at McDonalds Gulberg on 22/12/26.',
    [E, 2199, 'w_hbl', '2026-12-22', /mcdonald/i],
  ],
  [
    'Shopping and food',
    'w_cash',
    'NayaPay: Your payment of Rs. 649 to Daraz.pk was successful.',
    [E, 649, 'w_naya', null, /daraz/i],
  ],
  [
    'Shopping and food',
    'w_cash',
    'SadaPay: PKR 1,100.50 paid to Careem Rides',
    [E, 1100.5, 'w_sada', null, /careem/i, /transport/i],
  ],
  [
    'Shopping and food',
    'w_hbl',
    'Purchase of PKR 899.00 at NETFLIX.COM with card 9012 approved on 01-Dec-26.',
    [E, 899, 'w_hbl', '2026-12-01', /netflix/i, /subscr/i],
  ],
  [
    'Sending money',
    'w_mz',
    'Dear Customer, PKR 12,500.00 has been transferred to FATIMA BIBI (Easypaisa) through IBFT from your Meezan A/C 4411. Fee PKR 25.00.',
    [E, 12500, 'w_mz', null, /fatima/i],
  ],
  [
    'Sending money',
    'w_cash',
    'Rs 3,000 bhej diye gaye 03001234567 ko. JazzCash TID 5566778899. Fee Rs 0.',
    [E, 3000, 'w_jazz', null, /./],
  ],
  [
    'Sending money',
    'w_hbl',
    'RAAST payment of PKR 7,000 sent to IBAN PK12XXXX5678, USMAN TARIQ. Ref 889900.',
    [E, 7000, 'w_hbl', null, /usman/i],
  ],
  [
    'Sending money',
    'w_cash',
    'Trx ID 99887766. You have sent Rs. 1500.00 to AYESHA -03211234567. The fee of this transaction is Rs. 0.00. New Easypaisa account balance is Rs. 2210.00.',
    [E, 1500, 'w_easy', null, /^ayesha$/i],
  ],
  [
    'Receiving money',
    'w_mz',
    'PKR 6,300.00 has been credited in your Meezan account from BILAL AHMED via RAAST on 20-Dec-26.',
    [I, 6300, 'w_mz', '2026-12-20', /bilal/i],
  ],
  [
    'Receiving money',
    'w_hbl',
    'Dear Customer, you have received an IBFT of PKR 45,000 from UPWORK ESCROW in HBL A/C 9012 on 18-12-2026.',
    [I, 45000, 'w_hbl', '2026-12-18', /upwork/i, /freelance/i],
  ],
  [
    'Receiving money',
    'w_hbl',
    'Salary of PKR 110,000.00 has been credited to your HBL account 9012 on 01/12/2026. Avl Bal PKR 118,340.22',
    [I, 110000, 'w_hbl', '2026-12-01', /salary/i, /salary/i],
  ],
  [
    'Receiving money',
    'w_cash',
    'Moneybox! Rs. 850 received from 03339876543 HASSAN RAZA. Balance: Rs. 1,020. JazzCash',
    [I, 850, 'w_jazz', null, /hassan/i],
  ],
  [
    'Receiving money',
    'w_cash',
    'SadaPay: Zain Ali sent you PKR 2,750.',
    [I, 2750, 'w_sada', null, /zain/i],
  ],
  [
    'Bills and load',
    'w_cash',
    'Your K-Electric bill of Rs. 9,840.00 has been paid successfully through Easypaisa. Trx ID 1122.',
    [E, 9840, 'w_easy', null, /electric/i, /bills/i],
  ],
  [
    'Bills and load',
    'w_cash',
    'JazzCash: You have paid SNGPL Gas bill of Rs 3,210. Remaining balance Rs 700.',
    [E, 3210, 'w_jazz', null, /sngpl|gas/i, /bills/i],
  ],
  [
    'Bills and load',
    'w_mz',
    'PKR 1,000.00 debited from A/C xx4411 for Mobile Top Up 03001234567 on 19-Dec-26.',
    [E, 1000, 'w_mz', '2026-12-19', /mobile top up/i],
  ],
  [
    'Bills and load',
    'w_mz',
    'Your PTCL bill payment of PKR 3,450 is successful. Meezan Mobile App.',
    [E, 3450, 'w_mz', null, /ptcl/i, /bills/i],
  ],
  [
    'Bank fees and profit',
    'w_hbl',
    'HBL: Annual debit card fee PKR 2,300 has been deducted from your A/C 9012 on 05-Dec-26.',
    [E, 2300, 'w_hbl', '2026-12-05', /fee|charge/i],
  ],
  [
    'Bank fees and profit',
    'w_mz',
    'Withholding tax of PKR 180.00 deducted from your A/C xxx4411 on 02-Dec-26.',
    [E, 180, 'w_mz', '2026-12-02', /tax/i],
  ],
  [
    'Bank fees and profit',
    'w_mz',
    'Mudarabah profit PKR 1,204.55 credited to A/C xxx4411.',
    [I, 1204.55, 'w_mz', null, /profit/i],
  ],
  [
    'ATM and own accounts',
    'w_hbl',
    'Cash withdrawal of PKR 20,000 from HBL ATM Clifton on 21-Dec-26. Avl Bal PKR 33,000.',
    [T, 20000, 'w_hbl', '2026-12-21', /atm/i, null, 'w_cash'],
  ],
  [
    'ATM and own accounts',
    'w_mz',
    'PKR 8,000 has been transferred from your Meezan account to your own Easypaisa account on 21-Dec-26.',
    [T, 8000, 'w_mz', '2026-12-21', /easypaisa/i, null, 'w_easy'],
  ],
  [
    'ATM and own accounts',
    'w_mz',
    'PKR 10,000 sent from your A/C xx4411 to your SadaPay wallet via Raast.',
    [T, 10000, 'w_mz', null, /sadapay/i, null, 'w_sada'],
  ],
  [
    'Refunds',
    'w_cash',
    'SadaPay: Your refund of PKR 1,299 from Daraz has been added to your wallet.',
    [I, 1299, 'w_sada', null, /daraz/i],
  ],
  [
    'Refunds',
    'w_hbl',
    'Your ATM transaction of PKR 5,000 on 12-Dec-26 has been reversed. Amount credited to your HBL A/C.',
    [I, 5000, 'w_hbl', '2026-12-12', /refund/i],
  ],
  [
    'Refunds',
    'w_cash',
    'Cashback of Rs. 50 received in your JazzCash account for mobile load.',
    [I, 50, 'w_jazz', null, /./],
  ],
  [
    'Foreign money',
    'w_hbl',
    'Your HBL Card 9012 was charged USD 10.00 at OPENAI *CHATGPT on 15-Dec-26.',
    [E, 2780, 'w_hbl', '2026-12-15', /openai/i],
  ],
  [
    'No money moved',
    'w_mz',
    'Your OTP is 556677 for payment of PKR 4,500 at Daraz. Valid for 5 minutes.',
    null,
  ],
  [
    'No money moved',
    'w_mz',
    'Dear Customer, transaction of PKR 3,000 at SHELL could not be processed due to insufficient balance.',
    null,
  ],
  ['No money moved', 'w_cash', 'Aap ka JazzCash balance Rs 540 hai.', null],
  [
    'No money moved',
    'w_cash',
    'Your PTCL bill of Rs. 3,450 is due on 28-Dec-2026. Pay now with Easypaisa.',
    null,
  ],
  ['No money moved', 'w_cash', 'Bilal has requested Rs. 1,200 from you on NayaPay.', null],
  [
    'No money moved',
    'w_hbl',
    'HBL: Your cheque book request has been received. Charges PKR 500 will apply.',
    null,
  ],
  [
    'No money moved',
    'w_hbl',
    'Your credit card statement is ready. Total amount PKR 23,450, minimum PKR 1,172, due date 05-Jan-27.',
    null,
  ],
  ['Adverts and scams', 'w_cash', 'Rs 100 mein 5GB data! Dial *117*1# to subscribe now.', null],
  [
    'Adverts and scams',
    'w_cash',
    'Mubarak ho! Aap ne Rs. 500,000 ka inam jeeta hai. Call 0300xxxxxxx.',
    null,
  ],
  [
    'Adverts and scams',
    'w_cash',
    'Save Rs 300 on your next Foodpanda order. Use code PANDA300.',
    null,
  ],
  [
    'Adverts and scams',
    'w_cash',
    'Congratulations! You have won Rs. 250,000 in Jeeto Pakistan. Send your CNIC to claim.',
    null,
  ],
  ['Adverts and scams', 'w_cash', 'Pay your bills with Easypaisa and get flat Rs 200 back.', null],
  [
    'Shopping and food',
    'w_mz',
    'Alert: POS transaction of PKR 3,775.00 at HYPERSTAR LAHORE on 17-Dec-26 20:15 from A/C xxx4411.',
    [E, 3775, 'w_mz', '2026-12-17', /hyperstar/i],
  ],
  [
    'Shopping and food',
    'w_cash',
    'You just paid Rs.480 to Cheezious with NayaPay Visa card.',
    [E, 480, 'w_naya', null, /cheezious/i],
  ],
  [
    'Shopping and food',
    'w_hbl',
    'Online transaction PKR 5,499 KHAADI.COM HBL Debit Card 9012 16-Dec-26 successful.',
    [E, 5499, 'w_hbl', '2026-12-16', /khaadi/i],
  ],
  [
    'Sending money',
    'w_hbl',
    'Funds transfer of PKR 30,000 to MUHAMMAD AKRAM (MCB Bank) was successful on 14-Dec-26. HBL Mobile.',
    [E, 30000, 'w_hbl', '2026-12-14', /akram/i],
  ],
  [
    'Sending money',
    'w_cash',
    'Rs. 2500 ALI RAZA ko transfer kar diye gaye hain. Easypaisa balance: Rs. 410.',
    [E, 2500, 'w_easy', null, /ali raza/i],
  ],
  [
    'Sending money',
    'w_cash',
    'SadaPay: You sent PKR 4,000 to Hina Shah for lunch',
    [E, 4000, 'w_sada', null, /hina/i],
  ],
  [
    'Receiving money',
    'w_cash',
    'Aap ko Rs. 1,000 mosool hue SAAD KHAN se. JazzCash balance Rs. 1,320.',
    [I, 1000, 'w_jazz', null, /saad/i],
  ],
  [
    'Receiving money',
    'w_mz',
    'A/C xxx4411 credited by PKR 9,500.00 on 13-Dec-26. Sender: NADIA PERVEZ.',
    [I, 9500, 'w_mz', '2026-12-13', /nadia/i],
  ],
  [
    'Receiving money',
    'w_hbl',
    'Cheque of PKR 60,000 deposited in your HBL A/C 9012 has been cleared on 10-Dec-26.',
    [I, 60000, 'w_hbl', '2026-12-10', /cheque/i],
  ],
  [
    'Bills and load',
    'w_cash',
    'Easypaisa: Rs. 200 Telenor load sent to 03451234567 successfully.',
    [E, 200, 'w_easy', null, /load/i, /subscr/i],
  ],
  [
    'Bills and load',
    'w_hbl',
    'PKR 14,200 paid to SUI SOUTHERN GAS CO. via HBL Internet Banking on 08-Dec-26.',
    [E, 14200, 'w_hbl', '2026-12-08', /sui southern/i, /bills/i],
  ],
  [
    'Bank fees and profit',
    'w_mz',
    'FED/Excise duty PKR 32.00 debited from your A/C xxx4411.',
    [E, 32, 'w_mz', null, /duty|charge|tax/i],
  ],
  [
    'ATM and own accounts',
    'w_mz',
    'You have withdrawn PKR 3,000.00 from 1LINK ATM on 09-Dec-26. ATM fee PKR 23.44 charged.',
    [T, 3000, 'w_mz', '2026-12-09', /atm/i, null, 'w_cash'],
  ],
  [
    'ATM and own accounts',
    'w_cash',
    'JazzCash: Rs 1,500 moved from your JazzCash account to your HBL account.',
    [T, 1500, 'w_jazz', null, /hbl/i, null, 'w_hbl'],
  ],
  [
    'Refunds',
    'w_mz',
    'PKR 2,050 refunded by CARREFOUR to your card xx4411 on 11-Dec-26.',
    [I, 2050, 'w_mz', '2026-12-11', /carrefour/i],
  ],
  [
    'Foreign money',
    'w_cash',
    'SadaPay: You spent $4.99 at Apple.com/bill (PKR 1,399).',
    [E, 1399, 'w_sada', null, /apple/i],
  ],
  [
    'No money moved',
    'w_mz',
    'Transaction of PKR 1,500 at KFC was unsuccessful. Please try again.',
    null,
  ],
  ['No money moved', 'w_mz', 'Your daily limit has been changed to PKR 100,000.', null],
  [
    'No money moved',
    'w_cash',
    'Reminder: your loan instalment of Rs. 2,300 is due tomorrow.',
    null,
  ],
  [
    'No money moved',
    'w_mz',
    'Use 778812 to confirm your transfer of PKR 15,000 to ASIF. Never share this code.',
    null,
  ],
  ['No money moved', 'w_cash', 'Your request to send Rs 900 to Umar is pending approval.', null],
  [
    'Adverts and scams',
    'w_cash',
    'Send Rs. 1,000 with JazzCash today and get Rs. 100 cashback!',
    null,
  ],
  [
    'Adverts and scams',
    'w_cash',
    'Your BISP payment of Rs. 25,000 is approved. Call 03001234567 now to receive.',
    null,
  ],
  [
    'Adverts and scams',
    'w_cash',
    'Sir galti se Rs 5,000 aap ke account me bhej diye hain, please wapis kar dein.',
    null,
  ],
  [
    'More payments',
    'w_mz',
    'Dear SAMPLE, your Meezan Debit Card was used at OUTFITTERS EMPORIUM for PKR 7,990.00 on 07/12/2026 at 21:03.',
    [E, 7990, 'w_mz', '2026-12-07', /outfitters/i],
  ],
  [
    'More payments',
    'w_cash',
    'Payment successful! Rs 1,349 paid to Foodpanda from your JazzCash account. TID 778812.',
    [E, 1349, 'w_jazz', null, /foodpanda/i, /food/i],
  ],
  [
    'More payments',
    'w_hbl',
    'Dear Customer, PKR 2,600.00 debited from A/C 9012 against purchase at SHELL SHAHRAH E FAISAL dated 06-12-2026.',
    [E, 2600, 'w_hbl', '2026-12-06', /shell/i],
  ],
  [
    'More payments',
    'w_cash',
    'NayaPay: Rs. 5,000 sent to Omer Farooq (Meezan Bank). Your balance is Rs. 1,240.',
    [E, 5000, 'w_naya', null, /omer/i],
  ],
  [
    'More payments',
    'w_mz',
    'PKR 25,000.00 has been debited from your A/C xxx4411 for Pay Order on 04-Dec-26.',
    [E, 25000, 'w_mz', '2026-12-04', /pay order/i],
  ],
  [
    'More payments',
    'w_mz',
    'Standing instruction of PKR 18,000 for HOUSE RENT executed from your A/C xxx4411 on 01-Dec-26.',
    [E, 18000, 'w_mz', '2026-12-01', /rent/i, /rent/i],
  ],
  [
    'More payments',
    'w_hbl',
    'HBL Alert: Rs.75,000/- received in A/c 9012 from ABC TRADERS PVT LTD.',
    [I, 75000, 'w_hbl', null, /abc traders/i],
  ],
  [
    'More payments',
    'w_cash',
    'You have got Rs 600 from Mariam in your Easypaisa wallet.',
    [I, 600, 'w_easy', null, /mariam/i],
  ],
  [
    'More payments',
    'w_mz',
    'Remittance of USD 300 (PKR 83,400) credited to your Meezan A/C from WISE on 03-Dec-26.',
    [I, 83400, 'w_mz', '2026-12-03', /wise/i],
  ],
  [
    'More payments',
    'w_cash',
    'Your StormFiber bill of Rs 4,999 was paid with SadaPay on 05 Dec 2026.',
    [E, 4999, 'w_sada', '2026-12-05', /storm/i, /bills/i],
  ],
  [
    'More payments',
    'w_cash',
    'Jazz load of Rs 350 successful for 03001234567. JazzCash balance Rs 95.',
    [E, 350, 'w_jazz', null, /load/i],
  ],
  [
    'More payments',
    'w_hbl',
    'Zakat of PKR 2,310.00 deducted from your HBL A/C 9012.',
    [E, 2310, 'w_hbl', null, /zakat/i],
  ],
  [
    'More payments',
    'w_cash',
    'Rs 4,000 cash deposited in your Easypaisa account by agent SHOP 22.',
    [I, 4000, 'w_easy', null, /deposit|shop/i],
  ],
  [
    'More payments',
    'w_hbl',
    'HBL: PKR 2,000 cash withdrawn at UBL ATM on 02-Dec-26. Charges PKR 23.44.',
    [T, 2000, 'w_hbl', '2026-12-02', /atm/i, null, 'w_cash'],
  ],
  [
    'More messages with no payment',
    'w_mz',
    'Dear Customer, your account xxx4411 has been locked. Pay PKR 500 to unlock: bit.ly/xyz',
    null,
  ],
  [
    'More messages with no payment',
    'w_cash',
    'Buy 1 get 1 free at Pizza Hut! Deals from Rs 999.',
    null,
  ],
  [
    'More messages with no payment',
    'w_mz',
    'Your new PIN is active. ATM limit is PKR 50,000 per day.',
    null,
  ],
  [
    'More messages with no payment',
    'w_hbl',
    'Payment of PKR 6,500 to K-Electric is scheduled for 30-Dec-26.',
    null,
  ],
  [
    'More messages with no payment',
    'w_cash',
    'Your loan of Rs 5,000 is overdue. Please pay to avoid late charges.',
    null,
  ],
  [
    'More messages with no payment',
    'w_cash',
    'Transaction reversed? Your code 4455 for Rs 900 expires in 2 minutes. Do not share.',
    null,
  ],
];

function demoState() {
  const state = buildEmptyState('PKR');
  state.wallets = [
    ['w_cash', 'Cash', 'Cash'],
    ['w_mz', 'Meezan Bank', 'Bank'],
    ['w_hbl', 'HBL', 'Bank'],
    ['w_jazz', 'JazzCash', 'Mobile Wallet'],
    ['w_easy', 'Easypaisa', 'Mobile Wallet'],
    ['w_sada', 'SadaPay', 'Mobile Wallet'],
    ['w_naya', 'NayaPay', 'Mobile Wallet'],
  ].map(([id, name, type]) => ({ id, name, type, currency: 'PKR', openingBalance: 0 }));
  return state;
}

for (const situation of new Set(MESSAGES.map((m) => m[0]))) {
  describe(`SMS demo: ${situation}`, () => {
    for (const [group, wallet, text, expected] of MESSAGES) {
      if (group !== situation) continue;
      it(text, () => {
        const entry = parseBankSMSBlock(demoState(), text, wallet)[0];
        if (!expected) return assert.equal(entry, undefined);
        const [type, amount, walletId, date, name, category, toWalletId] = expected;
        assert.deepEqual(
          [entry.type, entry.amount, entry.walletId, entry.date],
          [type, amount, walletId, date || todayISO()]
        );
        assert.match(entry.note, name);
        if (category) assert.match(entry.category, category);
        if (toWalletId) assert.equal(entry.toWalletId, toWalletId);
      });
    }
  });
}

it('SMS demo: dollars on a local card stay out of the dollar wallet', () => {
  const state = demoState();
  state.wallets = [
    { id: 'w_main', name: 'Main Bank Account', type: 'Bank', currency: 'PKR', openingBalance: 0 },
    { id: 'w_usd', name: 'Payoneer', type: 'Bank', currency: 'USD', openingBalance: 0 },
  ];
  const text = 'Your HBL Card 9012 was charged USD 10.00 at OPENAI on 15-Dec-26.';
  const [entry] = parseBankSMSBlock(state, text, 'w_main');
  assert.equal(entry.walletId, 'w_main');
  assert.equal(entry.amount, 2780);
});

it('SMS demo: every payment is read when pasted one per line', () => {
  const payments = MESSAGES.filter((m) => m[3]).map((m) => m[2]);
  assert.equal(parseBankSMSBlock(demoState(), payments.join('\n'), 'w_mz').length, payments.length);
});
