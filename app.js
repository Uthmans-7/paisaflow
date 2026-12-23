/* ============================================================
   PaisaFlow — 100% Offline Personal Finance & Cashflow Engine
   Zero dependencies. Stores all data privately in localStorage.
   ============================================================ */

(() => {
  'use strict';

  const STORAGE_KEY = 'paisaflow_v1_state';

  const CURRENCIES = {
    PKR: { symbol: 'Rs. ', decimals: 0 },
    USD: { symbol: '$', decimals: 2 },
    EUR: { symbol: '€', decimals: 2 },
    GBP: { symbol: '£', decimals: 2 },
    AED: { symbol: 'AED ', decimals: 2 },
    INR: { symbol: '₹', decimals: 0 },
  };

  const DEFAULT_CATEGORIES = {
    expense: [
      'Food & Dining',
      'Groceries',
      'Rent & Housing',
      'Bills & Utilities',
      'Transport & Fuel',
      'Shopping',
      'Health & Medical',
      'Subscriptions',
      'Family & Support',
      'Entertainment',
      'Education',
      'Other Expense',
    ],
    income: [
      'Salary',
      'Freelance',
      'Business',
      'Bonus / Gift',
      'Refund / Cashback',
      'Investment Return',
      'Other Income',
    ],
  };

  const KEYWORD_HINTS = {
    expense: [
      { re: /\b(chai|tea|coffee|lunch|dinner|breakfast|paratha|biryani|burger|pizza|shawarma|cafe|foodpanda|kfc|mcd|restaurant|snack|takeout)\b/i, cat: 'Food & Dining' },
      { re: /\b(grocery|groceries|mart|milk|bread|eggs|fruit|veg|sabzi|imtiaz|naheed|alfatah|metro|supermarket)\b/i, cat: 'Groceries' },
      { re: /\b(fuel|petrol|diesel|cng|uber|indrive|careem|yango|rickshaw|bike|bus|toll|parking|ride|metrobus)\b/i, cat: 'Transport & Fuel' },
      { re: /\b(rent|hostel|flat|apartment|maintenance|society)\b/i, cat: 'Rent & Housing' },
      { re: /\b(bill|electric|electricity|wapda|lesco|iesco|ke|gas|ssgc|sngpl|internet|wifi|fiber|ptcl|nayatel|stormfiber|water)\b/i, cat: 'Bills & Utilities' },
      { re: /\b(netflix|spotify|icloud|youtube|chatgpt|claude|package|easyload|load|bundle|sim|subscription)\b/i, cat: 'Subscriptions' },
      { re: /\b(gym|doctor|pharmacy|med|medicine|hospital|clinic|dental|lab)\b/i, cat: 'Health & Medical' },
      { re: /\b(daraz|jacket|shoes|shirt|clothes|earphone|headphones|shopping|mall|amazon)\b/i, cat: 'Shopping' },
      { re: /\b(home|family|parents|ammi|abbu|mama|papa|sister|brother|gift)\b/i, cat: 'Family & Support' },
      { re: /\b(movie|cinema|concert|game|steam|ps5|outing|bowling)\b/i, cat: 'Entertainment' },
      { re: /\b(book|course|tuition|uni|university|fee|udemy|exam)\b/i, cat: 'Education' },
    ],
    income: [
      { re: /\b(salary|paycheck|stipend|payroll)\b/i, cat: 'Salary' },
      { re: /\b(freelance|client|upwork|fiverr|milestone|project|design|dev)\b/i, cat: 'Freelance' },
      { re: /\b(business|sale|invoice|shop|store|profit)\b/i, cat: 'Business' },
      { re: /\b(bonus|gift|eidi|award)\b/i, cat: 'Bonus / Gift' },
      { re: /\b(refund|cashback|return|reimburse)\b/i, cat: 'Refund / Cashback' },
      { re: /\b(dividend|interest|stock|crypto|mutual|invest)\b/i, cat: 'Investment Return' },
    ],
  };

  const uid = () =>
    'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);

  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const monthKeyFromDate = (dateStr) => (dateStr ? dateStr.slice(0, 7) : todayISO().slice(0, 7));

  const formatMonthLabel = (ym) => {
    if (ym === 'ALL') return 'All Time';
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  };

  const shiftMonth = (ym, delta) => {
    const base = ym === 'ALL' ? todayISO().slice(0, 7) : ym;
    const [y, m] = base.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };

  const escapeHTML = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  function parseTags(raw) {
    if (!raw) return [];
    const tokens = Array.isArray(raw) ? raw : String(raw).split(/[\s,]+/);
    const seen = new Set();
    const out = [];
    tokens.forEach((tok) => {
      const clean = String(tok).trim().replace(/^#+/, '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    });
    return out;
  }

  function extractNoteAndTags(noteStr, explicitTagsStr = '') {
    const inlineTags = [];
    const cleanedNote = String(noteStr || '')
      .replace(/(^|\s)#([a-zA-Z0-9_-]+)/g, (_, pre, tag) => {
        inlineTags.push(tag);
        return pre;
      })
      .replace(/\s+/g, ' ')
      .trim();
    const tags = parseTags([...parseTags(explicitTagsStr), ...inlineTags]);
    return { note: cleanedNote, tags };
  }

  function buildSampleState() {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const day = (n, targetYm = ym) => `${targetYm}-${String(Math.min(n, 28)).padStart(2, '0')}`;

    const wBank = 'w_bank';
    const wCash = 'w_cash';
    const wMobile = 'w_mobile';
    const wSavings = 'w_savings';

    // Generate 5 prior months of realistic history so the 6-Month Trend chart shines immediately
    const historicalTxs = [];
    const pastProfiles = [
      { offset: -5, inc: 145000, side: 12000, rent: 38000, bills: 13500, groc: 19000, food: 14500, misc: 22000 },
      { offset: -4, inc: 145000, side: 26000, rent: 38000, bills: 15800, groc: 20500, food: 12800, misc: 19500 },
      { offset: -3, inc: 145000, side: 18000, rent: 38000, bills: 14900, groc: 18200, food: 16200, misc: 31000 },
      { offset: -2, inc: 145000, side: 40000, rent: 38000, bills: 13100, groc: 21000, food: 13400, misc: 24000 },
      { offset: -1, inc: 145000, side: 22000, rent: 38000, bills: 14400, groc: 19800, food: 15100, misc: 27500 },
    ];
    pastProfiles.forEach((p) => {
      const mKey = shiftMonth(ym, p.offset);
      historicalTxs.push(
        { id: uid(), type: 'income', amount: p.inc, date: day(1, mKey), walletId: wBank, category: 'Salary', note: 'Monthly salary credit', tags: ['work'] },
        { id: uid(), type: 'income', amount: p.side, date: day(14, mKey), walletId: wBank, category: 'Freelance', note: 'Client project milestone', tags: ['freelance'] },
        { id: uid(), type: 'expense', amount: p.rent, date: day(2, mKey), walletId: wBank, category: 'Rent & Housing', note: 'Apartment rent share', tags: ['fixed'] },
        { id: uid(), type: 'expense', amount: p.bills, date: day(6, mKey), walletId: wBank, category: 'Bills & Utilities', note: 'Utilities & internet', tags: ['fixed'] },
        { id: uid(), type: 'expense', amount: p.groc, date: day(9, mKey), walletId: wMobile, category: 'Groceries', note: 'Monthly groceries', tags: [] },
        { id: uid(), type: 'expense', amount: p.food, date: day(17, mKey), walletId: wCash, category: 'Food & Dining', note: 'Dining, lunches & chai', tags: ['work'] },
        { id: uid(), type: 'expense', amount: p.misc, date: day(23, mKey), walletId: wMobile, category: 'Shopping', note: 'Transport, family & misc', tags: [] }
      );
    });

    return {
      isDemo: true,
      currency: 'PKR',
      theme: 'light',
      privacyBlur: false,
      categories: {
        expense: [...DEFAULT_CATEGORIES.expense],
        income: [...DEFAULT_CATEGORIES.income],
      },
      presets: [
        { id: uid(), label: 'Chai', type: 'expense', amount: 200, walletId: wCash, category: 'Food & Dining', tags: ['work'] },
        { id: uid(), label: 'Office Lunch', type: 'expense', amount: 550, walletId: wCash, category: 'Food & Dining', tags: ['work'] },
        { id: uid(), label: 'Fuel Refill', type: 'expense', amount: 1500, walletId: wCash, category: 'Transport & Fuel', tags: [] },
        { id: uid(), label: 'Groceries Run', type: 'expense', amount: 2500, walletId: wMobile, category: 'Groceries', tags: [] },
      ],
      wallets: [
        { id: wBank, name: 'Main Bank Account', type: 'Bank', currency: 'PKR', openingBalance: 42000 },
        { id: wMobile, name: 'SadaPay / EasyPaisa', type: 'Mobile Wallet', currency: 'PKR', openingBalance: 8500 },
        { id: wCash, name: 'Cash Pocket', type: 'Cash', currency: 'PKR', openingBalance: 4500 },
        { id: wSavings, name: 'Emergency Savings', type: 'Savings', currency: 'PKR', openingBalance: 65000 },
        { id: 'w_usd', name: 'Payoneer USD', type: 'Bank', currency: 'USD', openingBalance: 240 },
      ],
      transactions: [
        ...historicalTxs,
        { id: uid(), type: 'income', amount: 145000, date: day(1), walletId: wBank, category: 'Salary', note: 'Monthly salary credit', tags: ['work'] },
        { id: uid(), type: 'income', amount: 32000, date: day(9), walletId: wBank, category: 'Freelance', note: 'UI design landing page milestone', tags: ['freelance'] },
        { id: uid(), type: 'income', amount: 4500, date: day(14), walletId: wMobile, category: 'Refund / Cashback', note: 'Order refund & card cashback', tags: [] },
        { id: uid(), type: 'transfer', amount: 25000, date: day(2), walletId: wBank, toWalletId: wMobile, category: 'Transfer', note: 'Monthly wallet top-up', tags: [] },
        { id: uid(), type: 'transfer', amount: 12000, date: day(3), walletId: wBank, toWalletId: wCash, category: 'Transfer', note: 'ATM withdrawal for daily cash', tags: [] },
        { id: uid(), type: 'transfer', amount: 20000, date: day(4), walletId: wBank, toWalletId: wSavings, category: 'Transfer', note: 'Monthly savings stash', tags: [] },
        { id: uid(), type: 'expense', amount: 38000, date: day(2), walletId: wBank, category: 'Rent & Housing', note: 'Apartment rent share', tags: ['fixed'] },
        { id: uid(), type: 'expense', amount: 14200, date: day(5), walletId: wBank, category: 'Bills & Utilities', note: 'Electricity, gas & fiber internet', tags: ['fixed'] },
        { id: uid(), type: 'expense', amount: 18500, date: day(6), walletId: wMobile, category: 'Groceries', note: 'Monthly groceries & essentials', tags: [] },
        { id: uid(), type: 'expense', amount: 6400, date: day(8), walletId: wCash, category: 'Transport & Fuel', note: 'Fuel refill & rides', tags: ['winter-trip'] },
        { id: uid(), type: 'expense', amount: 4200, date: day(10), walletId: wMobile, category: 'Food & Dining', note: 'Dinner with friends', tags: ['friends', 'winter-trip'] },
        { id: uid(), type: 'expense', amount: 15000, date: day(11), walletId: wBank, category: 'Family & Support', note: 'Sent home', tags: ['fixed'] },
        { id: uid(), type: 'expense', amount: 3100, date: day(13), walletId: wCash, category: 'Food & Dining', note: 'Office lunches & chai', tags: ['work'] },
        { id: uid(), type: 'expense', amount: 2900, date: day(15), walletId: wMobile, category: 'Subscriptions', note: 'Cloud storage, Spotify & mobile package', tags: ['fixed'] },
        { id: uid(), type: 'expense', amount: 7800, date: day(17), walletId: wMobile, category: 'Shopping', note: 'Winter jacket & earphones', tags: ['winter-trip'] },
        { id: uid(), type: 'expense', amount: 3650, date: day(19), walletId: wCash, category: 'Food & Dining', note: 'Weekend takeout & coffee', tags: ['friends'] },
        { id: uid(), type: 'expense', amount: 2400, date: day(21), walletId: wCash, category: 'Transport & Fuel', note: 'Bike maintenance & fuel', tags: ['work'] },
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
        'Groceries': { limit: 22000, rollover: true },
        'Transport & Fuel': { limit: 12000, rollover: true },
        'Shopping': { limit: 10000, rollover: true },
        'Bills & Utilities': { limit: 16000, rollover: false },
      },
      bills: [
        { id: uid(), title: 'Apartment Rent', type: 'expense', cycle: 'monthly', amount: 38000, dueDay: 2, walletId: wBank, category: 'Rent & Housing', lastLoggedMonth: ym, priceHistory: [{ date: shiftMonth(ym, -3) + '-01', amount: 38000 }] },
        { id: uid(), title: 'Fiber Internet', type: 'expense', cycle: 'monthly', amount: 4500, dueDay: 10, walletId: wMobile, category: 'Bills & Utilities', lastLoggedMonth: '', priceHistory: [{ date: shiftMonth(ym, -4) + '-10', amount: 4000 }, { date: ym + '-01', amount: 4500 }] },
        { id: uid(), title: 'Gym Membership', type: 'expense', cycle: 'monthly', amount: 5000, dueDay: 15, walletId: wCash, category: 'Health & Medical', lastLoggedMonth: '', priceHistory: [{ date: ym + '-01', amount: 5000 }] },
        { id: uid(), title: 'Cloud Backup & Domain', type: 'expense', cycle: 'yearly', amount: 14400, dueDay: 20, walletId: wMobile, category: 'Subscriptions', lastLoggedMonth: '', priceHistory: [{ date: ym + '-01', amount: 14400 }] },
        { id: uid(), title: 'Monthly Salary', type: 'income', cycle: 'monthly', amount: 145000, dueDay: 1, walletId: wBank, category: 'Salary', lastLoggedMonth: ym, priceHistory: [{ date: ym + '-01', amount: 145000 }] },
      ],
      ious: [
        {
          id: uid(),
          direction: 'lent',
          person: 'Hamza',
          amount: 4500,
          paidAmount: 2000,
          payments: [{ id: uid(), amount: 2000, date: day(15), walletId: wMobile, note: 'SadaPay partial return' }],
          date: day(10),
          note: 'BBQ dinner split',
          settled: false,
        },
        { id: uid(), direction: 'lent', person: 'Bilal', amount: 3000, paidAmount: 0, payments: [], date: day(16), note: 'Concert tickets', settled: false },
        { id: uid(), direction: 'borrowed', person: 'Usman', amount: 2000, paidAmount: 0, payments: [], date: day(18), note: 'Covered fuel when ATM was down', settled: false },
      ],
      goals: [
        { id: uid(), name: 'Emergency Fund', target: 150000, saved: 85000, deadline: `${now.getFullYear() + 1}-06-30` },
        { id: uid(), name: 'New Laptop', target: 180000, saved: 52000, deadline: `${now.getFullYear() + 1}-04-15` },
        { id: uid(), name: 'Northern Areas Trip', target: 45000, saved: 18000, deadline: `${now.getFullYear() + 1}-03-01` },
      ],
      assets: [
        { id: uid(), name: 'Gold Savings (1.5 Tola)', kind: 'Gold', value: 420000, zakatEligible: true },
        { id: uid(), name: 'Meezan Mutual Fund', kind: 'Mutual Fund', value: 125000, zakatEligible: true },
        { id: uid(), name: 'Office Committee (BC)', kind: 'Committee (BC)', value: 60000, zakatEligible: true },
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
      fxRates: { PKR: 1, USD: 278, EUR: 302, GBP: 352, AED: 75.7, INR: 3.3 },
      paydayStartDay: 1,
      zakatNisab: 180000,
      pinHash: '',
      lastBackupAt: '',
      unsavedChanges: 0,
    };
  }

  function buildEmptyState(currency = 'PKR', theme = 'light') {
    return {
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
      fxRates: { PKR: 1, USD: 278, EUR: 302, GBP: 352, AED: 75.7, INR: 3.3 },
      paydayStartDay: 1,
      zakatNisab: 180000,
      pinHash: '',
      lastBackupAt: '',
      unsavedChanges: 0,
    };
  }

  const DEFAULT_FX_RATES = { PKR: 1, USD: 278, EUR: 302, GBP: 352, AED: 75.7, INR: 3.3 };

  function ensureStateDefaults(s) {
    if (!s.categories || !Array.isArray(s.categories.expense) || !Array.isArray(s.categories.income)) {
      s.categories = {
        expense: [...DEFAULT_CATEGORIES.expense],
        income: [...DEFAULT_CATEGORIES.income],
      };
    }
    if (!Array.isArray(s.presets)) s.presets = [];
    if (!Array.isArray(s.bills)) s.bills = [];
    if (!Array.isArray(s.ious)) s.ious = [];
    if (!Array.isArray(s.goals)) s.goals = [];
    if (!Array.isArray(s.assets)) s.assets = [];
    if (!Array.isArray(s.debts)) s.debts = [];
    if (!Array.isArray(s.rules)) s.rules = [];
    if (!s.budgets || typeof s.budgets !== 'object') s.budgets = {};
    if (!s.fxRates || typeof s.fxRates !== 'object') s.fxRates = { ...DEFAULT_FX_RATES };
    else s.fxRates = { ...DEFAULT_FX_RATES, ...s.fxRates, PKR: 1 };
    if (typeof s.paydayStartDay !== 'number' || s.paydayStartDay < 1 || s.paydayStartDay > 28) s.paydayStartDay = 1;
    if (typeof s.zakatNisab !== 'number' || s.zakatNisab < 0) s.zakatNisab = 180000;
    if (typeof s.pinHash !== 'string') s.pinHash = '';
    if (typeof s.lastBackupAt !== 'string') s.lastBackupAt = '';
    if (typeof s.unsavedChanges !== 'number') s.unsavedChanges = 0;
    s.wallets.forEach((w) => {
      if (!w.currency || !CURRENCIES[w.currency]) w.currency = s.currency || 'PKR';
    });
    s.bills.forEach((b) => {
      if (!b.cycle) b.cycle = 'monthly';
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

  function getBudgetCfg(raw) {
    if (typeof raw === 'number') return { limit: raw, rollover: false };
    if (raw && typeof raw === 'object') return { limit: Number(raw.limit) || 0, rollover: !!raw.rollover };
    return { limit: 0, rollover: false };
  }

  const iouRemaining = (item) => Math.max(0, (Number(item.amount) || 0) - (Number(item.paidAmount) || 0));

  function txCategorySlices(tx) {
    const scale = txCurrencyScale(tx);
    if (Array.isArray(tx.splits) && tx.splits.length > 0) {
      return tx.splits.map((s) => ({ category: s.category || 'Uncategorized', amount: (Number(s.amount) || 0) * scale }));
    }
    return [{ category: tx.category || 'Uncategorized', amount: (Number(tx.amount) || 0) * scale }];
  }

  function convertCurrency(amount, fromCur, toCur = state?.currency || 'PKR') {
    const val = Number(amount) || 0;
    const f = fromCur || toCur;
    if (f === toCur) return val;
    const rates = state?.fxRates || DEFAULT_FX_RATES;
    const inPkr = val * (Number(rates[f]) || 1);
    return inPkr / (Number(rates[toCur]) || 1);
  }

  function getWalletCurrency(walletId) {
    const w = state?.wallets?.find((x) => x.id === walletId);
    return w?.currency || state?.currency || 'PKR';
  }

  function txCurrencyScale(tx) {
    const wCur = getWalletCurrency(tx.walletId);
    const pCur = state?.currency || 'PKR';
    if (wCur === pCur) return 1;
    return convertCurrency(1, wCur, pCur);
  }

  function txAmountPrimary(tx) {
    return (Number(tx.amount) || 0) * txCurrencyScale(tx);
  }

  async function hashPin(pin) {
    const clean = String(pin || '').trim();
    const payload = `paisaflow_pin_v1::${clean}`;
    if (window.crypto && window.crypto.subtle) {
      const buf = new TextEncoder().encode(payload);
      const digest = await window.crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    let h = 2166136261;
    for (let i = 0; i < payload.length; i++) {
      h ^= payload.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'fnv_' + (h >>> 0).toString(16);
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    const str = String(text || '').replace(/^\uFEFF/, '');
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (inQuotes) {
        if (ch === '"') {
          if (str[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && str[i + 1] === '\n') i++;
        row.push(field.trim());
        if (row.some((cell) => cell !== '')) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (field !== '' || row.length > 0) {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
    }
    return rows;
  }

  function normalizeCSVDate(raw) {
    const s = String(raw || '').trim();
    if (!s) return todayISO();
    const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (iso) return `${iso[1]}-${String(iso[2]).padStart(2, '0')}-${String(iso[3]).padStart(2, '0')}`;
    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmy) {
      const a = Number(dmy[1]), b = Number(dmy[2]), y = dmy[3];
      const dayNum = a > 12 ? a : b > 12 ? b : a;
      const monNum = a > 12 ? b : b > 12 ? a : b;
      return `${y}-${String(monNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    }
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) {
      return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
    }
    return todayISO();
  }

  // Application State
  let state = loadState();
  let selectedMonth = todayISO().slice(0, 7);
  let periodMode = 'month';
  let customRangeStart = '';
  let customRangeEnd = '';
  let activeTab = 'overview';
  let currentTxType = 'expense';
  let currentIouDir = 'lent';
  let currentCatMgrType = 'expense';
  let userPickedCategory = false;
  let csvParsedHeaders = [];
  let csvParsedRows = [];
  let selectedHeatmapDate = '';
  let forecastIncludeAvgSpend = false;
  let backupNudgeDismissed = false;
  let smsParsedEntries = [];
  let pinBuffer = '';
  let txReviewOnly = false;
  let txBulkMode = false;
  let txBulkSelected = new Set();
  let dueBillsDismissed = false;
  let pendingReceiptDataUrl = null;
  let pendingReceiptRemoved = false;
  const PIN_SESSION_KEY = 'paisaflow_pin_unlocked';

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const sample = buildSampleState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sample));
        return sample;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.wallets)) throw new Error('Invalid state');
      return ensureStateDefaults(parsed);
    } catch {
      const sample = buildSampleState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sample));
      return sample;
    }
  }

  function saveState(markDirty = true) {
    if (markDirty && !state.isDemo) {
      state.unsavedChanges = (Number(state.unsavedChanges) || 0) + 1;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function getCategories(type) {
    const key = type === 'income' ? 'income' : 'expense';
    const list = state.categories?.[key];
    return Array.isArray(list) && list.length ? list : DEFAULT_CATEGORIES[key];
  }

  function getAllTags() {
    const counts = {};
    state.transactions.forEach((t) => {
      (t.tags || []).forEach((tag) => {
        counts[tag] = (counts[tag] || 0) + 1;
      });
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag]) => tag);
  }

  function learnFromNote(noteStr, type = 'expense') {
    const clean = String(noteStr || '').trim().toLowerCase();
    if (clean.length < 2) return null;

    // 0. Check explicit user Keyword Auto-Rules first (highest priority)
    const avail = getCategories(type);
    const matchedRule = (state.rules || []).find(
      (r) => r.type === type && r.keyword && clean.includes(r.keyword.toLowerCase()) && avail.includes(r.category)
    );
    if (matchedRule) {
      return { category: matchedRule.category, walletId: null, tags: [], source: 'rule' };
    }

    // 1. Check user's past transaction history (most frequent + recent matching note)
    const candidates = state.transactions.filter(
      (t) => t.type === type && t.note && t.note.trim().length >= 2
    );
    const scores = {};
    candidates.forEach((t) => {
      const tn = t.note.trim().toLowerCase();
      let score = 0;
      if (tn === clean) score = 10;
      else if (tn.startsWith(clean) || clean.startsWith(tn)) score = 6;
      else if (tn.includes(clean) || clean.includes(tn)) score = 3;
      if (score > 0) {
        const key = `${t.category}|||${t.walletId}`;
        if (!scores[key]) scores[key] = { category: t.category, walletId: t.walletId, tags: t.tags || [], score: 0, latest: '' };
        scores[key].score += score;
        if ((t.date || '') >= scores[key].latest) {
          scores[key].latest = t.date || '';
          scores[key].tags = t.tags || [];
        }
      }
    });
    const bestHist = Object.values(scores).sort((a, b) => b.score - a.score || b.latest.localeCompare(a.latest))[0];
    if (bestHist && getCategories(type).includes(bestHist.category)) {
      return { ...bestHist, source: 'history' };
    }

    // 2. Fallback to built-in smart keywords
    const hints = KEYWORD_HINTS[type] || [];
    const available = getCategories(type);
    for (const h of hints) {
      if (h.re.test(clean) && available.includes(h.cat)) {
        return { category: h.cat, walletId: null, tags: [], source: 'smart' };
      }
    }
    return null;
  }

  function getNoteSuggestions(query, type) {
    const q = String(query || '').trim().toLowerCase();
    const map = {};
    state.transactions.forEach((t) => {
      if (t.type !== type || !t.note || !t.note.trim()) return;
      const note = t.note.trim();
      const key = note.toLowerCase();
      if (q && !key.includes(q)) return;
      if (!map[key]) map[key] = { note, category: t.category, walletId: t.walletId, tags: t.tags || [], count: 0, latest: '' };
      map[key].count += 1;
      if ((t.date || '') >= map[key].latest) {
        map[key].latest = t.date || '';
        map[key].category = t.category;
        map[key].walletId = t.walletId;
        map[key].tags = t.tags || [];
      }
    });
    return Object.values(map)
      .sort((a, b) => b.count - a.count || b.latest.localeCompare(a.latest))
      .slice(0, 5);
  }

  function parseQuickLog(raw) {
    const text = String(raw || '').trim();
    if (!text) return null;

    let type = 'expense';
    let work = text;
    if (/^\+/.test(work)) {
      type = 'income';
      work = work.slice(1).trim();
    } else if (/^-/.test(work)) {
      work = work.slice(1).trim();
    }

    // Extract #tags
    const tags = [];
    work = work
      .replace(/(^|\s)#([a-zA-Z0-9_-]+)/g, (_, pre, tag) => {
        tags.push(tag.toLowerCase());
        return pre;
      })
      .trim();

    // Extract amount (supports 250, 1,500, 1.5k, 25k)
    let amount = null;
    const amtRegex = /(?:^|\s)(\d[\d,]*(?:\.\d+)?)(k)?(?=\s|$)/i;
    const m = work.match(amtRegex);
    if (!m) return null;
    const baseNum = parseFloat(m[1].replace(/,/g, ''));
    if (!baseNum || baseNum <= 0) return null;
    amount = m[2] ? baseNum * 1000 : baseNum;
    work = (work.slice(0, m.index) + ' ' + work.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();

    // Match wallet name/type word at start/end/middle
    let walletId = state.wallets[0]?.id;
    const words = work.split(' ').filter(Boolean);
    const keptWords = [];
    let matchedWallet = false;
    words.forEach((w) => {
      const wl = w.toLowerCase();
      if (!matchedWallet && wl.length >= 3) {
        const hit = state.wallets.find(
          (acc) =>
            acc.name.toLowerCase().includes(wl) ||
            acc.type.toLowerCase().includes(wl) ||
            (wl === 'sadapay' && acc.name.toLowerCase().includes('sadapay')) ||
            (wl === 'easypaisa' && acc.name.toLowerCase().includes('easypaisa'))
        );
        if (hit && words.length > 1) {
          walletId = hit.id;
          matchedWallet = true;
          return;
        }
      }
      keptWords.push(w);
    });

    const noteRaw = keptWords.join(' ').trim();
    const note = noteRaw ? noteRaw.charAt(0).toUpperCase() + noteRaw.slice(1) : type === 'income' ? 'Quick Income' : 'Quick Expense';

    // Auto-categorize via history or keyword hints
    const learned = learnFromNote(note, type);
    const cats = getCategories(type);
    const category = learned?.category || cats[cats.length - 1] || (type === 'income' ? 'Other Income' : 'Other Expense');
    if (!matchedWallet && learned?.walletId && state.wallets.some((w) => w.id === learned.walletId)) {
      walletId = learned.walletId;
    }

    return {
      type,
      amount,
      walletId,
      category,
      note,
      tags: parseTags(tags),
      matchedSource: learned?.source || null,
    };
  }

  function duplicateTransaction(txId) {
    const orig = state.transactions.find((t) => t.id === txId);
    if (!orig) return;
    const copy = {
      ...orig,
      id: uid(),
      date: todayISO(),
      tags: [...(orig.tags || [])],
    };
    state.transactions.push(copy);
    if (selectedMonth !== 'ALL') selectedMonth = monthKeyFromDate(copy.date);
    saveState();
    renderAll();
    showToast(`Duplicated "${copy.note || copy.category}" to today.`, () => {
      state.transactions = state.transactions.filter((t) => t.id !== copy.id);
      saveState();
      renderAll();
    });
  }

  function formatMoneyIn(amount, currencyCode, signed = false) {
    const cfg = CURRENCIES[currencyCode] || CURRENCIES.PKR;
    const abs = Math.abs(Number(amount) || 0);
    const formatted = abs.toLocaleString('en-US', {
      minimumFractionDigits: cfg.decimals,
      maximumFractionDigits: cfg.decimals,
    });
    if (signed) {
      if (amount > 0) return `+${cfg.symbol}${formatted}`;
      if (amount < 0) return `-${cfg.symbol}${formatted}`;
    } else if (amount < 0) {
      return `-${cfg.symbol}${formatted}`;
    }
    return `${cfg.symbol}${formatted}`;
  }

  function formatMoney(amount, signed = false) {
    return formatMoneyIn(amount, state.currency || 'PKR', signed);
  }

  function getWalletName(id) {
    const w = state.wallets.find((x) => x.id === id);
    return w ? w.name : 'Unknown Wallet';
  }

  function computeWalletBalances() {
    const map = {};
    state.wallets.forEach((w) => {
      const cur = w.currency || state.currency || 'PKR';
      map[w.id] = {
        wallet: w,
        currency: cur,
        balance: Number(w.openingBalance) || 0,
        balancePrimary: 0,
        inflow: 0,
        outflow: 0,
      };
    });
    state.transactions.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income' && map[tx.walletId]) {
        map[tx.walletId].balance += amt;
        map[tx.walletId].inflow += amt;
      } else if (tx.type === 'expense' && map[tx.walletId]) {
        map[tx.walletId].balance -= amt;
        map[tx.walletId].outflow += amt;
      } else if (tx.type === 'transfer') {
        const fromInfo = map[tx.walletId];
        const toInfo = map[tx.toWalletId];
        if (fromInfo) {
          fromInfo.balance -= amt;
          fromInfo.outflow += amt;
        }
        if (toInfo) {
          const fromCur = fromInfo ? fromInfo.currency : state.currency;
          const customReceived = Number(tx.toAmount);
          const converted = customReceived > 0 ? customReceived : convertCurrency(amt, fromCur, toInfo.currency);
          toInfo.balance += converted;
          toInfo.inflow += converted;
        }
      }
    });
    Object.values(map).forEach((info) => {
      info.balancePrimary = convertCurrency(info.balance, info.currency, state.currency || 'PKR');
    });
    return map;
  }

  function isoFromDateObj(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getMonthCycleBounds(ym, paydayStart = state.paydayStartDay || 1) {
    const [y, m] = ym.split('-').map(Number);
    if (paydayStart <= 1) {
      const lastD = new Date(y, m, 0).getDate();
      return {
        start: `${ym}-01`,
        end: `${ym}-${String(lastD).padStart(2, '0')}`,
        label: formatMonthLabel(ym),
      };
    }
    const prevYm = shiftMonth(ym, -1);
    const [py, pm] = prevYm.split('-').map(Number);
    const prevMax = new Date(py, pm, 0).getDate();
    const sDay = Math.min(paydayStart, prevMax);
    const startDate = new Date(py, pm - 1, sDay);
    const endDate = new Date(y, m - 1, paydayStart - 1);
    const fmtShort = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return {
      start: isoFromDateObj(startDate),
      end: isoFromDateObj(endDate),
      label: `${fmtShort(startDate)} – ${fmtShort(endDate)}`,
    };
  }

  function getActiveDateRange() {
    if (periodMode === 'all' || selectedMonth === 'ALL') {
      return { mode: 'all', start: null, end: null, label: 'All Time' };
    }
    const now = new Date();
    const today = todayISO();
    if (periodMode === '30d') {
      const s = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
      return { mode: '30d', start: isoFromDateObj(s), end: today, label: 'Last 30 Days' };
    }
    if (periodMode === '90d') {
      const s = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 89);
      return { mode: '90d', start: isoFromDateObj(s), end: today, label: 'Last 90 Days' };
    }
    if (periodMode === 'ytd') {
      return { mode: 'ytd', start: `${now.getFullYear()}-01-01`, end: today, label: `YTD ${now.getFullYear()}` };
    }
    if (periodMode === 'custom' && customRangeStart && customRangeEnd) {
      return { mode: 'custom', start: customRangeStart, end: customRangeEnd, label: `${customRangeStart.slice(5)} → ${customRangeEnd.slice(5)}` };
    }
    const bounds = getMonthCycleBounds(selectedMonth === 'ALL' ? today.slice(0, 7) : selectedMonth);
    return { mode: 'month', ...bounds };
  }

  function getPeriodTransactions() {
    const range = getActiveDateRange();
    const list =
      !range.start || !range.end
        ? [...state.transactions]
        : state.transactions.filter((t) => (t.date || '') >= range.start && (t.date || '') <= range.end);
    return list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));
  }

  function showToast(msg, undoFn = null) {
    const el = document.getElementById('toast');
    el.innerHTML = '';
    const span = document.createElement('span');
    span.textContent = msg;
    el.appendChild(span);
    if (typeof undoFn === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-undo-btn';
      btn.textContent = 'Undo';
      btn.addEventListener('click', () => {
        undoFn();
        el.classList.add('hidden');
      });
      el.appendChild(btn);
    }
    el.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add('hidden'), undoFn ? 4800 : 2600);
  }

  // ============================================================
  // RENDERING
  // ============================================================
  function renderAll() {
    document.documentElement.setAttribute('data-theme', state.theme || 'light');
    document.documentElement.classList.toggle('privacy-blur', !!state.privacyBlur);
    const privBtn = document.getElementById('privacy-toggle-btn');
    if (privBtn) privBtn.classList.toggle('active-toggle', !!state.privacyBlur);
    document.getElementById('currency-select').value = state.currency || 'PKR';
    document.getElementById('current-month-label').textContent = getActiveDateRange().label;
    document.getElementById('demo-banner').classList.toggle('hidden', !state.isDemo);

    const periodTxs = getPeriodTransactions();
    document.getElementById('tx-count-badge').textContent = periodTxs.length;
    const openIous = state.ious.filter((x) => !x.settled);
    document.getElementById('iou-count-badge').textContent = openIous.length;
    document.getElementById('mobile-iou-dot')?.classList.toggle('hidden', openIous.length === 0);

    renderOverview(periodTxs);
    renderTransactionsTab(periodTxs);
    renderWalletsTab();
    renderBudgetsAndBillsTab(periodTxs);
    renderIousTab();
    renderBackupAndSecurityUI();
  }

  function renderOverview(periodTxs) {
    const incomeTxs = periodTxs.filter((t) => t.type === 'income');
    const expenseTxs = periodTxs.filter((t) => t.type === 'expense');

    const totalIn = incomeTxs.reduce((s, t) => s + txAmountPrimary(t), 0);
    const totalOut = expenseTxs.reduce((s, t) => s + txAmountPrimary(t), 0);
    const net = totalIn - totalOut;
    const saveRate = totalIn > 0 ? Math.round((net / totalIn) * 100) : 0;

    const walletMap = computeWalletBalances();
    const totalBalance = Object.values(walletMap).reduce((s, x) => s + x.balancePrimary, 0);

    const openLent = state.ious.filter((x) => !x.settled && x.direction === 'lent').reduce((s, x) => s + iouRemaining(x), 0);
    const openBorrowed = state.ious.filter((x) => !x.settled && x.direction === 'borrowed').reduce((s, x) => s + iouRemaining(x), 0);
    const netIou = openLent - openBorrowed;

    document.getElementById('kpi-income').textContent = formatMoney(totalIn);
    document.getElementById('kpi-income-sub').textContent = `${incomeTxs.length} ${incomeTxs.length === 1 ? 'entry' : 'entries'}`;

    document.getElementById('kpi-expense').textContent = formatMoney(totalOut);
    document.getElementById('kpi-expense-sub').textContent = `${expenseTxs.length} ${expenseTxs.length === 1 ? 'entry' : 'entries'}`;

    const netEl = document.getElementById('kpi-net');
    netEl.textContent = formatMoney(net, true);
    netEl.className = 'kpi-value money-val ' + (net >= 0 ? 'text-in' : 'text-out');
    document.getElementById('kpi-net-sub').textContent =
      totalIn > 0
        ? net >= 0
          ? `${saveRate}% of income kept`
          : `Overspent by ${formatMoney(Math.abs(net))}`
        : 'Add income to see rate';

    document.getElementById('kpi-total-balance').textContent = formatMoney(totalBalance);
    document.getElementById('kpi-iou-sub').textContent =
      netIou === 0
        ? 'No open IOUs'
        : netIou > 0
          ? `+${formatMoney(netIou)} net owed to you`
          : `${formatMoney(netIou)} net you owe`;

    // Group categories
    const inByCat = groupByCategory(incomeTxs);
    const outByCat = groupByCategory(expenseTxs);

    renderPresetsBar();
    renderDueBillsBanner();
    renderSafeToSpend(totalIn, totalOut);
    renderFlowSVG(inByCat, outByCat, totalIn, totalOut);
    renderSixMonthTrend();
    renderSpendingHeatmap();
    renderCashflowForecast(totalBalance);
    renderBreakdownList('expense-breakdown-list', outByCat, totalOut, 'out', 'No expenses recorded for this period.');
    renderBreakdownList('income-breakdown-list', inByCat, totalIn, 'in', 'No income recorded for this period.');
    renderInsights(inByCat, outByCat, totalIn, totalOut, openLent, openBorrowed, periodTxs);
    renderTopMerchants(expenseTxs);
    renderOverviewTags(periodTxs);

    const recentWrap = document.getElementById('recent-tx-list');
    if (periodTxs.length === 0) {
      recentWrap.innerHTML = `<div class="empty-state">No entries for ${escapeHTML(getActiveDateRange().label)}. Click <strong>+ Add Entry</strong> to log your first movement.</div>`;
    } else {
      recentWrap.innerHTML = periodTxs.slice(0, 6).map((t) => renderTxRowHTML(t, false)).join('');
    }
  }

  function renderPresetsBar() {
    const wrap = document.getElementById('presets-list');
    if (!wrap) return;
    if (!state.presets || state.presets.length === 0) {
      wrap.innerHTML = `<span class="kpi-meta">Pin frequent expenses (Chai, Fuel, Lunch) for 1-tap logging</span>`;
      return;
    }
    wrap.innerHTML = state.presets
      .map(
        (p) => `
          <span class="preset-chip" data-run-preset="${escapeHTML(p.id)}" role="button" tabindex="0" title="Tap to log ${escapeHTML(p.label)} (${escapeHTML(formatMoney(p.amount))})">
            <span>${p.type === 'income' ? '+' : ''}${escapeHTML(p.label)}</span>
            <span class="preset-chip-amt money-val">${escapeHTML(formatMoney(p.amount))}</span>
            <button type="button" class="preset-del" data-del-preset="${escapeHTML(p.id)}" aria-label="Remove preset">&times;</button>
          </span>
        `
      )
      .join('');
  }

  function renderOverviewTags(periodTxs) {
    const panel = document.getElementById('overview-tags-panel');
    const wrap = document.getElementById('overview-tags-list');
    if (!panel || !wrap) return;

    const map = {};
    periodTxs.forEach((t) => {
      if (t.type === 'transfer') return;
      (t.tags || []).forEach((tag) => {
        if (!map[tag]) map[tag] = { tag, out: 0, inAmt: 0, count: 0 };
        if (t.type === 'expense') map[tag].out += Number(t.amount);
        else if (t.type === 'income') map[tag].inAmt += Number(t.amount);
        map[tag].count += 1;
      });
    });

    const items = Object.values(map).sort((a, b) => b.out + b.inAmt - (a.out + a.inAmt));
    if (items.length === 0) {
      panel.classList.add('hidden');
      return;
    }

    panel.classList.remove('hidden');
    wrap.innerHTML = items
      .map((x) => {
        const netDisplay =
          x.out > 0 && x.inAmt > 0
            ? `${formatMoney(x.inAmt - x.out, true)}`
            : x.out > 0
              ? `-${formatMoney(x.out)}`
              : `+${formatMoney(x.inAmt)}`;
        const cls = x.out > x.inAmt ? 'text-out' : 'text-in';
        return `
          <button type="button" class="tag-summary-card" data-filter-tag="${escapeHTML(x.tag)}">
            <span class="tag-pill">#${escapeHTML(x.tag)}</span>
            <strong class="money-val ${cls}">${escapeHTML(netDisplay)}</strong>
            <span class="kpi-meta">${x.count} ${x.count === 1 ? 'entry' : 'entries'}</span>
          </button>
        `;
      })
      .join('');
  }

  function renderSafeToSpend(totalIn, totalOut) {
    const amtEl = document.getElementById('safe-daily-amount');
    const pillEl = document.getElementById('safe-status-pill');
    const descEl = document.getElementById('safe-formula-desc');
    const spentPctEl = document.getElementById('pace-spent-pct');
    const spentBarEl = document.getElementById('pace-spent-bar');
    const timePctEl = document.getElementById('pace-time-pct');
    const timeBarEl = document.getElementById('pace-time-bar');

    const now = new Date();
    const currentYm = todayISO().slice(0, 7);
    const budgetTotal = Object.values(state.budgets || {}).reduce((s, v) => s + getBudgetCfg(v).limit, 0);
    const base = totalIn > 0 ? totalIn : budgetTotal;
    const baseLabel = totalIn > 0 ? 'income' : 'monthly budgets';
    const activeRange = getActiveDateRange();

    if (activeRange.mode !== 'month') {
      const net = totalIn - totalOut;
      amtEl.textContent = formatMoney(net, true);
      amtEl.className = 'safe-amount money-val ' + (net >= 0 ? 'text-in' : 'text-out');
      pillEl.textContent = activeRange.label;
      pillEl.className = 'status-pill ' + (net >= 0 ? 'ok' : 'over');
      descEl.textContent = 'Switch to Monthly Cycle to see your live daily safe-to-spend allowance.';
      const spentPct = base > 0 ? Math.round((totalOut / base) * 100) : 0;
      spentPctEl.textContent = `${spentPct}%`;
      spentBarEl.style.width = `${Math.min(100, spentPct)}%`;
      spentBarEl.className = 'bar-fill ' + (spentPct > 100 ? 'out' : spentPct > 80 ? 'warn' : 'in');
      timePctEl.textContent = '—';
      timeBarEl.style.width = '0%';
      return;
    }

    const [y, m] = selectedMonth.split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const isCurrentMonth = selectedMonth === currentYm;
    const isPastMonth = selectedMonth < currentYm;
    const dayElapsed = isCurrentMonth ? now.getDate() : isPastMonth ? daysInMonth : 0;
    const daysLeft = isCurrentMonth ? Math.max(1, daysInMonth - dayElapsed + 1) : isPastMonth ? 0 : daysInMonth;
    const timePct = Math.round((dayElapsed / daysInMonth) * 100);

    const upcomingBills = (state.bills || [])
      .filter((b) => b.type === 'expense' && b.lastLoggedMonth !== selectedMonth)
      .reduce((s, b) => s + Number(b.amount || 0), 0);

    const committedOut = totalOut + (isPastMonth ? 0 : upcomingBills);
    const spentPct = base > 0 ? Math.round((committedOut / base) * 100) : 0;

    spentPctEl.textContent = `${spentPct}%`;
    spentBarEl.style.width = `${Math.min(100, spentPct)}%`;
    spentBarEl.className = 'bar-fill ' + (spentPct > 100 ? 'out' : spentPct > timePct + 12 ? 'warn' : 'in');
    timePctEl.textContent = `${timePct}% (${dayElapsed}/${daysInMonth}d)`;
    timeBarEl.style.width = `${timePct}%`;

    if (base <= 0) {
      amtEl.textContent = 'Set income or budget';
      amtEl.className = 'safe-amount money-val';
      pillEl.textContent = 'Waiting';
      pillEl.className = 'status-pill warn';
      descEl.textContent = 'Log your monthly income (or set category limits) to unlock your daily safe-to-spend pace.';
      return;
    }

    if (isPastMonth) {
      const avgDaily = totalOut / daysInMonth;
      const leftover = base - totalOut;
      amtEl.textContent = `${formatMoney(avgDaily)} / day avg`;
      amtEl.className = 'safe-amount money-val ' + (leftover >= 0 ? 'text-in' : 'text-out');
      pillEl.textContent = leftover >= 0 ? 'Finished under' : 'Overspent';
      pillEl.className = 'status-pill ' + (leftover >= 0 ? 'ok' : 'over');
      descEl.textContent = `${formatMonthLabel(selectedMonth)} closed with ${formatMoney(leftover, true)} net across ${daysInMonth} days.`;
      return;
    }

    const available = base - totalOut - upcomingBills;
    if (available <= 0) {
      amtEl.textContent = `${formatMoney(0)} / day`;
      amtEl.className = 'safe-amount money-val text-out';
      pillEl.textContent = 'Over pace';
      pillEl.className = 'status-pill over';
      descEl.textContent = `You're ${formatMoney(Math.abs(available))} past your ${baseLabel}${upcomingBills > 0 ? ` (including ${formatMoney(upcomingBills)} in unlogged bills)` : ''}.`;
    } else {
      const perDay = available / daysLeft;
      const aheadOfPace = spentPct > timePct + 12;
      amtEl.textContent = `${formatMoney(perDay)} / day`;
      amtEl.className = 'safe-amount money-val ' + (aheadOfPace ? '' : 'text-in');
      pillEl.textContent = aheadOfPace ? 'Tight pace' : 'On track';
      pillEl.className = 'status-pill ' + (aheadOfPace ? 'warn' : 'ok');
      descEl.textContent = `${formatMoney(available)} free${upcomingBills > 0 ? ` (after reserving ${formatMoney(upcomingBills)} for unlogged bills)` : ''} ÷ ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left.`;
    }
  }

  function renderSixMonthTrend() {
    const container = document.getElementById('trend-chart-container');
    const readoutEl = document.getElementById('trend-readout');
    const anchorYm = selectedMonth === 'ALL' ? todayISO().slice(0, 7) : selectedMonth;

    const months = [];
    for (let i = -5; i <= 0; i++) {
      const ym = shiftMonth(anchorYm, i);
      const txs = state.transactions.filter((t) => monthKeyFromDate(t.date) === ym);
      const inc = txs.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0);
      const exp = txs.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
      const [y, m] = ym.split('-').map(Number);
      const shortLabel = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' });
      months.push({ ym, shortLabel, fullLabel: formatMonthLabel(ym), inc, exp, net: inc - exp });
    }

    const maxVal = Math.max(...months.map((m) => Math.max(m.inc, m.exp)), 1);
    const hasAny = months.some((m) => m.inc > 0 || m.exp > 0);
    if (!hasAny) {
      readoutEl.innerHTML = '';
      container.innerHTML = `<div class="empty-state">Add entries across months to see your 6-month Income vs. Spending trend.</div>`;
      return;
    }

    const activeMonth = months.find((m) => m.ym === selectedMonth) || months[months.length - 1];
    readoutEl.innerHTML = `
      <span><strong>${escapeHTML(activeMonth.fullLabel)}</strong></span>
      <span>In: <strong class="text-in">${escapeHTML(formatMoney(activeMonth.inc))}</strong></span>
      <span>Out: <strong class="text-out">${escapeHTML(formatMoney(activeMonth.exp))}</strong></span>
      <span>Net: <strong class="${activeMonth.net >= 0 ? 'text-in' : 'text-out'}">${escapeHTML(formatMoney(activeMonth.net, true))}</strong></span>
    `;

    const W = 720;
    const H = 215;
    const padL = 16;
    const padR = 16;
    const padT = 22;
    const padB = 34;
    const chartH = H - padT - padB;
    const colW = (W - padL - padR) / months.length;
    const barW = Math.min(28, colW * 0.25);
    const barGap = 6;

    const formatShort = (v) => {
      if (v >= 1000000) return (v / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
      if (v >= 1000) return (v / 1000).toFixed(0) + 'k';
      return String(Math.round(v));
    };

    let grid = '';
    [0.5, 1].forEach((ratio) => {
      const y = padT + chartH * (1 - ratio);
      grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="3 4" />`;
      grid += `<text x="${padL + 2}" y="${y - 4}" font-size="11" fill="var(--text-faint)">${escapeHTML(formatShort(maxVal * ratio))}</text>`;
    });
    grid += `<line x1="${padL}" y1="${padT + chartH}" x2="${W - padR}" y2="${padT + chartH}" stroke="var(--border-strong)" />`;

    let cols = '';
    months.forEach((m, idx) => {
      const x0 = padL + idx * colW;
      const cx = x0 + colW / 2;
      const inH = m.inc > 0 ? Math.max(4, (m.inc / maxVal) * chartH) : 0;
      const outH = m.exp > 0 ? Math.max(4, (m.exp / maxVal) * chartH) : 0;
      const isSelected = m.ym === selectedMonth;
      const netColor = m.net >= 0 ? 'var(--in)' : 'var(--out)';

      cols += `
        <g class="trend-col" data-jump-month="${escapeHTML(m.ym)}" role="button" tabindex="0" aria-label="${escapeHTML(m.fullLabel)}: Income ${escapeHTML(formatMoney(m.inc))}, Expense ${escapeHTML(formatMoney(m.exp))}">
          <rect class="trend-col-bg" x="${x0 + 4}" y="${padT - 6}" width="${colW - 8}" height="${chartH + 34}" rx="8" fill="${isSelected ? 'var(--surface-subtle)' : 'transparent'}" />
          <rect x="${cx - barW - barGap / 2}" y="${padT + chartH - inH}" width="${barW}" height="${inH}" rx="4" fill="var(--in)" fill-opacity="${isSelected ? '0.95' : '0.72'}" />
          <rect x="${cx + barGap / 2}" y="${padT + chartH - outH}" width="${barW}" height="${outH}" rx="4" fill="var(--out)" fill-opacity="${isSelected ? '0.95' : '0.72'}" />
          <text x="${cx}" y="${padT + chartH + 17}" text-anchor="middle" font-size="12" font-weight="${isSelected ? '700' : '500'}" fill="${isSelected ? 'var(--text)' : 'var(--text-muted)'}">${escapeHTML(m.shortLabel)}</text>
          ${m.inc > 0 || m.exp > 0 ? `<text x="${cx}" y="${padT + chartH - Math.max(inH, outH) - 6}" text-anchor="middle" font-size="11" font-weight="600" fill="${netColor}">${m.net >= 0 ? '+' : '-'}${escapeHTML(formatShort(Math.abs(m.net)))}</text>` : ''}
        </g>
      `;
    });

    container.innerHTML = `
      <svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="6-month income versus expense trend chart">
        ${grid}
        ${cols}
      </svg>
    `;
  }

  function groupByCategory(txs) {
    const map = {};
    txs.forEach((t) => {
      txCategorySlices(t).forEach((s) => {
        map[s.category] = (map[s.category] || 0) + s.amount;
      });
    });
    return Object.entries(map)
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);
  }

  function renderFlowSVG(inList, outList, totalIn, totalOut) {
    const container = document.getElementById('flow-diagram-container');
    if (totalIn === 0 && totalOut === 0) {
      container.innerHTML = `<div class="empty-state">Add at least one income or expense entry to visualize where your money came from and where it went.</div>`;
      return;
    }

    // Build Left Nodes (Sources) & Right Nodes (Destinations)
    const leftNodes = [...inList];
    if (totalOut > totalIn) {
      leftNodes.push({ name: 'From Past Savings', amount: totalOut - totalIn, kind: 'savings-draw' });
    }

    const rightNodes = [];
    const MAX_CATS = 6;
    if (outList.length > MAX_CATS) {
      const top = outList.slice(0, MAX_CATS - 1);
      const restSum = outList.slice(MAX_CATS - 1).reduce((s, x) => s + x.amount, 0);
      rightNodes.push(...top.map((x) => ({ ...x, kind: 'out' })));
      rightNodes.push({ name: 'Other Expenses', amount: restSum, kind: 'out' });
    } else {
      rightNodes.push(...outList.map((x) => ({ ...x, kind: 'out' })));
    }
    if (totalIn > totalOut) {
      rightNodes.push({ name: 'Unspent / Saved', amount: totalIn - totalOut, kind: 'save' });
    }

    const totalPool = Math.max(totalIn, totalOut, 1);
    const W = 760;
    const rowCount = Math.max(leftNodes.length, rightNodes.length, 2);
    const H = Math.max(220, rowCount * 42 + 44);
    const padY = 26;
    const usableH = H - padY * 2;
    const gap = 8;

    const leftX = 160;
    const midX = W / 2;
    const rightX = W - 180;
    const nodeW = 12;

    const layoutNodes = (nodes) => {
      const avail = usableH - gap * Math.max(0, nodes.length - 1);
      let y = padY;
      return nodes.map((n) => {
        const h = Math.max(18, (n.amount / totalPool) * avail);
        const item = { ...n, y, h };
        y += h + gap;
        return item;
      });
    };

    const laidLeft = layoutNodes(leftNodes);
    const laidRight = layoutNodes(rightNodes);

    // Center hub spans total usable height proportionally
    const hubH = Math.min(usableH, Math.max(90, usableH * 0.72));
    const hubY = (H - hubH) / 2;

    let paths = '';
    let labels = '';

    // Left -> Center curves
    let hubLeftCursor = hubY;
    laidLeft.forEach((n) => {
      const segH = (n.amount / totalPool) * hubH;
      const y1 = n.y + n.h / 2;
      const y2 = hubLeftCursor + segH / 2;
      const strokeW = Math.max(3, Math.min(n.h, segH) * 0.72);
      const color = n.kind === 'savings-draw' ? 'var(--warn)' : 'var(--in)';
      const c1 = leftX + nodeW + 70;
      const c2 = midX - 70;
      paths += `<path d="M ${leftX + nodeW} ${y1} C ${c1} ${y1}, ${c2} ${y2}, ${midX - 8} ${y2}" fill="none" stroke="${color}" stroke-opacity="0.28" stroke-width="${strokeW}" />`;
      paths += `<rect x="${leftX}" y="${n.y}" width="${nodeW}" height="${n.h}" rx="3" fill="${color}" />`;
      labels += `
        <text x="${leftX - 10}" y="${y1 - 2}" text-anchor="end" font-size="12" font-weight="600" fill="var(--text)">${escapeHTML(n.name)}</text>
        <text x="${leftX - 10}" y="${y1 + 12}" text-anchor="end" font-size="11.5" fill="var(--text-muted)">${escapeHTML(formatMoney(n.amount))}</text>
      `;
      hubLeftCursor += segH;
    });

    // Center -> Right curves
    let hubRightCursor = hubY;
    laidRight.forEach((n) => {
      const segH = (n.amount / totalPool) * hubH;
      const y1 = hubRightCursor + segH / 2;
      const y2 = n.y + n.h / 2;
      const strokeW = Math.max(3, Math.min(n.h, segH) * 0.72);
      const color = n.kind === 'save' ? 'var(--transfer)' : 'var(--out)';
      const c1 = midX + 70;
      const c2 = rightX - 70;
      paths += `<path d="M ${midX + 8} ${y1} C ${c1} ${y1}, ${c2} ${y2}, ${rightX} ${y2}" fill="none" stroke="${color}" stroke-opacity="0.28" stroke-width="${strokeW}" />`;
      paths += `<rect x="${rightX}" y="${n.y}" width="${nodeW}" height="${n.h}" rx="3" fill="${color}" />`;
      const pct = Math.round((n.amount / totalPool) * 100);
      labels += `
        <text x="${rightX + nodeW + 10}" y="${y2 - 2}" text-anchor="start" font-size="12" font-weight="600" fill="var(--text)">${escapeHTML(n.name)}</text>
        <text x="${rightX + nodeW + 10}" y="${y2 + 12}" text-anchor="start" font-size="11.5" fill="var(--text-muted)">${escapeHTML(formatMoney(n.amount))} (${pct}%)</text>
      `;
      hubRightCursor += segH;
    });

    // Center hub
    const hubRect = `
      <rect x="${midX - 8}" y="${hubY}" width="16" height="${hubH}" rx="4" fill="var(--text)" fill-opacity="0.82" />
      <text x="${midX}" y="${hubY - 8}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--text-muted)">TOTAL POOL: ${escapeHTML(formatMoney(totalPool))}</text>
    `;

    container.innerHTML = `
      <svg class="flow-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cashflow diagram showing income sources flowing into expense categories and savings">
        ${paths}
        ${hubRect}
        ${labels}
      </svg>
    `;
  }

  function renderBreakdownList(targetId, items, total, fillClass, emptyText) {
    const el = document.getElementById(targetId);
    if (!items.length || total === 0) {
      el.innerHTML = `<div class="empty-state">${escapeHTML(emptyText)}</div>`;
      return;
    }
    const isClickable = targetId === 'expense-breakdown-list';
    el.innerHTML = items
      .map((item) => {
        const pct = Math.round((item.amount / total) * 100);
        return `
          <div class="breakdown-row${isClickable ? ' breakdown-row-clickable' : ''}"${isClickable ? ` data-cat-trend="${escapeHTML(item.name)}" role="button" tabindex="0" title="Click to view 6-month trend for ${escapeHTML(item.name)}"` : ''}>
            <div class="breakdown-top">
              <span class="breakdown-name">${escapeHTML(item.name)}${isClickable ? ' <span class="item-sub">↗</span>' : ''}</span>
              <span class="breakdown-amount">${escapeHTML(formatMoney(item.amount))}<span class="breakdown-pct">${pct}%</span></span>
            </div>
            <div class="bar-track">
              <div class="bar-fill ${fillClass}" style="width: ${Math.max(2, pct)}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderInsights(inByCat, outByCat, totalIn, totalOut, openLent, openBorrowed, periodTxs = []) {
    const el = document.getElementById('insights-list');
    const lines = [];

    if (outByCat.length > 0 && totalOut > 0) {
      const top = outByCat[0];
      const pct = Math.round((top.amount / totalOut) * 100);
      lines.push(`<strong>Biggest drain:</strong> ${escapeHTML(top.name)} took <strong>${formatMoney(top.amount)}</strong> (${pct}% of all spending).`);
    }

    if (totalIn > 0) {
      const spentPct = Math.round((totalOut / totalIn) * 100);
      if (totalOut <= totalIn) {
        lines.push(`<strong>Cashflow health:</strong> You spent <strong>${spentPct}%</strong> of your income and kept <strong>${formatMoney(totalIn - totalOut)}</strong>.`);
      } else {
        lines.push(`<strong>Warning:</strong> Spending exceeded income by <strong>${formatMoney(totalOut - totalIn)}</strong> (${spentPct}% of income).`);
      }
    } else if (totalOut > 0) {
      lines.push(`<strong>Heads up:</strong> You logged <strong>${formatMoney(totalOut)}</strong> in expenses, with no income logged yet for this period.`);
    }

    // Smart Anomaly Alert: categories >= 30% higher than prior 3-month average
    if (periodMode === 'month' && selectedMonth !== 'ALL' && outByCat.length > 0) {
      const priorTotals = {};
      for (let i = -3; i <= -1; i++) {
        const b = getMonthCycleBounds(shiftMonth(selectedMonth, i));
        state.transactions
          .filter((t) => t.type === 'expense' && (t.date || '') >= b.start && (t.date || '') <= b.end)
          .forEach((t) => txCategorySlices(t).forEach((s) => { priorTotals[s.category] = (priorTotals[s.category] || 0) + s.amount; }));
      }
      const spikes = outByCat
        .map((c) => {
          const avg3 = (priorTotals[c.name] || 0) / 3;
          const pctUp = avg3 >= 500 ? Math.round(((c.amount - avg3) / avg3) * 100) : 0;
          return { name: c.name, amount: c.amount, avg3, pctUp };
        })
        .filter((x) => x.pctUp >= 30)
        .sort((a, b) => b.pctUp - a.pctUp);
      if (spikes.length > 0) {
        const s = spikes[0];
        lines.push(`<strong>Spending spike:</strong> ${escapeHTML(s.name)} is <strong>+${s.pctUp}%</strong> above your 3-month average (${formatMoney(s.avg3)}/mo).`);
      }
    }

    // Possible Double-Charge Detector (same date + amount + expense)
    const seenCharges = new Map();
    const dupHits = [];
    (periodTxs || [])
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        const key = `${t.date}|${Number(t.amount).toFixed(2)}|${t.walletId}`;
        if (seenCharges.has(key)) dupHits.push(t);
        else seenCharges.set(key, t);
      });
    if (dupHits.length > 0) {
      const d = dupHits[0];
      lines.push(`<strong>Possible duplicate charge:</strong> ${escapeHTML(d.note || d.category)} (${formatMoneyIn(d.amount, getWalletCurrency(d.walletId))}) appears twice on ${escapeHTML(d.date)}.`);
    }

    if (openLent > 0 || openBorrowed > 0) {
      const parts = [];
      if (openLent > 0) parts.push(`<strong>${formatMoney(openLent)}</strong> is owed to you`);
      if (openBorrowed > 0) parts.push(`you owe <strong>${formatMoney(openBorrowed)}</strong>`);
      lines.push(`<strong>Friends / Khata:</strong> ${parts.join(' and ')}.`);
    }

    // Check over-budget categories
    const overBudgets = [];
    Object.entries(state.budgets || {}).forEach(([cat, rawVal]) => {
      const { limit } = getBudgetCfg(rawVal);
      const spent = (outByCat.find((x) => x.name === cat) || { amount: 0 }).amount;
      if (limit > 0 && spent > limit) overBudgets.push(cat);
    });
    if (overBudgets.length > 0) {
      lines.push(`<strong>Over budget:</strong> ${escapeHTML(overBudgets.join(', '))} crossed your monthly limit.`);
    }

    if (lines.length === 0) {
      lines.push('Start adding your income and expenses — plain-English insights will appear here automatically.');
    }

    el.innerHTML = lines.map((l) => `<li class="insight-item">${l}</li>`).join('');
  }

  let lastFilteredTxIds = [];

  function renderTxRowHTML(tx, inLedger = false) {
    const isExp = tx.type === 'expense';
    const isInc = tx.type === 'income';
    const hasSplits = Array.isArray(tx.splits) && tx.splits.length > 1;
    const label = hasSplits ? `Split (${tx.splits.length})` : isExp ? tx.category : isInc ? tx.category : 'Transfer';
    const wCur = getWalletCurrency(tx.walletId);
    const walletDesc =
      tx.type === 'transfer'
        ? `${getWalletName(tx.walletId)} → ${getWalletName(tx.toWalletId)}`
        : getWalletName(tx.walletId);
    const nativeDisplay = isExp
      ? `-${formatMoneyIn(tx.amount, wCur)}`
      : isInc
        ? `+${formatMoneyIn(tx.amount, wCur)}`
        : formatMoneyIn(tx.amount, wCur);
    const convertedHint =
      tx.type === 'transfer' && Number(tx.toAmount) > 0 && getWalletCurrency(tx.toWalletId) !== wCur
        ? `<div class="item-sub money-val">→ ${escapeHTML(formatMoneyIn(tx.toAmount, getWalletCurrency(tx.toWalletId)))}</div>`
        : wCur !== (state.currency || 'PKR')
          ? `<div class="item-sub money-val">≈ ${escapeHTML(formatMoney(txAmountPrimary(tx)))}</div>`
          : '';
    const amtClass = isExp ? 'text-out' : isInc ? 'text-in' : 'text-transfer';
    const title = tx.note ? tx.note : label;
    const splitSummary = hasSplits
      ? `<span>&middot;</span><span>${tx.splits.map((s) => `${escapeHTML(s.category)} ${escapeHTML(formatMoneyIn(s.amount, wCur))}`).join(', ')}</span>`
      : '';
    const tagsHTML = (tx.tags || [])
      .map((tg) => `<button type="button" class="tag-pill" data-filter-tag="${escapeHTML(tg)}">#${escapeHTML(tg)}</button>`)
      .join('');
    const reviewHTML = tx.needsReview
      ? `<span class="review-pill">Needs Review</span><button type="button" class="approve-btn" data-approve-tx="${escapeHTML(tx.id)}" title="Mark reviewed">✓</button>`
      : '';
    const receiptHTML = tx.hasReceipt ? `<span class="receipt-pill" title="Receipt attached">📎 Receipt</span>` : '';
    const bulkCheckbox =
      inLedger && txBulkMode
        ? `<input type="checkbox" class="tx-bulk-check" data-bulk-check="${escapeHTML(tx.id)}" ${txBulkSelected.has(tx.id) ? 'checked' : ''} aria-label="Select entry" />`
        : '';

    return `
      <div class="tx-row" data-edit-tx="${escapeHTML(tx.id)}" role="button" tabindex="0">
        <div class="tx-left">
          ${bulkCheckbox}
          <span class="tx-tag ${tx.type}">${escapeHTML(label)}</span>
          <div class="tx-details">
            <div class="tx-title">${escapeHTML(title)}</div>
            <div class="tx-meta">
              <span>${escapeHTML(walletDesc)}</span>
              <span>&middot;</span>
              <span>${escapeHTML(tx.date)}</span>
              ${splitSummary}
              ${receiptHTML}
              ${reviewHTML}
              ${tagsHTML}
            </div>
          </div>
        </div>
        <div class="tx-right-group">
          <button type="button" class="tx-dup-btn" data-dup-tx="${escapeHTML(tx.id)}" title="Duplicate to today" aria-label="Duplicate to today">⧉</button>
          <div>
            <div class="tx-amount money-val ${amtClass}">${escapeHTML(nativeDisplay)}</div>
            ${convertedHint}
          </div>
        </div>
      </div>
    `;
  }

  function renderTransactionsTab(periodTxs) {
    // Needs Review badge
    const reviewCount = state.transactions.filter((t) => t.needsReview).length;
    const revBtn = document.getElementById('tx-review-filter-btn');
    const revBadge = document.getElementById('tx-review-badge');
    if (revBtn && revBadge) {
      revBadge.textContent = reviewCount;
      revBtn.classList.toggle('hidden', reviewCount === 0 && !txReviewOnly);
      revBtn.classList.toggle('active-toggle', txReviewOnly);
    }

    // Bulk bar sync
    const bulkBtn = document.getElementById('tx-bulk-toggle-btn');
    const bulkBar = document.getElementById('tx-bulk-bar');
    const bulkCountEl = document.getElementById('tx-bulk-count');
    const bulkCatSel = document.getElementById('tx-bulk-cat-select');
    if (bulkBtn) bulkBtn.classList.toggle('active-toggle', txBulkMode);
    if (bulkBar) bulkBar.classList.toggle('hidden', !txBulkMode);
    if (bulkCountEl) bulkCountEl.innerHTML = `<strong>${txBulkSelected.size}</strong> selected`;
    if (bulkCatSel && txBulkMode) {
      const prevBC = bulkCatSel.value;
      const cats = [...new Set([...getCategories('expense'), ...getCategories('income')])];
      bulkCatSel.innerHTML = cats.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
      if (prevBC && cats.includes(prevBC)) bulkCatSel.value = prevBC;
    }

    // Populate wallet, category, and tag filter options while preserving selection
    const walletSel = document.getElementById('tx-filter-wallet');
    const prevW = walletSel.value;
    walletSel.innerHTML =
      `<option value="all">All Wallets</option>` +
      state.wallets.map((w) => `<option value="${escapeHTML(w.id)}">${escapeHTML(w.name)}</option>`).join('');
    walletSel.value = [...walletSel.options].some((o) => o.value === prevW) ? prevW : 'all';

    const catSel = document.getElementById('tx-filter-category');
    const prevC = catSel.value;
    const txCats = [];
    state.transactions.forEach((t) => txCategorySlices(t).forEach((s) => txCats.push(s.category)));
    const allCats = [...new Set([...getCategories('expense'), ...getCategories('income'), ...txCats, 'Transfer'])];
    catSel.innerHTML =
      `<option value="all">All Categories</option>` +
      allCats.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
    catSel.value = [...catSel.options].some((o) => o.value === prevC) ? prevC : 'all';

    const tagSel = document.getElementById('tx-filter-tag');
    const prevT = tagSel ? tagSel.value : 'all';
    if (tagSel) {
      const allTags = getAllTags();
      tagSel.innerHTML =
        `<option value="all">All #Tags</option>` +
        allTags.map((tg) => `<option value="${escapeHTML(tg)}">#${escapeHTML(tg)}</option>`).join('');
      tagSel.value = [...tagSel.options].some((o) => o.value === prevT) ? prevT : 'all';
    }

    const q = (document.getElementById('tx-search').value || '').trim().toLowerCase();
    const typeF = document.getElementById('tx-filter-type').value;
    const walletF = walletSel.value;
    const catF = catSel.value;
    const tagF = tagSel ? tagSel.value : 'all';

    const sourceList = txReviewOnly ? state.transactions.filter((t) => t.needsReview) : periodTxs;
    const filtered = sourceList.filter((tx) => {
      if (typeF !== 'all' && tx.type !== typeF) return false;
      if (walletF !== 'all' && tx.walletId !== walletF && tx.toWalletId !== walletF) return false;
      if (catF !== 'all' && !txCategorySlices(tx).some((s) => s.category === catF)) return false;
      if (tagF !== 'all' && !(tx.tags || []).includes(tagF)) return false;
      if (q) {
        const tagText = (tx.tags || []).map((tg) => `#${tg}`).join(' ');
        const splitText = txCategorySlices(tx).map((s) => s.category).join(' ');
        const hay = `${tx.note || ''} ${tx.category || ''} ${splitText} ${tagText} ${getWalletName(tx.walletId)} ${getWalletName(tx.toWalletId)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    lastFilteredTxIds = filtered.map((t) => t.id);

    const fIn = filtered.filter((t) => t.type === 'income').reduce((s, t) => s + txAmountPrimary(t), 0);
    const fOut = filtered.filter((t) => t.type === 'expense').reduce((s, t) => s + txAmountPrimary(t), 0);
    document.getElementById('tx-summary-bar').innerHTML = `
      <span>Showing <strong>${filtered.length}</strong> ${txReviewOnly ? 'unreviewed ' : ''}entries</span>
      <span>In: <strong class="text-in money-val">${formatMoney(fIn)}</strong></span>
      <span>Out: <strong class="text-out money-val">${formatMoney(fOut)}</strong></span>
      <span>Net: <strong class="money-val">${formatMoney(fIn - fOut, true)}</strong></span>
    `;

    const container = document.getElementById('full-tx-list');
    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-state">${txReviewOnly ? 'All caught up! No entries waiting for review.' : 'No matching transactions found.'}</div>`;
      return;
    }

    // Group by date
    const groups = {};
    filtered.forEach((tx) => {
      const d = tx.date || 'No date';
      if (!groups[d]) groups[d] = [];
      groups[d].push(tx);
    });

    container.innerHTML = Object.entries(groups)
      .map(([date, rows]) => {
        const dayNet = rows.reduce((s, t) => {
          if (t.type === 'income') return s + txAmountPrimary(t);
          if (t.type === 'expense') return s - txAmountPrimary(t);
          return s;
        }, 0);
        const niceDate = new Date(date + 'T00:00:00').toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
        return `
          <div class="tx-date-group">
            <div class="tx-date-header">
              <span>${escapeHTML(niceDate)}</span>
              <span class="money-val">${dayNet !== 0 ? escapeHTML(formatMoney(dayNet, true)) : 'Transfers only'}</span>
            </div>
            ${rows.map((r) => renderTxRowHTML(r, true)).join('')}
          </div>
        `;
      })
      .join('');
  }

  function renderWalletsTab() {
    const balances = computeWalletBalances();
    const liquidTotal = Object.values(balances).reduce((s, x) => s + x.balancePrimary, 0);
    const assetsTotal = (state.assets || []).reduce((s, a) => s + (Number(a.value) || 0), 0);
    const debtsTotal = (state.debts || []).reduce((s, d) => s + (Number(d.balance) || 0), 0);
    const trueNetWorth = liquidTotal + assetsTotal - debtsTotal;

    const elLiq = document.getElementById('bs-liquid');
    const elAss = document.getElementById('bs-assets');
    const elAssSub = document.getElementById('bs-assets-sub');
    const elDeb = document.getElementById('bs-debts');
    const elDebSub = document.getElementById('bs-debts-sub');
    const elNw = document.getElementById('bs-networth');
    if (elLiq) elLiq.textContent = formatMoney(liquidTotal);
    if (elAss) elAss.textContent = formatMoney(assetsTotal);
    if (elAssSub) elAssSub.textContent = `${(state.assets || []).length} asset${(state.assets || []).length === 1 ? '' : 's'}`;
    if (elDeb) elDeb.textContent = formatMoney(debtsTotal);
    if (elDebSub) elDebSub.textContent = `${(state.debts || []).length} active`;
    if (elNw) {
      elNw.textContent = formatMoney(trueNetWorth);
      elNw.className = 'kpi-value money-val ' + (trueNetWorth >= 0 ? 'text-in' : 'text-out');
    }

    renderNetWorthChart(balances, assetsTotal - debtsTotal);

    const grid = document.getElementById('wallets-grid');
    if (state.wallets.length === 0) {
      grid.innerHTML = `<div class="empty-state">No wallets yet. Click <strong>+ Add Wallet</strong> to create one.</div>`;
    } else {
      grid.innerHTML = state.wallets
        .map((w) => {
          const info = balances[w.id];
          const isForeign = info.currency !== (state.currency || 'PKR');
          return `
            <article class="wallet-card">
              <div class="wallet-top">
                <h3 class="wallet-name">${escapeHTML(w.name)}</h3>
                <span class="wallet-type">${escapeHTML(w.type)} &middot; ${escapeHTML(info.currency)}</span>
              </div>
              <div class="wallet-balance money-val ${info.balance < 0 ? 'text-out' : ''}">${escapeHTML(formatMoneyIn(info.balance, info.currency))}</div>
              ${isForeign ? `<div class="kpi-meta money-val">≈ ${escapeHTML(formatMoney(info.balancePrimary))} (${escapeHTML(state.currency)})</div>` : ''}
              <div class="wallet-stats">
                <span>In: <strong class="text-in money-val">${escapeHTML(formatMoneyIn(info.inflow, info.currency))}</strong></span>
                <span>Out: <strong class="text-out money-val">${escapeHTML(formatMoneyIn(info.outflow, info.currency))}</strong></span>
              </div>
              <div class="wallet-actions">
                <button class="btn-secondary btn-sm" data-reconcile-wallet="${escapeHTML(w.id)}" type="button">Fix Actual Balance</button>
                <button class="btn-ghost btn-sm" data-edit-wallet="${escapeHTML(w.id)}" type="button">Edit</button>
              </div>
            </article>
          `;
        })
        .join('');
    }

    renderAssetsAndDebtsGrids();
    renderGoalsGrid();
  }

  function renderAssetsAndDebtsGrids() {
    const aWrap = document.getElementById('assets-grid');
    if (aWrap) {
      if (!state.assets || state.assets.length === 0) {
        aWrap.innerHTML = `<div class="empty-state">No non-wallet assets tracked yet. Add Gold, Mutual Funds, Stocks, or a Committee (BC).</div>`;
      } else {
        aWrap.innerHTML = state.assets
          .map(
            (a) => `
            <div class="bill-item">
              <div class="item-top">
                <div>
                  <div class="item-title">${escapeHTML(a.name)}</div>
                  <div class="item-sub">${escapeHTML(a.kind)} ${a.zakatEligible ? '&middot; Zakat-eligible' : '&middot; Exempt'}</div>
                </div>
                <div class="item-actions">
                  <strong class="money-val text-in">${escapeHTML(formatMoney(a.value))}</strong>
                  <button class="btn-ghost btn-sm" data-edit-asset="${escapeHTML(a.id)}" type="button">Edit</button>
                </div>
              </div>
            </div>
          `
          )
          .join('');
      }
    }

    const dWrap = document.getElementById('debts-grid');
    if (dWrap) {
      if (!state.debts || state.debts.length === 0) {
        dWrap.innerHTML = `<div class="empty-state">Debt-free! Add any Credit Card balances, 0% EMIs, or loans to model payoff plans.</div>`;
      } else {
        dWrap.innerHTML = state.debts
          .map((d) => {
            const monthsEst = d.minPayment > 0 ? Math.ceil(d.balance / d.minPayment) : 0;
            return `
              <div class="bill-item">
                <div class="item-top">
                  <div>
                    <div class="item-title">${escapeHTML(d.name)}</div>
                    <div class="item-sub">${Number(d.apr) > 0 ? `${d.apr}% APR` : '0% Interest / EMI'} &middot; Min ${escapeHTML(formatMoney(d.minPayment))}/mo${monthsEst ? ` &middot; ~${monthsEst}m` : ''}</div>
                  </div>
                  <div class="item-actions">
                    <strong class="money-val text-out">-${escapeHTML(formatMoney(d.balance))}</strong>
                    <button class="btn-ghost btn-sm" data-edit-debt="${escapeHTML(d.id)}" type="button">Edit</button>
                  </div>
                </div>
              </div>
            `;
          })
          .join('');
      }
    }
  }

  function renderNetWorthChart(balances, netAssetsOffset = 0) {
    const container = document.getElementById('networth-chart-container');
    const readout = document.getElementById('networth-readout');
    if (!container || !readout) return;

    const currentTotal = Object.values(balances).reduce((s, x) => s + x.balancePrimary, 0) + netAssetsOffset;
    const currentYm = todayISO().slice(0, 7);
    const points = [];

    for (let i = -5; i <= 0; i++) {
      const ym = shiftMonth(currentYm, i);
      const laterNet = state.transactions.reduce((sum, t) => {
        if (monthKeyFromDate(t.date) > ym) {
          if (t.type === 'income') return sum + txAmountPrimary(t);
          if (t.type === 'expense') return sum - txAmountPrimary(t);
        }
        return sum;
      }, 0);
      const val = currentTotal - laterNet;
      const [y, m] = ym.split('-').map(Number);
      const shortLabel = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' });
      points.push({ ym, shortLabel, val });
    }

    const delta = points[points.length - 1].val - points[0].val;
    readout.innerHTML = `
      <span>Now: <strong>${escapeHTML(formatMoney(currentTotal))}</strong></span>
      <span>6m change: <strong class="${delta >= 0 ? 'text-in' : 'text-out'}">${escapeHTML(formatMoney(delta, true))}</strong></span>
    `;

    const vals = points.map((p) => p.val);
    const minV = Math.min(...vals, 0);
    const maxV = Math.max(...vals, 1);
    const span = Math.max(maxV - minV, 1);

    const W = 720, H = 185, padL = 24, padR = 24, padT = 26, padB = 30;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;

    const coords = points.map((p, idx) => ({
      ...p,
      x: padL + (idx / (points.length - 1)) * chartW,
      y: padT + chartH - ((p.val - minV) / span) * chartH,
    }));

    const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
    const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${padT + chartH} L ${coords[0].x} ${padT + chartH} Z`;

    const dots = coords
      .map(
        (c) => `
          <circle cx="${c.x}" cy="${c.y}" r="4.5" fill="var(--in)" stroke="var(--surface)" stroke-width="2" />
          <text x="${c.x}" y="${c.y - 9}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--text)">${escapeHTML(formatCompact(c.val))}</text>
          <text x="${c.x}" y="${padT + chartH + 18}" text-anchor="middle" font-size="12" fill="var(--text-muted)">${escapeHTML(c.shortLabel)}</text>
        `
      )
      .join('');

    container.innerHTML = `
      <svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="6-month net worth curve">
        <line x1="${padL}" y1="${padT + chartH}" x2="${W - padR}" y2="${padT + chartH}" stroke="var(--border)" />
        <path d="${areaPath}" fill="var(--in)" fill-opacity="0.12" />
        <path d="${linePath}" fill="none" stroke="var(--in)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
        ${dots}
      </svg>
    `;
  }

  function renderGoalsGrid() {
    const wrap = document.getElementById('goals-grid');
    if (!wrap) return;
    if (!state.goals || state.goals.length === 0) {
      wrap.innerHTML = `<div class="empty-state">No savings goals yet. Add targets like Emergency Fund, New Laptop, or Travel.</div>`;
      return;
    }

    const now = new Date();
    wrap.innerHTML = state.goals
      .map((g) => {
        const target = Math.max(1, Number(g.target) || 1);
        const saved = Math.max(0, Number(g.saved) || 0);
        const pct = Math.min(100, Math.round((saved / target) * 100));
        const remaining = Math.max(0, target - saved);
        let paceText = remaining === 0 ? 'Goal reached!' : `${formatMoney(remaining)} left to target`;
        if (g.deadline && remaining > 0) {
          const end = new Date(g.deadline + 'T00:00:00');
          const monthsLeft = Math.max(1, (end.getFullYear() - now.getFullYear()) * 12 + (end.getMonth() - now.getMonth()) + 1);
          paceText = `Save ~${formatMoney(remaining / monthsLeft)}/mo · Target ${g.deadline}`;
        }
        return `
          <article class="goal-card">
            <div class="wallet-top">
              <h3 class="wallet-name">${escapeHTML(g.name)}</h3>
              <span class="status-pill ${pct >= 100 ? 'ok' : 'warn'}">${pct}%</span>
            </div>
            <div class="goal-amounts">
              <span class="goal-saved money-val ${pct >= 100 ? 'text-in' : ''}">${escapeHTML(formatMoney(saved))}</span>
              <span class="goal-target money-val">of ${escapeHTML(formatMoney(target))}</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill ${pct >= 100 ? 'in' : 'time'}" style="width: ${pct}%"></div>
            </div>
            <div class="kpi-meta">${escapeHTML(paceText)}</div>
            <div class="wallet-actions">
              <button class="btn-secondary btn-sm" data-contrib-goal="${escapeHTML(g.id)}" type="button">+ Contribute</button>
              <button class="btn-ghost btn-sm" data-edit-goal="${escapeHTML(g.id)}" type="button">Edit</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function billMonthlyEquivalent(b) {
    const amt = convertCurrency(Number(b.amount) || 0, getWalletCurrency(b.walletId), state.currency || 'PKR');
    if (b.cycle === 'weekly') return (amt * 52) / 12;
    if (b.cycle === 'quarterly') return amt / 3;
    if (b.cycle === 'yearly') return amt / 12;
    return amt;
  }

  function daysUntilNextDue(dueDay) {
    const now = new Date();
    const todayD = now.getDate();
    const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const target = Math.min(Number(dueDay) || 1, dim);
    if (target >= todayD) return target - todayD;
    return dim - todayD + target;
  }

  function renderBudgetsAndBillsTab(periodTxs) {
    // Budgets (split-aware + Rollover Envelopes)
    const budgetWrap = document.getElementById('budgets-list');
    const outByCat = {};
    periodTxs
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        txCategorySlices(t).forEach((s) => {
          outByCat[s.category] = (outByCat[s.category] || 0) + s.amount;
        });
      });

    // Previous cycle spend for rollover calculation
    const prevOutByCat = {};
    const anchorYm = selectedMonth === 'ALL' ? todayISO().slice(0, 7) : selectedMonth;
    const prevBounds = getMonthCycleBounds(shiftMonth(anchorYm, -1));
    state.transactions
      .filter((t) => t.type === 'expense' && (t.date || '') >= prevBounds.start && (t.date || '') <= prevBounds.end)
      .forEach((t) => {
        txCategorySlices(t).forEach((s) => {
          prevOutByCat[s.category] = (prevOutByCat[s.category] || 0) + s.amount;
        });
      });

    const budgetEntries = Object.entries(state.budgets || {});
    if (budgetEntries.length === 0) {
      budgetWrap.innerHTML = `<div class="empty-state">No monthly limits set yet. Click <strong>+ Set Limit</strong> to cap a spending category.</div>`;
    } else {
      budgetWrap.innerHTML = budgetEntries
        .map(([cat, rawCfg]) => {
          const cfg = getBudgetCfg(rawCfg);
          const rolloverBonus = cfg.rollover ? Math.max(0, cfg.limit - (prevOutByCat[cat] || 0)) : 0;
          const effLimit = cfg.limit + rolloverBonus;
          const spent = outByCat[cat] || 0;
          const pct = effLimit > 0 ? Math.round((spent / effLimit) * 100) : 0;
          const barW = Math.min(100, pct);
          let statusCls = 'ok';
          let fillCls = 'in';
          let statusTxt = `${formatMoney(effLimit - spent)} left`;
          if (pct >= 100) {
            statusCls = 'over';
            fillCls = 'out';
            statusTxt = `Over by ${formatMoney(spent - effLimit)}`;
          } else if (pct >= 80) {
            statusCls = 'warn';
            fillCls = 'warn';
            statusTxt = `${pct}% used`;
          }
          return `
            <div class="budget-item">
              <div class="item-top">
                <div>
                  <div class="item-title">${escapeHTML(cat)} ${cfg.rollover ? '<span class="status-pill ok">Rollover</span>' : ''}</div>
                  <div class="item-sub money-val">${escapeHTML(formatMoney(spent))} of ${escapeHTML(formatMoney(effLimit))}${rolloverBonus > 0 ? ` (incl. +${escapeHTML(formatMoney(rolloverBonus))} rolled over)` : ''}</div>
                </div>
                <div class="item-actions">
                  <span class="status-pill ${statusCls}">${escapeHTML(statusTxt)}</span>
                  <button class="btn-ghost btn-sm" data-delete-budget="${escapeHTML(cat)}" type="button" title="Remove budget">&times;</button>
                </div>
              </div>
              <div class="bar-track">
                <div class="bar-fill ${fillCls}" style="width: ${barW}%"></div>
              </div>
            </div>
          `;
        })
        .join('');
    }

    // Subscriptions & Recurring Audit Summary
    const auditBar = document.getElementById('subs-audit-bar');
    const expBills = (state.bills || []).filter((b) => b.type === 'expense');
    const monthlyBurn = expBills.reduce((s, b) => s + billMonthlyEquivalent(b), 0);
    const yearlyBurn = monthlyBurn * 12;
    const nextDueBill = expBills
      .map((b) => ({ b, inDays: daysUntilNextDue(b.dueDay) }))
      .sort((a, b) => a.inDays - b.inDays)[0];
    if (auditBar) {
      auditBar.innerHTML = `
        <span>Monthly Burn: <strong class="text-out money-val">${escapeHTML(formatMoney(monthlyBurn))}</strong></span>
        <span>Yearly Total: <strong class="text-out money-val">${escapeHTML(formatMoney(yearlyBurn))}</strong></span>
        ${nextDueBill ? `<span>Next Due: <strong>${escapeHTML(nextDueBill.b.title)}</strong> (${nextDueBill.inDays === 0 ? 'today' : `in ${nextDueBill.inDays}d`})</span>` : ''}
      `;
    }

    // Recurring Bills & Subscriptions List
    const billWrap = document.getElementById('bills-list');
    const targetMonth = selectedMonth === 'ALL' ? todayISO().slice(0, 7) : selectedMonth;
    const cycleLabel = { weekly: 'Weekly', monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' };
    if (!state.bills || state.bills.length === 0) {
      billWrap.innerHTML = `<div class="empty-state">No recurring bills or subscriptions yet. Add rent, fiber, or streaming services to track burn and price hikes.</div>`;
    } else {
      billWrap.innerHTML = state.bills
        .map((b) => {
          const loggedThisMonth = b.lastLoggedMonth === targetMonth;
          const hist = b.priceHistory || [];
          let hikePill = '';
          if (hist.length >= 2) {
            const first = Number(hist[0].amount) || 0;
            const latest = Number(b.amount) || 0;
            if (first > 0 && Math.abs(latest - first) >= 1) {
              const pctDiff = Math.round(((latest - first) / first) * 100);
              hikePill = `<span class="status-pill ${pctDiff > 0 ? 'over' : 'ok'}" title="Was ${escapeHTML(formatMoney(first))} on ${escapeHTML(hist[0].date)}">${pctDiff > 0 ? '+' : ''}${pctDiff}% price</span>`;
            }
          }
          const eqMo = b.cycle && b.cycle !== 'monthly' ? ` · ${formatMoney(billMonthlyEquivalent(b))}/mo` : '';
          return `
            <div class="bill-item">
              <div class="item-top">
                <div>
                  <div class="item-title">${escapeHTML(b.title)} <span class="wallet-type">${escapeHTML(cycleLabel[b.cycle || 'monthly'] || 'Monthly')}</span> ${hikePill}</div>
                  <div class="item-sub">Day ${b.dueDay} &middot; ${escapeHTML(b.category)} &middot; ${escapeHTML(getWalletName(b.walletId))}${escapeHTML(eqMo)}</div>
                </div>
                <div class="item-actions">
                  <strong class="money-val ${b.type === 'income' ? 'text-in' : 'text-out'}">${b.type === 'income' ? '+' : '-'}${escapeHTML(formatMoney(b.amount))}</strong>
                  ${
                    loggedThisMonth
                      ? `<span class="status-pill ok">Logged</span>`
                      : `<button class="btn-secondary btn-sm" data-log-bill="${escapeHTML(b.id)}" type="button">Log</button>`
                  }
                  <button class="btn-ghost btn-sm" data-edit-bill="${escapeHTML(b.id)}" type="button">Edit</button>
                  <button class="btn-ghost btn-sm" data-delete-bill="${escapeHTML(b.id)}" type="button" title="Delete">&times;</button>
                </div>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  function renderIousTab() {
    const openLent = state.ious.filter((x) => !x.settled && x.direction === 'lent');
    const openBorrowed = state.ious.filter((x) => !x.settled && x.direction === 'borrowed');

    document.getElementById('iou-lent-total').textContent = formatMoney(openLent.reduce((s, x) => s + iouRemaining(x), 0));
    document.getElementById('iou-lent-count').textContent = `${openLent.length} open`;
    document.getElementById('iou-borrowed-total').textContent = formatMoney(openBorrowed.reduce((s, x) => s + iouRemaining(x), 0));
    document.getElementById('iou-borrowed-count').textContent = `${openBorrowed.length} open`;

    const wrap = document.getElementById('ious-list');
    if (!state.ious || state.ious.length === 0) {
      wrap.innerHTML = `<div class="empty-state">No lent or borrowed records. Track split dinners or friend loans here so you never forget.</div>`;
      return;
    }

    const sorted = [...state.ious].sort((a, b) => Number(a.settled) - Number(b.settled) || (b.date || '').localeCompare(a.date || ''));
    wrap.innerHTML = sorted
      .map((item) => {
        const isLent = item.direction === 'lent';
        const total = Number(item.amount) || 0;
        const paid = Number(item.paidAmount) || 0;
        const rem = iouRemaining(item);
        const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 100;
        const historyHTML = (item.payments || []).length
          ? `<div class="iou-history">${item.payments
              .map((p) => `<span class="iou-pay-chip">${escapeHTML(p.date)}: ${escapeHTML(formatMoney(p.amount))}${p.note ? ' · ' + escapeHTML(p.note) : ''}</span>`)
              .join('')}</div>`
          : '';
        return `
          <div class="iou-item" style="${item.settled ? 'opacity: 0.65' : ''}">
            <div class="item-top">
              <div>
                <div class="item-title">
                  ${escapeHTML(item.person)}
                  <span class="status-pill ${item.settled ? 'ok' : isLent ? 'ok' : 'over'}" style="margin-left:6px">
                    ${item.settled ? 'Settled' : isLent ? 'Owes you' : 'You owe'}
                  </span>
                </div>
                <div class="item-sub">${escapeHTML(item.note || 'No note')} &middot; ${escapeHTML(item.date)}${paid > 0 && !item.settled ? ` &middot; Paid ${escapeHTML(formatMoney(paid))} of ${escapeHTML(formatMoney(total))}` : ''}</div>
              </div>
              <div class="item-actions">
                <strong class="money-val ${isLent ? 'text-in' : 'text-out'}">${escapeHTML(formatMoney(item.settled ? total : rem))}</strong>
                ${
                  !item.settled
                    ? `<button class="btn-secondary btn-sm" data-pay-iou="${escapeHTML(item.id)}" type="button">Record Payment</button>
                       <button class="btn-ghost btn-sm" data-copy-iou="${escapeHTML(item.id)}" type="button" title="Copy WhatsApp reminder">Copy Msg</button>`
                    : ''
                }
                <button class="btn-ghost btn-sm" data-delete-iou="${escapeHTML(item.id)}" type="button" title="Delete">&times;</button>
              </div>
            </div>
            ${paid > 0 && !item.settled ? `<div class="bar-track"><div class="bar-fill in" style="width: ${pct}%"></div></div>` : ''}
            ${historyHTML}
          </div>
        `;
      })
      .join('');
  }

  // ============================================================
  // MODALS & FORM HELPERS
  // ============================================================
  function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
  }

  function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
  }

  function populateWalletSelect(selectEl, selectedId) {
    selectEl.innerHTML = state.wallets
      .map((w) => `<option value="${escapeHTML(w.id)}">${escapeHTML(w.name)}</option>`)
      .join('');
    if (selectedId && state.wallets.some((w) => w.id === selectedId)) {
      selectEl.value = selectedId;
    }
  }

  function populateCategorySelect(selectEl, type, selectedVal) {
    const list = [...getCategories(type)];
    if (selectedVal && !list.includes(selectedVal)) list.push(selectedVal);
    selectEl.innerHTML = list.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
    if (selectedVal && list.includes(selectedVal)) selectEl.value = selectedVal;
  }

  function renderNoteSuggestions() {
    const wrap = document.getElementById('note-suggestions');
    if (!wrap || currentTxType === 'transfer') {
      if (wrap) wrap.classList.add('hidden');
      return;
    }
    const query = document.getElementById('tx-note').value;
    const suggestions = getNoteSuggestions(query, currentTxType);
    if (!suggestions.length) {
      wrap.classList.add('hidden');
      return;
    }
    wrap.classList.remove('hidden');
    wrap.innerHTML = suggestions
      .map(
        (s) =>
          `<button type="button" class="suggestion-chip" data-pick-note="${escapeHTML(s.note)}" data-pick-cat="${escapeHTML(s.category)}" data-pick-wallet="${escapeHTML(s.walletId)}" data-pick-tags="${escapeHTML((s.tags || []).join(', '))}">${escapeHTML(s.note)} &middot; ${escapeHTML(s.category)}</button>`
      )
      .join('');
  }

  function renderTxTagChips() {
    const wrap = document.getElementById('tx-tag-chips');
    if (!wrap) return;
    const all = getAllTags().slice(0, 8);
    if (!all.length) {
      wrap.innerHTML = '';
      return;
    }
    wrap.innerHTML = all
      .map((tg) => `<button type="button" class="suggestion-chip" data-toggle-tx-tag="${escapeHTML(tg)}">#${escapeHTML(tg)}</button>`)
      .join('');
  }

  function renderSplitRows(rows = []) {
    const wrap = document.getElementById('tx-splits-rows');
    if (!wrap) return;
    const cats = getCategories(currentTxType);
    const list = rows.length >= 2 ? rows : [
      { category: cats[0] || 'Other Expense', amount: '' },
      { category: cats[1] || cats[0] || 'Other Expense', amount: '' },
    ];
    wrap.innerHTML = list
      .map((r, i) => {
        const opts = [...new Set([...cats, r.category].filter(Boolean))]
          .map((c) => `<option value="${escapeHTML(c)}" ${c === r.category ? 'selected' : ''}>${escapeHTML(c)}</option>`)
          .join('');
        return `
          <div class="split-row">
            <select class="select split-cat">${opts}</select>
            <input class="input split-amt" type="number" step="0.01" min="0" placeholder="Amount" value="${r.amount !== '' && r.amount !== undefined ? escapeHTML(r.amount) : ''}" />
            ${list.length > 2 ? `<button type="button" class="btn-ghost btn-sm" data-del-split="${i}" aria-label="Remove split">&times;</button>` : '<span></span>'}
          </div>
        `;
      })
      .join('');
    updateSplitStatus();
  }

  function readSplitRows() {
    const rows = [];
    document.querySelectorAll('#tx-splits-rows .split-row').forEach((row) => {
      const category = row.querySelector('.split-cat').value;
      const amount = parseFloat(row.querySelector('.split-amt').value) || 0;
      if (amount > 0) rows.push({ category, amount });
    });
    return rows;
  }

  function updateSplitStatus() {
    const statusEl = document.getElementById('tx-splits-status');
    if (!statusEl) return;
    const total = parseFloat(document.getElementById('tx-amount').value) || 0;
    const alloc = readSplitRows().reduce((s, r) => s + r.amount, 0);
    const diff = total - alloc;
    if (total > 0 && Math.abs(diff) < 0.01) {
      statusEl.innerHTML = `<strong class="text-in">Balanced: ${escapeHTML(formatMoney(alloc))}</strong>`;
    } else {
      statusEl.innerHTML = `Allocated: <strong>${escapeHTML(formatMoney(alloc))}</strong> / ${escapeHTML(formatMoney(total))} (${diff >= 0 ? formatMoney(diff) + ' left' : 'over by ' + formatMoney(Math.abs(diff))})`;
    }
  }

  function syncSplitVisibility() {
    const isTransfer = currentTxType === 'transfer';
    const toggle = document.getElementById('tx-split-toggle');
    const toggleRow = document.getElementById('tx-split-toggle-row');
    const splitsWrap = document.getElementById('tx-splits-wrap');
    const catField = document.getElementById('tx-category-field');
    if (!toggle || !toggleRow || !splitsWrap) return;

    toggleRow.classList.toggle('hidden', isTransfer);
    const isSplit = !isTransfer && toggle.checked;
    splitsWrap.classList.toggle('hidden', !isSplit);
    catField.classList.toggle('hidden', isTransfer || isSplit);
    if (isSplit) updateSplitStatus();
  }

  // ============================================================
  // WAVE 5 ENGINE: RECEIPTS (IndexedDB), FX TRANSFERS, DUE BILLS,
  // TOP MERCHANTS, CATEGORY 6-MONTH TREND & AES-256 ENCRYPTION
  // ============================================================
  const RECEIPT_DB_NAME = 'paisaflow_receipts_v1';
  const RECEIPT_STORE = 'receipts';

  function receiptDbOpen() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
      const req = indexedDB.open(RECEIPT_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(RECEIPT_STORE)) db.createObjectStore(RECEIPT_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveReceipt(txId, dataUrl) {
    try {
      const db = await receiptDbOpen();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(RECEIPT_STORE, 'readwrite');
        tx.objectStore(RECEIPT_STORE).put(dataUrl, txId);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } catch {}
  }

  async function getReceipt(txId) {
    try {
      const db = await receiptDbOpen();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(RECEIPT_STORE, 'readonly');
        const req = tx.objectStore(RECEIPT_STORE).get(txId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async function deleteReceipt(txId) {
    try {
      const db = await receiptDbOpen();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(RECEIPT_STORE, 'readwrite');
        tx.objectStore(RECEIPT_STORE).delete(txId);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } catch {}
  }

  function compressImageToDataUrl(file, maxSide = 900, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          let w = img.width, h = img.height;
          if (w > maxSide || h > maxSide) {
            if (w >= h) { h = Math.round((h * maxSide) / w); w = maxSide; }
            else { w = Math.round((w * maxSide) / h); h = maxSide; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function renderTxReceiptPreview(dataUrl) {
    const wrap = document.getElementById('tx-receipt-preview-wrap');
    const img = document.getElementById('tx-receipt-img');
    const status = document.getElementById('tx-receipt-status');
    if (!wrap || !img || !status) return;
    if (dataUrl) {
      img.src = dataUrl;
      wrap.classList.remove('hidden');
      const kb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
      status.textContent = `Receipt attached (~${kb} KB compressed offline)`;
    } else {
      img.removeAttribute('src');
      wrap.classList.add('hidden');
      status.textContent = 'Receipt / Bill Photo (saved offline in browser)';
    }
  }

  function syncTransferFxField(preserveUserValue = false) {
    const field = document.getElementById('tx-to-amount-field');
    const label = document.getElementById('tx-to-amount-label');
    const input = document.getElementById('tx-to-amount');
    const hint = document.getElementById('tx-fx-hint');
    if (!field || !input) return;

    if (currentTxType !== 'transfer') {
      field.classList.add('hidden');
      return;
    }
    const fromId = document.getElementById('tx-wallet').value;
    const toId = document.getElementById('tx-to-wallet').value;
    const fromCur = getWalletCurrency(fromId);
    const toCur = getWalletCurrency(toId);
    if (fromCur === toCur) {
      field.classList.add('hidden');
      input.value = '';
      return;
    }
    field.classList.remove('hidden');
    if (label) label.textContent = `Received Amount (${toCur})`;
    const amt = parseFloat(document.getElementById('tx-amount').value) || 0;
    const expected = convertCurrency(amt, fromCur, toCur);
    if (!preserveUserValue) {
      input.value = amt > 0 ? Number(expected.toFixed(CURRENCIES[toCur]?.decimals ?? 2)) : '';
    }
    const actual = parseFloat(input.value) || 0;
    if (hint) {
      if (amt > 0 && actual > 0) {
        const effRate = actual / amt;
        const diff = actual - expected;
        const feeTxt = Math.abs(diff) >= 0.5 ? ` (${diff < 0 ? 'fee/spread ' : '+'}${formatMoneyIn(Math.abs(diff), toCur)})` : '';
        hint.textContent = `1 ${fromCur} = ${effRate.toFixed(2)} ${toCur}${feeTxt}`;
      } else {
        hint.textContent = `Default FX: 1 ${fromCur} ≈ ${convertCurrency(1, fromCur, toCur).toFixed(2)} ${toCur}`;
      }
    }
  }

  function syncKhataSplitUI() {
    const row = document.getElementById('tx-khata-row');
    const wrap = document.getElementById('tx-khata-wrap');
    const toggle = document.getElementById('tx-khata-toggle');
    if (!row || !wrap || !toggle) return;
    const isEdit = !!document.getElementById('tx-id').value;
    const show = currentTxType === 'expense' && !isEdit;
    row.classList.toggle('hidden', !show);
    if (!show) toggle.checked = false;
    wrap.classList.toggle('hidden', !show || !toggle.checked);
  }

  function getDueRecurringBills() {
    const now = new Date();
    const curYm = todayISO().slice(0, 7);
    const todayDom = now.getDate();
    return (state.bills || []).filter((b) => {
      if (b.lastLoggedMonth === curYm) return false;
      const due = Math.min(Number(b.dueDay) || 1, 28);
      return due <= todayDom + 3;
    });
  }

  function renderDueBillsBanner() {
    const banner = document.getElementById('due-bills-banner');
    const text = document.getElementById('due-bills-text');
    if (!banner || !text) return;
    const dueList = getDueRecurringBills();
    if (!dueList.length || dueBillsDismissed) {
      banner.classList.add('hidden');
      return;
    }
    const expTotal = dueList.filter((b) => b.type === 'expense').reduce((s, b) => s + convertCurrency(Number(b.amount) || 0, getWalletCurrency(b.walletId), state.currency || 'PKR'), 0);
    const names = dueList.slice(0, 2).map((b) => b.title).join(', ') + (dueList.length > 2 ? ` +${dueList.length - 2} more` : '');
    text.innerHTML = `<strong>${dueList.length} recurring ${dueList.length === 1 ? 'item' : 'items'} due now/soon:</strong> ${escapeHTML(names)}${expTotal > 0 ? ` (<strong class="money-val">${escapeHTML(formatMoney(expTotal))}</strong>)` : ''}.`;
    banner.classList.remove('hidden');
  }

  function logAllDueBills() {
    const dueList = getDueRecurringBills();
    if (!dueList.length) return;
    const curYm = todayISO().slice(0, 7);
    const createdIds = new Set();
    const prevMonths = dueList.map((b) => ({ id: b.id, prev: b.lastLoggedMonth }));
    dueList.forEach((b) => {
      const txId = uid();
      createdIds.add(txId);
      const dayStr = String(Math.min(Number(b.dueDay) || 1, 28)).padStart(2, '0');
      state.transactions.push({
        id: txId,
        type: b.type,
        amount: Number(b.amount) || 0,
        date: `${curYm}-${dayStr}`,
        walletId: b.walletId,
        category: b.category,
        note: b.title,
        tags: ['fixed'],
      });
      b.lastLoggedMonth = curYm;
    });
    saveState();
    renderAll();
    showToast(`Logged ${dueList.length} due recurring ${dueList.length === 1 ? 'item' : 'items'}!`, () => {
      state.transactions = state.transactions.filter((t) => !createdIds.has(t.id));
      prevMonths.forEach(({ id, prev }) => {
        const b = state.bills.find((x) => x.id === id);
        if (b) b.lastLoggedMonth = prev;
      });
      saveState();
      renderAll();
    });
  }

  function renderTopMerchants(expenseTxs) {
    const panel = document.getElementById('top-merchants-panel');
    const wrap = document.getElementById('top-merchants-list');
    if (!panel || !wrap) return;
    const map = {};
    const totalOut = expenseTxs.reduce((s, t) => s + txAmountPrimary(t), 0);
    expenseTxs.forEach((t) => {
      const raw = (t.note || t.category || 'Other').trim();
      const key = raw.toLowerCase();
      if (!map[key]) map[key] = { name: raw, amount: 0, count: 0 };
      map[key].amount += txAmountPrimary(t);
      map[key].count += 1;
    });
    const top = Object.values(map).sort((a, b) => b.amount - a.amount).slice(0, 8);
    if (!top.length) {
      panel.classList.add('hidden');
      return;
    }
    panel.classList.remove('hidden');
    wrap.innerHTML = top
      .map((m) => {
        const pct = totalOut > 0 ? Math.round((m.amount / totalOut) * 100) : 0;
        return `
          <button type="button" class="merchant-card" data-filter-merchant="${escapeHTML(m.name)}">
            <div class="merchant-top">
              <span class="merchant-name">${escapeHTML(m.name)}</span>
              <strong class="money-val text-out">${escapeHTML(formatMoney(m.amount))}</strong>
            </div>
            <div class="merchant-meta">${m.count} ${m.count === 1 ? 'entry' : 'entries'} &middot; ${pct}% of spending</div>
          </button>
        `;
      })
      .join('');
  }

  function openCategoryTrendModal(categoryName) {
    const titleEl = document.getElementById('cat-trend-title');
    const statsEl = document.getElementById('cat-trend-stats');
    const chartEl = document.getElementById('cat-trend-chart');
    const txsEl = document.getElementById('cat-trend-txs');
    if (!titleEl || !chartEl) return;
    titleEl.textContent = `${categoryName} — 6-Month Trend`;

    const anchor = selectedMonth === 'ALL' ? todayISO().slice(0, 7) : selectedMonth;
    const pts = [];
    for (let i = -5; i <= 0; i++) {
      const ym = shiftMonth(anchor, i);
      const b = getMonthCycleBounds(ym);
      let amt = 0;
      state.transactions
        .filter((t) => t.type === 'expense' && (t.date || '') >= b.start && (t.date || '') <= b.end)
        .forEach((t) => txCategorySlices(t).forEach((s) => { if (s.category === categoryName) amt += s.amount; }));
      const [y, m] = ym.split('-').map(Number);
      pts.push({ ym, shortLabel: new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' }), amount: amt });
    }

    const total6 = pts.reduce((s, p) => s + p.amount, 0);
    const avg6 = total6 / 6;
    const maxV = Math.max(...pts.map((p) => p.amount), 1);
    const latest = pts[pts.length - 1].amount;
    statsEl.innerHTML = `
      <span>This Period: <strong class="money-val text-out">${escapeHTML(formatMoney(latest))}</strong></span>
      <span>6-Mo Avg: <strong class="money-val">${escapeHTML(formatMoney(avg6))}/mo</strong></span>
      <span>6-Mo Total: <strong class="money-val">${escapeHTML(formatMoney(total6))}</strong></span>
    `;

    const W = 640, H = 190, padL = 24, padR = 24, padT = 26, padB = 30;
    const cW = W - padL - padR, cH = H - padT - padB;
    const coords = pts.map((p, idx) => ({
      ...p,
      x: padL + (idx / (pts.length - 1)) * cW,
      y: padT + cH - (p.amount / maxV) * cH,
    }));
    const avgY = padT + cH - (avg6 / maxV) * cH;
    const lineD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
    const areaD = `${lineD} L ${coords[coords.length - 1].x} ${padT + cH} L ${coords[0].x} ${padT + cH} Z`;
    const dots = coords
      .map(
        (c) => `
        <circle cx="${c.x}" cy="${c.y}" r="4.5" fill="var(--out)" stroke="var(--surface)" stroke-width="2" />
        <text x="${c.x}" y="${c.y - 9}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--text)">${escapeHTML(formatCompact(c.amount))}</text>
        <text x="${c.x}" y="${padT + cH + 18}" text-anchor="middle" font-size="12" fill="var(--text-muted)">${escapeHTML(c.shortLabel)}</text>
      `
      )
      .join('');
    chartEl.innerHTML = `
      <svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="6-month trend for ${escapeHTML(categoryName)}">
        <line x1="${padL}" y1="${avgY}" x2="${W - padR}" y2="${avgY}" stroke="var(--warn)" stroke-dasharray="4 4" />
        <line x1="${padL}" y1="${padT + cH}" x2="${W - padR}" y2="${padT + cH}" stroke="var(--border)" />
        <path d="${areaD}" fill="var(--out)" fill-opacity="0.12" />
        <path d="${lineD}" fill="none" stroke="var(--out)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
        ${dots}
      </svg>
    `;

    const recentCatTxs = state.transactions
      .filter((t) => t.type === 'expense' && txCategorySlices(t).some((s) => s.category === categoryName))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .slice(0, 6);
    txsEl.innerHTML = recentCatTxs.length
      ? recentCatTxs.map((t) => renderTxRowHTML(t, false)).join('')
      : `<div class="empty-state">No entries found for ${escapeHTML(categoryName)}.</div>`;
    openModal('cat-trend-modal');
  }

  function bytesToB64(bytes) {
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
  }
  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deriveAesKey(passphrase, saltBytes) {
    const keyMat = await window.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(passphrase),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return window.crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
      keyMat,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptStateToBlob(passphrase) {
    if (!window.crypto?.subtle) throw new Error('Web Crypto API unavailable');
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(passphrase, salt);
    const plain = new TextEncoder().encode(JSON.stringify(state));
    const cipher = new Uint8Array(await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
    return JSON.stringify(
      { format: 'paisaflow-encrypted-v1', kdf: 'PBKDF2-SHA256-100k', alg: 'AES-256-GCM', salt: bytesToB64(salt), iv: bytesToB64(iv), data: bytesToB64(cipher) },
      null,
      2
    );
  }

  async function decryptBlobToState(jsonText, passphrase) {
    if (!window.crypto?.subtle) throw new Error('Web Crypto API unavailable');
    const env = JSON.parse(jsonText);
    if (!env || env.format !== 'paisaflow-encrypted-v1' || !env.salt || !env.iv || !env.data) {
      throw new Error('Not a valid encrypted PaisaFlow backup file.');
    }
    const key = await deriveAesKey(passphrase, b64ToBytes(env.salt));
    const plainBuf = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(env.iv) }, key, b64ToBytes(env.data));
    const parsed = JSON.parse(new TextDecoder().decode(plainBuf));
    if (!parsed || !Array.isArray(parsed.wallets)) throw new Error('Corrupted backup payload.');
    return ensureStateDefaults(parsed);
  }

  function syncTxTypeUI(type, existingCat) {
    currentTxType = type;
    document.querySelectorAll('[data-tx-type]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.txType === type);
    });
    const isTransfer = type === 'transfer';
    document.getElementById('tx-wallet-label').textContent = isTransfer ? 'From Wallet' : 'Wallet';
    document.getElementById('tx-to-wallet-field').classList.toggle('hidden', !isTransfer);
    if (!isTransfer) {
      populateCategorySelect(document.getElementById('tx-category'), type, existingCat);
    }
    syncSplitVisibility();
    syncTransferFxField(false);
    syncKhataSplitUI();
    renderNoteSuggestions();
  }

  function openTxModal(existingTx = null) {
    if (state.wallets.length === 0) {
      showToast('Create at least one wallet first.');
      return;
    }
    const form = document.getElementById('tx-form');
    form.reset();
    userPickedCategory = !!existingTx;
    pendingReceiptDataUrl = null;
    pendingReceiptRemoved = false;
    renderTxReceiptPreview(null);
    const hintEl = document.getElementById('tx-auto-hint');
    if (hintEl) hintEl.classList.add('hidden');
    const splitToggle = document.getElementById('tx-split-toggle');
    const khataToggle = document.getElementById('tx-khata-toggle');
    if (khataToggle) khataToggle.checked = false;

    populateWalletSelect(document.getElementById('tx-wallet'), existingTx?.walletId || state.wallets[0].id);
    populateWalletSelect(
      document.getElementById('tx-to-wallet'),
      existingTx?.toWalletId || (state.wallets[1] ? state.wallets[1].id : state.wallets[0].id)
    );

    if (existingTx) {
      document.getElementById('tx-modal-title').textContent = 'Edit Entry';
      document.getElementById('tx-id').value = existingTx.id;
      document.getElementById('tx-amount').value = existingTx.amount;
      document.getElementById('tx-date').value = existingTx.date;
      document.getElementById('tx-note').value = existingTx.note || '';
      document.getElementById('tx-tags').value = (existingTx.tags || []).map((t) => `#${t}`).join(' ');
      document.getElementById('tx-delete-btn').classList.remove('hidden');
      document.getElementById('tx-duplicate-btn').classList.remove('hidden');
      const hasSplits = Array.isArray(existingTx.splits) && existingTx.splits.length > 1;
      if (splitToggle) splitToggle.checked = hasSplits;
      syncTxTypeUI(existingTx.type, existingTx.category);
      if (existingTx.type === 'transfer' && Number(existingTx.toAmount) > 0) {
        const toAmtEl = document.getElementById('tx-to-amount');
        if (toAmtEl) toAmtEl.value = existingTx.toAmount;
        syncTransferFxField(true);
      }
      if (hasSplits) renderSplitRows(existingTx.splits);
      if (existingTx.hasReceipt) {
        getReceipt(existingTx.id).then((url) => {
          if (url && document.getElementById('tx-id').value === existingTx.id) renderTxReceiptPreview(url);
        });
      }
    } else {
      document.getElementById('tx-modal-title').textContent = 'Add Entry';
      document.getElementById('tx-id').value = '';
      document.getElementById('tx-date').value = todayISO();
      document.getElementById('tx-tags').value = '';
      document.getElementById('tx-delete-btn').classList.add('hidden');
      document.getElementById('tx-duplicate-btn').classList.add('hidden');
      if (splitToggle) splitToggle.checked = false;
      syncTxTypeUI('expense');
    }
    renderTxTagChips();
    openModal('tx-modal');
    setTimeout(() => document.getElementById('tx-amount').focus(), 40);
  }

  function openIouPayModal(iouId) {
    const item = state.ious.find((x) => x.id === iouId);
    if (!item) return;
    const rem = iouRemaining(item);
    document.getElementById('iou-pay-form').reset();
    document.getElementById('iou-pay-id').value = item.id;
    document.getElementById('iou-pay-amount').value = rem;
    document.getElementById('iou-pay-amount').max = rem;
    document.getElementById('iou-pay-date').value = todayISO();
    document.getElementById('iou-pay-desc').textContent =
      item.direction === 'lent'
        ? `${item.person} still owes you ${formatMoney(rem)} (of ${formatMoney(item.amount)}). Enter a partial or full return.`
        : `You still owe ${item.person} ${formatMoney(rem)} (of ${formatMoney(item.amount)}). Enter a partial or full payment.`;
    const wSel = document.getElementById('iou-pay-wallet');
    wSel.innerHTML =
      state.wallets.map((w) => `<option value="${escapeHTML(w.id)}">${escapeHTML(w.name)}</option>`).join('') +
      `<option value="none">Don't update any wallet</option>`;
    openModal('iou-pay-modal');
    setTimeout(() => document.getElementById('iou-pay-amount').focus(), 40);
  }

  function copyIouReminder(iouId) {
    const item = state.ious.find((x) => x.id === iouId);
    if (!item) return;
    const rem = iouRemaining(item);
    const paid = Number(item.paidAmount) || 0;
    const reason = item.note ? ` for ${item.note}` : '';
    const paidNote = paid > 0 ? ` (paid ${formatMoney(paid)} of ${formatMoney(item.amount)})` : '';
    const msg =
      item.direction === 'lent'
        ? `Assalam-o-Alaikum ${item.person}! Quick Khata note: ${formatMoney(rem)} is remaining${reason}${paidNote}. Thanks!`
        : `Hey ${item.person}, quick reminder on my side: I owe you ${formatMoney(rem)}${reason}${paidNote}. Will settle soon!`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(msg).then(() => showToast('WhatsApp reminder copied!')).catch(() => showToast(msg));
    } else {
      showToast('Copy failed — browser blocked clipboard.');
    }
  }

  function openGoalModal(existing = null) {
    document.getElementById('goal-form').reset();
    if (existing) {
      document.getElementById('goal-modal-title').textContent = 'Edit Savings Goal';
      document.getElementById('goal-id').value = existing.id;
      document.getElementById('goal-name').value = existing.name;
      document.getElementById('goal-target').value = existing.target;
      document.getElementById('goal-saved').value = existing.saved;
      document.getElementById('goal-deadline').value = existing.deadline || '';
      document.getElementById('goal-delete-btn').classList.remove('hidden');
    } else {
      document.getElementById('goal-modal-title').textContent = 'Add Savings Goal';
      document.getElementById('goal-id').value = '';
      document.getElementById('goal-saved').value = '0';
      document.getElementById('goal-delete-btn').classList.add('hidden');
    }
    openModal('goal-modal');
  }

  function openGoalContribModal(goalId) {
    const g = state.goals.find((x) => x.id === goalId);
    if (!g) return;
    document.getElementById('goal-contrib-form').reset();
    document.getElementById('goal-contrib-id').value = g.id;
    document.getElementById('goal-contrib-desc').textContent = `${g.name}: ${formatMoney(g.saved)} saved of ${formatMoney(g.target)}.`;
    const wSel = document.getElementById('goal-contrib-wallet');
    const savingsW = state.wallets.find((w) => w.type === 'Savings');
    wSel.innerHTML =
      `<option value="none">Just update goal progress (no wallet entry)</option>` +
      state.wallets
        .filter((w) => !savingsW || w.id !== savingsW.id)
        .map((w) => `<option value="${escapeHTML(w.id)}">Transfer from ${escapeHTML(w.name)}${savingsW ? ' → ' + escapeHTML(savingsW.name) : ''}</option>`)
        .join('');
    openModal('goal-contrib-modal');
    setTimeout(() => document.getElementById('goal-contrib-amount').focus(), 40);
  }

  function openRulesModal() {
    document.getElementById('rule-add-form').reset();
    populateCategorySelect(document.getElementById('rule-category'), 'expense');
    renderRulesList();
    openModal('rules-modal');
  }

  function renderRulesList() {
    const wrap = document.getElementById('rules-list');
    if (!wrap) return;
    if (!state.rules || state.rules.length === 0) {
      wrap.innerHTML = `<div class="empty-state">No custom rules yet. Add keywords like "foodpanda" or "upwork" above.</div>`;
      return;
    }
    wrap.innerHTML = state.rules
      .map(
        (r) => `
          <div class="rule-row">
            <div>
              <strong>"${escapeHTML(r.keyword)}"</strong> &rarr;
              <span class="${r.type === 'income' ? 'text-in' : 'text-out'}">${escapeHTML(r.category)}</span>
              <span class="kpi-meta">(${escapeHTML(r.type)})</span>
            </div>
            <button type="button" class="btn-ghost btn-sm" data-del-rule="${escapeHTML(r.id)}" title="Delete rule">&times;</button>
          </div>
        `
      )
      .join('');
  }

  function openCsvModal() {
    if (state.wallets.length === 0) {
      showToast('Create a wallet first.');
      return;
    }
    csvParsedHeaders = [];
    csvParsedRows = [];
    document.getElementById('csv-file-input').value = '';
    document.getElementById('csv-mapper-section').classList.add('hidden');
    document.getElementById('csv-import-confirm-btn').classList.add('hidden');
    populateWalletSelect(document.getElementById('csv-wallet'));
    openModal('csv-modal');
  }

  function parseCsvMappedRows() {
    const dateIdx = parseInt(document.getElementById('csv-col-date').value, 10);
    const noteIdx = parseInt(document.getElementById('csv-col-note').value, 10);
    const amtIdx = parseInt(document.getElementById('csv-col-amount').value, 10);
    const creditIdx = parseInt(document.getElementById('csv-col-credit').value, 10);
    const typeIdx = parseInt(document.getElementById('csv-col-type').value, 10);
    const catIdx = parseInt(document.getElementById('csv-col-cat').value, 10);
    const skipDups = document.getElementById('csv-skip-dups').checked;
    const walletId = document.getElementById('csv-wallet').value;

    const existingKeys = new Set(
      state.transactions.map((t) => `${t.date}|${Number(t.amount).toFixed(2)}|${(t.note || '').trim().toLowerCase()}`)
    );

    const parsed = [];
    let skippedDupCount = 0;

    csvParsedRows.forEach((row) => {
      const cleanNum = (val) => parseFloat(String(val || '').replace(/[^0-9.-]/g, ''));
      const rawDate = dateIdx >= 0 ? row[dateIdx] : '';
      const rawNote = noteIdx >= 0 ? row[noteIdx] : '';
      const rawType = typeIdx >= 0 ? String(row[typeIdx] || '').toLowerCase() : '';
      const rawCat = catIdx >= 0 ? String(row[catIdx] || '').trim() : '';

      let type = 'expense';
      let amount = 0;

      if (creditIdx >= 0) {
        const debitVal = Math.abs(cleanNum(amtIdx >= 0 ? row[amtIdx] : '')) || 0;
        const creditVal = Math.abs(cleanNum(row[creditIdx])) || 0;
        if (creditVal > 0) {
          type = 'income';
          amount = creditVal;
        } else if (debitVal > 0) {
          type = 'expense';
          amount = debitVal;
        }
      } else {
        const num = cleanNum(amtIdx >= 0 ? row[amtIdx] : '');
        if (!Number.isNaN(num) && num !== 0) {
          amount = Math.abs(num);
          if (rawType.includes('inc') || rawType.includes('cr')) type = 'income';
          else if (rawType.includes('exp') || rawType.includes('dr') || rawType.includes('deb')) type = 'expense';
          else if (rawType.includes('trans')) return;
          else type = num < 0 ? 'expense' : 'income';
        }
      }

      if (!amount || amount <= 0) return;

      const date = normalizeCSVDate(rawDate);
      const { note, tags } = extractNoteAndTags(rawNote || 'CSV Import');
      const dupKey = `${date}|${amount.toFixed(2)}|${note.toLowerCase()}`;
      if (skipDups && existingKeys.has(dupKey)) {
        skippedDupCount++;
        return;
      }

      const cats = getCategories(type);
      let category = rawCat && cats.includes(rawCat) ? rawCat : '';
      if (!category) {
        const learned = learnFromNote(note, type);
        category = learned?.category || cats[cats.length - 1] || (type === 'income' ? 'Other Income' : 'Other Expense');
      }

      parsed.push({ id: uid(), type, amount, date, walletId, category, note, tags, needsReview: true });
    });

    return { parsed, skippedDupCount };
  }

  function buildCsvPreview() {
    if (!csvParsedRows.length) return;
    const { parsed, skippedDupCount } = parseCsvMappedRows();
    const sumEl = document.getElementById('csv-preview-summary');
    const wrap = document.getElementById('csv-preview-wrap');
    const btn = document.getElementById('csv-import-confirm-btn');

    sumEl.textContent = `Ready to import ${parsed.length} entries${skippedDupCount > 0 ? ` (${skippedDupCount} duplicates skipped)` : ''}. Showing preview:`;
    btn.textContent = `Import ${parsed.length} Entries`;
    btn.classList.toggle('hidden', parsed.length === 0);

    if (parsed.length === 0) {
      wrap.innerHTML = `<div class="empty-state">No valid new rows matched. Try adjusting the Date / Amount / Credit columns above.</div>`;
      return;
    }

    wrap.innerHTML = `
      <table class="csv-table">
        <thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>Auto Category</th><th>Note</th></tr></thead>
        <tbody>
          ${parsed
            .slice(0, 8)
            .map(
              (r) => `
                <tr>
                  <td>${escapeHTML(r.date)}</td>
                  <td class="${r.type === 'income' ? 'text-in' : 'text-out'}">${escapeHTML(r.type)}</td>
                  <td><strong>${escapeHTML(formatMoney(r.amount))}</strong></td>
                  <td>${escapeHTML(r.category)}</td>
                  <td>${escapeHTML(r.note)}</td>
                </tr>
              `
            )
            .join('')}
        </tbody>
      </table>
    `;
  }

  function openPresetModal() {
    if (state.wallets.length === 0) {
      showToast('Create a wallet first.');
      return;
    }
    document.getElementById('preset-form').reset();
    populateWalletSelect(document.getElementById('preset-wallet'));
    populateCategorySelect(document.getElementById('preset-category'), 'expense');
    openModal('preset-modal');
    setTimeout(() => document.getElementById('preset-label').focus(), 40);
  }

  function renderCategoryManager() {
    const wrap = document.getElementById('category-list-wrap');
    if (!wrap) return;
    const list = getCategories(currentCatMgrType);
    wrap.innerHTML = list
      .map(
        (cat) => `
          <span class="cat-chip">
            <span>${escapeHTML(cat)}</span>
            ${list.length > 1 ? `<button type="button" class="preset-del" data-del-cat="${escapeHTML(cat)}" aria-label="Remove category">&times;</button>` : ''}
          </span>
        `
      )
      .join('');
  }

  function openCategoryModal(type = 'expense') {
    currentCatMgrType = type === 'income' ? 'income' : 'expense';
    document.querySelectorAll('[data-cat-mgr-type]').forEach((b) => {
      b.classList.toggle('active', b.dataset.catMgrType === currentCatMgrType);
    });
    document.getElementById('category-new-name').value = '';
    renderCategoryManager();
    openModal('category-modal');
  }

  function openWalletModal(existing = null) {
    document.getElementById('wallet-form').reset();
    if (existing) {
      document.getElementById('wallet-modal-title').textContent = 'Edit Wallet';
      document.getElementById('wallet-id').value = existing.id;
      document.getElementById('wallet-name').value = existing.name;
      document.getElementById('wallet-type').value = existing.type;
      document.getElementById('wallet-currency').value = existing.currency || state.currency || 'PKR';
      document.getElementById('wallet-opening').value = existing.openingBalance;
      document.getElementById('wallet-delete-btn').classList.remove('hidden');
    } else {
      document.getElementById('wallet-modal-title').textContent = 'Add Wallet';
      document.getElementById('wallet-id').value = '';
      document.getElementById('wallet-currency').value = state.currency || 'PKR';
      document.getElementById('wallet-delete-btn').classList.add('hidden');
    }
    openModal('wallet-modal');
  }

  function openBillModal(existing = null) {
    document.getElementById('bill-form').reset();
    populateWalletSelect(document.getElementById('bill-wallet'), existing?.walletId);
    if (existing) {
      document.getElementById('bill-modal-title').textContent = 'Edit Recurring / Subscription';
      document.getElementById('bill-id').value = existing.id;
      document.getElementById('bill-title').value = existing.title;
      document.getElementById('bill-type').value = existing.type;
      document.getElementById('bill-cycle').value = existing.cycle || 'monthly';
      document.getElementById('bill-amount').value = existing.amount;
      document.getElementById('bill-day').value = existing.dueDay || 1;
      populateCategorySelect(document.getElementById('bill-category'), existing.type, existing.category);
    } else {
      document.getElementById('bill-modal-title').textContent = 'Add Recurring / Subscription';
      document.getElementById('bill-id').value = '';
      document.getElementById('bill-cycle').value = 'monthly';
      populateCategorySelect(document.getElementById('bill-category'), 'expense');
    }
    openModal('bill-modal');
  }

  function openPeriodModal() {
    const range = getActiveDateRange();
    document.getElementById('range-start-input').value = customRangeStart || range.start || todayISO().slice(0, 8) + '01';
    document.getElementById('range-end-input').value = customRangeEnd || range.end || todayISO();
    document.getElementById('payday-start-input').value = state.paydayStartDay || 1;
    openModal('period-modal');
  }

  function openFxModal() {
    ['USD', 'EUR', 'GBP', 'AED', 'INR'].forEach((code) => {
      const inp = document.getElementById(`fx-${code}`);
      if (inp) inp.value = state.fxRates?.[code] || DEFAULT_FX_RATES[code];
    });
    openModal('fx-modal');
  }

  function openAssetModal(existing = null) {
    document.getElementById('asset-form').reset();
    if (existing) {
      document.getElementById('asset-modal-title').textContent = 'Edit Asset / Investment';
      document.getElementById('asset-id').value = existing.id;
      document.getElementById('asset-name').value = existing.name;
      document.getElementById('asset-kind').value = existing.kind;
      document.getElementById('asset-value').value = existing.value;
      document.getElementById('asset-zakat').checked = !!existing.zakatEligible;
      document.getElementById('asset-delete-btn').classList.remove('hidden');
    } else {
      document.getElementById('asset-modal-title').textContent = 'Add Asset / Investment';
      document.getElementById('asset-id').value = '';
      document.getElementById('asset-zakat').checked = true;
      document.getElementById('asset-delete-btn').classList.add('hidden');
    }
    openModal('asset-modal');
  }

  function openDebtModal(existing = null) {
    document.getElementById('debt-form').reset();
    if (existing) {
      document.getElementById('debt-modal-title').textContent = 'Edit Debt / EMI';
      document.getElementById('debt-id').value = existing.id;
      document.getElementById('debt-name').value = existing.name;
      document.getElementById('debt-balance').value = existing.balance;
      document.getElementById('debt-apr').value = existing.apr || 0;
      document.getElementById('debt-min').value = existing.minPayment;
      document.getElementById('debt-delete-btn').classList.remove('hidden');
    } else {
      document.getElementById('debt-modal-title').textContent = 'Add Debt / EMI / Card Balance';
      document.getElementById('debt-id').value = '';
      document.getElementById('debt-apr').value = '0';
      document.getElementById('debt-delete-btn').classList.add('hidden');
    }
    openModal('debt-modal');
  }

  function simulateDebtPayoff(debts, extraMonthly, strategy) {
    const items = debts
      .filter((d) => Number(d.balance) > 0)
      .map((d) => ({
        name: d.name,
        bal: Number(d.balance),
        apr: Number(d.apr) || 0,
        min: Math.max(1, Number(d.minPayment) || 1),
      }));
    if (!items.length) return { months: 0, totalInterest: 0, order: [] };
    let months = 0;
    let totalInterest = 0;
    const order = [];
    while (items.some((x) => x.bal > 0.01) && months < 360) {
      months += 1;
      items.forEach((x) => {
        if (x.bal <= 0) return;
        const interest = x.bal * (x.apr / 100 / 12);
        totalInterest += interest;
        x.bal += interest;
      });
      let pool = extraMonthly;
      items.forEach((x) => {
        if (x.bal <= 0) {
          pool += x.min;
          return;
        }
        const paid = Math.min(x.bal, x.min);
        x.bal -= paid;
        if (x.bal <= 0.01) {
          x.bal = 0;
          order.push(x.name);
        }
      });
      const active = items.filter((x) => x.bal > 0.01);
      active.sort((a, b) => (strategy === 'avalanche' ? b.apr - a.apr || a.bal - b.bal : a.bal - b.bal || b.apr - a.apr));
      for (const target of active) {
        if (pool <= 0.01) break;
        const extra = Math.min(target.bal, pool);
        target.bal -= extra;
        pool -= extra;
        if (target.bal <= 0.01) {
          target.bal = 0;
          if (!order.includes(target.name)) order.push(target.name);
        }
      }
    }
    return { months, totalInterest, order };
  }

  function renderPayoffComparison() {
    const wrap = document.getElementById('payoff-results');
    if (!wrap) return;
    const debts = (state.debts || []).filter((d) => Number(d.balance) > 0);
    if (!debts.length) {
      wrap.innerHTML = `<div class="empty-state">No active debts or EMIs. You're debt-free!</div>`;
      return;
    }
    const extra = Math.max(0, parseFloat(document.getElementById('payoff-extra-input').value) || 0);
    const totalDebt = debts.reduce((s, d) => s + Number(d.balance), 0);
    const totalMin = debts.reduce((s, d) => s + Number(d.minPayment), 0);
    const snow = simulateDebtPayoff(debts, extra, 'snowball');
    const aval = simulateDebtPayoff(debts, extra, 'avalanche');
    const savedInt = Math.max(0, snow.totalInterest - aval.totalInterest);
    const fmtDate = (m) => {
      const dt = new Date();
      dt.setMonth(dt.getMonth() + m);
      return dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    };

    wrap.innerHTML = `
      <div class="tx-summary-bar" style="margin:0">
        <span>Total Debt: <strong class="text-out money-val">${escapeHTML(formatMoney(totalDebt))}</strong></span>
        <span>Monthly Outflow: <strong class="money-val">${escapeHTML(formatMoney(totalMin + extra))}/mo</strong></span>
      </div>
      <div class="payoff-grid">
        <div class="payoff-card ${snow.totalInterest <= aval.totalInterest ? 'winner' : ''}">
          <strong>Snowball (Smallest Balance First)</strong>
          <div>Debt-free in <strong>${snow.months} months</strong> (${escapeHTML(fmtDate(snow.months))})</div>
          <div>Total interest: <strong class="money-val text-out">${escapeHTML(formatMoney(snow.totalInterest))}</strong></div>
          <div class="item-sub">Payoff order: ${escapeHTML(snow.order.join(' → ') || '—')}</div>
        </div>
        <div class="payoff-card ${aval.totalInterest <= snow.totalInterest ? 'winner' : ''}">
          <strong>Avalanche (Highest APR First)</strong>
          <div>Debt-free in <strong>${aval.months} months</strong> (${escapeHTML(fmtDate(aval.months))})</div>
          <div>Total interest: <strong class="money-val text-out">${escapeHTML(formatMoney(aval.totalInterest))}</strong></div>
          <div class="item-sub">${savedInt > 1 ? `Saves ${escapeHTML(formatMoney(savedInt))} vs Snowball` : 'Tied on interest (0% / low APR)'}</div>
        </div>
      </div>
    `;
  }

  function openPayoffModal() {
    renderPayoffComparison();
    openModal('payoff-modal');
  }

  function renderZakatEstimator() {
    const wrap = document.getElementById('zakat-results');
    if (!wrap) return;
    const nisab = Math.max(0, parseFloat(document.getElementById('zakat-nisab-input').value) || 0);
    const liquid = Object.values(computeWalletBalances()).reduce((s, x) => s + Math.max(0, x.balancePrimary), 0);
    const eligibleAssets = (state.assets || [])
      .filter((a) => a.zakatEligible)
      .reduce((s, a) => s + (Number(a.value) || 0), 0);
    const lentOpen = (state.ious || [])
      .filter((x) => !x.settled && x.direction === 'lent')
      .reduce((s, x) => s + iouRemaining(x), 0);
    const borrowedOpen = (state.ious || [])
      .filter((x) => !x.settled && x.direction === 'borrowed')
      .reduce((s, x) => s + iouRemaining(x), 0);
    const debtsTotal = (state.debts || []).reduce((s, d) => s + (Number(d.balance) || 0), 0);

    const netZakatable = Math.max(0, liquid + eligibleAssets + lentOpen - debtsTotal - borrowedOpen);
    const eligible = netZakatable >= nisab;
    const zakatDue = eligible ? netZakatable * 0.025 : 0;

    wrap.innerHTML = `
      <table class="csv-table">
        <tbody>
          <tr><td>Liquid Wallets</td><td class="money-val text-in">+${escapeHTML(formatMoney(liquid))}</td></tr>
          <tr><td>Zakat-Eligible Assets</td><td class="money-val text-in">+${escapeHTML(formatMoney(eligibleAssets))}</td></tr>
          <tr><td>Receivable Khata (Owed to you)</td><td class="money-val text-in">+${escapeHTML(formatMoney(lentOpen))}</td></tr>
          <tr><td>Less: Debts &amp; Payable Khata</td><td class="money-val text-out">-${escapeHTML(formatMoney(debtsTotal + borrowedOpen))}</td></tr>
          <tr><td><strong>Net Zakatable Wealth</strong></td><td class="money-val"><strong>${escapeHTML(formatMoney(netZakatable))}</strong></td></tr>
        </tbody>
      </table>
      <div class="security-card">
        <div>
          <strong>Estimated Annual Zakat (2.5%)</strong>
          <div class="item-sub">${eligible ? `Above Nisab (${formatMoney(nisab)})` : `Below Nisab threshold (${formatMoney(nisab)})`}</div>
        </div>
        <strong class="money-val ${eligible ? 'text-in' : ''}" style="font-size:18px">${escapeHTML(formatMoney(zakatDue))}</strong>
      </div>
    `;
  }

  function openZakatModal() {
    document.getElementById('zakat-nisab-input').value = state.zakatNisab || 180000;
    renderZakatEstimator();
    openModal('zakat-modal');
  }

  let activeVoiceRec = null;
  function startVoiceQuickLog() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const btn = document.getElementById('voice-quicklog-btn');
    if (!SpeechRec) {
      showToast('Voice input not supported in this browser — type directly in Quick-Log.');
      return;
    }
    if (activeVoiceRec) {
      activeVoiceRec.stop();
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    activeVoiceRec = rec;
    btn?.classList.add('voice-listening');
    showToast('Listening... speak e.g. "chai 250 cash"');

    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || '';
      if (spoken) {
        const inp = document.getElementById('quicklog-input');
        inp.value = spoken;
        inp.dispatchEvent(new Event('input'));
        inp.focus();
        showToast(`Heard: "${spoken}" — press Enter to log.`);
      }
    };
    rec.onerror = () => showToast('Could not hear clearly — try again or type.');
    rec.onend = () => {
      activeVoiceRec = null;
      btn?.classList.remove('voice-listening');
    };
    try {
      rec.start();
    } catch {
      activeVoiceRec = null;
      btn?.classList.remove('voice-listening');
    }
  }

  // ============================================================
  // WAVE 3: HEATMAP, 30-DAY FORECAST, SMS PARSER, REPORT & PIN
  // ============================================================

  function formatCompact(val) {
    const n = Number(val) || 0;
    const sign = n < 0 ? '-' : '';
    const abs = Math.abs(n);
    if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
    if (abs >= 1e3) return `${sign}${Math.round(abs / 1e3)}k`;
    return `${sign}${Math.round(abs)}`;
  }

  function formatDateHeading(iso) {
    if (!iso) return '';
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  }

  function renderSpendingHeatmap() {
    const wrap = document.getElementById('calendar-heatmap-container');
    const detailWrap = document.getElementById('heatmap-day-detail');
    const badgeEl = document.getElementById('heatmap-nospend-badge');
    const subEl = document.getElementById('heatmap-subtitle');
    if (!wrap) return;

    const targetYm = selectedMonth === 'ALL' ? todayISO().slice(0, 7) : selectedMonth;
    const [y, m] = targetYm.split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const firstDow = (new Date(y, m - 1, 1).getDay() + 6) % 7; // Mon=0 .. Sun=6
    const todayStr = todayISO();

    const dayMap = {};
    state.transactions.forEach((t) => {
      if (monthKeyFromDate(t.date) !== targetYm) return;
      const d = t.date;
      if (!dayMap[d]) dayMap[d] = { out: 0, inAmt: 0, txs: [] };
      if (t.type === 'expense') dayMap[d].out += Number(t.amount) || 0;
      else if (t.type === 'income') dayMap[d].inAmt += Number(t.amount) || 0;
      dayMap[d].txs.push(t);
    });

    const dailyOuts = Object.values(dayMap)
      .map((x) => x.out)
      .filter((v) => v > 0);
    const maxOut = dailyOuts.length ? Math.max(...dailyOuts) : 0;

    let noSpendCount = 0;
    const cells = [];
    for (let b = 0; b < firstDow; b++) {
      cells.push('<div class="heatmap-cell empty" aria-hidden="true"></div>');
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${targetYm}-${String(d).padStart(2, '0')}`;
      const info = dayMap[iso] || { out: 0, inAmt: 0, txs: [] };
      const isFuture = iso > todayStr;
      const isToday = iso === todayStr;

      let cls = 'heatmap-cell';
      if (info.out > 0 && maxOut > 0) {
        const ratio = info.out / maxOut;
        cls += ratio > 0.72 ? ' lvl-4' : ratio > 0.45 ? ' lvl-3' : ratio > 0.2 ? ' lvl-2' : ' lvl-1';
      } else if (!isFuture) {
        cls += ' no-spend';
        noSpendCount += 1;
      }
      if (isToday) cls += ' today';
      if (selectedHeatmapDate === iso) cls += ' selected';

      const amtText = info.out > 0 ? formatCompact(info.out) : !isFuture ? '0' : '';
      cells.push(`
        <button type="button" class="${cls}" data-heatmap-day="${iso}" title="${escapeHTML(iso)}: Spent ${escapeHTML(formatMoney(info.out))}${info.inAmt > 0 ? `, In ${escapeHTML(formatMoney(info.inAmt))}` : ''}">
          ${info.inAmt > 0 ? '<span class="heatmap-in-dot" title="Income recorded"></span>' : ''}
          <span class="heatmap-day-num">${d}</span>
          <span class="heatmap-amt money-val">${escapeHTML(amtText)}</span>
        </button>
      `);
    }

    if (badgeEl) {
      badgeEl.textContent = `${noSpendCount} no-spend ${noSpendCount === 1 ? 'day' : 'days'}`;
      badgeEl.className = 'status-pill ' + (noSpendCount >= 8 ? 'ok' : noSpendCount >= 3 ? 'warn' : 'over');
    }
    if (subEl) {
      subEl.textContent =
        selectedMonth === 'ALL'
          ? `Showing ${formatMonthLabel(targetYm)}. Tap any day to inspect entries.`
          : `Tap any day in ${formatMonthLabel(targetYm)} to inspect entries. Green = zero spend.`;
    }

    wrap.innerHTML = `
      <div class="heatmap-weekdays">
        <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
      </div>
      <div class="heatmap-grid">${cells.join('')}</div>
      <div class="heatmap-legend">
        <span><span class="dot dot-in" style="margin-right:4px"></span>Green dot = Income day</span>
        <span class="heatmap-swatches">
          <span>No-spend</span>
          <i class="heatmap-swatch" style="background:var(--in-soft)"></i>
          <i class="heatmap-swatch" style="background:rgba(182,73,53,0.11)"></i>
          <i class="heatmap-swatch" style="background:rgba(182,73,53,0.24)"></i>
          <i class="heatmap-swatch" style="background:rgba(182,73,53,0.40)"></i>
          <i class="heatmap-swatch" style="background:rgba(182,73,53,0.62)"></i>
          <span>Heavy</span>
        </span>
      </div>
    `;

    if (detailWrap) {
      if (selectedHeatmapDate && monthKeyFromDate(selectedHeatmapDate) === targetYm) {
        const info = dayMap[selectedHeatmapDate] || { out: 0, inAmt: 0, txs: [] };
        detailWrap.classList.remove('hidden');
        detailWrap.innerHTML = `
          <div class="heatmap-day-header">
            <strong>${escapeHTML(formatDateHeading(selectedHeatmapDate))} &middot; Spent <span class="text-out money-val">${escapeHTML(formatMoney(info.out))}</span>${info.inAmt > 0 ? ` &middot; In <span class="text-in money-val">${escapeHTML(formatMoney(info.inAmt))}</span>` : ''}</strong>
            <button type="button" class="inline-link-btn" data-add-on-day="${selectedHeatmapDate}">+ Add on this day</button>
          </div>
          ${info.txs.length ? info.txs.map(renderTxRowHTML).join('') : '<div class="item-sub">Clean zero-spend day! No transactions recorded.</div>'}
        `;
      } else {
        detailWrap.classList.add('hidden');
      }
    }
  }

  function renderCashflowForecast(currentTotalBalance) {
    const chartEl = document.getElementById('forecast-chart-container');
    const eventsEl = document.getElementById('forecast-events-list');
    const pillEl = document.getElementById('forecast-status-pill');
    const modeBtn = document.getElementById('forecast-mode-btn');
    if (!chartEl || !eventsEl) return;

    if (modeBtn) {
      modeBtn.textContent = `+ Avg Spend: ${forecastIncludeAvgSpend ? 'On' : 'Off'}`;
    }

    // Estimate average daily discretionary expense from current month (excluding fixed tag)
    const curYm = todayISO().slice(0, 7);
    const now = new Date();
    const elapsedDays = Math.max(1, now.getDate());
    const curMonthVarOut = state.transactions
      .filter((t) => t.type === 'expense' && monthKeyFromDate(t.date) === curYm && !(t.tags || []).includes('fixed'))
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const avgDailyVar = curMonthVarOut / elapsedDays;

    const points = [];
    const upcomingEvents = [];
    let running = Number(currentTotalBalance) || 0;

    for (let offset = 0; offset <= 30; offset++) {
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      const ym = iso.slice(0, 7);
      const dayOfMonth = dt.getDate();

      if (offset > 0) {
        if (forecastIncludeAvgSpend && avgDailyVar > 0) {
          running -= avgDailyVar;
        }
        (state.bills || []).forEach((b) => {
          const daysInM = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
          const effectiveDue = Math.min(Number(b.dueDay) || 1, daysInM);
          if (effectiveDue === dayOfMonth && b.lastLoggedMonth !== ym) {
            const delta = b.type === 'income' ? Number(b.amount) || 0 : -(Number(b.amount) || 0);
            running += delta;
            upcomingEvents.push({
              date: iso,
              shortDate: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
              title: b.title,
              type: b.type,
              delta,
              balanceAfter: running,
            });
          }
        });
      }

      points.push({
        offset,
        iso,
        shortLabel: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        balance: running,
      });
    }

    const minBal = Math.min(...points.map((p) => p.balance));
    const maxBal = Math.max(...points.map((p) => p.balance));
    const endBal = points[points.length - 1].balance;

    if (pillEl) {
      if (minBal < 0) {
        pillEl.textContent = 'Shortfall risk';
        pillEl.className = 'status-pill over';
      } else if (minBal < currentTotalBalance * 0.25 && currentTotalBalance > 0) {
        pillEl.textContent = 'Tight cushion';
        pillEl.className = 'status-pill warn';
      } else {
        pillEl.textContent = 'Safe runway';
        pillEl.className = 'status-pill ok';
      }
    }

    const W = 520;
    const H = 175;
    const padL = 54;
    const padR = 16;
    const padT = 20;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const lowBound = Math.min(minBal, 0);
    const highBound = Math.max(maxBal, lowBound + 1);
    const range = Math.max(highBound - lowBound, 1);

    const xOf = (idx) => padL + (idx / 30) * plotW;
    const yOf = (val) => padT + plotH - ((val - lowBound) / range) * plotH;

    const coords = points.map((p, i) => ({ ...p, x: xOf(i), y: yOf(p.balance) }));
    const lineD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
    const zeroY = yOf(0);
    const strokeCol = minBal < 0 ? 'var(--out)' : 'var(--in)';
    const fillCol = minBal < 0 ? 'var(--out)' : 'var(--in)';

    const tickIdx = [0, 10, 20, 30];
    const xLabels = tickIdx
      .map(
        (idx) =>
          `<text x="${coords[idx].x.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--text-muted)">${escapeHTML(idx === 0 ? 'Today' : coords[idx].shortLabel)}</text>`
      )
      .join('');

    chartEl.innerHTML = `
      <svg class="flow-svg" style="min-width:340px" viewBox="0 0 ${W} ${H}" role="img" aria-label="30-day projected wallet balance">
        <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="var(--border)" stroke-dasharray="3 3" />
        <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="var(--border)" />
        ${minBal < 0 ? `<line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${W - padR}" y2="${zeroY.toFixed(1)}" stroke="var(--out)" stroke-dasharray="4 3" stroke-opacity="0.7" />` : ''}
        <path d="${areaD}" fill="${fillCol}" fill-opacity="0.12"></path>
        <path d="${lineD}" fill="none" stroke="${strokeCol}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"></path>
        <circle cx="${coords[0].x.toFixed(1)}" cy="${coords[0].y.toFixed(1)}" r="3.5" fill="${strokeCol}"></circle>
        <circle cx="${coords[30].x.toFixed(1)}" cy="${coords[30].y.toFixed(1)}" r="4" fill="${strokeCol}"></circle>
        <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-size="10.5" fill="var(--text-muted)">${escapeHTML(formatCompact(highBound))}</text>
        <text x="${padL - 6}" y="${padT + plotH + 3}" text-anchor="end" font-size="10.5" fill="var(--text-muted)">${escapeHTML(formatCompact(lowBound))}</text>
        ${xLabels}
      </svg>
      <div class="tx-summary-bar" style="margin:6px 0 0">
        <span>Now: <strong class="money-val">${escapeHTML(formatMoney(currentTotalBalance))}</strong></span>
        <span>30d Low: <strong class="money-val ${minBal < 0 ? 'text-out' : ''}">${escapeHTML(formatMoney(minBal))}</strong></span>
        <span>In 30 Days: <strong class="money-val ${endBal >= currentTotalBalance ? 'text-in' : 'text-out'}">${escapeHTML(formatMoney(endBal))}</strong></span>
        ${forecastIncludeAvgSpend ? `<span>Incl. ${escapeHTML(formatMoney(avgDailyVar))}/day avg spend</span>` : ''}
      </div>
    `;

    if (upcomingEvents.length === 0) {
      eventsEl.innerHTML = `<div class="item-sub">No unlogged recurring bills or salaries scheduled in the next 30 days. Add them in <strong>Budgets &amp; Bills</strong> to forecast automatically.</div>`;
    } else {
      eventsEl.innerHTML = upcomingEvents
        .slice(0, 5)
        .map(
          (ev) => `
          <div class="forecast-event-row">
            <div class="forecast-event-left">
              <span class="forecast-event-date">${escapeHTML(ev.shortDate)}</span>
              <strong>${escapeHTML(ev.title)}</strong>
            </div>
            <div class="forecast-event-right">
              <span class="money-val ${ev.delta >= 0 ? 'text-in' : 'text-out'}">${escapeHTML(formatMoney(ev.delta, true))}</span>
              <span class="item-sub money-val">&#8594; ${escapeHTML(formatMoney(ev.balanceAfter))}</span>
            </div>
          </div>
        `
        )
        .join('');
    }
  }

  // Pakistan Bank & Wallet SMS Alert Parser
  function parseSingleBankSMS(rawMsg, fallbackWalletId) {
    const text = String(rawMsg || '').replace(/\s+/g, ' ').trim();
    if (text.length < 8) return null;

    // Extract amount (supports PKR 1,850.00 / Rs. 2,500 / Rs 500 / 1500 PKR / USD 40)
    const amtMatch =
      text.match(/(?:PKR|Rs\.?|USD|\$|EUR|€|GBP|£|AED|INR|₹)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i) ||
      text.match(/([0-9][0-9,]*(?:\.\d{1,2})?)\s*(?:PKR|Rs\.?|rupees)/i);
    if (!amtMatch) return null;
    const amount = parseFloat(amtMatch[1].replace(/,/g, ''));
    if (!amount || amount <= 0) return null;

    // Determine Income vs Expense
    const creditRe = /\b(received|credited|deposited|credit of|cashback|refund|salary|incoming|added to your|transferred to your|cr\b)/i;
    const debitRe = /\b(debited|spent|paid|sent|transferred|withdrawn|withdrawal|purchase|deducted|charged|bill payment|debit of|payment of|dr\b)/i;
    let type = 'expense';
    if (creditRe.test(text) && !/\b(sent|paid|debited|spent|withdrawn|deducted|charged)\b/i.test(text)) {
      type = 'income';
    } else if (creditRe.test(text) && !debitRe.test(text)) {
      type = 'income';
    }

    // Parse date if embedded in SMS
    let date = todayISO();
    const dm1 = text.match(/\b(\d{4}[-/]\d{1,2}[-/]\d{1,2})\b/);
    const dm2 = text.match(/\b(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\b/);
    const dm3 = text.match(/\b(\d{1,2}[\s-](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s-,]*\d{2,4})\b/i);
    const dm4 = text.match(/\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/i);
    const rawDate = dm1?.[1] || dm3?.[1] || dm4?.[1] || dm2?.[1];
    if (rawDate) {
      const fixed2yr = rawDate.replace(/([-/\s])(\d{2})$/, '$120$2');
      date = normalizeCSVDate(fixed2yr);
    }

    // Match wallet by brand keyword inside SMS
    let walletId = fallbackWalletId || state.wallets[0]?.id;
    const lower = text.toLowerCase();
    const brandHints = ['sadapay', 'nayapay', 'easypaisa', 'jazzcash', 'meezan', 'hbl', 'ubl', 'alfalah', 'mcb', 'faysal', 'askari', 'scb', 'bank', 'cash', 'atm', 'card'];
    for (const hint of brandHints) {
      if (lower.includes(hint)) {
        const hit = state.wallets.find(
          (w) =>
            w.name.toLowerCase().includes(hint) ||
            (hint === 'bank' && w.type === 'Bank') ||
            ((hint === 'jazzcash' || hint === 'easypaisa' || hint === 'sadapay' || hint === 'nayapay') && w.type === 'Mobile Wallet') ||
            (hint === 'atm' && w.type === 'Bank')
        );
        if (hit) {
          walletId = hit.id;
          break;
        }
      }
    }

    // Extract merchant / counterparty / description
    let note = '';
    const merchantMatch =
      text.match(/\b(?:at|to|from|for|merchant[:\s])\s+([A-Za-z0-9&'.\- ]{2,46}?)(?=\s+(?:on\b|via\b|using\b|with\b|avl\b|bal\b|balance\b|tid\b|ref\b|trx\b|your\b|a\/c\b|account\b|\(\d)|[.,;\n]|$)/i);
    if (merchantMatch && merchantMatch[1]) {
      note = merchantMatch[1].trim().replace(/^(?:your|the|a|an)\s+/i, '');
    }
    if (!note || note.length < 2) {
      if (/atm|withdraw/i.test(text)) note = 'ATM Withdrawal';
      else if (/bill/i.test(text)) note = 'Utility Bill Payment';
      else if (/ibft|raast/i.test(text)) note = type === 'income' ? 'Raast / IBFT Received' : 'Raast / IBFT Transfer';
      else note = text.slice(0, 48).trim();
    }
    note = note.charAt(0).toUpperCase() + note.slice(1);

    const learned = learnFromNote(`${note} ${text}`, type);
    const cats = getCategories(type);
    const category = learned?.category || cats[cats.length - 1] || (type === 'income' ? 'Other Income' : 'Other Expense');

    const isDup = state.transactions.some(
      (t) => t.date === date && t.type === type && Math.abs(Number(t.amount) - amount) < 0.01
    );

    return {
      id: uid(),
      selected: !isDup,
      isDup,
      type,
      amount,
      date,
      walletId,
      category,
      note,
      tags: ['sms'],
      sourceRule: learned?.source || null,
    };
  }

  function parseBankSMSBlock(rawText, fallbackWalletId) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return [];
    let chunks = trimmed.split(/\n\s*\n+/).map((c) => c.trim()).filter(Boolean);
    // If user pasted multiple single-line alerts without blank lines, split by newline
    if (chunks.length === 1 && trimmed.includes('\n')) {
      const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
      const amtLines = lines.filter((l) => /(?:PKR|Rs\.?|USD|AED|EUR|GBP|INR|\d[\d,]*\s*(?:PKR|Rs))/i.test(l));
      if (amtLines.length >= 2) chunks = lines;
    }
    return chunks.map((c) => parseSingleBankSMS(c, fallbackWalletId)).filter(Boolean);
  }

  function openSmsModal() {
    populateWalletSelect(document.getElementById('sms-default-wallet'));
    document.getElementById('sms-input').value = '';
    document.getElementById('sms-preview-summary').classList.add('hidden');
    document.getElementById('sms-preview-wrap').classList.add('hidden');
    document.getElementById('sms-import-confirm-btn').classList.add('hidden');
    smsParsedEntries = [];
    openModal('sms-modal');
  }

  function renderSmsPreview() {
    const sumEl = document.getElementById('sms-preview-summary');
    const wrap = document.getElementById('sms-preview-wrap');
    const btn = document.getElementById('sms-import-confirm-btn');
    const skipDups = document.getElementById('sms-skip-dups').checked;

    const visible = smsParsedEntries.filter((e) => !(skipDups && e.isDup));
    if (!smsParsedEntries.length) {
      sumEl.textContent = 'No recognizable amounts found. Make sure each alert includes PKR / Rs. and an amount.';
      sumEl.classList.remove('hidden');
      wrap.classList.add('hidden');
      btn.classList.add('hidden');
      return;
    }

    const dupCount = smsParsedEntries.filter((e) => e.isDup).length;
    const selectedCount = visible.filter((e) => e.selected).length;
    sumEl.textContent = `Detected ${smsParsedEntries.length} alert${smsParsedEntries.length === 1 ? '' : 's'}${dupCount ? ` (${dupCount} duplicate${dupCount === 1 ? '' : 's'} ${skipDups ? 'skipped' : 'flagged'})` : ''} — ${selectedCount} selected to import.`;
    sumEl.classList.remove('hidden');

    if (!visible.length) {
      wrap.classList.add('hidden');
      btn.classList.add('hidden');
      return;
    }

    wrap.classList.remove('hidden');
    wrap.innerHTML = `
      <table class="csv-table">
        <thead>
          <tr><th>Use</th><th>Date</th><th>Type</th><th>Amount</th><th>Wallet</th><th>Category</th><th>Merchant / Note</th></tr>
        </thead>
        <tbody>
          ${visible
            .map((e) => {
              const catOpts = getCategories(e.type)
                .map((c) => `<option value="${escapeHTML(c)}" ${c === e.category ? 'selected' : ''}>${escapeHTML(c)}</option>`)
                .join('');
              const walOpts = state.wallets
                .map((w) => `<option value="${escapeHTML(w.id)}" ${w.id === e.walletId ? 'selected' : ''}>${escapeHTML(w.name)}</option>`)
                .join('');
              return `
                <tr>
                  <td><input type="checkbox" data-sms-toggle="${e.id}" ${e.selected ? 'checked' : ''} /></td>
                  <td>${escapeHTML(e.date)}</td>
                  <td>
                    <select class="select sms-cell-select" data-sms-type="${e.id}">
                      <option value="expense" ${e.type === 'expense' ? 'selected' : ''}>Expense (-)</option>
                      <option value="income" ${e.type === 'income' ? 'selected' : ''}>Income (+)</option>
                    </select>
                  </td>
                  <td class="money-val ${e.type === 'income' ? 'text-in' : 'text-out'}">${e.type === 'income' ? '+' : '-'}${escapeHTML(formatMoney(e.amount))}</td>
                  <td><select class="select sms-cell-select" data-sms-wallet="${e.id}">${walOpts}</select></td>
                  <td><select class="select sms-cell-select" data-sms-cat="${e.id}">${catOpts}</select></td>
                  <td>${escapeHTML(e.note)}${e.isDup ? ' <span class="status-pill warn">Dup</span>' : ''}</td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;

    btn.textContent = `Import ${selectedCount} ${selectedCount === 1 ? 'Entry' : 'Entries'}`;
    btn.classList.toggle('hidden', selectedCount === 0);
  }

  // Monthly Executive Report & Print/PDF
  function buildMonthlyReportData() {
    const activeRange = getActiveDateRange();
    const targetYm = selectedMonth;
    const isAll = activeRange.mode !== 'month';
    const curTxs = getPeriodTransactions();
    const curIn = curTxs.filter((t) => t.type === 'income').reduce((s, t) => s + txAmountPrimary(t), 0);
    const curOut = curTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + txAmountPrimary(t), 0);
    const net = curIn - curOut;
    const saveRate = curIn > 0 ? Math.round((net / curIn) * 100) : 0;

    const outByCat = groupByCategory(curTxs.filter((t) => t.type === 'expense'));
    const inByCat = groupByCategory(curTxs.filter((t) => t.type === 'income'));
    const biggestExpense = curTxs
      .filter((t) => t.type === 'expense')
      .sort((a, b) => txAmountPrimary(b) - txAmountPrimary(a))[0];

    // Month-over-Month diff
    let prevOut = 0;
    let prevIn = 0;
    let prevOutMap = {};
    let prevLabel = '';
    if (!isAll) {
      const prevYm = shiftMonth(targetYm, -1);
      const prevBounds = getMonthCycleBounds(prevYm);
      prevLabel = prevBounds.label;
      const prevTxs = state.transactions.filter((t) => (t.date || '') >= prevBounds.start && (t.date || '') <= prevBounds.end);
      prevIn = prevTxs.filter((t) => t.type === 'income').reduce((s, t) => s + txAmountPrimary(t), 0);
      prevOut = prevTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + txAmountPrimary(t), 0);
      groupByCategory(prevTxs.filter((t) => t.type === 'expense')).forEach(({ name, amount }) => {
        prevOutMap[name] = amount;
      });
    }

    // No-spend days & daily avg
    let daysSpan = 30;
    let noSpendDays = 0;
    if (!isAll) {
      const [y, m] = targetYm.split('-').map(Number);
      const totalD = new Date(y, m, 0).getDate();
      const todayStr = todayISO();
      const isCur = targetYm === todayStr.slice(0, 7);
      daysSpan = isCur ? Math.max(1, new Date().getDate()) : totalD;
      const spendDates = new Set(curTxs.filter((t) => t.type === 'expense').map((t) => t.date));
      for (let d = 1; d <= daysSpan; d++) {
        const iso = `${targetYm}-${String(d).padStart(2, '0')}`;
        if (!spendDates.has(iso)) noSpendDays += 1;
      }
    }

    const walletMap = computeWalletBalances();
    const liquidTotal = Object.values(walletMap).reduce((s, x) => s + x.balancePrimary, 0);
    const assetsTotal = (state.assets || []).reduce((s, a) => s + (Number(a.value) || 0), 0);
    const debtsTotal = (state.debts || []).reduce((s, d) => s + (Number(d.balance) || 0), 0);
    const totalNetWorth = liquidTotal + assetsTotal - debtsTotal;
    const openLent = state.ious.filter((x) => !x.settled && x.direction === 'lent').reduce((s, x) => s + iouRemaining(x), 0);
    const openBorrowed = state.ious.filter((x) => !x.settled && x.direction === 'borrowed').reduce((s, x) => s + iouRemaining(x), 0);

    let grade = { label: 'Balanced', cls: 'ok' };
    if (curIn === 0 && curOut === 0) grade = { label: 'No activity', cls: 'warn' };
    else if (net < 0) grade = { label: 'Overspent', cls: 'over' };
    else if (saveRate >= 30) grade = { label: 'Strong Saver', cls: 'ok' };
    else if (saveRate >= 15) grade = { label: 'Healthy Pace', cls: 'ok' };
    else grade = { label: 'Tight Margin', cls: 'warn' };

    return {
      periodLabel: activeRange.label,
      isAll,
      curIn,
      curOut,
      net,
      saveRate,
      grade,
      outByCat,
      inByCat,
      biggestExpense,
      prevIn,
      prevOut,
      prevOutMap,
      prevLabel,
      avgDailySpend: curOut / Math.max(1, daysSpan),
      noSpendDays,
      daysSpan,
      walletMap,
      totalNetWorth,
      openLent,
      openBorrowed,
    };
  }

  function openReportModal() {
    const r = buildMonthlyReportData();
    const outDeltaPct = r.prevOut > 0 ? Math.round(((r.curOut - r.prevOut) / r.prevOut) * 100) : null;
    const inDeltaPct = r.prevIn > 0 ? Math.round(((r.curIn - r.prevIn) / r.prevIn) * 100) : null;

    const top3Leaks = r.outByCat.slice(0, 3);
    const leaksHTML = top3Leaks.length
      ? top3Leaks
          .map(({ name: cat, amount: amt }, idx) => {
            const pct = r.curOut > 0 ? Math.round((amt / r.curOut) * 100) : 0;
            const prevVal = r.prevOutMap[cat] || 0;
            const diffStr =
              !r.isAll && prevVal > 0
                ? `${amt >= prevVal ? '+' : ''}${Math.round(((amt - prevVal) / prevVal) * 100)}% vs ${r.prevLabel}`
                : `${pct}% of total spend`;
            return `
              <div class="report-leak-card">
                <span class="report-rank">#${idx + 1} Biggest Outflow</span>
                <strong>${escapeHTML(cat)}</strong>
                <div class="money-val text-out" style="font-size:16px;font-weight:700">${escapeHTML(formatMoney(amt))}</div>
                <span class="item-sub">${escapeHTML(diffStr)}</span>
              </div>
            `;
          })
          .join('')
      : `<div class="item-sub">No expenses recorded in this period.</div>`;

    const catRows = r.outByCat
      .map(({ name: cat, amount: amt }) => {
        const pct = r.curOut > 0 ? Math.round((amt / r.curOut) * 100) : 0;
        return `<tr><td>${escapeHTML(cat)}</td><td class="money-val text-out">${escapeHTML(formatMoney(amt))}</td><td>${pct}%</td></tr>`;
      })
      .join('');

    const walletRows = Object.values(r.walletMap)
      .map(
        ({ wallet, currency, balance, balancePrimary }) =>
          `<tr><td>${escapeHTML(wallet.name)} <span class="item-sub">(${escapeHTML(currency)})</span></td><td class="money-val" style="font-weight:600">${escapeHTML(formatMoneyIn(balance, currency))}${currency !== state.currency ? ` <span class="item-sub">(≈ ${escapeHTML(formatMoney(balancePrimary))})</span>` : ''}</td></tr>`
      )
      .join('');

    const container = document.getElementById('report-printable');
    container.innerHTML = `
      <div class="report-header">
        <div>
          <h3 class="report-title">PaisaFlow Statement — ${escapeHTML(r.periodLabel)}</h3>
          <div class="report-meta">Generated locally on ${escapeHTML(todayISO())} &middot; Currency: ${escapeHTML(state.currency)} &middot; 100% Offline</div>
        </div>
        <span class="status-pill ${r.grade.cls}">${escapeHTML(r.grade.label)} (${r.saveRate}% saved)</span>
      </div>

      <div class="report-kpi-grid">
        <div class="report-kpi">
          <span>Total Income</span>
          <strong class="text-in money-val">${escapeHTML(formatMoney(r.curIn))}</strong>
          <span class="item-sub">${inDeltaPct !== null ? `${inDeltaPct >= 0 ? '+' : ''}${inDeltaPct}% vs ${escapeHTML(r.prevLabel)}` : 'Period inflow'}</span>
        </div>
        <div class="report-kpi">
          <span>Total Expenses</span>
          <strong class="text-out money-val">${escapeHTML(formatMoney(r.curOut))}</strong>
          <span class="item-sub">${outDeltaPct !== null ? `${outDeltaPct >= 0 ? '+' : ''}${outDeltaPct}% vs ${escapeHTML(r.prevLabel)}` : 'Period outflow'}</span>
        </div>
        <div class="report-kpi">
          <span>Net Leftover</span>
          <strong class="money-val ${r.net >= 0 ? 'text-in' : 'text-out'}">${escapeHTML(formatMoney(r.net, true))}</strong>
          <span class="item-sub">${r.saveRate}% savings rate</span>
        </div>
        <div class="report-kpi">
          <span>Total Wallet Balance</span>
          <strong class="money-val">${escapeHTML(formatMoney(r.totalNetWorth))}</strong>
          <span class="item-sub">Khata net: ${escapeHTML(formatMoney(r.openLent - r.openBorrowed, true))}</span>
        </div>
      </div>

      <div>
        <h4 class="report-section-title">Top 3 Money Leaks</h4>
        <div class="report-leaks-grid">${leaksHTML}</div>
      </div>

      <div class="tx-summary-bar" style="margin:0">
        <span>Avg Daily Spend: <strong class="money-val">${escapeHTML(formatMoney(r.avgDailySpend))}</strong></span>
        ${!r.isAll ? `<span>No-Spend Days: <strong>${r.noSpendDays} / ${r.daysSpan}</strong></span>` : ''}
        ${r.biggestExpense ? `<span>Biggest Single Expense: <strong class="money-val">${escapeHTML(formatMoney(r.biggestExpense.amount))}</strong> (${escapeHTML(r.biggestExpense.note || r.biggestExpense.category)})</span>` : ''}
      </div>

      <div class="report-two-col">
        <div>
          <h4 class="report-section-title">Where It Went (By Category)</h4>
          <table class="csv-table">
            <thead><tr><th>Category</th><th>Amount</th><th>Share</th></tr></thead>
            <tbody>${catRows || '<tr><td colspan="3">No expenses</td></tr>'}</tbody>
          </table>
        </div>
        <div>
          <h4 class="report-section-title">Wallet Balances Snapshot</h4>
          <table class="csv-table">
            <thead><tr><th>Wallet</th><th>Balance</th></tr></thead>
            <tbody>${walletRows}</tbody>
          </table>
        </div>
      </div>
    `;

    openModal('report-modal');
  }

  // Backup Safety Nudge & Local PIN Lock
  function renderBackupAndSecurityUI() {
    const dot = document.getElementById('backup-dot');
    const banner = document.getElementById('backup-nudge-banner');
    const nudgeText = document.getElementById('backup-nudge-text');
    const statusText = document.getElementById('backup-status-text');
    const statusPill = document.getElementById('backup-status-pill');

    const lastAt = state.lastBackupAt ? new Date(state.lastBackupAt) : null;
    const daysSince = lastAt && !Number.isNaN(lastAt.getTime()) ? Math.floor((Date.now() - lastAt.getTime()) / 86400000) : null;
    const unsaved = Number(state.unsavedChanges) || 0;
    const realUser = !state.isDemo && state.transactions.length > 0;
    const needsBackup = realUser && (daysSince === null ? state.transactions.length >= 5 || unsaved >= 5 : daysSince >= 7 || unsaved >= 15);

    if (dot) dot.classList.toggle('hidden', !needsBackup);

    if (banner && nudgeText) {
      if (needsBackup && !backupNudgeDismissed) {
        nudgeText.innerHTML =
          daysSince === null
            ? `<strong>Backup reminder:</strong> You have ${state.transactions.length} local entries and no backup yet. Download a quick JSON copy to stay safe.`
            : `<strong>Last backed up ${daysSince === 0 ? 'earlier today' : `${daysSince} day${daysSince === 1 ? '' : 's'} ago`}</strong> (${unsaved} new changes). Download a quick JSON backup to protect your data.`;
        banner.classList.remove('hidden');
      } else {
        banner.classList.add('hidden');
      }
    }

    if (statusText && statusPill) {
      if (daysSince === null) {
        statusText.textContent = state.isDemo ? 'Sample data active — no personal backup needed yet' : 'Never backed up yet';
        statusPill.textContent = state.isDemo ? 'Demo' : 'Not backed up';
        statusPill.className = 'status-pill warn';
      } else if (daysSince === 0 && unsaved < 15) {
        statusText.textContent = `Backed up today (${lastAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
        statusPill.textContent = 'Up to date';
        statusPill.className = 'status-pill ok';
      } else {
        statusText.textContent = `Last backed up ${daysSince} day${daysSince === 1 ? '' : 's'} ago (${unsaved} unsaved changes)`;
        statusPill.textContent = needsBackup ? 'Backup soon' : 'Recent';
        statusPill.className = 'status-pill ' + (needsBackup ? 'warn' : 'ok');
      }
    }

    // PIN Lock UI
    const hasPin = !!state.pinHash;
    const lockBtn = document.getElementById('lock-now-btn');
    const pinStatusText = document.getElementById('pin-status-text');
    const pinStatusPill = document.getElementById('pin-status-pill');
    const pinNewLabel = document.getElementById('pin-new-label');
    const pinSaveBtn = document.getElementById('pin-save-btn');
    const pinTestBtn = document.getElementById('pin-lock-test-btn');
    const pinRemoveBtn = document.getElementById('pin-remove-btn');

    if (lockBtn) lockBtn.classList.toggle('hidden', !hasPin);
    if (pinStatusText) {
      pinStatusText.textContent = hasPin
        ? 'Active — PIN required whenever PaisaFlow opens in a new session'
        : 'Off — anyone on this device can open PaisaFlow';
    }
    if (pinStatusPill) {
      pinStatusPill.textContent = hasPin ? 'Active' : 'Off';
      pinStatusPill.className = 'status-pill ' + (hasPin ? 'ok' : 'warn');
    }
    if (pinNewLabel) pinNewLabel.textContent = hasPin ? 'Change 4-Digit PIN' : 'Set 4-Digit PIN';
    if (pinSaveBtn) pinSaveBtn.textContent = hasPin ? 'Update PIN' : 'Enable PIN Lock';
    if (pinTestBtn) pinTestBtn.classList.toggle('hidden', !hasPin);
    if (pinRemoveBtn) pinRemoveBtn.classList.toggle('hidden', !hasPin);
  }

  function updatePinDotsUI(isError = false) {
    const dots = document.querySelectorAll('#pin-dots .pin-dot');
    dots.forEach((dot, idx) => {
      dot.classList.toggle('filled', idx < pinBuffer.length);
      dot.classList.toggle('error', isError);
    });
  }

  function lockApp() {
    if (!state.pinHash) return;
    sessionStorage.removeItem(PIN_SESSION_KEY);
    pinBuffer = '';
    updatePinDotsUI(false);
    const msg = document.getElementById('pin-lock-msg');
    if (msg) msg.textContent = 'Enter your 4-digit PIN to view your finances';
    document.getElementById('pin-lock-overlay')?.classList.remove('hidden');
  }

  function unlockApp() {
    sessionStorage.setItem(PIN_SESSION_KEY, '1');
    pinBuffer = '';
    updatePinDotsUI(false);
    document.getElementById('pin-lock-overlay')?.classList.add('hidden');
  }

  async function handlePinDigit(digit) {
    if (pinBuffer.length >= 4) return;
    pinBuffer += String(digit);
    updatePinDotsUI(false);
    if (pinBuffer.length === 4) {
      const h = await hashPin(pinBuffer);
      if (h === state.pinHash) {
        unlockApp();
      } else {
        updatePinDotsUI(true);
        const msg = document.getElementById('pin-lock-msg');
        if (msg) msg.textContent = 'Incorrect PIN — try again';
        setTimeout(() => {
          pinBuffer = '';
          updatePinDotsUI(false);
        }, 420);
      }
    }
  }

  function initPinGate() {
    if (state.pinHash && sessionStorage.getItem(PIN_SESSION_KEY) !== '1') {
      lockApp();
    }
  }

  // ============================================================
  // EVENT WIRING
  // ============================================================
  function bindEvents() {
    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${activeTab}`));
      });
    });

    document.getElementById('view-all-tx-btn').addEventListener('click', () => {
      document.querySelector('.tab-btn[data-tab="transactions"]').click();
    });

    // Month & Period switcher
    document.getElementById('prev-month-btn').addEventListener('click', () => {
      periodMode = 'month';
      selectedMonth = shiftMonth(selectedMonth, -1);
      renderAll();
    });
    document.getElementById('next-month-btn').addEventListener('click', () => {
      periodMode = 'month';
      selectedMonth = shiftMonth(selectedMonth, 1);
      renderAll();
    });
    document.getElementById('current-month-label').addEventListener('click', openPeriodModal);
    document.getElementById('open-period-modal-btn')?.addEventListener('click', openPeriodModal);

    // Currency & Theme
    document.getElementById('currency-select').addEventListener('change', (e) => {
      state.currency = e.target.value;
      saveState(false);
      renderAll();
    });
    document.getElementById('theme-toggle-btn').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      saveState(false);
      renderAll();
    });
    document.getElementById('privacy-toggle-btn').addEventListener('click', () => {
      state.privacyBlur = !state.privacyBlur;
      saveState(false);
      renderAll();
      showToast(state.privacyBlur ? 'Privacy blur on.' : 'Amounts visible.');
    });

    // Clear Demo Data
    document.getElementById('clear-demo-btn').addEventListener('click', () => {
      if (!confirm('Clear sample data and start fresh with your own Cash & Bank wallets?')) return;
      state = buildEmptyState(state.currency, state.theme);
      saveState(false);
      renderAll();
      showToast('Started fresh! Add your wallet balances or first entry.');
    });

    // Open Modals
    document.getElementById('open-add-btn').addEventListener('click', () => openTxModal());
    document.getElementById('open-wallet-modal-btn').addEventListener('click', () => openWalletModal());
    document.getElementById('data-menu-btn').addEventListener('click', () => openModal('data-modal'));

    document.getElementById('open-budget-modal-btn').addEventListener('click', () => {
      populateCategorySelect(document.getElementById('budget-category'), 'expense');
      const firstCat = document.getElementById('budget-category').value;
      const existing = state.budgets?.[firstCat] ? getBudgetCfg(state.budgets[firstCat]) : null;
      document.getElementById('budget-limit').value = existing?.limit || '';
      const rollEl = document.getElementById('budget-rollover');
      if (rollEl) rollEl.checked = !!existing?.rollover;
      openModal('budget-modal');
    });

    document.getElementById('open-bill-modal-btn').addEventListener('click', () => openBillModal());

    document.getElementById('bill-type').addEventListener('change', (e) => {
      populateCategorySelect(document.getElementById('bill-category'), e.target.value);
    });

    document.getElementById('open-iou-modal-btn').addEventListener('click', () => {
      document.getElementById('iou-form').reset();
      document.getElementById('iou-date').value = todayISO();
      currentIouDir = 'lent';
      document.querySelectorAll('[data-iou-dir]').forEach((b) => b.classList.toggle('active', b.dataset.iouDir === 'lent'));
      openModal('iou-modal');
    });

    // Close modal buttons & backdrop
    document.querySelectorAll('.close-modal').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) closeModal(bg.id);
      });
    });

    // Segmented controls
    document.querySelectorAll('[data-tx-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        userPickedCategory = false;
        syncTxTypeUI(btn.dataset.txType);
      });
    });
    document.querySelectorAll('[data-iou-dir]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentIouDir = btn.dataset.iouDir;
        document.querySelectorAll('[data-iou-dir]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });
    document.querySelectorAll('[data-cat-mgr-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentCatMgrType = btn.dataset.catMgrType;
        document.querySelectorAll('[data-cat-mgr-type]').forEach((b) => b.classList.toggle('active', b === btn));
        renderCategoryManager();
      });
    });

    // Quick-Log 1-line Smart Bar
    const qlInput = document.getElementById('quicklog-input');
    const qlPreview = document.getElementById('quicklog-preview');
    if (qlInput && qlPreview) {
      qlInput.addEventListener('input', () => {
        const parsed = parseQuickLog(qlInput.value);
        if (!parsed) {
          qlPreview.classList.add('hidden');
          return;
        }
        const typeTag = parsed.type === 'income' ? `<strong class="text-in">Income +${escapeHTML(formatMoney(parsed.amount))}</strong>` : `<strong class="text-out">Expense -${escapeHTML(formatMoney(parsed.amount))}</strong>`;
        const tagsStr = parsed.tags.length ? parsed.tags.map((tg) => `<span class="tag-pill">#${escapeHTML(tg)}</span>`).join(' ') : '';
        qlPreview.innerHTML = `${typeTag} &middot; <span>${escapeHTML(parsed.note)}</span> &middot; <span>${escapeHTML(parsed.category)}</span> &middot; <span>${escapeHTML(getWalletName(parsed.walletId))}</span> ${tagsStr}`;
        qlPreview.classList.remove('hidden');
      });

      document.getElementById('quicklog-form').addEventListener('submit', (e) => {
        e.preventDefault();
        if (state.wallets.length === 0) {
          showToast('Create a wallet first.');
          return;
        }
        const parsed = parseQuickLog(qlInput.value);
        if (!parsed) {
          showToast('Include an amount, e.g. "chai 250" or "+freelance 25k bank".');
          return;
        }
        const entry = {
          id: uid(),
          type: parsed.type,
          amount: parsed.amount,
          date: todayISO(),
          walletId: parsed.walletId || state.wallets[0].id,
          category: parsed.category,
          note: parsed.note,
          tags: parsed.tags,
        };
        state.transactions.push(entry);
        if (selectedMonth !== 'ALL') selectedMonth = monthKeyFromDate(entry.date);
        qlInput.value = '';
        qlPreview.classList.add('hidden');
        saveState();
        renderAll();
        showToast(`Logged ${entry.note} (${formatMoney(entry.amount)}).`, () => {
          state.transactions = state.transactions.filter((t) => t.id !== entry.id);
          saveState();
          renderAll();
        });
      });
    }

    // Presets & Category Modals Openers
    document.getElementById('open-preset-modal-btn')?.addEventListener('click', openPresetModal);
    document.getElementById('preset-type')?.addEventListener('change', (e) => {
      populateCategorySelect(document.getElementById('preset-category'), e.target.value);
    });
    document.getElementById('open-category-modal-btn')?.addEventListener('click', () => openCategoryModal('expense'));
    document.getElementById('tx-add-cat-btn')?.addEventListener('click', () => {
      openCategoryModal(currentTxType === 'income' ? 'income' : 'expense');
    });

    // Submit New Preset
    document.getElementById('preset-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const label = document.getElementById('preset-label').value.trim();
      const type = document.getElementById('preset-type').value;
      const amount = parseFloat(document.getElementById('preset-amount').value);
      const walletId = document.getElementById('preset-wallet').value;
      const category = document.getElementById('preset-category').value;
      const tags = parseTags(document.getElementById('preset-tag').value);
      if (!label || !amount || amount <= 0) return;
      state.presets.push({ id: uid(), label, type, amount, walletId, category, tags });
      saveState();
      closeModal('preset-modal');
      renderAll();
      showToast(`Pinned "${label}" preset.`);
    });

    // Submit New Custom Category
    document.getElementById('category-add-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('category-new-name');
      const name = input.value.trim();
      if (!name) return;
      const list = state.categories[currentCatMgrType];
      if (list.some((c) => c.toLowerCase() === name.toLowerCase())) {
        showToast('Category already exists.');
        return;
      }
      list.push(name);
      input.value = '';
      saveState();
      renderCategoryManager();
      // Keep tx-modal select synced if open
      if (!document.getElementById('tx-modal').classList.contains('hidden') && currentTxType === currentCatMgrType) {
        populateCategorySelect(document.getElementById('tx-category'), currentTxType, name);
      }
      renderAll();
      showToast(`Added "${name}" category.`);
    });

    // Smart Title Memory & Auto-Categorize inside Transaction Modal
    document.getElementById('tx-category').addEventListener('change', () => {
      userPickedCategory = true;
      document.getElementById('tx-auto-hint')?.classList.add('hidden');
    });

    document.getElementById('tx-note').addEventListener('input', (e) => {
      renderNoteSuggestions();
      if (currentTxType === 'transfer' || userPickedCategory) return;
      const learned = learnFromNote(e.target.value, currentTxType);
      const hintEl = document.getElementById('tx-auto-hint');
      if (learned) {
        document.getElementById('tx-category').value = learned.category;
        if (learned.walletId && state.wallets.some((w) => w.id === learned.walletId)) {
          document.getElementById('tx-wallet').value = learned.walletId;
        }
        if (hintEl) {
          hintEl.textContent = `Auto-matched: ${learned.category}`;
          hintEl.classList.remove('hidden');
        }
      } else if (hintEl) {
        hintEl.classList.add('hidden');
      }
    });

    // Split Transaction controls
    document.getElementById('tx-split-toggle')?.addEventListener('change', (e) => {
      syncSplitVisibility();
      if (e.target.checked && document.querySelectorAll('#tx-splits-rows .split-row').length < 2) {
        const total = parseFloat(document.getElementById('tx-amount').value) || 0;
        const cats = getCategories(currentTxType);
        const half = total > 0 ? Math.round((total / 2) * 100) / 100 : '';
        const rest = total > 0 ? Math.round((total - half) * 100) / 100 : '';
        renderSplitRows([
          { category: document.getElementById('tx-category').value || cats[0], amount: half },
          { category: cats.find((c) => c !== document.getElementById('tx-category').value) || cats[0], amount: rest },
        ]);
      }
    });
    document.getElementById('tx-amount')?.addEventListener('input', updateSplitStatus);
    document.getElementById('tx-splits-rows')?.addEventListener('input', updateSplitStatus);
    document.getElementById('tx-add-split-btn')?.addEventListener('click', () => {
      const current = [];
      document.querySelectorAll('#tx-splits-rows .split-row').forEach((row) => {
        current.push({
          category: row.querySelector('.split-cat').value,
          amount: row.querySelector('.split-amt').value,
        });
      });
      const cats = getCategories(currentTxType);
      current.push({ category: cats[0] || 'Other Expense', amount: '' });
      renderSplitRows(current);
    });

    // Submit Transaction
    document.getElementById('tx-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('tx-id').value;
      const amount = parseFloat(document.getElementById('tx-amount').value);
      const date = document.getElementById('tx-date').value;
      const walletId = document.getElementById('tx-wallet').value;
      const toWalletId = document.getElementById('tx-to-wallet').value;
      const isSplit = currentTxType !== 'transfer' && document.getElementById('tx-split-toggle')?.checked;
      let category = currentTxType === 'transfer' ? 'Transfer' : document.getElementById('tx-category').value;
      let splits;

      if (!amount || amount <= 0) return;
      if (currentTxType === 'transfer' && walletId === toWalletId) {
        showToast('Choose two different wallets for a transfer.');
        return;
      }

      if (isSplit) {
        splits = readSplitRows();
        if (splits.length < 2) {
          showToast('Add at least 2 non-zero split rows.');
          return;
        }
        const sumSplits = splits.reduce((s, r) => s + r.amount, 0);
        if (Math.abs(sumSplits - amount) > 0.02) {
          showToast(`Split rows (${formatMoney(sumSplits)}) must equal total (${formatMoney(amount)}).`);
          return;
        }
        category = 'Split';
      }

      let toAmount;
      if (currentTxType === 'transfer' && getWalletCurrency(walletId) !== getWalletCurrency(toWalletId)) {
        const parsedTo = parseFloat(document.getElementById('tx-to-amount')?.value);
        if (parsedTo > 0) toAmount = parsedTo;
      }

      const rawNote = document.getElementById('tx-note').value.trim();
      const rawTags = document.getElementById('tx-tags')?.value || '';
      const { note, tags } = extractNoteAndTags(rawNote, rawTags);
      const txId = id || uid();
      const existing = id ? state.transactions.find((t) => t.id === id) : null;

      let hasReceipt = existing?.hasReceipt ? true : false;
      if (pendingReceiptDataUrl) {
        await saveReceipt(txId, pendingReceiptDataUrl);
        hasReceipt = true;
      } else if (pendingReceiptRemoved) {
        await deleteReceipt(txId);
        hasReceipt = false;
      }

      const payload = {
        id: txId,
        type: currentTxType,
        amount,
        date,
        walletId,
        toWalletId: currentTxType === 'transfer' ? toWalletId : undefined,
        toAmount,
        category,
        note,
        tags,
        splits: isSplit ? splits : undefined,
        hasReceipt: hasReceipt || undefined,
      };

      let khataCreated = null;
      if (!id && currentTxType === 'expense' && document.getElementById('tx-khata-toggle')?.checked) {
        const friendName = (document.getElementById('tx-khata-person')?.value || '').trim();
        const friendShare = parseFloat(document.getElementById('tx-khata-share')?.value) || 0;
        if (friendName && friendShare > 0) {
          khataCreated = {
            id: uid(),
            direction: 'lent',
            person: friendName,
            amount: convertCurrency(friendShare, getWalletCurrency(walletId), state.currency || 'PKR'),
            paidAmount: 0,
            payments: [],
            date,
            note: note || `${category} split`,
            settled: false,
          };
          state.ious.push(khataCreated);
        }
      }

      if (id) {
        const idx = state.transactions.findIndex((t) => t.id === id);
        if (idx !== -1) state.transactions[idx] = payload;
        showToast('Entry updated.');
      } else {
        state.transactions.push(payload);
        if (periodMode === 'month' && selectedMonth !== 'ALL') selectedMonth = monthKeyFromDate(date);
        showToast(khataCreated ? `Saved + added ${formatMoney(khataCreated.amount)} Khata for ${khataCreated.person}!` : 'Entry saved.');
      }

      pendingReceiptDataUrl = null;
      pendingReceiptRemoved = false;
      saveState();
      closeModal('tx-modal');
      renderAll();
    });

    document.getElementById('tx-duplicate-btn')?.addEventListener('click', () => {
      const id = document.getElementById('tx-id').value;
      if (!id) return;
      closeModal('tx-modal');
      duplicateTransaction(id);
    });

    document.getElementById('tx-delete-btn').addEventListener('click', () => {
      const id = document.getElementById('tx-id').value;
      if (!id) return;
      const removed = state.transactions.find((t) => t.id === id);
      state.transactions = state.transactions.filter((t) => t.id !== id);
      saveState();
      closeModal('tx-modal');
      renderAll();
      showToast('Entry deleted.', () => {
        if (removed) {
          state.transactions.push(removed);
          saveState();
          renderAll();
        }
      });
    });

    // Submit Wallet
    document.getElementById('wallet-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('wallet-id').value;
      const name = document.getElementById('wallet-name').value.trim();
      const type = document.getElementById('wallet-type').value;
      const currency = document.getElementById('wallet-currency')?.value || state.currency || 'PKR';
      const openingBalance = parseFloat(document.getElementById('wallet-opening').value) || 0;
      if (!name) return;

      if (id) {
        const w = state.wallets.find((x) => x.id === id);
        if (w) Object.assign(w, { name, type, currency, openingBalance });
        showToast('Wallet updated.');
      } else {
        state.wallets.push({ id: uid(), name, type, currency, openingBalance });
        showToast('Wallet created.');
      }
      saveState();
      closeModal('wallet-modal');
      renderAll();
    });

    document.getElementById('wallet-delete-btn').addEventListener('click', () => {
      const id = document.getElementById('wallet-id').value;
      if (state.wallets.length <= 1) {
        showToast('You need at least one wallet.');
        return;
      }
      if (!confirm('Delete this wallet? Existing transactions will keep their history.')) return;
      state.wallets = state.wallets.filter((w) => w.id !== id);
      saveState();
      closeModal('wallet-modal');
      renderAll();
      showToast('Wallet deleted.');
    });

    // Submit Budget
    document.getElementById('budget-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const cat = document.getElementById('budget-category').value;
      const limit = parseFloat(document.getElementById('budget-limit').value);
      const rollover = !!document.getElementById('budget-rollover')?.checked;
      if (!limit || limit <= 0) return;
      state.budgets[cat] = { limit, rollover };
      saveState();
      closeModal('budget-modal');
      renderAll();
      showToast(`Budget set for ${cat}${rollover ? ' (Rollover on)' : ''}.`);
    });

    // Submit Recurring Bill / Subscription (supports editing + price history)
    document.getElementById('bill-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('bill-id')?.value || '';
      const title = document.getElementById('bill-title').value.trim();
      const type = document.getElementById('bill-type').value;
      const cycle = document.getElementById('bill-cycle')?.value || 'monthly';
      const amount = parseFloat(document.getElementById('bill-amount').value);
      const dueDay = parseInt(document.getElementById('bill-day').value, 10) || 1;
      const walletId = document.getElementById('bill-wallet').value;
      const category = document.getElementById('bill-category').value;
      if (!title || !amount || amount <= 0) return;

      if (id) {
        const b = state.bills.find((x) => x.id === id);
        if (b) {
          b.priceHistory = Array.isArray(b.priceHistory) && b.priceHistory.length ? b.priceHistory : [{ date: todayISO(), amount: b.amount }];
          if (Math.abs(Number(b.amount) - amount) >= 0.01) {
            b.priceHistory.push({ date: todayISO(), amount });
          }
          Object.assign(b, { title, type, cycle, amount, dueDay, walletId, category });
        }
        showToast('Recurring item updated.');
      } else {
        state.bills.push({
          id: uid(),
          title,
          type,
          cycle,
          amount,
          dueDay,
          walletId,
          category,
          lastLoggedMonth: '',
          priceHistory: [{ date: todayISO(), amount }],
        });
        showToast('Recurring item added.');
      }
      saveState();
      closeModal('bill-modal');
      renderAll();
    });

    // Submit IOU
    document.getElementById('iou-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.ious.push({
        id: uid(),
        direction: currentIouDir,
        person: document.getElementById('iou-person').value.trim(),
        amount: parseFloat(document.getElementById('iou-amount').value),
        paidAmount: 0,
        payments: [],
        date: document.getElementById('iou-date').value,
        note: document.getElementById('iou-note').value.trim(),
        settled: false,
      });
      saveState();
      closeModal('iou-modal');
      renderAll();
      showToast('Record saved.');
    });

    // Submit Partial / Full IOU Payment
    document.getElementById('iou-pay-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('iou-pay-id').value;
      const item = state.ious.find((x) => x.id === id);
      if (!item) return;
      const amt = parseFloat(document.getElementById('iou-pay-amount').value);
      const date = document.getElementById('iou-pay-date').value;
      const walletId = document.getElementById('iou-pay-wallet').value;
      const note = document.getElementById('iou-pay-note').value.trim();
      if (!amt || amt <= 0) return;

      const rem = iouRemaining(item);
      const applied = Math.min(amt, rem);
      item.paidAmount = (Number(item.paidAmount) || 0) + applied;
      item.payments = item.payments || [];
      item.payments.push({ id: uid(), amount: applied, date, walletId, note });
      item.settled = iouRemaining(item) <= 0.005;

      if (walletId && walletId !== 'none' && state.wallets.some((w) => w.id === walletId)) {
        state.transactions.push({
          id: uid(),
          type: item.direction === 'lent' ? 'income' : 'expense',
          amount: applied,
          date,
          walletId,
          category: item.direction === 'lent' ? 'Other Income' : 'Other Expense',
          note: `${item.direction === 'lent' ? 'Received from' : 'Paid to'} ${item.person}${note ? ' (' + note + ')' : ''}`,
          tags: ['khata'],
        });
      }
      saveState();
      closeModal('iou-pay-modal');
      renderAll();
      showToast(item.settled ? `Fully settled with ${item.person}!` : `Recorded ${formatMoney(applied)} payment (${formatMoney(iouRemaining(item))} left).`);
    });

    // Savings Goals Openers & Forms
    document.getElementById('open-goal-modal-btn')?.addEventListener('click', () => openGoalModal());
    document.getElementById('goal-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('goal-id').value;
      const name = document.getElementById('goal-name').value.trim();
      const target = parseFloat(document.getElementById('goal-target').value);
      const saved = parseFloat(document.getElementById('goal-saved').value) || 0;
      const deadline = document.getElementById('goal-deadline').value || '';
      if (!name || !target || target <= 0) return;
      if (id) {
        const g = state.goals.find((x) => x.id === id);
        if (g) Object.assign(g, { name, target, saved, deadline });
        showToast('Goal updated.');
      } else {
        state.goals.push({ id: uid(), name, target, saved, deadline });
        showToast('Savings goal added.');
      }
      saveState();
      closeModal('goal-modal');
      renderAll();
    });
    document.getElementById('goal-delete-btn')?.addEventListener('click', () => {
      const id = document.getElementById('goal-id').value;
      state.goals = state.goals.filter((g) => g.id !== id);
      saveState();
      closeModal('goal-modal');
      renderAll();
      showToast('Goal deleted.');
    });
    document.getElementById('goal-contrib-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('goal-contrib-id').value;
      const g = state.goals.find((x) => x.id === id);
      if (!g) return;
      const amt = parseFloat(document.getElementById('goal-contrib-amount').value);
      const fromWalletId = document.getElementById('goal-contrib-wallet').value;
      if (!amt || amt <= 0) return;
      g.saved = (Number(g.saved) || 0) + amt;

      if (fromWalletId && fromWalletId !== 'none') {
        const savingsW = state.wallets.find((w) => w.type === 'Savings' && w.id !== fromWalletId);
        if (savingsW) {
          state.transactions.push({
            id: uid(),
            type: 'transfer',
            amount: amt,
            date: todayISO(),
            walletId: fromWalletId,
            toWalletId: savingsW.id,
            category: 'Transfer',
            note: `Saved toward ${g.name}`,
            tags: ['goal'],
          });
        }
      }
      saveState();
      closeModal('goal-contrib-modal');
      renderAll();
      showToast(`Added ${formatMoney(amt)} to "${g.name}"!`);
    });

    // Keyword Auto-Rules Openers & Form
    document.getElementById('open-rules-modal-btn')?.addEventListener('click', openRulesModal);
    document.getElementById('data-open-rules-btn')?.addEventListener('click', () => { closeModal('data-modal'); openRulesModal(); });
    document.getElementById('csv-open-rules-btn')?.addEventListener('click', () => { openRulesModal(); });
    document.getElementById('rule-type')?.addEventListener('change', (e) => {
      populateCategorySelect(document.getElementById('rule-category'), e.target.value);
    });
    document.getElementById('rule-add-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const keyword = document.getElementById('rule-keyword').value.trim().toLowerCase();
      const type = document.getElementById('rule-type').value;
      const category = document.getElementById('rule-category').value;
      if (!keyword) return;
      state.rules.push({ id: uid(), keyword, type, category });
      document.getElementById('rule-keyword').value = '';
      saveState();
      renderRulesList();
      if (!document.getElementById('csv-modal').classList.contains('hidden')) buildCsvPreview();
      showToast(`Rule added: "${keyword}" → ${category}`);
    });

    // CSV Statement Importer
    document.getElementById('open-csv-modal-btn')?.addEventListener('click', openCsvModal);
    document.getElementById('data-import-csv-btn')?.addEventListener('click', () => { closeModal('data-modal'); openCsvModal(); });
    document.getElementById('csv-file-input')?.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const rows = parseCSV(reader.result);
        if (rows.length < 2) {
          showToast('CSV needs a header row and at least one data row.');
          return;
        }
        csvParsedHeaders = rows[0];
        csvParsedRows = rows.slice(1);

        const fillCol = (selId, optional, matchRegex) => {
          const sel = document.getElementById(selId);
          const opts = (optional ? `<option value="-1">— None —</option>` : '') +
            csvParsedHeaders.map((h, i) => `<option value="${i}">${escapeHTML(h || 'Column ' + (i + 1))}</option>`).join('');
          sel.innerHTML = opts;
          const idx = csvParsedHeaders.findIndex((h) => matchRegex.test(String(h || '')));
          sel.value = idx >= 0 ? String(idx) : optional ? '-1' : '0';
        };

        fillCol('csv-col-date', false, /date|time|day/i);
        fillCol('csv-col-note', false, /note|desc|narr|memo|merchant|detail|particular/i);
        fillCol('csv-col-amount', false, /amount|debit|out|withdraw|value/i);
        fillCol('csv-col-credit', true, /credit|deposit|inflow/i);
        fillCol('csv-col-type', true, /^type$|dr\/cr|direction/i);
        fillCol('csv-col-cat', true, /cat|group/i);

        document.getElementById('csv-mapper-section').classList.remove('hidden');
        buildCsvPreview();
      };
      reader.readAsText(file);
    });
    ['csv-col-date', 'csv-col-note', 'csv-col-amount', 'csv-col-credit', 'csv-col-type', 'csv-col-cat', 'csv-skip-dups', 'csv-wallet'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', buildCsvPreview);
    });
    document.getElementById('csv-import-confirm-btn')?.addEventListener('click', () => {
      const { parsed } = parseCsvMappedRows();
      if (!parsed.length) return;
      const importedIds = new Set(parsed.map((x) => x.id));
      state.transactions.push(...parsed);
      saveState();
      closeModal('csv-modal');
      renderAll();
      showToast(`Imported ${parsed.length} entries from CSV!`, () => {
        state.transactions = state.transactions.filter((t) => !importedIds.has(t.id));
        saveState();
        renderAll();
      });
    });

    // Delegated clicks for dynamic rows, presets, tags, suggestions, goals, IOUs & cards
    document.addEventListener('click', (e) => {
      const delSplit = e.target.closest('[data-del-split]');
      if (delSplit) {
        const idx = parseInt(delSplit.dataset.delSplit, 10);
        const cur = [];
        document.querySelectorAll('#tx-splits-rows .split-row').forEach((row, i) => {
          if (i !== idx) cur.push({ category: row.querySelector('.split-cat').value, amount: row.querySelector('.split-amt').value });
        });
        renderSplitRows(cur);
        return;
      }

      const payIou = e.target.closest('[data-pay-iou]');
      if (payIou) {
        openIouPayModal(payIou.dataset.payIou);
        return;
      }

      const copyIou = e.target.closest('[data-copy-iou]');
      if (copyIou) {
        copyIouReminder(copyIou.dataset.copyIou);
        return;
      }

      const editGoal = e.target.closest('[data-edit-goal]');
      if (editGoal) {
        const g = state.goals.find((x) => x.id === editGoal.dataset.editGoal);
        if (g) openGoalModal(g);
        return;
      }

      const contribGoal = e.target.closest('[data-contrib-goal]');
      if (contribGoal) {
        openGoalContribModal(contribGoal.dataset.contribGoal);
        return;
      }

      const delRule = e.target.closest('[data-del-rule]');
      if (delRule) {
        state.rules = state.rules.filter((r) => r.id !== delRule.dataset.delRule);
        saveState();
        renderRulesList();
        if (!document.getElementById('csv-modal').classList.contains('hidden')) buildCsvPreview();
        return;
      }

      const delPreset = e.target.closest('[data-del-preset]');
      if (delPreset) {
        e.stopPropagation();
        state.presets = state.presets.filter((p) => p.id !== delPreset.dataset.delPreset);
        saveState();
        renderPresetsBar();
        return;
      }

      const runPreset = e.target.closest('[data-run-preset]');
      if (runPreset) {
        const p = state.presets.find((x) => x.id === runPreset.dataset.runPreset);
        if (!p) return;
        const walletId = state.wallets.some((w) => w.id === p.walletId) ? p.walletId : state.wallets[0]?.id;
        if (!walletId) { showToast('Create a wallet first.'); return; }
        const entry = {
          id: uid(),
          type: p.type,
          amount: Number(p.amount),
          date: todayISO(),
          walletId,
          category: p.category,
          note: p.label,
          tags: [...(p.tags || [])],
        };
        state.transactions.push(entry);
        if (selectedMonth !== 'ALL') selectedMonth = monthKeyFromDate(entry.date);
        saveState();
        renderAll();
        showToast(`Logged ${p.label} (${formatMoney(p.amount)}).`, () => {
          state.transactions = state.transactions.filter((t) => t.id !== entry.id);
          saveState();
          renderAll();
        });
        return;
      }

      const dupTx = e.target.closest('[data-dup-tx]');
      if (dupTx) {
        e.stopPropagation();
        duplicateTransaction(dupTx.dataset.dupTx);
        return;
      }

      const tagBtn = e.target.closest('[data-filter-tag]');
      if (tagBtn) {
        e.stopPropagation();
        const tg = tagBtn.dataset.filterTag;
        document.querySelector('.tab-btn[data-tab="transactions"]').click();
        const tagSel = document.getElementById('tx-filter-tag');
        if (tagSel) {
          tagSel.value = tg;
          renderTransactionsTab(getPeriodTransactions());
        }
        return;
      }

      const pickNote = e.target.closest('[data-pick-note]');
      if (pickNote) {
        document.getElementById('tx-note').value = pickNote.dataset.pickNote;
        if (pickNote.dataset.pickCat && currentTxType !== 'transfer') {
          populateCategorySelect(document.getElementById('tx-category'), currentTxType, pickNote.dataset.pickCat);
        }
        if (pickNote.dataset.pickWallet && state.wallets.some((w) => w.id === pickNote.dataset.pickWallet)) {
          document.getElementById('tx-wallet').value = pickNote.dataset.pickWallet;
        }
        if (pickNote.dataset.pickTags) {
          document.getElementById('tx-tags').value = parseTags(pickNote.dataset.pickTags).map((t) => `#${t}`).join(' ');
        }
        document.getElementById('note-suggestions')?.classList.add('hidden');
        return;
      }

      const toggleTag = e.target.closest('[data-toggle-tx-tag]');
      if (toggleTag) {
        const tg = toggleTag.dataset.toggleTxTag;
        const input = document.getElementById('tx-tags');
        const cur = parseTags(input.value);
        const next = cur.includes(tg) ? cur.filter((x) => x !== tg) : [...cur, tg];
        input.value = next.map((x) => `#${x}`).join(' ');
        return;
      }

      const delCat = e.target.closest('[data-del-cat]');
      if (delCat) {
        const cat = delCat.dataset.delCat;
        const list = state.categories[currentCatMgrType];
        if (list.length <= 1) return;
        state.categories[currentCatMgrType] = list.filter((c) => c !== cat);
        saveState();
        renderCategoryManager();
        renderAll();
        return;
      }

      const bulkChk = e.target.closest('[data-bulk-check]');
      if (bulkChk) {
        e.stopPropagation();
        const id = bulkChk.dataset.bulkCheck;
        if (bulkChk.checked) txBulkSelected.add(id);
        else txBulkSelected.delete(id);
        const cEl = document.getElementById('tx-bulk-count');
        if (cEl) cEl.innerHTML = `<strong>${txBulkSelected.size}</strong> selected`;
        return;
      }

      const approveTx = e.target.closest('[data-approve-tx]');
      if (approveTx) {
        e.stopPropagation();
        const tx = state.transactions.find((t) => t.id === approveTx.dataset.approveTx);
        if (tx) {
          delete tx.needsReview;
          saveState();
          renderAll();
          showToast('Marked as reviewed.');
        }
        return;
      }

      const txEl = e.target.closest('[data-edit-tx]');
      if (txEl) {
        if (txBulkMode && activeTab === 'transactions') {
          const id = txEl.dataset.editTx;
          if (txBulkSelected.has(id)) txBulkSelected.delete(id);
          else txBulkSelected.add(id);
          renderTransactionsTab(getPeriodTransactions());
          return;
        }
        const tx = state.transactions.find((t) => t.id === txEl.dataset.editTx);
        if (tx) openTxModal(tx);
        return;
      }

      const editWallet = e.target.closest('[data-edit-wallet]');
      if (editWallet) {
        const w = state.wallets.find((x) => x.id === editWallet.dataset.editWallet);
        if (w) openWalletModal(w);
        return;
      }

      const editAsset = e.target.closest('[data-edit-asset]');
      if (editAsset) {
        const a = (state.assets || []).find((x) => x.id === editAsset.dataset.editAsset);
        if (a) openAssetModal(a);
        return;
      }

      const editDebt = e.target.closest('[data-edit-debt]');
      if (editDebt) {
        const d = (state.debts || []).find((x) => x.id === editDebt.dataset.editDebt);
        if (d) openDebtModal(d);
        return;
      }

      const editBill = e.target.closest('[data-edit-bill]');
      if (editBill) {
        const b = (state.bills || []).find((x) => x.id === editBill.dataset.editBill);
        if (b) openBillModal(b);
        return;
      }

      const rangePresetBtn = e.target.closest('[data-range-preset]');
      if (rangePresetBtn) {
        const p = rangePresetBtn.dataset.rangePreset;
        periodMode = p;
        if (p === 'all') selectedMonth = 'ALL';
        else if (p === 'month' && selectedMonth === 'ALL') selectedMonth = todayISO().slice(0, 7);
        closeModal('period-modal');
        renderAll();
        return;
      }

      const recWallet = e.target.closest('[data-reconcile-wallet]');
      if (recWallet) {
        const wId = recWallet.dataset.reconcileWallet;
        const info = computeWalletBalances()[wId];
        const raw = prompt(`Actual balance right now in "${info.wallet.name}" (${info.currency})? (Currently shows ${info.balance})`, String(info.balance));
        if (raw === null) return;
        const actual = parseFloat(raw);
        if (Number.isNaN(actual)) return;
        const diff = actual - info.balance;
        if (Math.abs(diff) < 0.01) {
          showToast('Balance already matches!');
          return;
        }
        state.transactions.push({
          id: uid(),
          type: diff > 0 ? 'income' : 'expense',
          amount: Math.abs(diff),
          date: todayISO(),
          walletId: wId,
          category: diff > 0 ? 'Other Income' : 'Other Expense',
          note: 'Balance adjustment (untracked difference)',
          tags: [],
        });
        saveState();
        renderAll();
        showToast(`Adjusted ${info.wallet.name} by ${formatMoneyIn(diff, info.currency, true)}.`);
        return;
      }

      const delBudget = e.target.closest('[data-delete-budget]');
      if (delBudget) {
        delete state.budgets[delBudget.dataset.deleteBudget];
        saveState();
        renderAll();
        return;
      }

      const logBill = e.target.closest('[data-log-bill]');
      if (logBill) {
        const b = state.bills.find((x) => x.id === logBill.dataset.logBill);
        if (!b) return;
        const targetMonth = selectedMonth === 'ALL' ? todayISO().slice(0, 7) : selectedMonth;
        const dateStr = `${targetMonth}-${String(Math.min(b.dueDay, 28)).padStart(2, '0')}`;
        state.transactions.push({
          id: uid(),
          type: b.type,
          amount: b.amount,
          date: dateStr,
          walletId: b.walletId,
          category: b.category,
          note: b.title,
          tags: ['fixed'],
        });
        b.lastLoggedMonth = targetMonth;
        saveState();
        renderAll();
        showToast(`Logged "${b.title}" into ${formatMonthLabel(targetMonth)}.`);
        return;
      }

      const delBill = e.target.closest('[data-delete-bill]');
      if (delBill) {
        state.bills = state.bills.filter((x) => x.id !== delBill.dataset.deleteBill);
        saveState();
        renderAll();
        return;
      }

      const settleIou = e.target.closest('[data-settle-iou]');
      if (settleIou) {
        const item = state.ious.find((x) => x.id === settleIou.dataset.settleIou);
        if (!item) return;
        item.settled = true;
        if (state.wallets.length > 0 && confirm(`Also record ${formatMoney(item.amount)} in "${state.wallets[0].name}"?`)) {
          state.transactions.push({
            id: uid(),
            type: item.direction === 'lent' ? 'income' : 'expense',
            amount: item.amount,
            date: todayISO(),
            walletId: state.wallets[0].id,
            category: item.direction === 'lent' ? 'Other Income' : 'Other Expense',
            note: `Settled with ${item.person}${item.note ? ' (' + item.note + ')' : ''}`,
            tags: [],
          });
        }
        saveState();
        renderAll();
        showToast(`Marked settled with ${item.person}.`);
        return;
      }

      const delIou = e.target.closest('[data-delete-iou]');
      if (delIou) {
        state.ious = state.ious.filter((x) => x.id !== delIou.dataset.deleteIou);
        saveState();
        renderAll();
        return;
      }

      const heatDay = e.target.closest('[data-heatmap-day]');
      if (heatDay) {
        const d = heatDay.dataset.heatmapDay;
        selectedHeatmapDate = selectedHeatmapDate === d ? '' : d;
        renderSpendingHeatmap();
        return;
      }

      const addOnDay = e.target.closest('[data-add-on-day]');
      if (addOnDay) {
        openTxModal();
        document.getElementById('tx-date').value = addOnDay.dataset.addOnDay;
        return;
      }

      const pinDigitBtn = e.target.closest('[data-pin-digit]');
      if (pinDigitBtn) {
        handlePinDigit(pinDigitBtn.dataset.pinDigit);
        return;
      }

      const pinActionBtn = e.target.closest('[data-pin-action]');
      if (pinActionBtn) {
        const act = pinActionBtn.dataset.pinAction;
        if (act === 'clear') pinBuffer = '';
        else if (act === 'back') pinBuffer = pinBuffer.slice(0, -1);
        updatePinDotsUI(false);
        return;
      }
    });

    // Wave 4: Voice Quick-Log, Period/Payday, FX, Assets, Debts, Payoff, Zakat & Bulk Actions
    document.getElementById('voice-quicklog-btn')?.addEventListener('click', startVoiceQuickLog);

    document.getElementById('custom-range-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const s = document.getElementById('range-start-input').value;
      const en = document.getElementById('range-end-input').value;
      if (!s || !en || s > en) {
        showToast('Start date must be before or equal to End date.');
        return;
      }
      customRangeStart = s;
      customRangeEnd = en;
      periodMode = 'custom';
      closeModal('period-modal');
      renderAll();
    });

    document.getElementById('payday-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const dayNum = Math.min(28, Math.max(1, parseInt(document.getElementById('payday-start-input').value, 10) || 1));
      state.paydayStartDay = dayNum;
      periodMode = 'month';
      if (selectedMonth === 'ALL') selectedMonth = todayISO().slice(0, 7);
      saveState(false);
      closeModal('period-modal');
      renderAll();
      showToast(dayNum === 1 ? 'Calendar month cycle restored (1st–31st).' : `Payday cycle set to start on day ${dayNum}.`);
    });

    document.getElementById('open-fx-modal-btn')?.addEventListener('click', openFxModal);
    document.getElementById('fx-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      ['USD', 'EUR', 'GBP', 'AED', 'INR'].forEach((code) => {
        const v = parseFloat(document.getElementById(`fx-${code}`).value);
        if (v > 0) state.fxRates[code] = v;
      });
      state.fxRates.PKR = 1;
      saveState(false);
      closeModal('fx-modal');
      renderAll();
      showToast('Exchange rates updated.');
    });

    document.getElementById('open-asset-modal-btn')?.addEventListener('click', () => openAssetModal());
    document.getElementById('asset-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('asset-id').value;
      const name = document.getElementById('asset-name').value.trim();
      const kind = document.getElementById('asset-kind').value;
      const value = parseFloat(document.getElementById('asset-value').value) || 0;
      const zakatEligible = !!document.getElementById('asset-zakat').checked;
      if (!name) return;
      if (id) {
        const a = state.assets.find((x) => x.id === id);
        if (a) Object.assign(a, { name, kind, value, zakatEligible });
        showToast('Asset updated.');
      } else {
        state.assets.push({ id: uid(), name, kind, value, zakatEligible });
        showToast('Asset added.');
      }
      saveState();
      closeModal('asset-modal');
      renderAll();
    });
    document.getElementById('asset-delete-btn')?.addEventListener('click', () => {
      const id = document.getElementById('asset-id').value;
      state.assets = state.assets.filter((x) => x.id !== id);
      saveState();
      closeModal('asset-modal');
      renderAll();
      showToast('Asset removed.');
    });

    document.getElementById('open-debt-modal-btn')?.addEventListener('click', () => openDebtModal());
    document.getElementById('debt-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('debt-id').value;
      const name = document.getElementById('debt-name').value.trim();
      const balance = parseFloat(document.getElementById('debt-balance').value) || 0;
      const apr = parseFloat(document.getElementById('debt-apr').value) || 0;
      const minPayment = parseFloat(document.getElementById('debt-min').value) || 1;
      if (!name || balance <= 0) return;
      if (id) {
        const d = state.debts.find((x) => x.id === id);
        if (d) Object.assign(d, { name, balance, apr, minPayment });
        showToast('Debt updated.');
      } else {
        state.debts.push({ id: uid(), name, balance, apr, minPayment });
        showToast('Debt added.');
      }
      saveState();
      closeModal('debt-modal');
      renderAll();
    });
    document.getElementById('debt-delete-btn')?.addEventListener('click', () => {
      const id = document.getElementById('debt-id').value;
      state.debts = state.debts.filter((x) => x.id !== id);
      saveState();
      closeModal('debt-modal');
      renderAll();
      showToast('Debt removed.');
    });

    document.getElementById('open-payoff-modal-btn')?.addEventListener('click', openPayoffModal);
    document.getElementById('payoff-extra-input')?.addEventListener('input', renderPayoffComparison);

    document.getElementById('open-zakat-modal-btn')?.addEventListener('click', openZakatModal);
    document.getElementById('zakat-nisab-input')?.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      if (!Number.isNaN(v) && v >= 0) {
        state.zakatNisab = v;
        saveState(false);
      }
      renderZakatEstimator();
    });

    // Needs Review & Bulk Ledger Actions
    document.getElementById('tx-review-filter-btn')?.addEventListener('click', () => {
      txReviewOnly = !txReviewOnly;
      renderTransactionsTab(getPeriodTransactions());
    });
    document.getElementById('tx-bulk-toggle-btn')?.addEventListener('click', () => {
      txBulkMode = !txBulkMode;
      if (!txBulkMode) txBulkSelected.clear();
      renderTransactionsTab(getPeriodTransactions());
    });
    document.getElementById('tx-bulk-cancel-btn')?.addEventListener('click', () => {
      txBulkMode = false;
      txBulkSelected.clear();
      renderTransactionsTab(getPeriodTransactions());
    });
    document.getElementById('tx-bulk-select-all-btn')?.addEventListener('click', () => {
      const allSelected = lastFilteredTxIds.length > 0 && lastFilteredTxIds.every((id) => txBulkSelected.has(id));
      if (allSelected) txBulkSelected.clear();
      else lastFilteredTxIds.forEach((id) => txBulkSelected.add(id));
      renderTransactionsTab(getPeriodTransactions());
    });
    document.getElementById('tx-bulk-apply-cat-btn')?.addEventListener('click', () => {
      if (!txBulkSelected.size) { showToast('Select at least one entry first.'); return; }
      const newCat = document.getElementById('tx-bulk-cat-select').value;
      let count = 0;
      state.transactions.forEach((t) => {
        if (txBulkSelected.has(t.id) && t.type !== 'transfer') {
          t.category = newCat;
          delete t.splits;
          count++;
        }
      });
      saveState();
      renderAll();
      showToast(`Updated category to "${newCat}" on ${count} entries.`);
    });
    document.getElementById('tx-bulk-apply-tag-btn')?.addEventListener('click', () => {
      if (!txBulkSelected.size) { showToast('Select at least one entry first.'); return; }
      const rawTag = document.getElementById('tx-bulk-tag-input').value;
      const newTags = parseTags(rawTag);
      if (!newTags.length) { showToast('Enter a tag first, e.g. #work.'); return; }
      let count = 0;
      state.transactions.forEach((t) => {
        if (txBulkSelected.has(t.id)) {
          t.tags = parseTags([...(t.tags || []), ...newTags]);
          count++;
        }
      });
      document.getElementById('tx-bulk-tag-input').value = '';
      saveState();
      renderAll();
      showToast(`Added ${newTags.map((x) => '#' + x).join(' ')} to ${count} entries.`);
    });
    document.getElementById('tx-bulk-approve-btn')?.addEventListener('click', () => {
      if (!txBulkSelected.size) { showToast('Select entries to approve.'); return; }
      let count = 0;
      state.transactions.forEach((t) => {
        if (txBulkSelected.has(t.id) && t.needsReview) {
          delete t.needsReview;
          count++;
        }
      });
      txBulkSelected.clear();
      saveState();
      renderAll();
      showToast(`Approved ${count} reviewed entr${count === 1 ? 'y' : 'ies'}.`);
    });
    document.getElementById('tx-bulk-delete-btn')?.addEventListener('click', () => {
      if (!txBulkSelected.size) { showToast('Select entries to delete.'); return; }
      const ids = new Set(txBulkSelected);
      const removed = state.transactions.filter((t) => ids.has(t.id));
      state.transactions = state.transactions.filter((t) => !ids.has(t.id));
      txBulkSelected.clear();
      txBulkMode = false;
      saveState();
      renderAll();
      showToast(`Deleted ${removed.length} entries.`, () => {
        state.transactions.push(...removed);
        saveState();
        renderAll();
      });
    });

    // Wave 3: 30-Day Forecast Mode Toggle
    document.getElementById('forecast-mode-btn')?.addEventListener('click', () => {
      forecastIncludeAvgSpend = !forecastIncludeAvgSpend;
      const walletMap = computeWalletBalances();
      const totalBalance = Object.values(walletMap).reduce((s, x) => s + x.balancePrimary, 0);
      renderCashflowForecast(totalBalance);
    });

    // Wave 3: SMS / Bank Alert Paste Parser
    document.getElementById('quick-sms-btn')?.addEventListener('click', openSmsModal);
    document.getElementById('open-sms-modal-btn')?.addEventListener('click', openSmsModal);
    document.getElementById('data-paste-sms-btn')?.addEventListener('click', () => {
      closeModal('data-modal');
      openSmsModal();
    });
    document.getElementById('sms-open-rules-btn')?.addEventListener('click', openRulesModal);

    const runSmsParse = () => {
      const raw = document.getElementById('sms-input').value;
      const fallbackWallet = document.getElementById('sms-default-wallet').value;
      smsParsedEntries = parseBankSMSBlock(raw, fallbackWallet);
      renderSmsPreview();
    };
    document.getElementById('sms-parse-btn')?.addEventListener('click', runSmsParse);
    document.getElementById('sms-skip-dups')?.addEventListener('change', renderSmsPreview);
    document.getElementById('sms-default-wallet')?.addEventListener('change', () => {
      if (document.getElementById('sms-input').value.trim()) runSmsParse();
    });
    document.getElementById('sms-load-sample-btn')?.addEventListener('click', () => {
      const today = todayISO();
      document.getElementById('sms-input').value = [
        `SadaPay: You spent PKR 1,850.00 at Imtiaz Super Market on ${today}. Avl Bal PKR 14,200.`,
        `JazzCash: Rs. 2,500.00 sent to Foodpanda Order on ${today}. TID 894120.`,
        `Meezan Bank: Your A/c has been credited with PKR 28,000.00 from Upwork Client on ${today}.`,
        `EasyPaisa: Paid Rs. 1,450 for InDrive Ride on ${today}.`,
      ].join('\n\n');
      runSmsParse();
    });
    document.getElementById('sms-preview-wrap')?.addEventListener('change', (e) => {
      const toggle = e.target.closest('[data-sms-toggle]');
      if (toggle) {
        const entry = smsParsedEntries.find((x) => x.id === toggle.dataset.smsToggle);
        if (entry) entry.selected = toggle.checked;
        renderSmsPreview();
        return;
      }
      const typeSel = e.target.closest('[data-sms-type]');
      if (typeSel) {
        const entry = smsParsedEntries.find((x) => x.id === typeSel.dataset.smsType);
        if (entry) {
          entry.type = typeSel.value;
          const cats = getCategories(entry.type);
          if (!cats.includes(entry.category)) entry.category = cats[0];
        }
        renderSmsPreview();
        return;
      }
      const walSel = e.target.closest('[data-sms-wallet]');
      if (walSel) {
        const entry = smsParsedEntries.find((x) => x.id === walSel.dataset.smsWallet);
        if (entry) entry.walletId = walSel.value;
        return;
      }
      const catSel = e.target.closest('[data-sms-cat]');
      if (catSel) {
        const entry = smsParsedEntries.find((x) => x.id === catSel.dataset.smsCat);
        if (entry) entry.category = catSel.value;
      }
    });
    document.getElementById('sms-import-confirm-btn')?.addEventListener('click', () => {
      const skipDups = document.getElementById('sms-skip-dups').checked;
      const toImport = smsParsedEntries
        .filter((e) => e.selected && !(skipDups && e.isDup))
        .map((e) => ({
          id: uid(),
          type: e.type,
          amount: e.amount,
          date: e.date,
          walletId: e.walletId,
          category: e.category,
          note: e.note,
          tags: [...(e.tags || ['sms'])],
          needsReview: true,
        }));
      if (!toImport.length) return;
      const addedIds = new Set(toImport.map((x) => x.id));
      state.transactions.push(...toImport);
      saveState();
      closeModal('sms-modal');
      renderAll();
      showToast(`Imported ${toImport.length} SMS alert${toImport.length === 1 ? '' : 's'} (flagged Needs Review)!`, () => {
        state.transactions = state.transactions.filter((t) => !addedIds.has(t.id));
        saveState();
        renderAll();
      });
    });

    // Wave 3: Monthly Executive Report & Print/PDF
    document.getElementById('open-report-btn')?.addEventListener('click', openReportModal);
    document.getElementById('reality-open-report-btn')?.addEventListener('click', openReportModal);
    document.getElementById('report-print-btn')?.addEventListener('click', () => {
      window.print();
    });
    document.getElementById('report-copy-btn')?.addEventListener('click', async () => {
      const r = buildMonthlyReportData();
      const topLeaks = r.outByCat
        .slice(0, 3)
        .map(({ name: c, amount: v }, i) => `  ${i + 1}. ${c}: ${formatMoney(v)}`)
        .join('\n');
      const summary = [
        `PaisaFlow Report — ${r.periodLabel} (${r.grade.label})`,
        `Income: ${formatMoney(r.curIn)} | Expenses: ${formatMoney(r.curOut)}`,
        `Net Saved: ${formatMoney(r.net, true)} (${r.saveRate}%)`,
        `Total Wallet Balance: ${formatMoney(r.totalNetWorth)}`,
        topLeaks ? `Top Money Leaks:\n${topLeaks}` : '',
        !r.isAll ? `No-Spend Days: ${r.noSpendDays}/${r.daysSpan} | Avg Daily Spend: ${formatMoney(r.avgDailySpend)}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      try {
        await navigator.clipboard.writeText(summary);
        showToast('Report summary copied to clipboard!');
      } catch {
        showToast('Copy not supported here — use Print / Save PDF.');
      }
    });

    // Wave 3: Backup Nudge & Local PIN Lock Controls
    const triggerJsonBackup = () => {
      state.lastBackupAt = new Date().toISOString();
      state.unsavedChanges = 0;
      saveState(false);
      downloadFile(`paisaflow-backup-${todayISO()}.json`, JSON.stringify(state, null, 2), 'application/json');
      renderBackupAndSecurityUI();
      showToast('JSON backup downloaded & backup timer reset.');
    };
    document.getElementById('backup-nudge-now-btn')?.addEventListener('click', triggerJsonBackup);
    document.getElementById('backup-nudge-dismiss-btn')?.addEventListener('click', () => {
      backupNudgeDismissed = true;
      renderBackupAndSecurityUI();
    });

    document.getElementById('lock-now-btn')?.addEventListener('click', lockApp);
    document.getElementById('pin-lock-test-btn')?.addEventListener('click', () => {
      closeModal('data-modal');
      lockApp();
    });
    document.getElementById('pin-setup-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const p1 = document.getElementById('pin-new-input').value.trim();
      const p2 = document.getElementById('pin-confirm-input').value.trim();
      if (!/^\d{4}$/.test(p1)) {
        showToast('PIN must be exactly 4 digits (0–9).');
        return;
      }
      if (p1 !== p2) {
        showToast('Both PIN fields must match.');
        return;
      }
      state.pinHash = await hashPin(p1);
      sessionStorage.setItem(PIN_SESSION_KEY, '1');
      saveState(false);
      document.getElementById('pin-new-input').value = '';
      document.getElementById('pin-confirm-input').value = '';
      renderBackupAndSecurityUI();
      showToast('4-digit PIN lock saved!');
    });
    document.getElementById('pin-remove-btn')?.addEventListener('click', () => {
      if (!confirm('Remove your 4-digit PIN lock?')) return;
      state.pinHash = '';
      sessionStorage.removeItem(PIN_SESSION_KEY);
      saveState(false);
      renderBackupAndSecurityUI();
      showToast('PIN lock removed.');
    });

    // Filters
    ['tx-search', 'tx-filter-type', 'tx-filter-wallet', 'tx-filter-category', 'tx-filter-tag'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', () => renderTransactionsTab(getPeriodTransactions()));
      el.addEventListener('change', () => renderTransactionsTab(getPeriodTransactions()));
    });

    // Export / Import / Reset
    document.getElementById('export-json-btn').addEventListener('click', triggerJsonBackup);

    document.getElementById('export-csv-btn').addEventListener('click', () => {
      const header = ['Date', 'Type', 'Category', 'Amount', 'Currency', 'From Wallet', 'To Wallet', 'Tags', 'Note'];
      const rows = state.transactions.map((t) => [
        t.date,
        t.type,
        t.category,
        t.amount,
        state.currency,
        getWalletName(t.walletId),
        t.toWalletId ? getWalletName(t.toWalletId) : '',
        `"${(t.tags || []).map((tg) => '#' + tg).join(' ')}"`,
        `"${String(t.note || '').replace(/"/g, '""')}"`,
      ]);
      const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
      state.lastBackupAt = new Date().toISOString();
      state.unsavedChanges = 0;
      saveState(false);
      downloadFile(`paisaflow-ledger-${todayISO()}.csv`, csv, 'text/csv');
      renderBackupAndSecurityUI();
      showToast('CSV ledger exported.');
    });

    document.getElementById('import-json-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || !Array.isArray(parsed.wallets) || !Array.isArray(parsed.transactions)) {
            throw new Error('Invalid backup format');
          }
          state = ensureStateDefaults(parsed);
          saveState(false);
          closeModal('data-modal');
          renderAll();
          showToast('Backup restored successfully!');
        } catch {
          showToast('Could not read backup file.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('load-sample-btn').addEventListener('click', () => {
      if (!confirm('Replace current data with sample demo data?')) return;
      state = buildSampleState();
      selectedMonth = todayISO().slice(0, 7);
      saveState(false);
      closeModal('data-modal');
      renderAll();
      showToast('Sample data loaded.');
    });

    document.getElementById('wipe-all-btn').addEventListener('click', () => {
      if (!confirm('Delete all entries, budgets, bills, and IOUs? This cannot be undone unless you downloaded a backup.')) return;
      state = buildEmptyState(state.currency, state.theme);
      saveState(false);
      closeModal('data-modal');
      renderAll();
      showToast('All data cleared.');
    });

    // Wave 5 Event Bindings: Mobile Bottom Nav, FAB, Due Bills, Category Trend,
    // Top Merchants, Transfer FX, Auto-Khata, Receipts, and AES-256 Encrypted Backups
    function syncMobileNavActive(tabName) {
      document.querySelectorAll('[data-mobile-tab]').forEach((mb) => {
        mb.classList.toggle('active', mb.dataset.mobileTab === tabName);
      });
    }
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => syncMobileNavActive(btn.dataset.tab));
    });
    document.querySelectorAll('[data-mobile-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.mobileTab;
        const desktopBtn = document.querySelector(`.tab-btn[data-tab="${target}"]`);
        if (desktopBtn) desktopBtn.click();
        syncMobileNavActive(target);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
    document.getElementById('mobile-fab-add')?.addEventListener('click', () => openTxModal());
    document.getElementById('mobile-tools-btn')?.addEventListener('click', () => {
      document.getElementById('topbar-extra-tools')?.classList.toggle('open');
    });

    document.getElementById('log-all-due-btn')?.addEventListener('click', logAllDueBills);
    document.getElementById('dismiss-due-btn')?.addEventListener('click', () => {
      dueBillsDismissed = true;
      renderDueBillsBanner();
    });

    document.getElementById('tx-wallet')?.addEventListener('change', () => syncTransferFxField(false));
    document.getElementById('tx-to-wallet')?.addEventListener('change', () => syncTransferFxField(false));
    document.getElementById('tx-amount')?.addEventListener('input', () => syncTransferFxField(false));
    document.getElementById('tx-to-amount')?.addEventListener('input', () => syncTransferFxField(true));

    document.getElementById('tx-khata-toggle')?.addEventListener('change', () => {
      syncKhataSplitUI();
      if (document.getElementById('tx-khata-toggle').checked) {
        const amt = parseFloat(document.getElementById('tx-amount').value) || 0;
        const shareInp = document.getElementById('tx-khata-share');
        if (shareInp && !shareInp.value && amt > 0) shareInp.value = Math.round((amt / 2) * 100) / 100;
      }
    });
    document.getElementById('tx-khata-half-btn')?.addEventListener('click', () => {
      const amt = parseFloat(document.getElementById('tx-amount').value) || 0;
      if (amt > 0) document.getElementById('tx-khata-share').value = Math.round((amt / 2) * 100) / 100;
    });

    document.getElementById('tx-receipt-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        pendingReceiptDataUrl = await compressImageToDataUrl(file);
        pendingReceiptRemoved = false;
        renderTxReceiptPreview(pendingReceiptDataUrl);
        showToast('Receipt photo compressed & ready to save.');
      } catch {
        showToast('Could not read image file.');
      }
      e.target.value = '';
    });
    document.getElementById('tx-receipt-remove-btn')?.addEventListener('click', () => {
      pendingReceiptDataUrl = null;
      pendingReceiptRemoved = true;
      renderTxReceiptPreview(null);
    });

    document.getElementById('export-enc-btn')?.addEventListener('click', async () => {
      const pass = (document.getElementById('enc-passphrase-input')?.value || '').trim();
      if (pass.length < 4) {
        showToast('Enter a passphrase of at least 4 characters.');
        return;
      }
      try {
        const encrypted = await encryptStateToBlob(pass);
        state.lastBackupAt = new Date().toISOString();
        state.unsavedChanges = 0;
        saveState(false);
        downloadFile(`paisaflow-encrypted-${todayISO()}.paisaflow`, encrypted, 'application/json');
        renderBackupAndSecurityUI();
        showToast('AES-256 encrypted backup downloaded!');
      } catch {
        showToast('Encryption unavailable in this browser context.');
      }
    });

    document.getElementById('import-enc-input')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const pass = (document.getElementById('enc-passphrase-input')?.value || '').trim();
      if (!pass) {
        showToast('Enter your backup passphrase first, then choose the .paisaflow file.');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const restored = await decryptBlobToState(reader.result, pass);
          state = restored;
          saveState(false);
          closeModal('data-modal');
          renderAll();
          showToast('Encrypted backup decrypted & restored!');
        } catch {
          showToast('Wrong passphrase or invalid .paisaflow file.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // Jump to clicked month, category 6-month trend, or merchant filter
    document.addEventListener('click', (e) => {
      const catRow = e.target.closest('[data-cat-trend]');
      if (catRow) {
        openCategoryTrendModal(catRow.dataset.catTrend);
        return;
      }
      const merchBtn = e.target.closest('[data-filter-merchant]');
      if (merchBtn) {
        document.querySelector('.tab-btn[data-tab="transactions"]')?.click();
        const searchInp = document.getElementById('tx-search');
        if (searchInp) searchInp.value = merchBtn.dataset.filterMerchant;
        renderTransactionsTab(getPeriodTransactions());
        return;
      }
      const col = e.target.closest('[data-jump-month]');
      if (col) {
        periodMode = 'month';
        selectedMonth = col.dataset.jumpMonth;
        renderAll();
      }
    });

    // Keyboard shortcuts (plus physical keyboard support on PIN Lock overlay)
    document.addEventListener('keydown', (e) => {
      const pinOverlay = document.getElementById('pin-lock-overlay');
      if (pinOverlay && !pinOverlay.classList.contains('hidden')) {
        if (/^\d$/.test(e.key)) {
          e.preventDefault();
          handlePinDigit(e.key);
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          pinBuffer = pinBuffer.slice(0, -1);
          updatePinDotsUI(false);
        }
        return;
      }

      const inField = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
      const hasModal = !!document.querySelector('.modal-backdrop:not(.hidden)');
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach((m) => closeModal(m.id));
      } else if ((e.key === 'n' || e.key === 'N') && !inField && !hasModal) {
        e.preventDefault();
        openTxModal();
      } else if ((e.key === 'p' || e.key === 'P') && !inField && !hasModal) {
        e.preventDefault();
        state.privacyBlur = !state.privacyBlur;
        saveState(false);
        renderAll();
        showToast(state.privacyBlur ? 'Privacy blur on.' : 'Amounts visible.');
      }
    });

    // PWA Install Prompt
    let deferredPrompt = null;
    const installBtn = document.getElementById('install-pwa-btn');
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (installBtn) installBtn.classList.remove('hidden');
    });
    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        deferredPrompt = null;
        installBtn.classList.add('hidden');
        if (choice && choice.outcome === 'accepted') showToast('PaisaFlow installed!');
      });
    }
    window.addEventListener('appinstalled', () => {
      if (installBtn) installBtn.classList.add('hidden');
      showToast('PaisaFlow installed on your device!');
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  bindEvents();
  registerServiceWorker();
  renderAll();
  initPinGate();
})();
