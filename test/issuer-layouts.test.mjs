import { freeStatement } from '../app/free-statement.mjs';
import { readMonth } from '../app/import-months.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasStatementFigures, pageLines, parseStatement } from '../public/parser.mjs';
import { comparisonDetails, comparisonCard } from '../public/card-comparison.mjs';
import { summarise } from '../app/history.mjs';
import { forecast } from '../app/saved-plan.mjs';
import { statementView } from '../app/statement-view.mjs';

// Illustrative layouts only, never customer files or identifiers. See README for source notes.
const read = (...lines) => parseStatement([lines]);
const figures = (report) => Object.fromEntries(Object.entries(report.metrics).map(([k, v]) => [k, v?.value]));
test('Santander-style dated summary keeps a printed available amount, prefix CR and grouped transactions', () => {
  const report = read(
    'Account summary as at 9 AUGUST 2016 for card number ending 0000',
    'Account credit limit £1,000.00',
    'Available to spend as at 9 August 2016 £693.32',
    'Previous balance as at 8 August 2016 £0.00',
    'New transactions £30.68',
    'Payments received CR £0.00',
    'Your new balance £30.68',
    'Payment due date 4 SEPTEMBER 2016',
    'Minimum payment £5.00',
    'Estimated interest next month? £0.08',
  );
  const m = figures(report);
  assert.equal(m.availableCredit, 693.32);
  assert.equal(m.creditLimit, 1000);
  assert.equal(m.previousBalance, 0);
  assert.equal(m.balance, 30.68);
  assert.equal(m.groupedCharges, 30.68);
  assert.equal(m.estimatedInterest, 0.08);
  assert.equal(m.minimum, 5);
  assert.equal(m.statementDate, '9 AUGUST 2016');
  assert.equal(m.paymentsReceived, 0);
  assert.equal(report.balanceChange, 30.68);
  assert.equal(report.balanceBreakdown.length, 4);
  const summary = summarise(report);
  assert.equal(summary.spending, null);
  assert.equal(summary.interest, null);
  assert.equal(summary.dueDay, Date.UTC(2016, 8, 4) / 86400000);
  assert.equal(JSON.stringify(summary).includes('card number ending'), false);
  assert.equal(statementView(report), null);
});
test('MBNA-style wrapped fields and separated columns preserve PDF page references', () => {
  const columns = [
    ['Your credit card statement', '31 December 2026'],
    ['Your new balance', '£1,240.55', 'Minimum payment due', '£43.20'],
    ['To reach your account by', '22 January 2027'],
    ['Your credit limit', '£4,000.00'],
    ['Payments received', '£350.00CR'],
  ];
  const parts = columns.flatMap((row, y) =>
    row.map((str, x) => ({ str, width: 104, transform: [1, 0, 0, 1, 30 + x * 150, 700 - 20 * y] })),
  );
  const report = parseStatement([pageLines(parts), ['Purchases', '24.9% p.a. (simple rate)']]);
  const row = summarise(report);
  assert.equal(row?.balance, 124055);
  assert.equal(row.minimum, 4320);
  assert.equal(row.dueDay, Date.UTC(2027, 0, 22) / 86400000);
  assert.equal(row.purchaseRate, 249000);
  assert.equal(row.rateBasis, 1);
  assert.equal(row.paymentsReceived, 35000);
  assert.equal(row.creditLimit, 400000);
  assert.equal(report.rates[0].page, 2);
  assert.equal(forecast({ id: 1, rows: [row] }, 35000, Date.UTC(2027, 0, 1) / 86400000).months, 4);
});
test('a summary with grouped fees, forward estimate and cash rate does not invent spending, interest or a purchase rate', () => {
  const report = read(
    'Statement date 31/12/2026',
    'Previous balance £900.75',
    'Payments received CR£200.25',
    'New transactions, fees and charges £103.00',
    'Your new balance £803.50',
    'Minimum payment £36.00',
    'Next month’s estimated interest £18.90',
    'Cash advances 31.9% p.a.',
  );
  assert.equal(report.balanceChange, -97.25);
  assert.equal(report.metrics.estimatedInterest.value, 18.9);
  assert.equal(report.balanceBreakdown[1].value, 103);
  const row = summarise(report);
  assert.equal(row.interest, null);
  assert.equal(row.spending, null);
  assert.equal(row.purchaseRate, undefined);
  assert.ok(comparisonCard(report, 1).reason);
});
test('credit indicators and negative balances survive parsing and do not trigger repayment reminders', () => {
  for (const amount of ['-£55.00', '£-55.00', '£55.00CR', 'CR £55.00', '£55.00 CR', '−£55.00', '-55.00']) {
    const report = read(
      'Statement date 31 December 2026',
      'Previous balance £45.00',
      'Payments received CR £100.00',
      'Total purchases £0.00',
      'Closing balance ' + amount,
      'Payment due date 18 January 2027',
      'Minimum payment £10.00',
    );
    assert.equal(report.metrics.balance?.value, -55, amount);
    assert.equal(report.balanceChange, -100);
    assert.equal(report.balanceBreakdown.at(-1).value, -55);
    assert.equal(summarise(report).dueDay, undefined);
  }
});
test('invalid amounts and impossible dates never become usable figures', () => {
  for (const amount of [
    '£12x34',
    '£12,34',
    '£12 34',
    '£2.333',
    '£12.00 CR DR',
    '-£40.00 DR',
    '£4,000,00',
    '£' + '9'.repeat(64),
  ])
    assert.equal(read('Closing balance ' + amount).metrics.balance, null, amount);
  assert.equal(read('Payment due date 31 February 2027').metrics.due, null);
  assert.equal(read('Statement date 01/04/2026', 'Statement date 1 April 2026').conflicts.length, 0);
  assert.ok(read('Closing balance £55.00', 'Closing balance £55.00CR').conflicts.includes('balance'));
});
test('decimal rates ending in zero are distinct from zero percent offers', async () => {
  for (const rate of ['20.0', '24.90', '17.00'])
    assert.equal((await comparisonDetails([['Purchases ' + rate + '% p.a.']])).promotional, false);
  for (const rate of ['0', '0.0', '0.00'])
    assert.equal((await comparisonDetails([['Purchases ' + rate + '% p.a.']])).promotional, true);
});

