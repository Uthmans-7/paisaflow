import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { detectPossibleDuplicates, detectSpendingSpikes } from '../src/domain/analytics.js';
import {
  billMonthlyEquivalent,
  computeBudgetUsage,
  getDueBillPayments,
} from '../src/domain/budgets.js';
import { getMonthCycleBounds } from '../src/domain/dates.js';
import { buildKhataReminderMessage, iouRemaining } from '../src/domain/khata.js';
import { computeWalletBalances, getTopMerchants } from '../src/domain/ledger.js';
import { convertCurrency, extractNoteAndTags, txCategorySlices } from '../src/domain/money.js';
import { estimateZakat, simulateDebtPayoff } from '../src/domain/wealth.js';
import { buildEmptyState } from '../src/storage/schema.js';

describe('Domain: Money, Multi-Currency FX & Balances', () => {
  it('computes custom cross-currency transfer received amount (toAmount) and default FX fallback', () => {
    const state = buildEmptyState('PKR');
    state.fxRates = { PKR: 1, USD: 280, EUR: 300, GBP: 350, AED: 76, INR: 3.3 };
    state.wallets = [
      { id: 'w_usd', name: 'Payoneer USD', type: 'Bank', currency: 'USD', openingBalance: 200 },
      { id: 'w_pkr', name: 'Meezan PKR', type: 'Bank', currency: 'PKR', openingBalance: 10000 },
    ];
    state.transactions = [
      {
        id: 't1',
        type: 'transfer',
        amount: 100,
        toAmount: 27450,
        date: '2026-12-05',
        walletId: 'w_usd',
        toWalletId: 'w_pkr',
        category: 'Transfer',
      },
      {
        id: 't2',
        type: 'transfer',
        amount: 50,
        date: '2026-12-06',
        walletId: 'w_usd',
        toWalletId: 'w_pkr',
        category: 'Transfer',
      },
    ];
    const bals = computeWalletBalances(state);
    assert.equal(bals.w_usd.balance, 50);
    // 10000 + 27450 (custom landed) + 50 * 280 (default FX = 14000) = 51450
    assert.equal(bals.w_pkr.balance, 51450);
    assert.equal(Math.round(convertCurrency(10, 'USD', 'PKR', state.fxRates)), 2800);
  });

  it('extracts inline #tags and scales split category slices to primary currency', () => {
    const { note, tags } = extractNoteAndTags('Dinner with team #Friends #work', 'trip, #work');
    assert.equal(note, 'Dinner with team');
    assert.deepEqual(tags, ['trip', 'work', 'friends']);

    const state = buildEmptyState('PKR');
    state.fxRates = { PKR: 1, USD: 278 };
    state.wallets = [
      { id: 'w_usd', name: 'USD', type: 'Bank', currency: 'USD', openingBalance: 0 },
    ];
    const slices = txCategorySlices(state, {
      walletId: 'w_usd',
      amount: 100,
      splits: [
        { category: 'Groceries', amount: 60 },
        { category: 'Shopping', amount: 40 },
      ],
    });
    assert.equal(slices.length, 2);
    assert.equal(slices[0].amount, 60 * 278);
    assert.equal(slices[1].amount, 40 * 278);
  });
});

describe('Domain: Payday Cycle, Rollover Budgets & Due Bills', () => {
  it('computes calendar month and custom 25th payday cycle bounds', () => {
    const cal = getMonthCycleBounds('2026-12', 1);
    assert.equal(cal.start, '2026-12-01');
    assert.equal(cal.end, '2026-12-31');

    const payday = getMonthCycleBounds('2026-12', 25);
    assert.equal(payday.start, '2026-11-25');
    assert.equal(payday.end, '2026-12-24');
  });

  it('rolls over unspent budget surplus from previous cycle when rollover is enabled', () => {
    const state = buildEmptyState('PKR');
    state.budgets = {
      Groceries: { limit: 20000, rollover: true },
      'Food & Dining': { limit: 10000, rollover: false },
    };
    state.transactions = [
      {
        id: 'p1',
        type: 'expense',
        amount: 15000,
        date: '2026-11-10',
        walletId: 'w_cash',
        category: 'Groceries',
      },
      {
        id: 'p2',
        type: 'expense',
        amount: 6000,
        date: '2026-11-12',
        walletId: 'w_cash',
        category: 'Food & Dining',
      },
      {
        id: 'c1',
        type: 'expense',
        amount: 12000,
        date: '2026-12-05',
        walletId: 'w_cash',
        category: 'Groceries',
      },
    ];
    const decTxs = state.transactions.filter((t) => t.date.startsWith('2026-12'));
    const usage = computeBudgetUsage(state, decTxs, '2026-12');
    const groc = usage.find((u) => u.category === 'Groceries');
    const food = usage.find((u) => u.category === 'Food & Dining');
    assert.equal(groc.rolloverBonus, 5000);
    assert.equal(groc.effectiveLimit, 25000);
    assert.equal(food.rolloverBonus, 0);
    assert.equal(food.effectiveLimit, 10000);
  });

  it('computes subscription monthly burn and detects due recurring bills within 3 days', () => {
    const state = buildEmptyState('PKR');
    state.bills = [
      {
        id: 'b1',
        title: 'Rent',
        type: 'expense',
        cycle: 'monthly',
        amount: 30000,
        dueDay: 2,
        walletId: 'w_bank',
        lastLoggedMonth: '2026-12',
      },
      {
        id: 'b2',
        title: 'Fiber',
        type: 'expense',
        cycle: 'monthly',
        amount: 4500,
        dueDay: 12,
        walletId: 'w_bank',
        lastLoggedMonth: '',
      },
      {
        id: 'b3',
        title: 'Domain',
        type: 'expense',
        cycle: 'yearly',
        amount: 12000,
        dueDay: 25,
        walletId: 'w_bank',
        lastLoggedMonth: '',
      },
    ];
    assert.equal(billMonthlyEquivalent(state, state.bills[2]), 1000);
    const dueOn10th = getDueBillPayments(state, new Date(2026, 11, 10));
    assert.deepEqual(
      dueOn10th.map((d) => d.bill.id),
      ['b2']
    );
  });
});

