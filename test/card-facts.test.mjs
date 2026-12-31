import { test } from 'node:test';
import assert from 'node:assert/strict';
import { utilisation, statementFacts, savedFacts } from '../app/card-facts.mjs';
import { summarise, combine } from '../app/history.mjs';
import { totals } from '../app/records.mjs';
import { sampleFacts } from '../app/portfolio.mjs';
import { example } from '../app/sample.mjs';
import { parseStatement } from '../public/parser.mjs';

test('December preview, PDF and saved Plus figures agree and match the selected month', () => {
  const expected = { used: 2400, percent: 48, remaining: 2600 };
  for (const f of [sampleFacts(0, 5), statementFacts(example), savedFacts(summarise(example))]) {
    assert.deepEqual(utilisation(f.balance, f.limit), expected);
    assert.equal(f.rates[0].value, 24.9);
    assert.equal(f.interest, 29.4);
  }
  assert.equal(sampleFacts(0, 4).balance, 2150);
  assert.equal(sampleFacts(-1, 5).limit, 10000);
  assert.deepEqual(sampleFacts(-1, 5).rates, []);
});
test('missing, zero, credit and over-limit balances are handled without a misleading percentage', () => {
  assert.equal(utilisation(null, 500), null);
  assert.equal(utilisation(100, 0), null);
  assert.equal(utilisation(100, undefined), null);
  assert.equal(utilisation(-45, 1000).used, 0);
  assert.equal(utilisation(1020, 1000).remaining, -20);
  assert.equal(utilisation(1020, 1000).percent, 102);
});
test('ambiguous purchase rates are left out of the history and 0% stays visible', () => {
  const parse = (lines) =>
    parseStatement([['Statement date 31 December 2026', 'Statement balance £100.00', ...lines]]);
  const report = parse(['Purchases 0% p.a.', 'Purchases 24.9% p.a.']);
  assert.equal(statementFacts(report).rates.length, 2);
  assert.equal(summarise(report).purchaseRate, undefined);
  assert.equal(summarise(parse(['Purchases 0% p.a.'])).purchaseRate, 0);
  const r = summarise(parse(['24.9123% p.a. for Purchases (simple rate)']));
  assert.deepEqual(savedFacts(r).rates, [{ label: 'Purchases', value: 24.9123, basis: 'simple' }]);
});
test('legacy Plus months may be enriched but conflicting or non-numeric details are rejected', () => {
  const row = summarise(example);
  const { creditLimit, purchaseRate, ...legacy } = row;
  assert.deepEqual(combine([legacy], [row], true), [row]);
  assert.deepEqual(combine([row], [legacy], true), [row]);
  assert.throws(() => combine([row], [{ ...row, creditLimit: 800000 }], true));
  for (const patch of [
    { creditLimit: 'test' },
    { purchaseRate: -1 },
    { purchaseRate: 'unknown' },
    { rateBasis: 3 },
  ]) {
    assert.throws(() => combine([], [{ ...row, ...patch }]));
  }
  const all = (other) => totals([{ rows: [row] }, { rows: [other] }])[0];
  assert.equal(all(legacy).creditLimit, undefined);
  assert.equal(all({ ...row, balance: -1200 }).usedBalance, 240000);
  assert.equal(all(row).creditLimit, 1000000);
  assert.equal(all(row).purchaseRate, undefined);
});
