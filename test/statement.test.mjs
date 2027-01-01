import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseStatement } from '../public/parser.mjs';
import { projectPayoff, paymentForMonths } from '../public/payoff.mjs';
import { compareRepayments } from '../server/trial.mjs';
import { comparisonCard, comparisonDetails } from '../public/card-comparison.mjs';
import { example, secondExample } from '../app/sample.mjs';
import { exportData, purchaseSchedule } from '../app/report-data.mjs';

test('sample reconciles payments and charges to the penny', () => {
  assert.equal(example.balanceChange, 250);
  assert.equal(
    example.balanceBreakdown.slice(0, -1).reduce((a, b) => a + Math.round(100 * b.value), 0),
    240000,
  );
  assert.equal(example.rates[0].page, 2);
  assert.equal(example.payment.value, 350);
});
test('grouped charges and available credit estimates', () => {
  const d = parseStatement([
    [
      'Previous balance £500.00',
      'New transactions, fees and charges £100.00',
      'Payments received £50.00 CR',
      'Statement balance £550.00',
      'Credit limit £1,500.00',
    ],
  ]);
  assert.equal(d.balanceBreakdown[1].value, 100);
  assert.equal(d.metrics.availableCredit.value, 950);
  assert.equal(d.metrics.availableCredit.derived, true);
});
test('conflicting payments and balances are flagged', () => {
  const d = parseStatement([
    [
      'Statement balance £401.00',
      'Statement balance £402.00',
      'Payments received £2.00 CR',
      'Payments received £3.00 CR',
    ],
  ]);
  assert.equal(d.metrics.balance, null);
  assert.ok(d.conflicts.includes('balance') && d.conflicts.includes('payment'));
  assert.ok(comparisonCard(d, 1).reason);
});
test('payment and time-to-clear estimates', () => {
  const a = projectPayoff(2400, 24.9, 350),
    b = projectPayoff(2400, 24.9, 375);
  assert.deepEqual([a.months, b.months, Math.round((a.interest - b.interest) * 100)], [8, 7, 1467]);
  assert.equal(paymentForMonths(2400, 24.9, 6), 429.55);
  assert.equal(projectPayoff(2400, 24.9, 1).status, 'no-progress');
});
test('purchase table sums to the original plus interest for either rate basis', () => {
  for (const basis of ['effective', 'simple']) {
    const r = purchaseSchedule(1000.01, { value: 27.06, basis });
    assert.equal(r.rows.length, 12);
    assert.equal(r.rows.at(-1).remaining, 0);
    assert.equal(
      r.rows.reduce((n, x) => n + Math.round(100 * x.paid), 0),
      100001 + Math.round(100 * r.interest),
    );
  }
});
test('identifies duplicates and promotions without the transaction text in output', async () => {
  const a = await comparisonDetails([['Statement balance £500', '0% interest offer']]);
  const b = await comparisonDetails([['Statement balance   £500', '0% Interest offer']]);
  assert.equal(a.textHash, b.textHash);
  assert.ok(comparisonCard({ ...example, comparison: a }, 1).reason);
});
test('snowball and avalanche on the same total monthly budget', () => {
  const reports = [example, secondExample],
    cards = reports.map((r, i) => comparisonCard(r, i + 1));
  assert.equal(compareRepayments(cards, 50, 'snowball').shortfall, 37);
  const a = compareRepayments(cards, 375, 'snowball'),
    b = compareRepayments(cards, 375, 'avalanche');
  assert.deepEqual([a.interest, b.interest], [342.02, 301.31]);
  assert.deepEqual(
    a.debts.map((d) => d.firstPayment),
    [6200, 31300],
  );
});
test('CSV includes movement rows, JSON strips all comparison metadata', () => {
  const report = { ...example, comparison: { fileHash: 'private', textHash: 'private', name: 'private' } };
  const csv = exportData(report, true, 'csv');
  assert.ok(csv.startsWith('"Field","Value","Unit","PDF page"'));
  assert.match(csv, /Balance breakdown — Refunds/);
  const json = JSON.parse(exportData(report, true, 'json'));
  assert.deepEqual(json, { sample: true, ...example });
  assert.ok(!csv.includes('private'));
});
test('all guides keep their URLs, 02A branding, calculators and local links', () => {
  const paths = fs.readdirSync('public/guides');
  assert.equal(paths.length, 9);
  const menu = fs.readFileSync('app/Guides.jsx', 'utf8');
  for (const name of paths) {
    const html = fs.readFileSync('public/guides/' + name, 'utf8');
    assert.ok(
      menu.includes(name) && html.includes('/statement-check-02a.svg') && html.includes('/mark-02a.svg'),
    );
    assert.equal(html.match(/class="guide-note"/g)?.length, 1);
    assert.ok(html.includes('/terms.html') && html.includes('moneyhelper.org.uk/'));
    for (const [, path] of html.matchAll(/(?:href|src)="(\/[^"#]*)/g))
      assert.ok(fs.existsSync('public' + path), path);
  }
});