describe('Domain: Wealth (Debt Payoff & 2.5% Zakat), Khata & Anomalies', () => {
  it('Avalanche saves interest compared to Snowball on higher-APR larger debt', () => {
    const debts = [
      { name: 'Small Low-APR Loan', balance: 20000, apr: 5, minPayment: 2000 },
      { name: 'High-APR Credit Card', balance: 50000, apr: 36, minPayment: 3000 },
    ];
    const snow = simulateDebtPayoff(debts, 5000, 'snowball');
    const aval = simulateDebtPayoff(debts, 5000, 'avalanche');
    assert.ok(aval.totalInterest < snow.totalInterest);
    assert.equal(snow.order[0], 'Small Low-APR Loan');
    assert.equal(aval.order[0], 'High-APR Credit Card');
  });

  it('estimates 2.5% Zakat accurately above and below Nisab', () => {
    const state = buildEmptyState('PKR');
    state.wallets = [
      { id: 'w1', name: 'Bank', type: 'Bank', currency: 'PKR', openingBalance: 100000 },
    ];
    state.assets = [
      { id: 'a1', name: 'Gold', kind: 'Gold', value: 200000, zakatEligible: true },
      { id: 'a2', name: 'Personal Car', kind: 'Other', value: 1500000, zakatEligible: false },
    ];
    state.ious = [
      {
        id: 'i1',
        direction: 'lent',
        person: 'Ali',
        amount: 50000,
        paidAmount: 10000,
        settled: false,
      },
    ];
    state.debts = [{ id: 'd1', name: 'EMI', balance: 40000, apr: 0, minPayment: 4000 }];
    // Zakatable = 100k + 200k + 40k - 40k = 300,000 -> 2.5% = 7,500
    const zAbove = estimateZakat(state, 180000);
    assert.equal(zAbove.netZakatable, 300000);
    assert.equal(zAbove.eligible, true);
    assert.equal(zAbove.zakatDue, 7500);

    const zBelow = estimateZakat(state, 400000);
    assert.equal(zBelow.eligible, false);
    assert.equal(zBelow.zakatDue, 0);
  });

  it('calculates Khata remaining balance, WhatsApp reminder, spending spikes, duplicates & top merchants', () => {
    const state = buildEmptyState('PKR');
    const iou = { direction: 'lent', person: 'Hamza', amount: 4500, paidAmount: 2000, note: 'BBQ' };
    assert.equal(iouRemaining(iou), 2500);
    assert.match(buildKhataReminderMessage(state, iou), /Hamza.*Rs\. 2,500.*BBQ/);

    state.transactions = [
      {
        id: '1',
        type: 'expense',
        amount: 10000,
        date: '2026-09-10',
        walletId: 'w_cash',
        category: 'Food & Dining',
        note: 'Cafe',
      },
      {
        id: '2',
        type: 'expense',
        amount: 10000,
        date: '2026-10-10',
        walletId: 'w_cash',
        category: 'Food & Dining',
        note: 'Cafe',
      },
      {
        id: '3',
        type: 'expense',
        amount: 10000,
        date: '2026-11-10',
        walletId: 'w_cash',
        category: 'Food & Dining',
        note: 'Cafe',
      },
      {
        id: '4',
        type: 'expense',
        amount: 7500,
        date: '2026-12-08',
        walletId: 'w_cash',
        category: 'Food & Dining',
        note: 'Cafe',
      },
      {
        id: '5',
        type: 'expense',
        amount: 7500,
        date: '2026-12-08',
        walletId: 'w_cash',
        category: 'Food & Dining',
        note: 'Cafe',
      },
    ];
    const decTxs = state.transactions.filter((t) => t.date.startsWith('2026-12'));
    const spikes = detectSpendingSpikes(
      state,
      [{ name: 'Food & Dining', amount: 15000 }],
      '2026-12'
    );
    assert.equal(spikes.length, 1);
    assert.equal(spikes[0].pctUp, 50);

    const dups = detectPossibleDuplicates(decTxs);
    assert.equal(dups.length, 1);

    const merchants = getTopMerchants(state, decTxs);
    assert.equal(merchants[0].name, 'Cafe');
    assert.equal(merchants[0].amount, 15000);
    assert.equal(merchants[0].count, 2);
  });
});

describe('Debt planner', () => {
  it('says when the payments never clear the debt', () => {
    const card = { name: 'Card', balance: 100000, apr: 36, minPayment: 2000 };
    assert.equal(simulateDebtPayoff([card], 0, 'snowball').isPaidOff, false);
    const faster = simulateDebtPayoff([card], 3000, 'snowball');
    assert.equal(faster.isPaidOff, true);
    assert.ok(faster.months > 20 && faster.months < 40);
  });
});
