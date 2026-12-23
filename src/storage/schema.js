// @ts-check
/**
 * State schema, versioned migrations, and sample/empty state factories.
 */

import {
  CURRENCIES,
  DEFAULT_CATEGORIES,
  DEFAULT_FX_RATES,
  NISAB_PKR,
  SCHEMA_VERSION,
} from '../config/constants.js';
import { shiftMonth, todayISO, uid } from '../domain/dates.js';
import { computeWalletBalances } from '../domain/ledger.js';
import { convertCurrency, roundMoney } from '../domain/money.js';

/** @param {string} currency @param {Record<string, number>} [fxRates] */
const defaultNisab = (currency, fxRates = DEFAULT_FX_RATES) =>
  roundMoney(convertCurrency(NISAB_PKR, 'PKR', currency, fxRates));

/**
 * Create a clean, empty user state ready for real data.
 * @param {string} [currency='PKR']
 * @param {string} [theme='light']
 */
export function buildEmptyState(currency = 'PKR', theme = 'light') {
  return {
    schemaVersion: SCHEMA_VERSION,
    isDemo: false,
    currency,
    theme,
    privacyBlur: false,
    categories: {
      expense: [...DEFAULT_CATEGORIES.expense],
      income: [...DEFAULT_CATEGORIES.income],
    },
    presets: [],
    wallets: [
      { id: 'w_cash', name: 'Cash', type: 'Cash', currency, openingBalance: 0 },
      { id: 'w_bank', name: 'Bank Account', type: 'Bank', currency, openingBalance: 0 },
    ],
    transactions: [],
    budgets: {},
    bills: [],
    ious: [],
    goals: [],
    assets: [],
    debts: [],
    rules: [],
    fxRates: { ...DEFAULT_FX_RATES },
    paydayStartDay: 1,
    zakatNisab: defaultNisab(currency),
    pinHash: '',
    lastBackupAt: '',
    unsavedChanges: 0,
  };
}

/**
 * Create realistic 6-month Pakistan + multi-currency demo state.
 */
