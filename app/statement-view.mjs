// Keep "new spending" separate from grouped charges. Only display a bridge
// between balances when the parser has reconciled every penny.
const rounded = (value) => Math.round(value * 100) / 100;
export function statementView(data) {
  const rows = data.balanceBreakdown;
  const amount = (label) => rows?.find((row) => row.label === label)?.value;
  const purchases = amount('New spending');
  const opening = amount('Previous balance');
  const closing = amount('Statement balance');
  const payment = amount('Payments received');
  if (!rows || data.conflicts.length || ![opening, closing, payment].every(Number.isFinite)) return null;
  const paid = -payment;
  const added = rounded(closing + paid - opening);
  if (Math.min(opening, closing, paid, added) < 0) return null;
  const spent = purchases == null ? null : rounded(purchases + (amount('Refunds') ?? 0));
  const charges = data.metrics.interest?.value ?? null;
  // A grouped total cannot tell us the split between purchases and charges.
  if (spent == null || spent < 0 || charges == null || charges < 0 || rounded(spent + charges) > added)
    return null;
  return {
    opening,
    closing,
    paid,
    spent,
    charges,
    minimum: data.metrics.minimum?.value,
    due: data.metrics.due?.value,
  };
}
export function balanceSteps(row) {
  const { opening, closing, paid } = row;
  const peak = rounded(closing + paid);
  const added = rounded(peak - opening);
  return [
    {
      label: 'Opening',
      value: opening,
      from: 0,
      to: opening,
      description: 'Your balance at the start of the statement.',
    },
    {
      label: 'Added',
      value: added,
      from: opening,
      to: peak,
      description: 'Spending after refunds, interest and any other charges.',
    },
    {
      label: 'Paid',
      value: -paid,
      from: peak,
      to: closing,
      description: 'Payments credited to your account this month.',
    },
    {
      label: 'Closing',
      value: closing,
      from: 0,
      to: closing,
      description: 'Your balance at the end of the statement.',
    },
  ];
}

// Saved statements use pence. Only draw the same balance bridge as a fresh
// report if the full movement reconciles, including fees and refunds.
export function savedStatementView(row) {
  if (!row) return null;
  const { previousBalance, spending, interest, fees, paymentsReceived, balance, minimum } = row;
  if (
    ![previousBalance, spending, interest, fees, paymentsReceived, balance].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    previousBalance + spending + interest + fees - paymentsReceived !== balance
  )
    return null;
  return {
    opening: previousBalance / 100,
    spent: spending / 100,
    charges: interest / 100,
    paid: paymentsReceived / 100,
    closing: balance / 100,
    minimum: minimum == null ? null : minimum / 100,
  };
}
