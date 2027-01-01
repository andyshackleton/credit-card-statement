import { test } from 'node:test';
import assert from 'node:assert/strict';
import { example } from '../app/sample.mjs';
import { summarise, combine } from '../app/history.mjs';
import { historyChange, totals } from '../app/records.mjs';
import { forecast, combinedPlan, toPence } from '../app/saved-plan.mjs';
const today = Date.UTC(2026, 11, 31) / 86400000;
const row = summarise(example);
const card = (id, data = {}) => ({ id, rows: [{ ...row, ...data }], payment: null });
test('saved payments project from the statement month and stop separately in pence', () => {
  const a = forecast(card(1), 35000, today);
  const b = forecast(card(3, { purchaseRate: 0, balance: 40001 }), 20001, today);
  assert.equal(a.months, 8);
  assert.equal(a.finish, 2027 * 12 + 7);
  assert.equal(a.interest, 216.55);
  const result = combinedPlan([a, b]);
  assert.equal(result.payment, 550.01);
  assert.equal(result.interest, a.interest);
  assert.equal(result.balances[0], 2800.01);
  assert.equal(result.balances[2], a.balances[2]);
  assert.equal(result.balances.at(-1), 0);
  assert.equal(result.finish, a.finish);
  assert.equal(toPence('32.17'), 3217);
  for (const bad of ['5e2', '-1', '.', '20.022', '']) assert.equal(toPence(bad), null);
});
test('legacy summaries need explicit details, new summaries reject mixed rates and stale dates', () => {
  const legacy = card(1, { planType: undefined, minimum: undefined, purchaseRate: undefined });
  assert.equal(forecast(legacy, 35000, today).needsCheck, true);
  assert.equal(forecast(legacy, 35000, today, { single: true, rate: '24.9', minimum: '62' }).months, 8);
  assert.equal(forecast(legacy, 35000, today, { single: true, rate: '', minimum: '62' }).needsCheck, true);
  const mixed = summarise({ ...example, rates: [...example.rates, { label: 'Cash advances', value: 31 }] });
  assert.equal(mixed.planType, 2);
  assert.match(forecast(card(1, mixed), 35000, today, { single: true }).reason, /Multiple/);
  assert.match(forecast(card(1), 35000, row.dueDay + 1).reason, /out of date/);
  assert.match(forecast(card(1, { dueDay: undefined }), 35000, today + 46).reason, /out of date/);
  assert.match(forecast(card(1), 6100, today).reason, /minimum/);
  assert.match(forecast(card(1, { purchaseRate: 550000 }), 6200, today).reason, /not reduce/);
  assert.throws(() => combine([], [{ ...row, planType: 3 }]));
  assert.throws(() => combine([], [{ ...row, minimum: -1 }]));
});
test('missing months and unavailable estimates cannot silently enter combined figures', () => {
  const a = card(1),
    b = card(2, { month: row.month - 1 });
  assert.deepEqual(totals([a, b]), []);
  const plan = forecast(a, 35000, today);
  assert.equal(combinedPlan([plan, forecast(b, 35000, today)]), null);
  assert.equal(combinedPlan([plan, forecast(card(3, { balance: 0 }), 35000, today)]), null);
  assert.equal(combinedPlan([]), null);
});
test('plan saves match all card IDs atomically and preserve history and reminder settings', () => {
  const cards = [{ ...card(3), alertDays: 7, emailAlert: true }, card(5)];
  const valid = {
    action: 'plan',
    entries: [
      { id: 5, payment: 42000 },
      { id: 3, payment: 17000 },
    ],
  };
  const changed = historyChange(cards, valid);
  assert.equal(changed[0].emailAlert, true);
  assert.equal(changed[0].payment, 17000);
  assert.equal(changed[1].payment, 42000);
  assert.equal(changed[0].rows, cards[0].rows);
  for (const patch of [{ payment: 0 }, { payment: 1.2 }, { id: 5 }, { id: 1 }])
    assert.throws(() =>
      historyChange(cards, { ...valid, entries: [valid.entries[0], { ...valid.entries[1], ...patch }] }),
    );
  assert.throws(() =>
    historyChange(cards, {
      action: 'names',
      entries: [
        { id: 3, name: 'Test' },
        { id: 5, name: 'test' },
      ],
    }),
  );
  assert.throws(() =>
    historyChange(cards, {
      action: 'names',
      entries: [
        { id: 3, name: '1234567890123456' },
        { id: 5, name: 'Fun' },
      ],
    }),
  );
  assert.equal(cards[0].payment, null);
});

test('future statement dates cannot be saved or modelled, including across the UK midnight boundary', () => {
  const tomorrow = { ...row, month: 2027 * 12, issued: 1 };
  for (const future of [row, tomorrow, { ...tomorrow, issued: undefined }]) {
    const yesterday = today - 1;
    assert.match(forecast(card(1, future), 35000, yesterday).reason, /future/);
    for (const op of [
      { action: 'add', card: 1, row: future },
      { action: 'import', groups: [{ card: 1, rows: [future] }] },
      { action: 'edit', card: 1, rows: [future], payment: null },
    ]) assert.throws(() => historyChange([card(1)], op, yesterday), /future/);
  }
  assert.ok(forecast(card(1, tomorrow), 35000, today + 1).months);
  assert.equal(historyChange([], { action: 'add', card: 1, row }, today)[0].rows[0].dueDay, row.dueDay);
});

test('older single-rate summaries need confirmation and a new scan can tighten the rate check', () => {
  const { rateCheck, ...old } = row;
  const stored = { id: 1, rows: [old], payment: 35000, alertDays: 7 };
  assert.equal(forecast(stored, 35000, today).needsCheck, true);
  assert.equal(forecast(stored, 35000, today, { single: true }).months, 8);
  const reopen = (card, row) => historyChange([card], { action: 'add', card: 1, row }, today)[0];
  assert.equal(forecast(reopen(stored, row), 35000, today).months, 8);
  const updated = reopen(stored, { ...row, planType: 2 });
  assert.equal(updated.payment, 35000);
  assert.equal(updated.alertDays, 7);
  assert.equal(updated.rows.length, 1);
  assert.match(forecast(updated, 35000, today, { single: true }).reason, /Multiple/);
  assert.throws(() => reopen(updated, row), /already/);
  assert.throws(() => reopen(stored, { ...row, rateCheck: '1' }), /Invalid rate check/);
});