export function buildSampleState() {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const day = (n, targetYm = ym) => `${targetYm}-${String(Math.min(n, 28)).padStart(2, '0')}`;

  const wBank = 'w_bank';
  const wCash = 'w_cash';
  const wMobile = 'w_mobile';
  const wSavings = 'w_savings';

  const historicalTxs = [];
  const pastProfiles = [
    {
      offset: -5,
      inc: 145000,
      side: 12000,
      rent: 38000,
      bills: 13500,
      groc: 19000,
      food: 14500,
      misc: 22000,
    },
    {
      offset: -4,
      inc: 145000,
      side: 26000,
      rent: 38000,
      bills: 15800,
      groc: 20500,
      food: 12800,
      misc: 19500,
    },
    {
      offset: -3,
      inc: 145000,
      side: 18000,
      rent: 38000,
      bills: 14900,
      groc: 18200,
      food: 16200,
      misc: 31000,
    },
    {
      offset: -2,
      inc: 145000,
      side: 40000,
      rent: 38000,
      bills: 13100,
      groc: 21000,
      food: 13400,
      misc: 24000,
    },
    {
      offset: -1,
      inc: 145000,
      side: 22000,
      rent: 38000,
      bills: 14400,
      groc: 19800,
      food: 15100,
      misc: 27500,
    },
  ];
  pastProfiles.forEach((p) => {
    const mKey = shiftMonth(ym, p.offset);
    historicalTxs.push(
      {
        id: uid(),
        type: 'income',
        amount: p.inc,
        date: day(1, mKey),
        walletId: wBank,
        category: 'Salary',
        note: 'Monthly salary credit',
        tags: ['work'],
      },
      {
        id: uid(),
        type: 'transfer',
        amount: 48000,
        date: day(2, mKey),
        walletId: wBank,
        toWalletId: wMobile,
        category: 'Transfer',
        note: 'Monthly wallet top-up',
        tags: [],
      },
      {
        id: uid(),
        type: 'transfer',
        amount: 15000,
        date: day(3, mKey),
        walletId: wBank,
        toWalletId: wCash,
        category: 'Transfer',
        note: 'ATM withdrawal for daily cash',
        tags: [],
      },
      {
        id: uid(),
        type: 'income',
        amount: p.side,
        date: day(14, mKey),
        walletId: wBank,
        category: 'Freelance',
        note: 'Client project milestone',
        tags: ['freelance'],
      },
      {
        id: uid(),
        type: 'expense',
        amount: p.rent,
        date: day(2, mKey),
        walletId: wBank,
        category: 'Rent & Housing',
        note: 'Apartment rent share',
        tags: ['fixed'],
      },
      {
        id: uid(),
        type: 'expense',
        amount: p.bills,
        date: day(6, mKey),
        walletId: wBank,
        category: 'Bills & Utilities',
        note: 'Utilities & internet',
        tags: ['fixed'],
      },
      {
        id: uid(),
        type: 'expense',
        amount: p.groc,
        date: day(9, mKey),
        walletId: wMobile,
        category: 'Groceries',
        note: 'Monthly groceries',
        tags: [],
      },
      {
        id: uid(),
        type: 'expense',
        amount: p.food,
        date: day(17, mKey),
        walletId: wCash,
        category: 'Food & Dining',
        note: 'Dining, lunches & chai',
        tags: ['work'],
      },
      {
        id: uid(),
        type: 'expense',
        amount: p.misc,
        date: day(23, mKey),
        walletId: wMobile,
        category: 'Shopping',
        note: 'Transport, family & misc',
        tags: [],
      }
    );
  });

  const sample = {
    schemaVersion: SCHEMA_VERSION,
    isDemo: true,
    currency: 'PKR',
    theme: 'light',
    privacyBlur: false,
    categories: {
      expense: [...DEFAULT_CATEGORIES.expense],
      income: [...DEFAULT_CATEGORIES.income],
    },
    presets: [
      {
        id: uid(),
        label: 'Chai',
        type: 'expense',
        amount: 200,
        walletId: wCash,
        category: 'Food & Dining',
        tags: ['work'],
      },
      {
        id: uid(),
        label: 'Office Lunch',
        type: 'expense',
        amount: 550,
        walletId: wCash,
        category: 'Food & Dining',
        tags: ['work'],
      },
      {
        id: uid(),
        label: 'Fuel Refill',
        type: 'expense',
        amount: 1500,
        walletId: wCash,
        category: 'Transport & Fuel',
        tags: [],
      },
      {
        id: uid(),
        label: 'Groceries Run',
        type: 'expense',
        amount: 2500,
        walletId: wMobile,
        category: 'Groceries',
        tags: [],
      },
    ],
    wallets: [
      {
        id: wBank,
        name: 'Main Bank Account',
        type: 'Bank',
        currency: 'PKR',
        openingBalance: 42000,
      },
      {
        id: wMobile,
        name: 'SadaPay / EasyPaisa',
        type: 'Mobile Wallet',
        currency: 'PKR',
        openingBalance: 8500,
      },
      { id: wCash, name: 'Cash Pocket', type: 'Cash', currency: 'PKR', openingBalance: 4500 },
      {
        id: wSavings,
        name: 'Emergency Savings',
        type: 'Savings',
        currency: 'PKR',
        openingBalance: 65000,
      },
      { id: 'w_usd', name: 'Payoneer USD', type: 'Bank', currency: 'USD', openingBalance: 240 },
    ],
    transactions: [
      ...historicalTxs,
      {
        id: uid(),
        type: 'income',
        amount: 145000,
        date: day(1),
        walletId: wBank,
        category: 'Salary',
        note: 'Monthly salary credit',
        tags: ['work'],
      },
      {
        id: uid(),
        type: 'income',
        amount: 32000,
        date: day(9),
        walletId: wBank,
        category: 'Freelance',
        note: 'UI design landing page milestone',
        tags: ['freelance'],
      },
      {
        id: uid(),
        type: 'income',
        amount: 4500,
        date: day(14),
        walletId: wMobile,
        category: 'Refund / Cashback',
        note: 'Order refund & card cashback',
        tags: [],
      },
      {
        id: uid(),
        type: 'transfer',
        amount: 25000,
        date: day(2),
        walletId: wBank,
        toWalletId: wMobile,
        category: 'Transfer',
        note: 'Monthly wallet top-up',
        tags: [],
      },
      {
        id: uid(),
        type: 'transfer',
        amount: 12000,
        date: day(3),
        walletId: wBank,
        toWalletId: wCash,
        category: 'Transfer',
        note: 'ATM withdrawal for daily cash',
        tags: [],
      },
      {
        id: uid(),
        type: 'transfer',
        amount: 20000,
        date: day(4),
        walletId: wBank,
        toWalletId: wSavings,
        category: 'Transfer',
        note: 'Monthly savings stash',
        tags: [],
      },
      {
        id: uid(),
        type: 'expense',
        amount: 38000,
        date: day(2),
        walletId: wBank,
        category: 'Rent & Housing',
        note: 'Apartment rent share',
        tags: ['fixed'],
      },
      {
        id: uid(),
        type: 'expense',
        amount: 14200,
        date: day(5),
        walletId: wBank,
        category: 'Bills & Utilities',
        note: 'Electricity, gas & fiber internet',
        tags: ['fixed'],
      },
      {
        id: uid(),
        type: 'expense',
        amount: 18500,
        date: day(6),
        walletId: wMobile,
        category: 'Groceries',
        note: 'Monthly groceries & essentials',
        tags: [],
      },
      {
        id: uid(),
        type: 'expense',
        amount: 6400,
        date: day(8),
        walletId: wCash,
        category: 'Transport & Fuel',
        note: 'Fuel refill & rides',
        tags: ['winter-trip'],
      },
      {
        id: uid(),
        type: 'expense',
        amount: 4200,
        date: day(10),
        walletId: wMobile,
        category: 'Food & Dining',
        note: 'Dinner with friends',
        tags: ['friends', 'winter-trip'],
      },
      {
        id: uid(),
        type: 'expense',
        amount: 15000,
        date: day(11),
        walletId: wBank,
        category: 'Family & Support',
        note: 'Sent home',
        tags: ['fixed'],
      },
      {
        id: uid(),
        type: 'expense',
        amount: 3100,
        date: day(13),
        walletId: wCash,
        category: 'Food & Dining',
        note: 'Office lunches & chai',
        tags: ['work'],
      },
      {
        id: uid(),
        type: 'expense',
        amount: 2900,
        date: day(15),
        walletId: wMobile,
        category: 'Subscriptions',
        note: 'Cloud storage, Spotify & mobile package',
        tags: ['fixed'],
      },
      {
        id: uid(),
        type: 'expense',
        amount: 7800,
        date: day(17),
        walletId: wMobile,
        category: 'Shopping',
        note: 'Winter jacket & earphones',
        tags: ['winter-trip'],
      },
      {
        id: uid(),
        type: 'expense',
        amount: 3650,
        date: day(19),
        walletId: wCash,
        category: 'Food & Dining',
        note: 'Weekend takeout & coffee',
        tags: ['friends'],
      },
      {
        id: uid(),
        type: 'expense',
        amount: 2400,
        date: day(21),
        walletId: wCash,
        category: 'Transport & Fuel',
        note: 'Bike maintenance & fuel',
        tags: ['work'],
      },
      {
        id: uid(),
        type: 'expense',
        amount: 8200,
        date: day(22),
        walletId: wMobile,
        category: 'Split',
        note: 'Imtiaz supermarket run',
        tags: [],
        splits: [
          { category: 'Groceries', amount: 5400 },
          { category: 'Shopping', amount: 2800 },
        ],
      },
    ],
    budgets: {
      'Food & Dining': { limit: 15000, rollover: false },
      Groceries: { limit: 22000, rollover: true },
      'Transport & Fuel': { limit: 12000, rollover: true },
      Shopping: { limit: 10000, rollover: true },
      'Bills & Utilities': { limit: 16000, rollover: false },
    },
    bills: [
      {
        id: uid(),
        title: 'Apartment Rent',
        type: 'expense',
        cycle: 'monthly',
        amount: 38000,
        dueDay: 2,
        walletId: wBank,
        category: 'Rent & Housing',
        lastLoggedMonth: ym,
        priceHistory: [{ date: shiftMonth(ym, -3) + '-01', amount: 38000 }],
      },
      {
        id: uid(),
        title: 'Fiber Internet',
        type: 'expense',
        cycle: 'monthly',
        amount: 4500,
        dueDay: 10,
        walletId: wMobile,
        category: 'Bills & Utilities',
        lastLoggedMonth: '',
        priceHistory: [
          { date: shiftMonth(ym, -4) + '-10', amount: 4000 },
          { date: ym + '-01', amount: 4500 },
        ],
      },
      {
        id: uid(),
        title: 'Gym Membership',
        type: 'expense',
        cycle: 'monthly',
        amount: 5000,
        dueDay: 15,
        walletId: wCash,
        category: 'Health & Medical',
        lastLoggedMonth: '',
        priceHistory: [{ date: ym + '-01', amount: 5000 }],
      },
      {
        id: uid(),
        title: 'Cloud Backup & Domain',
        type: 'expense',
        cycle: 'yearly',
        amount: 14400,
        dueDay: 20,
        walletId: wMobile,
        category: 'Subscriptions',
        lastLoggedMonth: '',
        priceHistory: [{ date: ym + '-01', amount: 14400 }],
      },
      {
        id: uid(),
        title: 'Monthly Salary',
        type: 'income',
        cycle: 'monthly',
        amount: 145000,
        dueDay: 1,
        walletId: wBank,
        category: 'Salary',
        lastLoggedMonth: ym,
        priceHistory: [{ date: ym + '-01', amount: 145000 }],
      },
    ],
    ious: [
      {
        id: uid(),
        direction: 'lent',
        person: 'Hamza',
        amount: 4500,
        paidAmount: 2000,
        payments: [
          {
            id: uid(),
            amount: 2000,
            date: day(15),
            walletId: wMobile,
            note: 'SadaPay partial return',
          },
        ],
        date: day(10),
        note: 'BBQ dinner split',
        settled: false,
      },
      {
        id: uid(),
        direction: 'lent',
        person: 'Bilal',
        amount: 3000,
        paidAmount: 0,
        payments: [],
        date: day(16),
        note: 'Concert tickets',
        settled: false,
      },
      {
        id: uid(),
        direction: 'borrowed',
        person: 'Usman',
        amount: 2000,
        paidAmount: 0,
        payments: [],
        date: day(18),
        note: 'Covered fuel when ATM was down',
        settled: false,
      },
    ],
    goals: [
      {
        id: uid(),
        name: 'Emergency Fund',
        target: 150000,
        saved: 85000,
        deadline: `${now.getFullYear() + 1}-06-30`,
      },
      {
        id: uid(),
        name: 'New Laptop',
        target: 180000,
        saved: 52000,
        deadline: `${now.getFullYear() + 1}-04-15`,
      },
      {
        id: uid(),
        name: 'Northern Areas Trip',
        target: 45000,
        saved: 18000,
        deadline: `${now.getFullYear() + 1}-03-01`,
      },
    ],
    assets: [
      {
        id: uid(),
        name: 'Gold Savings (1.5 Tola)',
        kind: 'Gold',
        value: 420000,
        zakatEligible: true,
      },
      {
        id: uid(),
        name: 'Meezan Mutual Fund',
        kind: 'Mutual Fund',
        value: 125000,
        zakatEligible: true,
      },
      {
        id: uid(),
        name: 'Office Committee (BC)',
        kind: 'Committee (BC)',
        value: 60000,
        zakatEligible: true,
      },
    ],
    debts: [
      { id: uid(), name: 'Laptop 0% Bank EMI', balance: 48000, apr: 0, minPayment: 8000 },
      { id: uid(), name: 'Credit Card Balance', balance: 22000, apr: 36, minPayment: 3000 },
    ],
    rules: [
      { id: uid(), keyword: 'foodpanda', type: 'expense', category: 'Food & Dining' },
      { id: uid(), keyword: 'indrive', type: 'expense', category: 'Transport & Fuel' },
      { id: uid(), keyword: 'upwork', type: 'income', category: 'Freelance' },
    ],
    fxRates: { ...DEFAULT_FX_RATES },
    paydayStartDay: 1,
    zakatNisab: NISAB_PKR,
    pinHash: '',
    lastBackupAt: '',
    unsavedChanges: 0,
  };
  return { ...sample, demoIds: rowIds(sample) };
}

