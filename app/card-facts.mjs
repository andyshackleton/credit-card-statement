// Use the statement balance for utilisation. The issuer's available credit
// can differ, for instance when there are pending authorisations.
export function utilisation(balance, limit) {
  if (!Number.isFinite(balance) || !Number.isFinite(limit) || limit <= 0) return null;
  const used = Math.max(0, balance);
  const remaining = Math.round((limit - used) * 100) / 100;
  return { used, percent: (100 * used) / limit, remaining };
}

export function purchaseRate(rates = []) {
  const purchases = rates.filter((r) => r.label === 'Purchases' && r.basis !== 'APR');
  return purchases.length === 1 ? purchases[0] : null;
}

export function statementFacts({ metrics, rates, conflicts }) {
  return {
    balance: metrics.balance?.value,
    limit: metrics.creditLimit?.value,
    available: metrics.availableCredit?.derived ? null : metrics.availableCredit?.value,
    availableConflict: conflicts.includes('availableCredit'),
    interest: metrics.interest?.value,
    rates: rates.filter((r) => r.label !== 'Default fees'),
    promoEnd: metrics.promoEnd?.value,
    period: metrics.statementDate?.value,
  };
}

export function savedFacts(row) {
  return {
    balance: (row.usedBalance ?? row.balance) / 100,
    limit: row.creditLimit == null ? null : row.creditLimit / 100,
    interest: row.interest == null ? null : row.interest / 100,
    rates:
      row.purchaseRate == null
        ? []
        : [
            {
              label: 'Purchases',
              value: row.purchaseRate / 10000,
              basis: row.rateBasis === 1 ? 'simple' : row.rateBasis === 2 ? 'effective' : undefined,
            },
          ],
  };
}