test('unusable files do not qualify for a Free check, but a zero balance does', () => {
  assert.equal(
    hasStatementFigures(
      read('Statement date 31 December 2026', 'Purchases 15.9% p.a.', 'Statement balance £12A34'),
    ),
    false,
  );
  assert.equal(hasStatementFigures(read('Statement balance £0.00')), true);
  assert.equal(hasStatementFigures(read('Statement balance £53.50', 'Statement balance £53.50 CR')), false);
});
test('rate basis on a continuation line survives column extraction', () => {
  const report = read('Purchases', '23.76% p.a.', '(effective rate)');
  assert.deepEqual(report.rates, [{ label: 'Purchases', value: 23.76, basis: 'effective', page: 1 }]);
});

test('promotions and uncertain rates keep figures but never produce a single-rate forecast', async () => {
  const today = Date.UTC(2027, 0, 1) / 86400000;
  for (const extra of [
    ['Balance transfers 0% until 30 June 2027'],
    ['Balance transfers', '0.00 %', 'until 30/06/2027'],
    ['Balance transfers 3.9% until 30/06/2027'],
    ['0% for 12 months'],
    ['Cash withdrawals 29.9% APR'],
    ['Cash withdrawals', '29.9% A.P.R.'],
    ['29.9% APR (variable) for cash advances'],
    ['Cash transactions APR: 29.9%'],
    ['Money transfers 30.9% p.a.'],
    ['Cash withdrawals 2.1% per month'],
    ['Balance transfers 18.9%'],
  ]) {
    const pages = [
      ['Statement date 31 December 2026', 'Statement balance £1,500.00', 'Minimum payment £40.00'],
      ['Purchases 24.9% p.a.', ...extra],
    ];
    const report = parseStatement(pages);
    const row = summarise(report);
    assert.equal(row.balance, 150000);
    assert.equal(row.purchaseRate, 249000);
    assert.equal(row.planType, 2, extra.join(' '));
    assert.equal(report.conflicts.length, 0);
    assert.ok(comparisonCard(report, 1).reason);
    assert.equal(freeStatement(report, today).estimate('100'), null);
    assert.ok(forecast({ id: 1, rows: [row] }, 10000, today, { single: true }).reason);
    const item = await readMonth({ name: 'sample.pdf' }, async () => report, () => {});
    assert.equal(item.row.planType, 2);
    assert.equal(item.row.balance, 150000);
  }
  const offer = read('Balance transfers 0% until 30 June 2027');
  assert.deepEqual(offer.metrics.promoEnd, { value: '30 June 2027', page: 1 });
});

test('APR stays labelled and separate from purchase interest, standard rates still work', () => {
  const base = ['Statement date 31 December 2026', 'Statement balance £1,500.00', 'Minimum payment £40.00'];
  const apr = read(...base, 'Purchases 29.9% APR');
  assert.deepEqual(apr.rates, [{ label: 'Purchases', value: 29.9, basis: 'APR', page: 1 }]);
  assert.equal(summarise(apr).purchaseRate, undefined);
  assert.equal(summarise(apr).planType, 2);
  for (const rate of ['20.0', '24.90', '17.00']) {
    const report = read(...base, 'Purchases ' + rate + '% p.a.', 'Cash advances ' + rate + '% p.a.');
    assert.equal(summarise(report).planType, 1);
    assert.ok(freeStatement(report, Date.UTC(2027, 0, 1) / 86400000).estimate('100').months);
  }
});