const LIST_KEYS = [
  'wallets',
  'transactions',
  'presets',
  'bills',
  'ious',
  'goals',
  'assets',
  'debts',
  'rules',
];

/** @param {any} state @returns {string[]} ids of the records in every list */
const rowIds = (state) => LIST_KEYS.flatMap((k) => state[k].map((row) => row.id));

/**
 * Records the user added while the sample data was loaded.
 * @param {any} state
 * @returns {Record<string, any[]>} by list name
 */
function ownRows(state) {
  const demoIds = new Set(state.demoIds);
  return Object.fromEntries(
    LIST_KEYS.map((k) => [k, state[k].filter((row) => !demoIds.has(row.id))])
  );
}

/** @param {any} state @returns {number} how many records the user added to the sample data */
export function countOwnRows(state) {
  return Object.values(ownRows(state)).flat().length;
}

/**
 * Remove the sample data and keep what the user added, with the sample wallets they used.
 * @param {any} state
 * @returns {any}
 */
export function removeSampleData(state) {
  const sample = buildSampleState();
  const empty = buildEmptyState(state.currency, state.theme);
  const own = ownRows(state);
  const usedIds = new Set(
    [...own.transactions, ...own.presets, ...own.bills].flatMap((r) => [r.walletId, r.toWalletId])
  );
  const ownBalances = computeWalletBalances({
    ...state,
    transactions: own.transactions,
    wallets: state.wallets.map((w) => ({ ...w, openingBalance: 0 })),
  });
  const shownBalances = computeWalletBalances(state);

  const sampleWallets = state.wallets
    .filter((w) => !own.wallets.includes(w))
    .flatMap((w) => {
      const original = sample.wallets.find((x) => x.id === w.id);
      // A balance the user corrected is their real one, so keep what the wallet shows
      const isCorrected = original?.openingBalance !== w.openingBalance;
      if (!isCorrected && original?.name === w.name && !usedIds.has(w.id)) return [];
      const openingBalance = isCorrected
        ? roundMoney(shownBalances[w.id].balance - ownBalances[w.id].balance)
        : 0;
      return [{ ...w, openingBalance }];
    });
  const wallets = [...sampleWallets, ...own.wallets];

  const next = {
    ...state,
    ...own,
    isDemo: false,
    wallets: wallets.length ? wallets : empty.wallets,
    budgets: Object.fromEntries(
      Object.entries(state.budgets).filter(([category]) => !(category in sample.budgets))
    ),
    lastBackupAt: '',
    unsavedChanges: own.transactions.length,
  };
  delete next.demoIds;
  return next;
}

