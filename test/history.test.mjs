import { test } from 'node:test';
import assert from 'node:assert/strict';
import { example } from '../app/sample.mjs';
import { summarise, combine, monthLabel, totalFor, protect, unlock } from '../app/history.mjs';
const dec = summarise(example);
const nov = {
  ...dec,
  issued: 30,
  month: dec.month - 1,
  dueDay: Date.UTC(2026, 11, 25) / 86400000,
  previousBalance: 250000,
  spending: 10200,
  balance: 215000,
  interest: 4800,
  paymentsReceived: 50000,
};
test('private history includes only month and allowed numeric statement figures', () => {
  assert.deepEqual(dec, {
    month: 2026 * 12 + 11,
    issued: 31,
    minimum: 6200,
    rateCheck: 1,
    planType: 1,
    previousBalance: 215000,
    balance: 240000,
    interest: 2940,
    fees: 0,
    paymentsReceived: 35000,
    spending: 57060,
    creditLimit: 500000,
    purchaseRate: 249000,
    dueDay: Date.UTC(2027, 0, 25) / 86400000,
  });
  assert.equal(summarise({ ...example, metrics: { ...example.metrics, balance: null } }), null);
  assert.equal(summarise({ ...example, metrics: { ...example.metrics, statementDate: null } }), null);
  assert.equal(monthLabel(nov.month), 'Nov 2026');
});
test('history sorts dates, rejects duplicates and inconsistent balances, excludes missing interest from totals', () => {
  const rows = combine([dec], [nov]);
  assert.deepEqual(rows, [nov, dec]);
  assert.equal(totalFor(rows, 'interest'), 77.4);
  assert.equal(totalFor(rows, 'spending'), 672.6);
  assert.equal(totalFor([nov, { ...dec, interest: null }], 'interest'), null);
  assert.throws(() => combine(rows, [nov]), /already/);
  assert.deepEqual(combine(rows, [nov], true), rows);
  assert.throws(() => combine(rows, [{ ...dec, fees: 200 }], true), /already/);
  assert.throws(() => combine([dec], [{ ...nov, balance: 215001 }]), /doesn’t match/);
  assert.throws(() => combine([], [{ ...nov, balance: NaN }]));
  assert.equal(combine([dec], [{ ...nov, month: nov.month - 2, dueDay: undefined }]).length, 2);
});
test('encrypted portable file restores a prior month, payment and no extra fields', async () => {
  const pass = 'example for automated testing only';
  const bytes = await protect([{ ...nov, cardNumber: 'discarded', fileHash: 'discarded' }], 35000, pass);
  const history = await unlock(bytes, pass);
  assert.deepEqual(history, { rows: [nov], payment: 35000 });
  assert.deepEqual(combine([dec], history.rows, true), [nov, dec]);
  await assert.rejects(() => unlock(bytes, 'other test password'));
  await assert.rejects(() => protect([nov], null, 'short'));
  await assert.rejects(() => unlock(new Uint8Array(10), pass));
});
