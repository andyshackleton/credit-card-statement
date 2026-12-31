export const labels = {
  balance: 'Statement balance',
  previousBalance: 'Previous balance',
  paymentsReceived: 'Payments received',
  groupedCharges: 'New transactions, fees and charges',
  creditLimit: 'Credit limit',
  availableCredit: 'Available to spend',
  estimatedInterest: 'Next month’s estimated interest',
  interest: 'Interest charged',
  fees: 'Fees charged',
  minimum: 'Minimum payment',
  due: 'Payment due date',
  statementDate: 'Statement date',
  promoEnd: 'Promotional rate ends',
};
import { monthlyInterestRate, paymentForMonths, projectPayoff } from '../public/payoff.mjs';

// Only export the first statement. Card labels and duplicate detection hashes stay in memory.
export function exportData(data, sample, type) {
  const { comparison, ...report } = data;
  if (type === 'json') return JSON.stringify({ sample, ...report }, null, 2);
  const rows = [['Field', 'Value', 'Unit', 'PDF page']];
  for (const [key, field] of Object.entries(report.metrics))
    if (field)
      rows.push([labels[key], field.value, typeof field.value === 'number' ? 'GBP' : '', field.page ?? '']);
  for (const item of report.balanceBreakdown ?? [])
    rows.push(['Balance breakdown — ' + item.label, item.value, 'GBP', item.page]);
  for (const rate of report.rates)
    rows.push([
      rate.label,
      rate.value,
      rate.basis ? '% per year (' + rate.basis + ')' : '% per year',
      rate.page,
    ]);
  return rows
    .map((row) => row.map((value) => '"' + String(value).replaceAll('"', '""') + '"').join(','))
    .join('\r\n');
}

export function purchaseSchedule(amount, rate) {
  const payment = paymentForMonths(amount, rate.value, 12, rate.basis);
  const plan = projectPayoff(amount, rate.value, payment, rate.basis);
  const monthly = monthlyInterestRate(rate.value, rate.basis);
  const rows = plan.balances.slice(1).map((remaining, index) => {
    const opening = Math.round(plan.balances[index] * 100);
    const interest = Math.round(opening * monthly);
    return {
      paid: (opening + interest - Math.round(remaining * 100)) / 100,
      interest: interest / 100,
      remaining,
    };
  });
  return { rows, payment, interest: plan.interest, total: plan.total };
}
export function defaultBudget(reports) {
  const sum = (fn) => reports.reduce((acc, r) => acc + Math.round((fn(r) ?? 0) * 100), 0);
  const minimum = sum((r) => r.metrics.minimum?.value);
  const recent = sum((r) => r.payment?.value);
  const useRecent = reports.every((r) => r.payment?.value > 0) && recent >= minimum;
  return { amount: (useRecent ? recent : minimum) / 100, useRecent };
}
