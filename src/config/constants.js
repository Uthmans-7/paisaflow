// @ts-check
/**
 * Application-wide constants, currency formats, default categories, and smart keyword hints.
 */

export const STORAGE_KEY = 'paisaflow_v1_state';
export const SCHEMA_VERSION = 3;

/** Pakistan's official zakat nisab in rupees, announced for Ramadan 2026. It changes each year. */
export const NISAB_PKR = 503529;
export const PIN_SESSION_KEY = 'paisaflow_pin_unlocked';
export const PIN_TRIES_KEY = 'paisaflow_pin_tries';
export const RECEIPT_DB_NAME = 'paisaflow_receipts_v1';
export const RECEIPT_STORE = 'receipts';

/** @type {Record<string, { symbol: string, decimals: number }>} */
export const CURRENCIES = {
  PKR: { symbol: 'Rs. ', decimals: 0 },
  USD: { symbol: '$', decimals: 2 },
  EUR: { symbol: '€', decimals: 2 },
  GBP: { symbol: '£', decimals: 2 },
  AED: { symbol: 'AED ', decimals: 2 },
  INR: { symbol: '₹', decimals: 0 },
};

/** @type {Record<string, number>} */
export const DEFAULT_FX_RATES = {
  PKR: 1,
  USD: 278,
  EUR: 302,
  GBP: 352,
  AED: 75.7,
  INR: 3.3,
};

export const DEFAULT_CATEGORIES = {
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

/** @type {{ expense: Array<{ re: RegExp, cat: string }>, income: Array<{ re: RegExp, cat: string }> }} */
export const KEYWORD_HINTS = {
  expense: [
    {
      re: /\b(chai|tea|coffee|lunch|dinner|breakfast|paratha|biryani|burger|pizza|shawarma|cafe|foodpanda|kfc|mcd|mcdonald'?s|restaurant|snack|takeout)\b/i,
      cat: 'Food & Dining',
    },
    {
      re: /\b(grocery|groceries|mart|milk|bread|eggs|fruit|veg|sabzi|imtiaz|naheed|alfatah|carrefour|metro|supermarket)\b/i,
      cat: 'Groceries',
    },
    {
      re: /\b(fuel|petrol|diesel|cng|uber|indrive|careem|yango|rickshaw|bike|bus|toll|parking|ride|metrobus)\b/i,
      cat: 'Transport & Fuel',
    },
    {
      re: /\b(rent|hostel|flat|apartment|maintenance|society)\b/i,
      cat: 'Rent & Housing',
    },
    {
      re: /\b(bill|electric|electricity|wapda|lesco|iesco|ke|gas|ssgc|sngpl|internet|wifi|fiber|ptcl|nayatel|stormfiber|water)\b/i,
      cat: 'Bills & Utilities',
    },
    {
      re: /\b(netflix|spotify|icloud|youtube|chatgpt|claude|package|easyload|load|bundle|sim|subscription)\b/i,
      cat: 'Subscriptions',
    },
    {
      re: /\b(gym|doctor|pharmacy|med|medicine|hospital|clinic|dental|lab)\b/i,
      cat: 'Health & Medical',
    },
    {
      re: /\b(daraz|jacket|shoes|shirt|clothes|earphone|headphones|shopping|mall|amazon)\b/i,
      cat: 'Shopping',
    },
    {
      re: /\b(home|family|parents|ammi|abbu|mama|papa|sister|brother|gift)\b/i,
      cat: 'Family & Support',
    },
    {
      re: /\b(movie|cinema|concert|game|steam|ps5|outing|bowling)\b/i,
      cat: 'Entertainment',
    },
    {
      re: /\b(book|course|tuition|uni|university|fee|udemy|exam)\b/i,
      cat: 'Education',
    },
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
