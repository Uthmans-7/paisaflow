// @ts-check
/**
 * Pure parsers & smart auto-categorization:
 * - User Keyword Rules + History Learning + Built-in Keyword Hints
 * - Quick-Log natural-language parser ("chai 250 cash #work", "+freelance 25k bank")
 * - RFC-4180 CSV parser + date normalizer
 * - Pakistani Bank & Mobile Wallet SMS parser (JazzCash, EasyPaisa, SadaPay, NayaPay, Meezan, HBL, UBL, etc.)
 */

import { KEYWORD_HINTS } from '../config/constants.js';
import { todayISO, uid } from './dates.js';
import { getCategories } from './ledger.js';
import { convertCurrency, formatMoneyIn, getWalletCurrency, parseTags } from './money.js';

/**
 * Predict category and wallet from a note using Rules > Past History > Built-in Keyword Hints.
 * @param {any} state
 * @param {string} noteStr
 * @param {'expense' | 'income'} [type='expense']
 * @returns {{ category: string, walletId: string | null, tags: string[], source: 'rule' | 'history' | 'smart' } | null}
 */
export function learnFromNote(state, noteStr, type = 'expense') {
  const clean = String(noteStr || '')
    .trim()
    .toLowerCase();
  if (clean.length < 2) return null;

  const avail = getCategories(state, type);
  const matchedRule = (state.rules || []).find(
    (r) =>
      r.type === type &&
      r.keyword &&
      clean.includes(r.keyword.toLowerCase()) &&
      avail.includes(r.category)
  );
  if (matchedRule) {
    return { category: matchedRule.category, walletId: null, tags: [], source: 'rule' };
  }

  const candidates = (state.transactions || []).filter(
    (t) => t.type === type && t.note && t.note.trim().length >= 2 && !(t.splits && t.splits.length)
  );
  /** @type {Record<string, { category: string, walletId: string, tags: string[], score: number, latest: string }>} */
  const scores = {};
  candidates.forEach((t) => {
    const tn = t.note.trim().toLowerCase();
    let score = 0;
    if (tn === clean) score = 10;
    else if (tn.startsWith(clean) || clean.startsWith(tn)) score = 6;
    else if (tn.includes(clean) || clean.includes(tn)) score = 3;
    if (score > 0) {
      const key = `${t.category}|||${t.walletId}`;
      if (!scores[key]) {
        scores[key] = {
          category: t.category,
          walletId: t.walletId,
          tags: t.tags || [],
          score: 0,
          latest: '',
        };
      }
      scores[key].score += score;
      if ((t.date || '') >= scores[key].latest) {
        scores[key].latest = t.date || '';
        scores[key].tags = t.tags || [];
      }
    }
  });

  const bestHist = Object.values(scores).sort(
    (a, b) => b.score - a.score || b.latest.localeCompare(a.latest)
  )[0];
  if (bestHist && avail.includes(bestHist.category)) {
    return {
      category: bestHist.category,
      walletId: bestHist.walletId,
      tags: bestHist.tags,
      source: 'history',
    };
  }

  const hints = KEYWORD_HINTS[type] || [];
  for (const h of hints) {
    if (h.re.test(clean) && avail.includes(h.cat)) {
      return { category: h.cat, walletId: null, tags: [], source: 'smart' };
    }
  }
  return null;
}

/**
 * Autocomplete frequent notes matching a typed query.
 * @param {any} state
 * @param {string} query
 * @param {'expense' | 'income'} type
 * @returns {Array<{ note: string, category: string, walletId: string, tags: string[], count: number, latest: string }>}
 */
