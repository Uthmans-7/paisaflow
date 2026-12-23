// @ts-check
/**
 * Pure Khata (Lent & Borrowed) balance and reminder helpers.
 */

import { convertCurrency, formatMoney, getWalletCurrency, roundMoney } from './money.js';

/**
 * Remaining unsettled amount on a Khata record.
 * @param {{ amount?: number, paidAmount?: number }} item
 * @returns {number}
 */
export function iouRemaining(item) {
  return Math.max(0, (Number(item?.amount) || 0) - (Number(item?.paidAmount) || 0));
}

/**
 * Wallet entry for a Khata repayment. Khata is kept in the main currency, so convert the
 * amount if the wallet uses another one.
 * @param {any} state
 * @param {any} item
 * @param {{ id: string, amount: number, date: string, walletId: string }} payment
 */
export function buildKhataPaymentTx(state, item, { id, amount, date, walletId }) {
  const isLent = item.direction === 'lent';
  const mainCur = state?.currency || 'PKR';
  const walletCur = getWalletCurrency(state, walletId);
  return {
    id,
    type: isLent ? 'income' : 'expense',
    amount:
      walletCur === mainCur
        ? amount
        : roundMoney(convertCurrency(amount, mainCur, walletCur, state?.fxRates)),
    date,
    walletId,
    category: isLent ? 'Other Income' : 'Other Expense',
    note: `${isLent ? 'Received from' : 'Paid to'} ${item.person}${item.note ? ' (' + item.note + ')' : ''}`,
    tags: ['khata'],
  };
}

/**
 * Build a polite WhatsApp reminder message for an open Khata record.
 * @param {any} state
 * @param {any} item
 * @returns {string}
 */
export function buildKhataReminderMessage(state, item) {
  const rem = iouRemaining(item);
  const paid = Number(item.paidAmount) || 0;
  const reason = item.note ? ` for ${item.note}` : '';
  const paidNote =
    paid > 0 ? ` (paid ${formatMoney(state, paid)} of ${formatMoney(state, item.amount)})` : '';
  if (item.direction === 'lent') {
    return `Assalam-o-Alaikum ${item.person}! Quick Khata note: ${formatMoney(state, rem)} is remaining${reason}${paidNote}. Thanks!`;
  }
  return `Hey ${item.person}, quick reminder on my side: I owe you ${formatMoney(state, rem)}${reason}${paidNote}. Will settle soon!`;
}
