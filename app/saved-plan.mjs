import { projectPayoff, monthlyInterestRate } from '../public/payoff.mjs';
import { todayUK } from './reminders.mjs';

export function mixedRates(report) {
  const rates = report.rates?.filter((r) => r.label !== 'Default fees') ?? [];
  return Boolean(
    report.comparison?.promotional ||
      report.metrics.promoEnd ||
      report.conflicts.includes('rates') ||
      report.conflicts.includes('promoEnd') ||
      rates.some(
        (r) => monthlyInterestRate(r.value, r.basis) !== monthlyInterestRate(rates[0].value, rates[0].basis),
      ),
  );
}

export const cardName = (card) => card.name || 'Card ' + card.id;
export const monthName = (key) =>
  new Date(Math.floor(key / 12), key % 12, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
export const pounds = (amount) => (amount == null ? null : amount / 100);
export const toPence = (value) =>
  /^\d{1,11}(\.\d{1,2})?$/.test(value) ? Math.round(Number(value) * 100) : null;

export function paymentError(row, amount) {
  if (!(amount > 0) || amount > row.balance)
    return 'Enter a positive amount up to the statement balance, with at most two decimal places.';
  if (amount < row.minimum) return 'This is below the statement minimum.';
  return '';
}

// Always use the newest statement for each card. Never align different months by silently discarding newer data.
export function forecast(card, amount, today = todayUK(), assumption = {}) {
  const row = card.rows.at(-1);
  const result = { id: card.id, month: row.month, amount };
  const stop = (reason) => ({ ...result, reason });
  if (row.balance <= 0) return stop('No balance to repay on this statement.');
  if (row.planType === 2)
    return stop('Multiple, promotional or conflicting rates. A single-rate estimate would be unreliable.');
  const end = Date.UTC(Math.floor(row.month / 12), (row.month % 12) + 1, 0) / 86400000;
  const issued = row.issued ? end - new Date(end * 86400000).getUTCDate() + row.issued : end;
  if ((row.dueDay != null && row.dueDay < today) || today - issued > 45)
    return stop('This statement is out of date. Add a recent statement for an estimate.');
  const rate =
    row.purchaseRate ??
    (/^\d{1,2}(\.\d{1,4})?$/.test(assumption.rate) ? Math.round(Number(assumption.rate) * 10000) : null);
  const minimum = row.minimum ?? toPence(assumption.minimum);
  if ((!row.planType || row.purchaseRate == null || !row.minimum) && !assumption.single)
    return { ...stop('Check the assumptions for this statement.'), needsCheck: true };
  if (rate == null || !(minimum > 0) || minimum > row.balance)
    return { ...stop('Check the annual rate and minimum payment.'), needsCheck: true };
  const invalid = paymentError({ ...row, minimum }, amount);
  if (invalid) return stop(invalid);
  const plan = projectPayoff(
    pounds(row.balance),
    rate / 10000,
    pounds(amount),
    row.rateBasis === 2 ? 'effective' : 'simple',
  );
  if (plan.status !== 'complete')
    return stop(
      plan.status === 'no-progress'
        ? 'This amount would not reduce the balance.'
        : 'This estimate exceeds 50 years.',
    );
  return { ...result, ...plan, finish: row.month + plan.months };
}

export function combinedPlan(results) {
  if (!results.length || results.some((r) => r.reason || r.month !== results[0].month)) return null;
  const months = Math.max(...results.map((r) => r.months));
  const sum = (fn) => results.reduce((total, r) => total + Math.round(fn(r) * 100), 0) / 100;
  return {
    months,
    finish: results[0].month + months,
    interest: sum((r) => r.interest),
    payment: sum((r) => pounds(r.amount)),
    balances: Array.from({ length: months + 1 }, (_, i) => sum((r) => r.balances[i] ?? 0)),
  };
}
