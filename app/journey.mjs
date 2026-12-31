import { parseStatement } from '../public/parser.mjs';
import { projectPayoff, paymentForMonths, statementDay } from '../public/payoff.mjs';
import { example } from './sample.mjs';

// Only the fictional statements use the timeline. Uploaded PDFs stay in the report.
function statement(date, opening, spending, interest, paid, closing, minimum, due) {
  return parseStatement([
    [
      'Statement date ' + date,
      'Previous balance £' + opening + '.00',
      'Total purchases £' + spending + '.00',
      'Payments received £' + paid + '.00 CR',
      'Statement balance £' + closing + '.00',
      'Interest charged £' + interest + '.00',
      'Fees charged £0.00',
      'Minimum payment £' + minimum + '.00',
      'Payment due date ' + due,
    ],
    ['Purchases 24.9% p.a.'],
  ]);
}
export const history = [
  statement('31 July 2026', 3500, 172, 68, 450, 3290, 85, '25 August 2026'),
  statement('31 August 2026', 3290, 135, 65, 430, 3060, 80, '25 September 2026'),
  statement('30 September 2026', 3060, 140, 60, 460, 2800, 74, '25 October 2026'),
  statement('31 October 2026', 2800, 96, 54, 450, 2500, 67, '25 November 2026'),
  statement('30 November 2026', 2500, 102, 48, 500, 2150, 58, '25 December 2026'),
  example,
].map(({ metrics: m, balanceBreakdown, rates }) => {
  const month = statementDay(m.statementDate.value);
  const amount = (label) => balanceBreakdown.find((row) => row.label === label)?.value ?? 0;
  return {
    name: month.toLocaleDateString('en-GB', { month: 'long' }),
    opening: m.previousBalance.value,
    closing: m.balance.value,
    paid: m.paymentsReceived.value,
    spent: Math.round((amount('New spending') + amount('Refunds')) * 100) / 100,
    charges: m.interest.value + m.fees.value,
    rate: rates[0].value,
    minimum: m.minimum.value,
    due: statementDay(m.due.value),
  };
});
export const original = { payment: 350, target: 5 }; // June 2027
export function monthName(index) {
  return new Date(2027, index, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}
export function forecast(row, payment) {
  const result = projectPayoff(row.closing, row.rate, payment);
  const finish = (row.due.getFullYear() - 2027) * 12 + row.due.getMonth() + result.months - 1;
  return { ...result, finish, date: monthName(finish) };
}
export function forTarget(row, target) {
  const count = (2027 - row.due.getFullYear()) * 12 + target - row.due.getMonth() + 1;
  return Math.ceil(paymentForMonths(row.closing, row.rate, count));
}
