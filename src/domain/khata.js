// @ts-check
/**
 * Pure Khata (Lent & Borrowed) balance and reminder helpers.
 */

import { formatMoney } from './money.js';

/**
 * Remaining unsettled amount on a Khata record.
 * @param {{ amount?: number, paidAmount?: number }} item
 * @returns {number}
 */
export function iouRemaining(item) {
  return Math.max(0, (Number(item?.amount) || 0) - (Number(item?.paidAmount) || 0));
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
