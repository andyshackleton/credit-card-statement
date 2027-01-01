import { defaultLead } from './reminders.mjs';

// Whitelist customer fields. Never serialise a profile, session, or raw gateway result.
const pounds = (n) => (n == null ? null : n / 100);
const period = (n) => (n == null ? null : Math.floor(n / 12) + '-' + String((n % 12) + 1).padStart(2, '0'));
function statement(row) {
  return {
    month: period(row.month),
    statementDate: row.issued ? period(row.month) + '-' + String(row.issued).padStart(2, '0') : null,
    dueDate: row.dueDay == null ? null : new Date(row.dueDay * 86400000).toISOString().slice(0, 10),
    openingBalance: pounds(row.previousBalance),
    closingBalance: pounds(row.balance),
    netSpending: pounds(row.spending),
    interest: pounds(row.interest),
    fees: pounds(row.fees),
    payments: pounds(row.paymentsReceived),
    minimumPayment: pounds(row.minimum),
    creditLimit: pounds(row.creditLimit),
    purchaseRatePercent: row.purchaseRate == null ? null : row.purchaseRate / 10000,
    rateBasis: [null, 'simple', 'effective'][row.rateBasis] ?? null,
    rateModel: [null, 'single', 'mixed'][row.planType] ?? null,
  };
}
export function dataCopy({ plus, lastVerifiedAt, inactiveAt, freeUsage, reminders }, history = []) {
  const account = {
    service: 'Statement Check',
    exportedAt: new Date().toISOString(),
    plan: plus ? 'Plus' : 'Free',
    lastVerifiedAt,
    inactiveAt,
    freeUsage: freeUsage ?? null,
  };
  if (!plus) return account;
  const cards = Array.isArray(history) ? history : history.cards;
  return {
    ...account,
    currency: 'GBP',
    displayName: history.displayName ?? null,
    targetMonth: period(history.target),
    reminderEmail: history.email ?? null,
    reminderDeliveries: reminders ?? [],
    cards: cards.map((c) => ({
      card: c.id,
      nickname: c.name ?? null,
      monthlyPayment: pounds(c.payment),
      reminderDaysBefore: c.alertDays ?? defaultLead,
      emailReminders: !!c.emailAlert,
      dueDateReminder: !!c.dueAlert,
      statements: c.rows.map(statement),
    })),
  };
}
