import { savedStatementView } from '../app/statement-view.mjs';
import { monthName, forecast } from '../app/saved-plan.mjs';
import { dayNumber } from '../app/reminders.mjs';
import { totals } from '../app/records.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cards,
  sampleAccount,
  sampleRow,
  sampleToday,
  label,
  combined,
  simulate,
  defaultPlan,
  allowance,
  useCheck,
  availableMonth,
} from '../app/portfolio.mjs';
test('18 fictional statements and three January imports reconcile to the penny', () => {
  assert.equal(cards.length, 3);
  for (const series of cards) {
    assert.equal(series.length, 7);
    series.forEach((r, i) => {
      if (i) assert.equal(r.opening, series[i - 1].closing);
      assert.equal(Math.round(100 * (r.opening + r.spent + r.charges - r.paid)), 100 * r.closing);
      assert.equal(r.due.getMonth(), (7 + i) % 12);
    });
  }
  assert.deepEqual(combined(5), {
    opening: 4750,
    closing: 4500,
    spent: 637.6,
    charges: 82.4,
    paid: 970,
    minimum: 124,
  });
  assert.equal(combined(6).opening, 4500);
});
test('combined forecast stops each payment at zero and handles the new year', () => {
  const rows = cards.map((c) => c[5]);
  const initial = simulate(rows, defaultPlan.amounts, 5);
  assert.deepEqual([initial.balances[0], initial.finish, initial.interest], [4500, 'August 2027', 408.33]);
  const other = simulate(rows, [250, 225, 175], 5);
  assert.ok(other.months > initial.months);
  assert.equal(other.balances.at(-1), 0);
  assert.equal(other.balances.at(-2), other.plans[0].balances.at(-2));
  assert.equal(simulate(rows, [1, 175, 125], 5), null);
});
test('a monthly Free check is a distinct card and month, even when reopened at the limit', () => {
  let used = [];
  for (let c = 0; c < allowance; c++) used = useCheck(used, c, 5);
  assert.equal(used.length, 3);
  assert.equal(useCheck(used, 0, 4), null);
  assert.equal(useCheck(used, 1, 5), used);
  assert.deepEqual(useCheck([], 0, 4), [4]);
});

test('switching cards keeps the selected month and avoids incomplete totals', () => {
  assert.equal(availableMonth([1], 1, 4), 4);
  assert.equal(availableMonth([1], 1, 6), 6);
  assert.equal(availableMonth([1], 0, 6), 5);
  assert.equal(availableMonth([1, 2], -1, 6), 5);
  assert.equal(availableMonth([1, 2, 0], -1, 6), 6);
  assert.equal(availableMonth([1, 2, 0], -1, 3), 3);
});

test('Free and Plus use identical months, balances, payment dates and charges for all sample cards', () => {
  const account = sampleAccount();
  for (const [i, series] of cards.entries()) {
    for (const [j, free] of series.entries()) {
      const plus = j === 6 ? sampleRow(i, j) : account.cards[i].rows[j];
      assert.equal(monthName(plus.month), label(j));
      assert.equal(plus.dueDay, dayNumber(free.due));
      assert.equal(plus.purchaseRate, Math.round(free.rate * 10000));
      const { opening, closing, spent, charges, paid, minimum } = free;
      assert.deepEqual(savedStatementView(plus), { opening, closing, spent, charges, paid, minimum });
    }
  }
  const card = account.cards[0];
  assert.equal(card.rows.at(-1).issued, 31);
  assert.equal(totals(account.cards).at(-1).balance, 450000);
  const plan = forecast(card, card.payment, sampleToday);
  assert.equal(monthName(plan.finish), simulate([cards[0][5]], [350], 5).finish);
});
test('the balance chart requires complete, reconciled saved figures', () => {
  const row = sampleRow(0, 5);
  for (const change of [
    { balance: row.balance + 1 },
    { fees: null },
    { spending: null },
    { previousBalance: -1 },
  ]) {
    assert.equal(savedStatementView({ ...row, ...change }), null);
  }
});
