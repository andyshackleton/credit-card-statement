import { test } from 'node:test';
import assert from 'node:assert/strict';
import { example, secondExample } from '../app/sample.mjs';
import { cards, sampleToday, simulate } from '../app/portfolio.mjs';
import { freeStatement } from '../app/free-statement.mjs';
import { summarise } from '../app/history.mjs';
import { forecast, monthName } from '../app/saved-plan.mjs';

test('a checked Free statement matches the same card in the demo and saved Plus plan', () => {
  const free = freeStatement(example, sampleToday);
  const demo = cards[0][5];
  assert.equal(free.period, 'December 2026');
  assert.equal(free.row.due, '25 Jan 2027');
  assert.equal(free.start, '');
  assert.equal(free.lastPayment, '350');
  for (const key of ['opening', 'closing', 'paid', 'spent', 'charges', 'minimum', 'rate']) {
    assert.equal(free.row[key], demo[key], key);
  }
  for (const payment of [350, 417, 417.13]) {
    const trial = free.estimate(String(payment));
    const sample = simulate([demo], [payment], 5);
    const saved = forecast({ id: 1, rows: [summarise(example)] }, Math.round(payment * 100), sampleToday);
    assert.equal(trial.finish, sample.finish);
    assert.equal(trial.finish, monthName(saved.finish));
    assert.equal(trial.interest, sample.interest);
    assert.equal(trial.interest, saved.interest);
    assert.deepEqual(trial.balances, sample.balances);
  }
  for (const payment of ['', '15', '4000', '350.123', 'NaN']) assert.equal(free.estimate(payment), null);
});

test('missing payment or breakdown never introduces demo figures', () => {
  const free = freeStatement(secondExample, sampleToday);
  assert.equal(free.start, '');
  assert.equal(free.movement, null);
  assert.equal(free.row.closing, 780);
  assert.equal(free.row.paid, null);
  assert.equal(free.estimate('100').finish, 'September 2027');
  const undated = structuredClone(example);
  delete undated.metrics.statementDate;
  const partial = freeStatement(undated, sampleToday);
  assert.equal(partial.row.paid, 350);
  assert.equal(partial.row.minimum, 62);
  assert.equal(partial.estimate('350'), null);
});

test('stale, conflicting, mixed and incomplete statements cannot show a Free forecast', () => {
  const mixed = structuredClone(example);
  mixed.rates.push({ label: 'Cash', value: 35 });
  for (const free of [
    freeStatement(example, sampleToday + 26),
    freeStatement({ ...example, conflicts: ['minimum'] }, sampleToday),
    freeStatement(mixed, sampleToday),
    freeStatement({ ...example, rates: [] }, sampleToday),
  ]) {
    assert.ok(free.unavailable);
    assert.equal(free.estimate('350'), null);
    assert.equal(free.start, '');
  }
});
