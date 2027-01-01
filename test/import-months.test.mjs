import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleAccount } from '../app/portfolio.mjs';
import { historyChange, totals } from '../app/records.mjs';
import { readMonth, reviewMonths } from '../app/import-months.mjs';

const { cards } = sampleAccount();
const items = cards.map(({ rows, name }) =>
  rows.map((row) => ({
    name: name + '.pdf',
    row,
    report: { comparison: { textHash: name + row.month, name: 'Provider' } },
  })),
);
const save = (history, card, rows, name) => historyChange(history, { action: 'import', card, rows, name });

test('three unordered batches include the Free month once and keep the saved plan and reminders', () => {
  const first = { ...cards[0], rows: cards[0].rows.slice(-1), alertDays: 5, emailAlert: true };
  let saved = [first];
  for (const [i, group] of items.entries()) {
    const { list, rows, issue } = reviewMonths([...group].reverse(), saved[i]?.rows);
    assert.equal(issue, '');
    if (!i) assert.equal(list[0].note, 'Already saved');
    assert.equal(rows.length, i ? 6 : 5);
    saved = save(saved, i + 1, rows, cards[i].name);
    assert.deepEqual(saved[i].rows, cards[i].rows);
  }
  assert.deepEqual(saved[0], { ...first, rows: cards[0].rows });
  assert.equal(totals(saved).length, 6);
  assert.equal(totals(saved).at(-1).balance, 450000);
  assert.doesNotMatch(JSON.stringify(saved), /pdf|textHash|Provider/);
});

test('a failed read and a repeated file do not prevent saving the other months', async () => {
  const [jul, aug] = items[0];
  const bad = await readMonth({ name: 'bad.pdf' }, async () => {
    throw Error('Invalid PDF');
  });
  const review = reviewMonths([jul, bad, { ...jul, name: 'Copy.pdf' }, aug]);
  assert.equal(review.issue, '');
  assert.match(review.list[1].note, /read/);
  assert.equal(review.list[2].note, 'Duplicate PDF');
  assert.deepEqual(review.rows, [jul.row, aug.row]);
});

test('conflicting files can be unticked, saved months are never replaced', () => {
  const [jul, aug] = items[0];
  const other = items[1][0];
  const chosen = [jul, other, aug];
  assert.match(reviewMonths(chosen).issue, /just one statement/);
  assert.deepEqual(reviewMonths(chosen, [], new Set([other])).rows, [jul.row, aug.row]);
  const reviewed = reviewMonths([other, aug], [jul.row]);
  assert.match(reviewed.list[0].note, /Different figures/);
  assert.deepEqual(reviewed.rows, [aug.row]);
  const saved = save([], 1, [jul.row], 'Everyday');
  assert.throws(() => save(saved, 1, [other.row, items[1][1].row]), /already in/);
  assert.throws(() => save(saved, 2, [other.row], 'everyday'), /nickname/);
  assert.deepEqual(saved[0].rows, [jul.row]);
});

test('reject mixed providers, inconsistent balances and malformed batches', () => {
  const [jul, aug] = items[0];
  const other = items[1][1];
  assert.match(reviewMonths([jul, { ...aug, report: { comparison: { name: 'Other' } } }]).issue, /providers/);
  assert.match(reviewMonths([jul], [], new Set(), 'Other').issue, /providers/);
  assert.match(reviewMonths([jul, other]).issue, /opening balance/);
  assert.throws(() => save([], 1, [jul.row, other.row]), /opening balance/);
  assert.throws(() => save([], 1, [jul.row, jul.row]), /already in/);
  assert.throws(() => save([], 1, []));
  assert.throws(() => save([], 1, [jul.row, { ...aug.row, balance: '42' }]));
  const saved = save([], 1, [{ ...jul.row, file: 'filename.pdf', report: jul.report }]);
  assert.deepEqual(saved[0].rows, [jul.row]);
});
