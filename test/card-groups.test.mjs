import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleAccount } from '../app/portfolio.mjs';
import { headerHints, suggestCards, reviewCards } from '../app/card-groups.mjs';
import { historyChange, totals } from '../app/records.mjs';
const { cards } = sampleAccount();
// Identical filenames, no issuer, suffix or nickname. Only figures can link the months.
const files = cards.map((c) =>
  c.rows.map((row) => ({
    name: 'statement.pdf',
    row,
    report: { comparison: { name: '', textHash: c.id + '-' + row.month } },
  })),
);
const mixed = [3, 5, 1, 4, 0, 2].flatMap((month) => [2, 0, 1].map((c) => files[c][month]));
const review = (items, saved = []) => reviewCards(suggestCards(items, saved), saved);
const importAll = (groups, existing = []) => historyChange(existing, { action: 'import', groups });
function labelled(item, ending, bank = 'Issuer') {
  return { ...item, ending, report: { comparison: { ...item.report.comparison, name: bank } } };
}

test('18 shuffled PDFs group from balance continuity alone and save only monthly figures', () => {
  const result = review(mixed);
  assert.equal(result.issue, '');
  assert.equal(result.count, 18);
  assert.equal(result.changes.length, 3);
  const saved = importAll(result.changes);
  assert.deepEqual(
    saved.map((c) => c.rows),
    cards.map((c) => c.rows),
  );
  assert.equal(totals(saved).at(-1).balance, 450000);
  assert.doesNotMatch(JSON.stringify(result.changes), /statement.pdf|textHash|comparison|"ending"/);
  for (const [i, c] of cards.entries())
    assert.equal(result.reports.get(c.id).get(c.rows[3].month), files[i][3].report);
  const again = review(mixed, saved);
  assert.deepEqual(again.changes, []);
  assert.equal(again.omitted, 18);
});

test('matches a saved card by its figures even after renaming and changing its slot', () => {
  const existing = [{ ...cards[0], id: 9, name: 'Shopping', rows: cards[0].rows.slice(-1), alertDays: 7 }];
  const result = review([...mixed, mixed[5], { name: 'bad.pdf', error: 'Unreadable' }], existing);
  assert.equal(result.issue, '');
  assert.equal(result.count, 17);
  assert.equal(result.omitted, 3);
  const saved = importAll(result.changes, existing);
  assert.deepEqual(
    saved.find((c) => c.id === 9),
    { ...existing[0], rows: cards[0].rows },
  );
  assert.equal(totals(saved).at(-1).balance, 450000);
});

test('three new months can attach to three saved cards without storing identifiers', () => {
  const saved = cards.map((c) => ({ ...c, rows: c.rows.slice(0, 5) })).reverse();
  const result = review(
    files.map((group) => group[5]),
    saved,
  );
  assert.equal(result.issue, '');
  assert.deepEqual(importAll(result.changes, saved), cards);
});

test('ending recognition requires a labelled header, never a filename, date or transaction', () => {
  assert.equal(headerHints(['statement as at 2 November 2026 for card number ending 0098']).ending, '0098');
  assert.equal(headerHints(['Card no. 4444 **** **** 1234']).ending, '1234');
  assert.equal(headerHints(['Account number', 'XXXX XXXX XXXX 0389']).ending, '0389');
  assert.equal(headerHints(['Card ending 0001', 'Account ending 0002']).ambiguous, true);
  assert.equal(
    headerHints(['Paid 1234', 'Account number 12345678', 'Card number 1234 5678 1234 5678']).ending,
    undefined,
  );
  assert.equal(headerHints(['Everyday']).alias, undefined);
});

test('same issuer with two card endings across gaps, and a conflicting manual move', () => {
  const items = [
    labelled(files[0][1], '0011'),
    labelled(files[1][1], '0022'),
    labelled(files[1][5], '0022'),
    labelled(files[0][4], '0011'),
  ];
  const draft = suggestCards(items, []);
  const result = reviewCards(draft, []);
  assert.equal(result.issue, '');
  assert.equal(result.changes.length, 2);
  assert.equal(draft.targets.get(items[0]), draft.targets.get(items[3]));
  assert.notEqual(draft.targets.get(items[0]), draft.targets.get(items[1]));
  draft.targets.set(items[0], draft.targets.get(items[1]));
  assert.match(reviewCards(draft, []).issue, /different cards/);
  draft.targets.set(items[0], -1);
  assert.equal(reviewCards(draft, []).count, 3);
});

test('ambiguous, zero, competing and contradictory links need a decision', () => {
  const [a, b] = files[0];
  const other = { ...files[1][1], row: { ...b.row, balance: 1234 } };
  const saved = [cards[0], { ...cards[0], id: 10 }];
  for (const group of [
    [a, b, other],
    [labelled(a, '0011'), labelled(files[1][0], '0011')],
    [
      { ...a, row: { ...a.row, balance: 0 } },
      { ...b, row: { ...b.row, previousBalance: 0 } },
    ],
    [{ ...a, ambiguous: true }, b],
  ]) {
    assert.ok(review(group).issue);
    assert.equal(review(group).changes.length, 0);
  }
  assert.ok(review([a, b], saved).issue);
  assert.equal(review([labelled(a, '0011'), labelled(b, '0022')]).changes.length, 2);
});

test('reject an invalid later group or repeated target without changing the original', () => {
  const original = structuredClone(cards);
  const change = { card: 4, rows: cards[1].rows, action: 'remove', emailAlert: true };
  assert.throws(() => importAll([change, { card: 1, rows: cards[0].rows }], cards), /already/);
  assert.throws(() => importAll([change, change], cards), /selected cards/);
  assert.throws(() => importAll([], cards));
  assert.deepEqual(cards, original);
  assert.deepEqual(importAll([change], cards).at(-1), { id: 4, rows: cards[1].rows, payment: null });
});
