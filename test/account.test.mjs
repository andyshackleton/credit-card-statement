import { test } from 'node:test';
import assert from 'node:assert/strict';
import { secrets, normalise, ticket } from '../server/security.mjs';
import { historyChange, totals } from '../app/records.mjs';
import { summarise } from '../app/history.mjs';
import { example } from '../app/sample.mjs';

const row = summarise(example);
test('restrict stored fields to a month and approved numeric figures', () => {
  const cards = historyChange([], {
    card: 1,
    action: 'add',
    row: { ...row, email: 'pii', statement: 'sensitive', textHash: 'hash' },
  });
  assert.deepEqual(cards, [{ id: 1, rows: [row], payment: null }]);
  assert.deepEqual(historyChange(cards, { action: 'add', card: 1, row }), cards);
  assert.throws(() => historyChange(cards, { action: 'add', card: 1, row: { ...row, balance: 420 } }));
  assert.throws(() => historyChange(cards, { action: 'edit', card: 1, rows: [row], payment: 'str' }));
  assert.deepEqual(historyChange(cards, { action: 'remove', card: 1 }), []);
  assert.deepEqual(totals([...cards, { id: 2, rows: [{ ...row, month: row.month + 1 }] }]), []);
  assert.equal(totals([...cards, { id: 2, rows: [row] }])[0].balance, row.balance * 2);
});
test('vault protects against manipulation, swapping accounts and rollback under a newer revision', () => {
  const keys = secrets(ticket(), ticket()),
    x = keys.seal('first', 1, [row]);
  assert.deepEqual(keys.open('first', 1, x), [row]);
  assert.notEqual(keys.seal('first', 1, [row]), x);
  assert.throws(() => keys.open('second', 1, x));
  assert.throws(() => keys.open('first', 2, x));
  const bytes = Buffer.from(x, 'base64');
  bytes[30] ^= 1;
  assert.throws(() => keys.open('first', 1, bytes.toString('base64')));
});
test('email validation normalises casing and rejects multiple recipients and header injection', () => {
  assert.equal(normalise('Andy+example@Example.ORG '), 'andy+example@example.org');
  for (const s of ['a@b.com,b@c.com', 'me@example.org\r\nBcc:a@b.com', 'name <test@demo.com>', null, 123])
    assert.equal(normalise(s), null);
});
