import { summarise } from './history.mjs';
import { statementFacts } from './card-facts.mjs';
import { statementView } from './statement-view.mjs';
import { forecast, monthName, paymentError, pounds, toPence } from './saved-plan.mjs';
import { dayLabel, todayUK } from './reminders.mjs';

// Both tiers forecast from the same verified monthly figures. The full report
// (including page references) stays in this tab, outside the saved card model.
export function freeStatement(report, today = todayUK()) {
  const summary = summarise(report);
  const facts = statementFacts(report);
  const movement = statementView(report);
  const issue =
    !summary || report.conflicts.length
      ? 'Check the date, balance and any conflicting figures in your statement details.'
      : summary.balance <= 0
        ? 'There is no positive balance to model on this statement.'
        : !summary.minimum || summary.purchaseRate == null || summary.minimum > summary.balance
          ? 'We need a statement minimum and one purchase rate to compare payments.'
          : null;
  const card = { id: 1, rows: [summary] };
  const trial = issue ? null : forecast(card, summary.balance, today);
  const unavailable = issue || trial?.reason;
  function estimate(value) {
    if (unavailable) return null;
    const amount = toPence(String(value));
    if (paymentError(summary, amount)) return null;
    const plan = forecast(card, amount, today);
    return plan.reason ? null : { ...plan, finish: monthName(plan.finish) };
  }
  const paid = movement?.paid ?? pounds(summary?.paymentsReceived);
  const extra = movement
    ? Math.round(
        (movement.closing + movement.paid - movement.opening - movement.spent - movement.charges) * 100,
      )
    : null;
  return {
    period: summary ? monthName(summary.month) : facts.period || 'Date unavailable',
    facts,
    movement,
    unavailable,
    estimate,
    row: {
      ...movement,
      fees: pounds(extra),
      otherCharges: extra !== summary?.fees,
      due: summary?.dueDay != null ? dayLabel(summary.dueDay) : movement?.due,
      closing: facts.balance,
      minimum: movement?.minimum ?? pounds(summary?.minimum),
      paid,
      rate: summary?.purchaseRate == null ? null : summary.purchaseRate / 10000,
    },
    start: '',
    lastPayment: estimate(paid) ? String(paid) : null,
  };
}
