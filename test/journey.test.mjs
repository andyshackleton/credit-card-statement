import test from 'node:test';
import assert from 'node:assert/strict';
import { history, forecast, original, forTarget, monthName } from '../app/journey.mjs';
import { example } from '../app/sample.mjs';

test('six sample statements reconcile and match the full December report', () => {
  assert.equal(history.length, 6);
  history.forEach((r, i) => {
    if (i > 0) assert.equal(r.opening, history[i - 1].closing);
    assert.equal(r.due.getMonth(), (i + 7) % 12);
    assert.equal(Math.round((r.opening + r.spent + r.charges - r.paid) * 100), r.closing * 100);
    assert.ok(r.minimum > 0 && r.paid >= r.minimum);
  });
  assert.equal(history[5].closing, example.metrics.balance.value);
  assert.equal(history[0].opening - history[5].closing, 1100);
  assert.equal(history[5].closing - history[4].closing, 250);
});
test('at £350 December shifts the estimate from June to August', () => {
  const dates = history.map((r) => forecast(r, original.payment).date);
  assert.deepEqual(dates, [...Array(5).fill('June 2027'), 'August 2027']);
  assert.equal(forecast(history[5], 350).interest, 216.55);
  assert.equal(forTarget(history[5], original.target), 430);
});
test('each modelled target uses the smallest whole pound payment in slider range', () => {
  const row = history[5];
  for (let t = 2; t <= 11; t++) {
    const amount = forTarget(row, t);
    assert.ok(amount >= 100 && amount <= 900);
    assert.equal(forecast(row, amount).date, monthName(t));
    assert.ok(forecast(row, amount - 1).finish > t);
  }
});
