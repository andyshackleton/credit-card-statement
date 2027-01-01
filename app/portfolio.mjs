import { dayNumber } from './reminders.mjs';
import { history } from './journey.mjs';
import { projectPayoff } from '../public/payoff.mjs';

// Fixed dates keep the demonstration reproducible. January is the import exercise.
export const months = ['July', 'August', 'September', 'October', 'November', 'December', 'January'];
export const names = ['Everyday', 'Holiday', 'Business'];
const limits = [5000, 3000, 2000];
export function sampleFacts(focus, index) {
  const all = focus === -1;
  const row = all ? combined(index) : cards[focus][index];
  const limit = all ? limits.reduce((a, b) => a + b, 0) : limits[focus];
  return {
    balance: row.closing,
    limit,
    available: Math.round((limit - row.closing) * 100) / 100,
    interest: row.charges,
    rates: all ? [] : [{ label: 'Purchases', value: row.rate }],
    period: label(index),
  };
}
export const allowance = 3;
export const defaultPlan = { amounts: [350, 175, 125], target: '2027-09' };
const pence = (n) => Math.round(n * 100);
function statement(opening, spent, charges, paid, rate, minimum, day, index) {
  return {
    opening,
    spent,
    charges,
    paid,
    rate,
    minimum,
    closing: (pence(opening) + pence(spent) + pence(charges) - pence(paid)) / 100,
    due: new Date(2026, 7 + index, day),
  };
}
function series(start, rate, day, entries) {
  return entries.reduce((out, [spent, interest, paid, minimum], i) => {
    out.push(statement(out.at(-1)?.closing ?? start, spent, interest, paid, rate, minimum, day, i));
    return out;
  }, []);
}
export const cards = [
  [...history, statement(2400, 117.3, 46.7, 350, 24.9, 57, 25, 6)],
  series(1550, 25.9, 18, [
    [118, 32, 200, 45],
    [82, 33, 165, 43],
    [230, 30, 200, 45],
    [98, 32, 180, 42],
    [129, 31, 190, 40],
    [39, 31, 250, 36],
    [42, 26, 175, 34],
  ]),
  series(1300, 22.9, 9, [
    [136, 24, 240, 36],
    [208, 22, 180, 37],
    [235, 24, 240, 33],
    [138, 22, 230, 32],
    [280.6, 20.4, 350, 35],
    [28, 22, 370, 26],
    [64, 16, 125, 24],
  ]),
];
// The walkthrough is a snapshot. Use the same statement month, due date and
// figures as Free even if the browser clock moves on to a different month.
export const sampleToday = Date.UTC(2026, 11, 31) / 86400000;
export function sampleRow(i, index) {
  const r = cards[i][index];
  const month = 2026 * 12 + 6 + index;
  return {
    month,
    issued: new Date(Date.UTC(Math.floor(month / 12), (month % 12) + 1, 0)).getUTCDate(),
    rateCheck: 1,
    planType: 1,
    creditLimit: pence(limits[i]),
    dueDay: dayNumber(r.due),
    purchaseRate: Math.round(r.rate * 10000),
    minimum: pence(r.minimum),
    balance: pence(r.closing),
    previousBalance: pence(r.opening),
    spending: pence(r.spent),
    fees: 0,
    interest: pence(r.charges),
    paymentsReceived: pence(r.paid),
  };
}
export function sampleAccount({
  who = 'Alex',
  plan = defaultPlan,
  aliases = names,
  imported = [],
  alerts = {},
} = {}) {
  return {
    displayName: who,
    target: plan.target ? Number(plan.target.slice(0, 4)) * 12 + Number(plan.target.slice(5)) - 1 : null,
    cards: cards.map((series, i) => ({
      id: i + 1,
      name: aliases[i],
      payment: pence(plan.amounts[i]),
      ...alerts[i + 1],
      rows: series.slice(0, imported.includes(i) ? 7 : 6).map((_, j) => sampleRow(i, j)),
    })),
  };
}

export const label = (i) => months[i] + ' ' + (i === 6 ? '2027' : '2026');
export function combined(month) {
  return Object.fromEntries(
    ['opening', 'closing', 'paid', 'spent', 'charges', 'minimum'].map((key) => [
      key,
      cards.reduce((n, card) => n + pence(card[month][key]), 0) / 100,
    ]),
  );
}
// Combined comparisons always need a statement from every card.
export function availableMonth(imported, focus, requested = 6) {
  const ready = focus === -1 ? imported.length === cards.length : imported.includes(focus);
  return Math.min(requested, ready ? 6 : 5);
}
export function useCheck(used, card, month) {
  const code = card * months.length + month;
  if (used.includes(code)) return used;
  return used.length < allowance ? [...used, code] : null;
}
export function simulate(rows, amounts, month) {
  const plans = rows.map((row, i) => projectPayoff(row.closing, row.rate, amounts[i]));
  if (plans.some((p) => p.status !== 'complete')) return null;
  const length = Math.max(...plans.map((p) => p.months));
  const finish = new Date(2026, 6 + month + length, 1);
  return {
    plans,
    months: length,
    finish: finish.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
    finishIndex: finish.getFullYear() * 12 + finish.getMonth(),
    interest: plans.reduce((n, p) => n + pence(p.interest), 0) / 100,
    balances: Array.from(
      { length: length + 1 },
      (_, i) => plans.reduce((n, p) => n + pence(p.balances[i] ?? 0), 0) / 100,
    ),
  };
}