export function getNoteSuggestions(state, query, type) {
  const q = String(query || '')
    .trim()
    .toLowerCase();
  /** @type {Record<string, { note: string, category: string, walletId: string, tags: string[], count: number, latest: string }>} */
  const map = {};
  (state.transactions || []).forEach((t) => {
    if (t.type !== type || !t.note || !t.note.trim() || (t.splits && t.splits.length)) return;
    const note = t.note.trim();
    const key = note.toLowerCase();
    if (q && !key.includes(q)) return;
    if (!map[key]) {
      map[key] = {
        note,
        category: t.category,
        walletId: t.walletId,
        tags: t.tags || [],
        count: 0,
        latest: '',
      };
    }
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

/**
 * Parse natural-language Quick-Log text (e.g. "chai 250 cash #work" or "+freelance 25k bank").
 * @param {any} state
 * @param {string} raw
 * @returns {{ type: 'expense' | 'income', amount: number, walletId: string | undefined, category: string, note: string, tags: string[], matchedSource: string | null } | null}
 */
export function parseQuickLog(state, raw) {
  const text = String(raw || '').trim();
  if (!text) return null;

  /** @type {'expense' | 'income'} */
  let type = 'expense';
  let work = text;
  if (/^\+/.test(work)) {
    type = 'income';
    work = work.slice(1).trim();
  } else if (/^-/.test(work)) {
    work = work.slice(1).trim();
  }

  /** @type {string[]} */
  const tags = [];
  work = work
    .replace(/(^|\s)#([a-zA-Z0-9_-]+)/g, (_, pre, tag) => {
      tags.push(tag.toLowerCase());
      return pre;
    })
    .trim();

  // "2 burgers 500": a number marked as money (Rs, k, /-) wins, otherwise the largest one
  const amtRegex =
    /(?:^|\s)((?:rs\.?|pkr)\s*)?(\d[\d,]*(?:\.\d+)?)(k)?(\s*(?:rs\.?|pkr|rupees|\/-))?(?=\s|$)/gi;
  const numbers = [...work.matchAll(amtRegex)].map((m) => ({
    m,
    amount: parseFloat(m[2].replace(/,/g, '')) * (m[3] ? 1000 : 1),
    marked: !!(m[1] || m[3] || m[4]),
  }));
  numbers.sort((a, b) => Number(b.marked) - Number(a.marked) || b.amount - a.amount);
  if (!numbers.length || !(numbers[0].amount > 0)) return null;
  const { m, amount } = numbers[0];
  work = (work.slice(0, m.index) + ' ' + work.slice((m.index || 0) + m[0].length))
    .replace(/\s+/g, ' ')
    .trim();

  let walletId = state.wallets[0]?.id;
  const words = work.split(' ').filter(Boolean);
  /** @type {string[]} */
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
  const note = noteRaw
    ? noteRaw.charAt(0).toUpperCase() + noteRaw.slice(1)
    : type === 'income'
      ? 'Quick Income'
      : 'Quick Expense';

  const learned = learnFromNote(state, note, type);
  const cats = getCategories(state, type);
  const category =
    learned?.category ||
    cats[cats.length - 1] ||
    (type === 'income' ? 'Other Income' : 'Other Expense');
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

/**
 * Parse RFC-4180 CSV text into a 2D array of trimmed strings.
 * @param {string} text
 * @returns {string[][]}
 */
export function parseCSV(text) {
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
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
          i += 1;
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
      if (ch === '\r' && str[i + 1] === '\n') i += 1;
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

/**
 * Read a statement amount such as "Rs. 1,500", "(1,500.00)", "1,500-" or "1,500 DR".
 * @param {any} raw
 * @returns {number} negative for money out, NaN if there is no amount
 */
export function parseCSVAmount(raw) {
  const s = String(raw ?? '').trim();
  if (/\d\s*[-/]\s*\d/.test(s)) return NaN; // a date
  const bare = s.replace(/[A-Za-z]+\.?/g, ' '); // "Rs." must not leave its dot behind
  const m = bare.match(/\d[\d,]*(?:\.\d+)?|\.\d+/);
  if (!m) return NaN;
  const value = parseFloat(m[0].replace(/,/g, ''));
  const before = bare.slice(0, m.index);
  const after = bare.slice((m.index || 0) + m[0].length);
  const isOut = /[-−(]/.test(before) || /^\s*[-−]/.test(after) || /\bdr\b/i.test(s);
  return isOut ? -value : value;
}

/**
 * Guess which CSV column holds what from the header names. -1 means none.
 * @param {string[]} headers
 * @returns {{ date: number, note: number, amount: number, credit: number, type: number, category: number }}
 */
export function guessCSVColumns(headers) {
  /**
   * @param {RegExp[]} wanted tried in order, so a clear name beats a vague one
   * @param {RegExp} [never]
   */
  const find = (wanted, never) => {
    for (const re of wanted) {
      const i = headers.findIndex((h) => re.test(h || '') && !never?.test(h || ''));
      if (i >= 0) return i;
    }
    return -1;
  };
  const date = find([/date/i, /time|day/i]);
  const note = find([/note|desc|narr|memo|merchant|detail|particular/i]);
  const amount = find(
    [/amount|debit|withdraw|paid out|money out/i, /\bout|value/i],
    /date|time|balance|card/i
  );
  return {
    date: Math.max(0, date),
    note: Math.max(0, note),
    amount:
      amount >= 0
        ? amount
        : Math.max(
            0,
            headers.findIndex((_, i) => i !== date && i !== note)
          ),
    credit: find([/credit|deposit|inflow|paid in|money in/i], /date|balance|card|debit/i),
    type: find([/^type$|dr\/cr|direction/i]),
    category: find([/cat|group/i]),
  };
}

/**
 * Normalize YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY, or natural dates into ISO YYYY-MM-DD.
 * @param {string} raw
 * @returns {string}
 */
export function normalizeCSVDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return todayISO();
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) return `${iso[1]}-${String(iso[2]).padStart(2, '0')}-${String(iso[3]).padStart(2, '0')}`;
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    const a = Number(dmy[1]);
    const b = Number(dmy[2]);
    const y = dmy[3];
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

/** @type {Record<string, string>} */
const CURRENCY_TOKENS = {
  $: 'USD',
  US$: 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '₹': 'INR',
  RS: 'PKR',
  RUPEES: 'PKR',
};
const CUR = 'PKR|Rs|rupees|USD|EUR|GBP|AED|INR|US\\$|\\$|€|£|₹';
const NUM = '\\d[\\d,]*(?:\\.\\d{1,2})?';
const BALANCE_WORDS = '(?:avl|avail|available|bal|balance|limit|remaining)';

/**
 * Find every amount with a currency in a message, marking the ones that are a balance or limit.
 * @param {string} text
 * @returns {Array<{ amount: number, currency: string, index: number, isBalance: boolean }>}
 */
function findMoney(text) {
  // "PKR 500" or "500 PKR", but never the reference number in "TID 894120 Rs. 500"
  const re = new RegExp(
    `(^|[^A-Za-z])(${CUR})[\\s.:]*(${NUM})|(${NUM})\\s*(${CUR})(?![A-Za-z]|[\\s.:]*\\d)`,
    'gi'
  );
  const labelBefore = new RegExp(
    `\\b${BALANCE_WORDS}\\b(?:\\W|\\b(?:is|now|was|in|of|your|new|account|wallet|card|a\\/c|ac|ending|after|this|transaction|[x*]*\\d+)\\b)*$`,
    'i'
  );
  const labelAfter = new RegExp(
    `^\\s+(?:is\\s+)?(?:your\\s+)?(?:remaining|available|current)?\\s*${BALANCE_WORDS}\\b(?!\\W*\\d)`,
    'i'
  );
  const found = [];
  let prevEnd = 0;
  for (const m of text.matchAll(re)) {
    const index = (m.index || 0) + (m[1] || '').length;
    const end = (m.index || 0) + m[0].length;
    const token = (m[2] || m[5]).toUpperCase();
    const amount = parseFloat((m[3] || m[4]).replace(/,/g, ''));
    const rest = text.slice(end);
    const isLast = rest.search(re) === -1;
    const trailing =
      rest.match(/^\s+(?:is\s+)?(?:available|remaining)\s*[.;]/i) ||
      (isLast ? rest.match(labelAfter) : null);
    found.push({
      amount,
      currency: CURRENCY_TOKENS[token] || token,
      index,
      isBalance: labelBefore.test(text.slice(prevEnd, index)) || !!trailing,
    });
    prevEnd = end + (trailing ? trailing[0].length : 0); // a label belongs to one amount only
  }
  return found.filter((x) => x.amount > 0);
}

// Words that say the payment already happened, in English and Roman Urdu
const MONEY_MOVED =
  /\b(?:debited|credited|received|paid|spent|sent|deducted|withdrawn|withdrawal|withdrew|charged|transferred|deposited|purchased?|used|refund(?:ed)?|revers(?:ed|al)|cashback|profit|salary|moved|executed|got|success(?:ful|fully)|added to your|(?:payment|transfer|transaction) (?:of|to|is|was|has)|bhej\w*|transfer kar|mosool|wusool|jama|(?:tid|trx|txn|ref)\b)/i;

/**
 * True for adverts and scams: loan offers, prizes and discounts.
 * @param {string} text
 * @returns {boolean}
 */
function isPromotion(text) {
  // An opening such as "JazzCash: Get 10% cashback on every Rs. 1,000 spent"
  if (/^(?:[\w ]{2,20}:\s*)?(?:get|win|enjoy|earn|apply|hurry)\b/i.test(text)) return true;
  return /\b(?:won|jeet\w*|inam|lucky draw|claim your|pre-?approved|instant loan|use code|subscribe now|apply now|and (?:get|win)|call 0?3[\dx]{9}|galti se|by mistake|wapis)\b/i.test(
    text
  );
}

/**
 * True for messages that move no money: OTP codes, adverts, declined payments and due reminders.
 * @param {string} text
 * @returns {boolean}
 */
function isNotATransaction(text) {
  // Real alerts often end with "Never share your OTP"
  const body = text.replace(/\b(?:never|not|don'?t)\s+(?:ever\s+)?share\b[^.!]*/gi, '');
  if (
    /\b(?:otp|your code|expires in|use \d{4,8} (?:to|as|for)|one[- ]time (?:password|pin|passcode|code)|verification code)\b/i.test(
      body
    )
  ) {
    return true;
  }
  if (isPromotion(body) || !MONEY_MOVED.test(body)) return true;
  if (/\b(?:is|has been) scheduled\b/i.test(body)) return true;
  if (/\b(?:refund(?:ed)?|revers(?:ed|al))\b/i.test(body)) return false;
  if (
    /\b(?:declined|failed|unsuccessful|rejected|cancell?ed|insufficient (?:funds|balance)|(?:not|n't) (?:be )?(?:processed|completed|successful))\b/i.test(
      body
    )
  ) {
    return true;
  }
  return (
    /\b(?:is due|due (?:on|date|by)|payable by|payment request|requested|is requesting)\b/i.test(
      body
    ) && !/\b(?:debited|credited|received|paid|spent|sent|deducted|withdrawn|charged)\b/i.test(body)
  );
}

/**
 * True when the message says money came in. The first clear verb decides, so
 * "PKR 500 received from Ali, sent via Raast" is income.
 * @param {string} text
 * @returns {boolean}
 */
function isIncomingSMS(text) {
  if (/\breceived your (?:\w+ )?payment\b|\byour (?:\w+ )?payment\b.*\breceived\b/i.test(text)) {
    return false; // a shop or biller confirming what the person paid
  }
  const credit = text.search(
    /\b(?:received|credited|deposited|you(?: have|'ve)? got|cashback|refund(?:ed)?|revers(?:ed|al)|salary|incoming|mosool|wusool|jama|added to your|sent you|(?:transferred|sent) to (?:you\b|your (?:\w+ ){0,3}(?:account|a\/c|wallet)))/i
  );
  const debit = text.search(
    /\b(?:debited|spent|paid|sent|transferred|withdrawn|withdrawal|deducted|charged|purchase)\b/i
  );
  if (credit >= 0 && debit >= 0) return credit <= debit;
  return credit >= 0 || (debit < 0 && /\bcredit of\b|\bcr\b/i.test(text));
}

/** Banks and mobile wallets by the names people and SMS use, plus the short codes they send from. */
const BRANDS = [
  { re: /jazz ?cash/i, mobile: true, sender: '8558' },
  { re: /easy ?paisa/i, mobile: true, sender: '3737' },
  { re: /sada ?pay/i, mobile: true },
  { re: /naya ?pay/i, mobile: true },
  { re: /\bmeezan\b/i, sender: '8079' },
  { re: /\b(?:hbl|habib bank)\b/i, sender: '14250|4250' },
  { re: /\b(?:ubl|united bank)\b/i },
  { re: /\b(?:bank )?al ?falah\b/i },
  { re: /\bmcb\b/i },
  { re: /\b(?:abl|allied bank)\b/i },
  { re: /\bfaysal\b/i },
  { re: /\baskari\b/i },
  { re: /\b(?:scb|standard chartered)\b/i },
];

/**
 * The person's wallet for a brand: one with its name, or the only unnamed wallet of that kind.
 * @param {any} state
 * @param {{ re: RegExp, mobile?: boolean }} brand
 * @param {string} currency preferred when two wallets have the same name
 * @returns {string | null}
 */
function walletForBrand(state, brand, currency) {
  const named = state.wallets.filter((w) => brand.re.test(w.name));
  const best = named.find((w) => getWalletCurrency(state, w.id) === currency) || named[0];
  if (best) return best.id;
  const kind = brand.mobile ? 'Mobile Wallet' : 'Bank';
  const unnamed = state.wallets.filter(
    (w) => w.type === kind && !BRANDS.some((b) => b.re.test(w.name))
  );
  return unnamed.length === 1 ? unnamed[0].id : null;
}

/**
 * Find the wallet an alert belongs to. The sender and "your HBL account" say more than a name
 * after "to" or "from", which can be the other person's bank.
 * @param {any} state
 * @param {string} message
 * @param {string} fallbackId
 * @param {string} currency
 * @returns {string | null}
 */
function walletFromSMS(state, message, fallbackId, currency) {
  // In "from your A/C to your JazzCash wallet" the message belongs to the first one
  const text = /\bfrom your\b/i.test(message)
    ? message.replace(
        /\bto your .{3,40}?(?:wallet|account|a\/c|(?=\s(?:on|at|via|from)\b)|(?=[.,;]|$))/i,
        ''
      )
    : message;
  const near = isIncomingSMS(text) ? 'to|into' : 'from';
  /** @type {Array<(b: { re: RegExp, sender?: string }) => boolean>} */
  const tests = [
    (b) => !!b.sender && new RegExp(`^(?:from:?\\s*)?(?:${b.sender})\\b\\s*[:-]`, 'i').test(text),
    (b) => new RegExp(`^(?:${b.re.source})(?: bank)?\\s*[:-]`, 'i').test(text),
    (b) => new RegExp(`\\byour (?:new )?(?:${b.re.source})`, 'i').test(text),
    (b) => new RegExp(`(?<!\\b(?:to|from)\\b[^.]{0,40})(?:${b.re.source})`, 'i').test(text),
    (b) => new RegExp(`\\b(?:via|using|with|${near}) (?:${b.re.source})`, 'i').test(text),
  ];
  for (const test of tests) {
    const brand = BRANDS.find(test);
    if (!brand) continue;
    // Dollars spent on a local card did not come out of a separate dollar wallet
    return walletForBrand(state, brand, currency) || (currency === 'PKR' ? null : fallbackId);
  }
  // No name at all, but "A/C", "ATM" or "debit card" means a bank
  const isBank = (/** @type {string} */ id) =>
    state.wallets.find((w) => w.id === id)?.type === 'Bank';
  if (/\b(?:bank|atm|(?:debit|credit) card|a\/c|iban)\b/i.test(text) && !isBank(fallbackId)) {
    const banks = state.wallets.filter((w) => w.type === 'Bank');
    if (banks.length === 1) return banks[0].id;
  }
  return null;
}

/**
 * When the money only moved between the person's own wallets, find the wallet it went to:
 * "from your A/C to your JazzCash wallet", or cash taken out of an ATM.
 * @param {any} state
 * @param {string} text
 * @param {string} fromId
 * @returns {string | null}
 */
function ownTransferTarget(state, text, fromId) {
  let toId = null;
  const to = text.match(/\bto your (?:own )?([^.,;]{3,40})/i);
  if (to && /\bfrom your\b/i.test(text)) {
    const brand = BRANDS.find((b) => new RegExp(`^(?:${b.re.source})`, 'i').test(to[1]));
    toId = (brand && state.wallets.find((w) => brand.re.test(w.name))?.id) || null;
  } else if (
    /\b(?:withdrawn|withdrawal|withdrew)\b/i.test(text) &&
    !/\b(?:charges?|fee) (?:of|deducted|debited)\b/i.test(text)
  ) {
    const cash = state.wallets.filter((w) => w.type === 'Cash');
    if (cash.length === 1) toId = cash[0].id;
  }
  const sameCurrency = getWalletCurrency(state, toId || '') === getWalletCurrency(state, fromId);
  return toId && toId !== fromId && sameCurrency ? toId : null;
}

/**
 * Value of a parsed alert in a wallet's own currency, using the saved exchange rates.
 * @param {any} state
 * @param {{ smsAmount: number, smsCurrency: string }} entry
 * @param {string} walletId
 * @returns {number}
 */
export function smsAmountInWallet(state, { smsAmount, smsCurrency }, walletId) {
  const walletCur = getWalletCurrency(state, walletId);
  const amount = convertCurrency(smsAmount, smsCurrency, walletCur, state.fxRates);
  return walletCur === smsCurrency ? amount : Math.round(amount * 100) / 100;
}

/**
 * Name an entry after the shop or person in the alert, not after the person's own account.
 * @param {string} message
 * @param {string} type
 * @returns {string}
 */
function nameFromSMS(message, type) {
  const text = message
    .replace(/(?:\+?92|\b0)3\d{9}\b/g, ' ') // phone numbers
    .replace(/\bIBAN [A-Z0-9*]+,?/gi, ' ')
    .replace(/\s+/g, ' ');
  const isOut = type !== 'income';
  if (isOut && /\b(?:atm|withdrawn|withdrawal|withdrew)\b/i.test(text)) return 'ATM Withdrawal';

  const sender = text.match(/^(?:[\w ]{2,20}:\s*)?([A-Za-z][A-Za-z ]{1,30}?) sent you\b/i);
  if (sender) return sender[1];

  const biller = text.match(/\b(?!Your\b|Utility\b)([A-Z][\w-]+(?: [A-Z]\w+)?) (bill|load)\b/);
  if (isOut && biller) return `${biller[1]} ${biller[2]}`;

  const isReversal = /\b(?:refund(?:ed)?|revers(?:ed|al))\b/i.test(text);
  const words = isReversal
    ? ['at', 'from', 'by']
    : isOut
      ? ['debited as', 'at', 'to', 'merchant:?', 'for', 'received by']
      : ['from', 'sender:?', 'by', 'as', 'for'];
  const own =
    /^(?:your|you|my|a\/c|ac|account|acct|iban|card|x{2,}|\*|pkr|rs\b|\d|atm|success|(?:hbl|ubl) (?:a\/c|card))/i;
  const end =
    '(?=\\s+(?:on|in|via|using|with|through|from|to|by|avl|bal|balance|tid|ref|trx|your|a\\/c|account|has|is|credited|debited)\\b|\\s+-?\\(?\\d|\\s+0?\\d*x{2,}|\\s+-|[.,;\\n(]|$)';
  for (const word of words) {
    const re = new RegExp(`\\b${word}\\s+(?:the\\s+)?([A-Za-z0-9&'.*\\- ]{2,46}?)${end}`, 'gi');
    for (const m of text.matchAll(re)) {
      const name = m[1].trim();
      if (name.length >= 2 && !own.test(name)) return isReversal ? `Refund from ${name}` : name;
    }
  }

  if (isReversal) return 'Refund';
  if (/\bcashback\b/i.test(text)) return 'Cashback';
  if (/\btax\b/i.test(text)) return 'Bank Tax';
  if (
    /(?:pkr|rs\.?)\s*[\d,.]+ (?:\w+ ){0,3}charges\b|\b(?:card|annual|service|sms|account)\b[\w ]{0,20}\b(?:fee|charges)\b/i.test(
      text
    )
  ) {
    return 'Bank Charges';
  }
  if (/\bcash deposit(?:ed)?\b/i.test(text)) return 'Cash Deposit';
  if (/\bprofit\b/i.test(text)) return 'Bank Profit';
  if (/\bsalary\b/i.test(text)) return 'Salary';
  if (/\bbill\b/i.test(text)) return 'Utility Bill Payment';
  if (/ibft|raast/i.test(text)) {
    return isOut ? 'Raast / IBFT Transfer' : 'Raast / IBFT Received';
  }
  return text.slice(0, 48).trim();
}

/**
 * True when a "received" alert is the other half of a transfer: the bank and the wallet both
 * send a message, but the money moved once.
 * @param {any} transfer
 * @param {{ type: string, walletId?: string }} entry
 * @returns {boolean}
 */
function isOtherHalf(transfer, entry) {
  return (
    transfer.type === 'transfer' &&
    entry.type === 'income' &&
    transfer.toWalletId === entry.walletId
  );
}

/**
 * Parse a single Pakistani bank or mobile wallet SMS alert. Returns null if it moves no money.
 * @param {any} state
 * @param {string} rawMsg
 * @param {string} [fallbackWalletId]
 * @returns {any | null}
 */
export function parseSingleBankSMS(state, rawMsg, fallbackWalletId) {
  const text = String(rawMsg || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+/)
    .filter((part) => !/\bwill (?:apply|be \w+)\b/i.test(part)) // has not happened yet
    .join(' ');
  if (text.length < 8) return null;

  if (isNotATransaction(text)) return null;
  const money = findMoney(text);
  if (money.every((x) => x.isBalance)) return null;
  let main = money.find((x) => !x.isBalance) || money[0];
  // "$4.99 at Apple (PKR 1,399)": the bank's own rupee amount beats our saved exchange rate
  const inRupees = money.find((x) => x.currency === 'PKR' && !x.isBalance);
  if (main.currency !== 'PKR' && inRupees && /[(=]\s*$/.test(text.slice(0, inRupees.index))) {
    main = inRupees;
  }

  /** @type {'income' | 'expense' | 'transfer'} */
  let type = isIncomingSMS(text) ? 'income' : 'expense';

  let date = todayISO();
  const dm1 = text.match(/\b(\d{4}[-/]\d{1,2}[-/]\d{1,2})\b/);
  const dm2 = text.match(/\b(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\b/);
  const dm3 = text.match(
    /\b(\d{1,2}[\s-](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s-,]*\d{2,4})\b/i
  );
  const dm4 = text.match(
    /\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/i
  );
  const rawDate = dm1?.[1] || dm3?.[1] || dm4?.[1] || dm2?.[1];
  if (rawDate) {
    // "18-12-26" has a short year, but "2026-12-18" ends with the day
    const fullYear = dm1 ? rawDate : rawDate.replace(/([-/\s])(\d{2})$/, '$120$2');
    date = normalizeCSVDate(fullYear);
  }

  let walletId = fallbackWalletId || state.wallets[0]?.id;
  // India also writes "Rs."
  const smsCurrency =
    main.currency === 'PKR' &&
    /\brs\b/i.test(text) &&
    getWalletCurrency(state, walletId) === 'INR' &&
    !/\bpkr\b/i.test(text)
      ? 'INR'
      : main.currency;
  if (getWalletCurrency(state, walletId) !== smsCurrency) {
    walletId =
      state.wallets.find((w) => getWalletCurrency(state, w.id) === smsCurrency)?.id || walletId;
  }
  walletId = walletFromSMS(state, text, fallbackWalletId, smsCurrency) || walletId;
  const toWalletId = type === 'expense' ? ownTransferTarget(state, text, walletId) : null;
  if (toWalletId) type = 'transfer';

  let note = nameFromSMS(text, type);
  note = note.charAt(0).toUpperCase() + note.slice(1);

  const smsEntry = { smsAmount: main.amount, smsCurrency };
  const amount = smsAmountInWallet(state, smsEntry, walletId || '');
  if (getWalletCurrency(state, walletId || '') !== smsCurrency) {
    note += ` (${formatMoneyIn(main.amount, smsCurrency)})`;
  }

  let learned = null;
  let category = 'Transfer';
  if (type === 'transfer') {
    const to = state.wallets.find((w) => w.id === toWalletId);
    note = to?.type === 'Cash' ? 'ATM Withdrawal' : `Moved to ${to?.name}`;
  } else {
    // The name says more than words such as "fee" in the rest, but the person's own rules win
    const whole = learnFromNote(state, `${note} ${text.replace(/\bfees?\b/gi, '')}`, type);
    learned = whole?.source === 'rule' ? whole : learnFromNote(state, note, type) || whole;
    const cats = getCategories(state, type);
    category =
      learned?.category ||
      cats[cats.length - 1] ||
      (type === 'income' ? 'Other Income' : 'Other Expense');
  }

  const isDup = (state.transactions || []).some(
    (t) =>
      t.date === date &&
      Math.abs(Number(t.amount) - amount) < 0.01 &&
      (t.type === type || isOtherHalf(t, { type, walletId }))
  );

  return {
    id: uid(),
    selected: !isDup,
    isDup,
    type,
    amount,
    ...smsEntry,
    date,
    walletId,
    ...(toWalletId ? { toWalletId } : {}),
    category,
    note,
    tags: ['sms'],
    sourceRule: learned?.source || null,
  };
}

/**
 * Split a pasted block into single messages: blank lines first, then one per line.
 * @param {string} rawText
 * @returns {string[]}
 */
export function splitSMSBlock(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return [];
  let chunks = trimmed
    .split(/\n\s*\n+/)
    .map((c) => c.trim())
    .filter(Boolean);
  if (chunks.length === 1 && trimmed.includes('\n')) {
    const lines = trimmed
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const amtLines = lines.filter((l) =>
      /(?:PKR|Rs\.?|USD|AED|EUR|GBP|INR|\d[\d,]*\s*(?:PKR|Rs))/i.test(l)
    );
    if (amtLines.length >= 2) chunks = lines;
  }
  return chunks;
}

/**
 * Parse a multi-alert pasted block of bank/wallet SMS messages.
 * @param {any} state
 * @param {string} rawText
 * @param {string} [fallbackWalletId]
 * @returns {any[]}
 */
export function parseBankSMSBlock(state, rawText, fallbackWalletId) {
  const entries = splitSMSBlock(rawText)
    .map((c) => parseSingleBankSMS(state, c, fallbackWalletId))
    .filter(Boolean);
  entries.forEach((e) => {
    if (entries.some((t) => isOtherHalf(t, e) && t.date === e.date && t.amount === e.amount)) {
      e.isDup = true;
      e.selected = false;
    }
  });
  return entries;
}
