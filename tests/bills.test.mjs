import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  billOccurrences,
  getDueBillPayments,
  getNextBillDue,
  isBillLogged,
  markBillLogged,
} from '../src/domain/budgets.js';

// 2026-12-23 is a Wednesday
const now = new Date(2026, 11, 23);
const weekly = (extra = {}) => ({
  id: 'w',
  cycle: 'weekly',
  dueWeekday: 5,
  dueDay: 5,
  priceHistory: [{ date: '2026-12-01', amount: 500 }],
  ...extra,
});

describe('Weekly bills come due every week', () => {
  it('lists each Friday, starting from when it was added', () => {
    assert.deepEqual(billOccurrences(weekly(), '2026-11-01', '2026-12-31'), [
      '2026-12-04',
      '2026-12-11',
      '2026-12-18',
      '2026-12-25',
    ]);
  });

  it('offers every unpaid week, then only the new ones', () => {
    const bill = weekly();
    const due = (date = now) => getDueBillPayments({ bills: [bill] }, date).map((d) => d.date);
    assert.deepEqual(due(), ['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25']);
    markBillLogged(bill, '2026-12-25');
    assert.deepEqual(due(), []);
    assert.deepEqual(due(new Date(2026, 11, 29)), ['2027-01-01']);
    assert.ok(isBillLogged(bill, '2026-12-18'));
  });

  it('keeps what was logged before weekly dates existed', () => {
    const old = weekly({ dueWeekday: undefined, lastLoggedMonth: '2026-12', dueDay: 15 });
    // Added on a Tuesday
    assert.deepEqual(
      getDueBillPayments({ bills: [old] }, now).map((d) => d.date),
      ['2026-12-22']
    );
  });

  it('knows the next date', () => {
    assert.deepEqual(getNextBillDue(weekly(), now), { date: '2026-12-25', inDays: 2 });
  });
});

describe('Monthly bills keep working', () => {
  it('falls on the last day of short months', () => {
    assert.deepEqual(billOccurrences({ dueDay: 31 }, '2027-01-15', '2027-03-15'), [
      '2027-01-31',
      '2027-02-28',
    ]);
  });
  it('is due once, up to 3 days ahead', () => {
    const bill = { id: 'm', cycle: 'monthly', dueDay: 26, lastLoggedMonth: '' };
    assert.equal(getDueBillPayments({ bills: [bill] }, now).length, 1);
    assert.equal(getDueBillPayments({ bills: [bill] }, new Date(2026, 11, 22)).length, 0);
    markBillLogged(bill, '2026-12-26');
    assert.equal(getDueBillPayments({ bills: [bill] }, now).length, 0);
  });
});
