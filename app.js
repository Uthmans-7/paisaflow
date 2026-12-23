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
        { id: wBank, name: 'Main Bank Account', type: 'Bank', openingBalance: 42000 },
        { id: wMobile, name: 'SadaPay / EasyPaisa', type: 'Mobile Wallet', openingBalance: 8500 },
        { id: wCash, name: 'Cash Pocket', type: 'Cash', openingBalance: 4500 },
        { id: wSavings, name: 'Emergency Savings', type: 'Savings', openingBalance: 65000 },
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
        'Food & Dining': 15000,
        'Groceries': 22000,
        'Transport & Fuel': 12000,
        'Shopping': 10000,
        'Bills & Utilities': 16000,
      },
      bills: [
        { id: uid(), title: 'Apartment Rent', type: 'expense', amount: 38000, dueDay: 2, walletId: wBank, category: 'Rent & Housing', lastLoggedMonth: ym },
        { id: uid(), title: 'Fiber Internet', type: 'expense', amount: 4500, dueDay: 10, walletId: wMobile, category: 'Bills & Utilities', lastLoggedMonth: '' },
        { id: uid(), title: 'Gym Membership', type: 'expense', amount: 5000, dueDay: 15, walletId: wCash, category: 'Health & Medical', lastLoggedMonth: '' },
        { id: uid(), title: 'Monthly Salary', type: 'income', amount: 145000, dueDay: 1, walletId: wBank, category: 'Salary', lastLoggedMonth: ym },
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
      rules: [
        { id: uid(), keyword: 'foodpanda', type: 'expense', category: 'Food & Dining' },
        { id: uid(), keyword: 'indrive', type: 'expense', category: 'Transport & Fuel' },
        { id: uid(), keyword: 'upwork', type: 'income', category: 'Freelance' },
      ],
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
        { id: 'w_cash', name: 'Cash', type: 'Cash', openingBalance: 0 },
        { id: 'w_bank', name: 'Bank Account', type: 'Bank', openingBalance: 0 },
      ],
      transactions: [],
      budgets: {},
      bills: [],
      ious: [],
      goals: [],
      rules: [],
      pinHash: '',
      lastBackupAt: '',
      unsavedChanges: 0,
    };
  }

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
    if (!Array.isArray(s.rules)) s.rules = [];
    if (!s.budgets || typeof s.budgets !== 'object') s.budgets = {};
    if (typeof s.pinHash !== 'string') s.pinHash = '';
    if (typeof s.lastBackupAt !== 'string') s.lastBackupAt = '';
    if (typeof s.unsavedChanges !== 'number') s.unsavedChanges = 0;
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

  const iouRemaining = (item) => Math.max(0, (Number(item.amount) || 0) - (Number(item.paidAmount) || 0));

  function txCategorySlices(tx) {
    if (Array.isArray(tx.splits) && tx.splits.length > 0) {
      return tx.splits.map((s) => ({ category: s.category || 'Uncategorized', amount: Number(s.amount) || 0 }));
    }
    return [{ category: tx.category || 'Uncategorized', amount: Number(tx.amount) || 0 }];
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

  function formatMoney(amount, signed = false) {
    const cfg = CURRENCIES[state.currency] || CURRENCIES.PKR;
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

  function getWalletName(id) {
    const w = state.wallets.find((x) => x.id === id);
    return w ? w.name : 'Unknown Wallet';
  }

  function computeWalletBalances() {
    const map = {};
    state.wallets.forEach((w) => {
      map[w.id] = {
        wallet: w,
        balance: Number(w.openingBalance) || 0,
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
        if (map[tx.walletId]) {
          map[tx.walletId].balance -= amt;
          map[tx.walletId].outflow += amt;
        }
        if (map[tx.toWalletId]) {
          map[tx.toWalletId].balance += amt;
          map[tx.toWalletId].inflow += amt;
        }
      }
    });
    return map;
  }

  function getPeriodTransactions() {
    const list =
      selectedMonth === 'ALL'
        ? [...state.transactions]
        : state.transactions.filter((t) => monthKeyFromDate(t.date) === selectedMonth);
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
    document.getElementById('current-month-label').textContent = formatMonthLabel(selectedMonth);
    document.getElementById('demo-banner').classList.toggle('hidden', !state.isDemo);

    const periodTxs = getPeriodTransactions();
    document.getElementById('tx-count-badge').textContent = periodTxs.length;
    const openIous = state.ious.filter((x) => !x.settled);
    document.getElementById('iou-count-badge').textContent = openIous.length;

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

    const totalIn = incomeTxs.reduce((s, t) => s + Number(t.amount), 0);
    const totalOut = expenseTxs.reduce((s, t) => s + Number(t.amount), 0);
    const net = totalIn - totalOut;
    const saveRate = totalIn > 0 ? Math.round((net / totalIn) * 100) : 0;

    const walletMap = computeWalletBalances();
    const totalBalance = Object.values(walletMap).reduce((s, x) => s + x.balance, 0);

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
    renderSafeToSpend(totalIn, totalOut);
    renderFlowSVG(inByCat, outByCat, totalIn, totalOut);
    renderSixMonthTrend();
    renderSpendingHeatmap();
    renderCashflowForecast(totalBalance);
    renderBreakdownList('expense-breakdown-list', outByCat, totalOut, 'out', 'No expenses recorded for this period.');
    renderBreakdownList('income-breakdown-list', inByCat, totalIn, 'in', 'No income recorded for this period.');
    renderInsights(inByCat, outByCat, totalIn, totalOut, openLent, openBorrowed);
    renderOverviewTags(periodTxs);

    const recentWrap = document.getElementById('recent-tx-list');
    if (periodTxs.length === 0) {
      recentWrap.innerHTML = `<div class="empty-state">No entries for ${escapeHTML(formatMonthLabel(selectedMonth))}. Click <strong>+ Add Entry</strong> to log your first movement.</div>`;
    } else {
      recentWrap.innerHTML = periodTxs.slice(0, 6).map(renderTxRowHTML).join('');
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
    const budgetTotal = Object.values(state.budgets || {}).reduce((s, v) => s + Number(v || 0), 0);
    const base = totalIn > 0 ? totalIn : budgetTotal;
    const baseLabel = totalIn > 0 ? 'income' : 'monthly budgets';

    if (selectedMonth === 'ALL') {
      const net = totalIn - totalOut;
      amtEl.textContent = formatMoney(net, true);
      amtEl.className = 'safe-amount money-val ' + (net >= 0 ? 'text-in' : 'text-out');
      pillEl.textContent = 'All Time';
      pillEl.className = 'status-pill ' + (net >= 0 ? 'ok' : 'over');
      descEl.textContent = 'Switch to the current month to see your live daily safe-to-spend allowance.';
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
    el.innerHTML = items
      .map((item) => {
        const pct = Math.round((item.amount / total) * 100);
        return `
          <div class="breakdown-row">
            <div class="breakdown-top">
              <span class="breakdown-name">${escapeHTML(item.name)}</span>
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

  function renderInsights(inByCat, outByCat, totalIn, totalOut, openLent, openBorrowed) {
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

    if (openLent > 0 || openBorrowed > 0) {
      const parts = [];
      if (openLent > 0) parts.push(`<strong>${formatMoney(openLent)}</strong> is owed to you`);
      if (openBorrowed > 0) parts.push(`you owe <strong>${formatMoney(openBorrowed)}</strong>`);
      lines.push(`<strong>Friends / Khata:</strong> ${parts.join(' and ')}.`);
    }

    // Check over-budget categories
    const overBudgets = [];
    Object.entries(state.budgets || {}).forEach(([cat, limit]) => {
      const spent = (outByCat.find((x) => x.name === cat) || { amount: 0 }).amount;
      if (spent > limit) overBudgets.push(cat);
    });
    if (overBudgets.length > 0) {
      lines.push(`<strong>Over budget:</strong> ${escapeHTML(overBudgets.join(', '))} crossed your monthly limit.`);
    }

    if (lines.length === 0) {
      lines.push('Start adding your income and expenses — plain-English insights will appear here automatically.');
    }

    el.innerHTML = lines.map((l) => `<li class="insight-item">${l}</li>`).join('');
  }

  function renderTxRowHTML(tx) {
    const isExp = tx.type === 'expense';
    const isInc = tx.type === 'income';
    const hasSplits = Array.isArray(tx.splits) && tx.splits.length > 1;
    const label = hasSplits ? `Split (${tx.splits.length})` : isExp ? tx.category : isInc ? tx.category : 'Transfer';
    const walletDesc =
      tx.type === 'transfer'
        ? `${getWalletName(tx.walletId)} → ${getWalletName(tx.toWalletId)}`
        : getWalletName(tx.walletId);
    const amountDisplay = isExp
      ? `-${formatMoney(tx.amount)}`
      : isInc
        ? `+${formatMoney(tx.amount)}`
        : formatMoney(tx.amount);
    const amtClass = isExp ? 'text-out' : isInc ? 'text-in' : 'text-transfer';
    const title = tx.note ? tx.note : label;
    const splitSummary = hasSplits
      ? `<span>&middot;</span><span>${tx.splits.map((s) => `${escapeHTML(s.category)} ${escapeHTML(formatMoney(s.amount))}`).join(', ')}</span>`
      : '';
    const tagsHTML = (tx.tags || [])
      .map((tg) => `<button type="button" class="tag-pill" data-filter-tag="${escapeHTML(tg)}">#${escapeHTML(tg)}</button>`)
      .join('');

    return `
      <div class="tx-row" data-edit-tx="${escapeHTML(tx.id)}" role="button" tabindex="0">
        <div class="tx-left">
          <span class="tx-tag ${tx.type}">${escapeHTML(label)}</span>
          <div class="tx-details">
            <div class="tx-title">${escapeHTML(title)}</div>
            <div class="tx-meta">
              <span>${escapeHTML(walletDesc)}</span>
              <span>&middot;</span>
              <span>${escapeHTML(tx.date)}</span>
              ${splitSummary}
              ${tagsHTML}
            </div>
          </div>
        </div>
        <div class="tx-right-group">
          <button type="button" class="tx-dup-btn" data-dup-tx="${escapeHTML(tx.id)}" title="Duplicate to today" aria-label="Duplicate to today">⧉</button>
          <div class="tx-amount ${amtClass}">${escapeHTML(amountDisplay)}</div>
        </div>
      </div>
    `;
  }

  function renderTransactionsTab(periodTxs) {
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

    const filtered = periodTxs.filter((tx) => {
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

    const fIn = filtered.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0);
    const fOut = filtered.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
    document.getElementById('tx-summary-bar').innerHTML = `
      <span>Showing <strong>${filtered.length}</strong> entries</span>
      <span>In: <strong class="text-in">${formatMoney(fIn)}</strong></span>
      <span>Out: <strong class="text-out">${formatMoney(fOut)}</strong></span>
      <span>Net: <strong>${formatMoney(fIn - fOut, true)}</strong></span>
    `;

    const container = document.getElementById('full-tx-list');
    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-state">No matching transactions found.</div>`;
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
          if (t.type === 'income') return s + Number(t.amount);
          if (t.type === 'expense') return s - Number(t.amount);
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
              <span>${dayNet !== 0 ? escapeHTML(formatMoney(dayNet, true)) : 'Transfers only'}</span>
            </div>
            ${rows.map(renderTxRowHTML).join('')}
          </div>
        `;
      })
      .join('');
  }

  function renderWalletsTab() {
    const balances = computeWalletBalances();
    renderNetWorthChart(balances);

    const grid = document.getElementById('wallets-grid');
    if (state.wallets.length === 0) {
      grid.innerHTML = `<div class="empty-state">No wallets yet. Click <strong>+ Add Wallet</strong> to create one.</div>`;
    } else {
      grid.innerHTML = state.wallets
        .map((w) => {
          const info = balances[w.id];
          return `
            <article class="wallet-card">
              <div class="wallet-top">
                <h3 class="wallet-name">${escapeHTML(w.name)}</h3>
                <span class="wallet-type">${escapeHTML(w.type)}</span>
              </div>
              <div class="wallet-balance ${info.balance < 0 ? 'text-out' : ''}">${escapeHTML(formatMoney(info.balance))}</div>
              <div class="wallet-stats">
                <span>In: <strong class="text-in">${escapeHTML(formatMoney(info.inflow))}</strong></span>
                <span>Out: <strong class="text-out">${escapeHTML(formatMoney(info.outflow))}</strong></span>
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

    renderGoalsGrid();
  }

  function renderNetWorthChart(balances) {
    const container = document.getElementById('networth-chart-container');
    const readout = document.getElementById('networth-readout');
    if (!container || !readout) return;

    const currentTotal = Object.values(balances).reduce((s, x) => s + x.balance, 0);
    const currentYm = todayISO().slice(0, 7);
    const points = [];

    for (let i = -5; i <= 0; i++) {
      const ym = shiftMonth(currentYm, i);
      // End-of-month net worth = currentTotal minus net cashflow (income - expense) occurring strictly after ym
      const laterNet = state.transactions.reduce((sum, t) => {
        if (monthKeyFromDate(t.date) > ym) {
          if (t.type === 'income') return sum + Number(t.amount);
          if (t.type === 'expense') return sum - Number(t.amount);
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
    const fmtShort = (v) => {
      const abs = Math.abs(v);
      const sign = v < 0 ? '-' : '';
      if (abs >= 1e6) return sign + (abs / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
      if (abs >= 1e3) return sign + Math.round(abs / 1e3) + 'k';
      return sign + Math.round(abs);
    };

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
          <text x="${c.x}" y="${c.y - 9}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--text)">${escapeHTML(fmtShort(c.val))}</text>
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

  function renderBudgetsAndBillsTab(periodTxs) {
    // Budgets (split-aware)
    const budgetWrap = document.getElementById('budgets-list');
    const outByCat = {};
    periodTxs
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        txCategorySlices(t).forEach((s) => {
          outByCat[s.category] = (outByCat[s.category] || 0) + s.amount;
        });
      });

    const budgetEntries = Object.entries(state.budgets || {});
    if (budgetEntries.length === 0) {
      budgetWrap.innerHTML = `<div class="empty-state">No monthly limits set yet. Click <strong>+ Set Limit</strong> to cap a spending category.</div>`;
    } else {
      budgetWrap.innerHTML = budgetEntries
        .map(([cat, limit]) => {
          const spent = outByCat[cat] || 0;
          const pct = Math.round((spent / limit) * 100);
          const barW = Math.min(100, pct);
          let statusCls = 'ok';
          let fillCls = 'in';
          let statusTxt = `${formatMoney(limit - spent)} left`;
          if (pct >= 100) {
            statusCls = 'over';
            fillCls = 'out';
            statusTxt = `Over by ${formatMoney(spent - limit)}`;
          } else if (pct >= 80) {
            statusCls = 'warn';
            fillCls = 'warn';
            statusTxt = `${pct}% used`;
          }
          return `
            <div class="budget-item">
              <div class="item-top">
                <div>
                  <div class="item-title">${escapeHTML(cat)}</div>
                  <div class="item-sub money-val">${escapeHTML(formatMoney(spent))} of ${escapeHTML(formatMoney(limit))}</div>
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

    // Recurring Bills
    const billWrap = document.getElementById('bills-list');
    const targetMonth = selectedMonth === 'ALL' ? todayISO().slice(0, 7) : selectedMonth;
    if (!state.bills || state.bills.length === 0) {
      billWrap.innerHTML = `<div class="empty-state">No recurring bills or income yet. Add rent, internet, or salary for 1-click monthly logging.</div>`;
    } else {
      billWrap.innerHTML = state.bills
        .map((b) => {
          const loggedThisMonth = b.lastLoggedMonth === targetMonth;
          return `
            <div class="bill-item">
              <div class="item-top">
                <div>
                  <div class="item-title">${escapeHTML(b.title)}</div>
                  <div class="item-sub">Day ${b.dueDay} &middot; ${escapeHTML(b.category)} &middot; ${escapeHTML(getWalletName(b.walletId))}</div>
                </div>
                <div class="item-actions">
                  <strong class="money-val ${b.type === 'income' ? 'text-in' : 'text-out'}">${b.type === 'income' ? '+' : '-'}${escapeHTML(formatMoney(b.amount))}</strong>
                  ${
                    loggedThisMonth
                      ? `<span class="status-pill ok">Logged</span>`
                      : `<button class="btn-secondary btn-sm" data-log-bill="${escapeHTML(b.id)}" type="button">Log Now</button>`
                  }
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
    const hintEl = document.getElementById('tx-auto-hint');
    if (hintEl) hintEl.classList.add('hidden');
    const splitToggle = document.getElementById('tx-split-toggle');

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
      if (hasSplits) renderSplitRows(existingTx.splits);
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

      parsed.push({ id: uid(), type, amount, date, walletId, category, note, tags });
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
      document.getElementById('wallet-opening').value = existing.openingBalance;
      document.getElementById('wallet-delete-btn').classList.remove('hidden');
    } else {
      document.getElementById('wallet-modal-title').textContent = 'Add Wallet';
      document.getElementById('wallet-id').value = '';
      document.getElementById('wallet-delete-btn').classList.add('hidden');
    }
    openModal('wallet-modal');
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
    const targetYm = selectedMonth;
    const isAll = targetYm === 'ALL';
    const curTxs = getPeriodTransactions();
    const curIn = curTxs.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0);
    const curOut = curTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
    const net = curIn - curOut;
    const saveRate = curIn > 0 ? Math.round((net / curIn) * 100) : 0;

    const outByCat = groupByCategory(curTxs.filter((t) => t.type === 'expense'));
    const inByCat = groupByCategory(curTxs.filter((t) => t.type === 'income'));
    const biggestExpense = curTxs
      .filter((t) => t.type === 'expense')
      .sort((a, b) => Number(b.amount) - Number(a.amount))[0];

    // Month-over-Month diff
    let prevOut = 0;
    let prevIn = 0;
    let prevOutMap = {};
    let prevLabel = '';
    if (!isAll) {
      const prevYm = shiftMonth(targetYm, -1);
      prevLabel = formatMonthLabel(prevYm);
      const prevTxs = state.transactions.filter((t) => monthKeyFromDate(t.date) === prevYm);
      prevIn = prevTxs.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0);
      prevOut = prevTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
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
    const totalNetWorth = Object.values(walletMap).reduce((s, x) => s + x.balance, 0);
    const openLent = state.ious.filter((x) => !x.settled && x.direction === 'lent').reduce((s, x) => s + iouRemaining(x), 0);
    const openBorrowed = state.ious.filter((x) => !x.settled && x.direction === 'borrowed').reduce((s, x) => s + iouRemaining(x), 0);

    let grade = { label: 'Balanced', cls: 'ok' };
    if (curIn === 0 && curOut === 0) grade = { label: 'No activity', cls: 'warn' };
    else if (net < 0) grade = { label: 'Overspent', cls: 'over' };
    else if (saveRate >= 30) grade = { label: 'Strong Saver', cls: 'ok' };
    else if (saveRate >= 15) grade = { label: 'Healthy Pace', cls: 'ok' };
    else grade = { label: 'Tight Margin', cls: 'warn' };

    return {
      periodLabel: formatMonthLabel(targetYm),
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
        ({ wallet, balance }) =>
          `<tr><td>${escapeHTML(wallet.name)} <span class="item-sub">(${escapeHTML(wallet.type)})</span></td><td class="money-val" style="font-weight:600">${escapeHTML(formatMoney(balance))}</td></tr>`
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

    // Month switcher
    document.getElementById('prev-month-btn').addEventListener('click', () => {
      selectedMonth = shiftMonth(selectedMonth, -1);
      renderAll();
    });
    document.getElementById('next-month-btn').addEventListener('click', () => {
      selectedMonth = shiftMonth(selectedMonth, 1);
      renderAll();
    });
    document.getElementById('current-month-label').addEventListener('click', () => {
      selectedMonth = selectedMonth === 'ALL' ? todayISO().slice(0, 7) : 'ALL';
      renderAll();
    });

    // Currency & Theme
    document.getElementById('currency-select').addEventListener('change', (e) => {
      state.currency = e.target.value;
      saveState();
      renderAll();
    });
    document.getElementById('theme-toggle-btn').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      saveState();
      renderAll();
    });
    document.getElementById('privacy-toggle-btn').addEventListener('click', () => {
      state.privacyBlur = !state.privacyBlur;
      saveState();
      renderAll();
      showToast(state.privacyBlur ? 'Privacy blur on.' : 'Amounts visible.');
    });

    // Clear Demo Data
    document.getElementById('clear-demo-btn').addEventListener('click', () => {
      if (!confirm('Clear sample data and start fresh with your own Cash & Bank wallets?')) return;
      state = buildEmptyState(state.currency, state.theme);
      saveState();
      renderAll();
      showToast('Started fresh! Add your wallet balances or first entry.');
    });

    // Open Modals
    document.getElementById('open-add-btn').addEventListener('click', () => openTxModal());
    document.getElementById('open-wallet-modal-btn').addEventListener('click', () => openWalletModal());
    document.getElementById('data-menu-btn').addEventListener('click', () => openModal('data-modal'));

    document.getElementById('open-budget-modal-btn').addEventListener('click', () => {
      populateCategorySelect(document.getElementById('budget-category'), 'expense');
      document.getElementById('budget-limit').value = '';
      openModal('budget-modal');
    });

    document.getElementById('open-bill-modal-btn').addEventListener('click', () => {
      document.getElementById('bill-form').reset();
      populateWalletSelect(document.getElementById('bill-wallet'));
      populateCategorySelect(document.getElementById('bill-category'), 'expense');
      openModal('bill-modal');
    });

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
    document.getElementById('tx-form').addEventListener('submit', (e) => {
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

      const rawNote = document.getElementById('tx-note').value.trim();
      const rawTags = document.getElementById('tx-tags')?.value || '';
      const { note, tags } = extractNoteAndTags(rawNote, rawTags);

      const payload = {
        id: id || uid(),
        type: currentTxType,
        amount,
        date,
        walletId,
        toWalletId: currentTxType === 'transfer' ? toWalletId : undefined,
        category,
        note,
        tags,
        splits: isSplit ? splits : undefined,
      };

      if (id) {
        const idx = state.transactions.findIndex((t) => t.id === id);
        if (idx !== -1) state.transactions[idx] = payload;
        showToast('Entry updated.');
      } else {
        state.transactions.push(payload);
        if (selectedMonth !== 'ALL') selectedMonth = monthKeyFromDate(date);
        showToast('Entry saved.');
      }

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
      const openingBalance = parseFloat(document.getElementById('wallet-opening').value) || 0;
      if (!name) return;

      if (id) {
        const w = state.wallets.find((x) => x.id === id);
        if (w) Object.assign(w, { name, type, openingBalance });
        showToast('Wallet updated.');
      } else {
        state.wallets.push({ id: uid(), name, type, openingBalance });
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
      if (!limit || limit <= 0) return;
      state.budgets[cat] = limit;
      saveState();
      closeModal('budget-modal');
      renderAll();
      showToast(`Budget set for ${cat}.`);
    });

    // Submit Recurring Bill
    document.getElementById('bill-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.bills.push({
        id: uid(),
        title: document.getElementById('bill-title').value.trim(),
        type: document.getElementById('bill-type').value,
        amount: parseFloat(document.getElementById('bill-amount').value),
        dueDay: parseInt(document.getElementById('bill-day').value, 10) || 1,
        walletId: document.getElementById('bill-wallet').value,
        category: document.getElementById('bill-category').value,
        lastLoggedMonth: '',
      });
      saveState();
      closeModal('bill-modal');
      renderAll();
      showToast('Recurring item added.');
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

      const txEl = e.target.closest('[data-edit-tx]');
      if (txEl) {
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

      const recWallet = e.target.closest('[data-reconcile-wallet]');
      if (recWallet) {
        const wId = recWallet.dataset.reconcileWallet;
        const info = computeWalletBalances()[wId];
        const raw = prompt(`Actual balance right now in "${info.wallet.name}"? (Currently shows ${info.balance})`, String(info.balance));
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
        showToast(`Adjusted ${info.wallet.name} by ${formatMoney(diff, true)}.`);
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

    // Wave 3: 30-Day Forecast Mode Toggle
    document.getElementById('forecast-mode-btn')?.addEventListener('click', () => {
      forecastIncludeAvgSpend = !forecastIncludeAvgSpend;
      const walletMap = computeWalletBalances();
      const totalBalance = Object.values(walletMap).reduce((s, x) => s + x.balance, 0);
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
        }));
      if (!toImport.length) return;
      const addedIds = new Set(toImport.map((x) => x.id));
      state.transactions.push(...toImport);
      saveState();
      closeModal('sms-modal');
      renderAll();
      showToast(`Imported ${toImport.length} SMS alert${toImport.length === 1 ? '' : 's'}!`, () => {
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

    // Jump to clicked month from 6-Month Trend chart
    document.addEventListener('click', (e) => {
      const col = e.target.closest('[data-jump-month]');
      if (col) {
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