/** Fields that must hold a number, so that a changed backup can't put text or code in them. */
const NUMBER_KEYS = [
  'amount',
  'toAmount',
  'openingBalance',
  'dueDay',
  'dueMonth',
  'dueWeekday',
  'paidAmount',
  'target',
  'saved',
  'value',
  'balance',
  'apr',
  'minPayment',
];

/** Turn text in the number fields of a record, and of the records inside it, into numbers. */
function cleanNumbers(row) {
  NUMBER_KEYS.forEach((k) => {
    if (typeof row[k] === 'string') row[k] = Number(row[k]) || 0;
  });
  [row.splits, row.payments, row.priceHistory].forEach((list) => {
    if (Array.isArray(list)) list.filter(isRow).forEach(cleanNumbers);
  });
}

/** @param {any} row */
const isRow = (row) => !!row && typeof row === 'object' && !Array.isArray(row);

/**
 * Whether any saved list holds an entry that is not a record (e.g. null).
 * @param {any} raw
 * @returns {boolean}
 */
export function hasDamagedRows(raw) {
  return LIST_KEYS.some((k) => Array.isArray(raw?.[k]) && !raw[k].every(isRow));
}

/**
 * Normalize and upgrade any legacy or restored state to the current schemaVersion.
 * @param {any} raw
 */
export function migrateState(raw) {
  const s = raw && typeof raw === 'object' ? raw : buildEmptyState();
  const savedVersion = Number(s.schemaVersion) || 0;
  s.schemaVersion = SCHEMA_VERSION;

  if (
    !s.categories ||
    !Array.isArray(s.categories.expense) ||
    !Array.isArray(s.categories.income)
  ) {
    s.categories = {
      expense: [...DEFAULT_CATEGORIES.expense],
      income: [...DEFAULT_CATEGORIES.income],
    };
  }
  // One damaged entry must not make the rest unreadable
  LIST_KEYS.forEach((k) => {
    s[k] = Array.isArray(s[k]) ? s[k].filter(isRow) : [];
    s[k].forEach((row) => {
      if (!row.id) row.id = uid();
      cleanNumbers(row);
    });
  });
  if (s.isDemo && !Array.isArray(s.demoIds)) {
    // Sample data from before the ids were kept. It was all created within a moment, and the
    // middle part of an id is the time it was made.
    const madeAt = (row) => parseInt(String(row?.id).split('_')[1], 36);
    const start = madeAt(s.transactions[0]);
    s.demoIds = rowIds(s).filter((id) => /^w_/.test(id) || Math.abs(madeAt({ id }) - start) < 1000);
  }
  if (!s.budgets || typeof s.budgets !== 'object') s.budgets = {};
  if (!s.fxRates || typeof s.fxRates !== 'object') s.fxRates = { ...DEFAULT_FX_RATES };
  else s.fxRates = { ...DEFAULT_FX_RATES, ...s.fxRates, PKR: 1 };

  if (typeof s.paydayStartDay !== 'number' || s.paydayStartDay < 1 || s.paydayStartDay > 28) {
    s.paydayStartDay = 1;
  }
  if (typeof s.pinHash !== 'string') s.pinHash = '';
  if (typeof s.lastBackupAt !== 'string') s.lastBackupAt = '';
  if (typeof s.unsavedChanges !== 'number') s.unsavedChanges = 0;
  if (s.theme !== 'dark') s.theme = 'light';

  if (!CURRENCIES[s.currency]) s.currency = 'PKR';
  // Up to version 2 everyone started with an outdated 180,000, whatever the currency
  const hasOldNisab = savedVersion < 3 && s.zakatNisab === 180000;
  if (typeof s.zakatNisab !== 'number' || s.zakatNisab < 0 || hasOldNisab) {
    s.zakatNisab = defaultNisab(s.currency, s.fxRates);
  }
  s.wallets.forEach((w) => {
    if (!w.currency || !CURRENCIES[w.currency]) w.currency = s.currency || 'PKR';
  });
  s.bills.forEach((b) => {
    if (!b.cycle) b.cycle = 'monthly';
    b.dueDay = Math.min(31, Math.max(1, Math.round(b.dueDay) || 1));
    if (!Array.isArray(b.priceHistory) || b.priceHistory.length === 0) {
      b.priceHistory = [{ date: todayISO(), amount: Number(b.amount) || 0 }];
    }
  });
  s.transactions.forEach((t) => {
    if (!Array.isArray(t.tags)) t.tags = [];
    if (t.splits && !Array.isArray(t.splits)) delete t.splits;
  });
  s.ious.forEach((x) => {
    if (typeof x.paidAmount !== 'number') x.paidAmount = x.settled ? Number(x.amount) || 0 : 0;
    if (!Array.isArray(x.payments)) x.payments = [];
    x.settled = Number(x.amount) - Number(x.paidAmount) <= 0.005;
  });

  return s;
}
