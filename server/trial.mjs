import { projectionLimit, monthlyInterestRate } from '../public/payoff.mjs';
import { forecast, toPence, cardName } from '../app/saved-plan.mjs';
import { normalise } from './security.mjs';

export function trialOwner(env) {
  if (env.VERCEL_ENV !== 'preview' || env.VERCEL_GIT_COMMIT_REF !== 'preview/statement-check-02a')
    return null;
  return normalise(env.SC_TRIAL_OWNER);
}

// Read the vault after checking the visit. Ignore client balances, rates and account IDs.
export function trial(cards, ids, amount, today) {
  if (!Array.isArray(ids) || ids.length < 2 || ids.length > cards.length || new Set(ids).size !== ids.length)
    return { error: 'Select at least two different cards.' };
  const selected = cards.filter((c) => ids.includes(c.id));
  if (selected.length !== ids.length) return { error: 'Check the selected cards.' };
  const inputs = [];
  let minimum = 0;
  for (const card of selected) {
    const row = card.rows.at(-1);
    if (row.month !== selected[0].rows.at(-1).month)
      return { error: 'Choose cards with latest statements from the same month.' };
    if (!row.rateCheck)
      return { error: 'Reopen the latest PDF for ' + cardName(card) + ' on its own to check the rates.' };
    if (
      row.planType !== 1 ||
      !row.minimum ||
      !row.purchaseRate ||
      row.minimum > row.balance ||
      forecast(card, row.balance, today).reason
    )
      return {
        error:
          cardName(card) +
          ' needs a current statement with a positive balance, minimum and one standard purchase rate.',
      };
    minimum += row.minimum;
    inputs.push({
      label: cardName(card),
      balance: { value: row.balance / 100 },
      minimum: { value: row.minimum / 100 },
      rate: { value: row.purchaseRate / 10000, basis: row.rateBasis === 2 ? 'effective' : 'simple' },
    });
  }
  const budget = typeof amount === 'string' && toPence(amount);
  if (!budget || budget < minimum)
    return { error: 'Enter a budget covering the combined statement minimums.' };
  return {
    outcomes: ['snowball', 'avalanche'].map((method) => {
      const { months, interest, debts } = compareRepayments(inputs, budget / 100, method);
      return {
        method,
        months,
        interest,
        debts: debts?.map(({ label, firstPayment, cleared }) => ({ label, firstPayment, cleared })),
      };
    }),
  };
}

const pence = (amount) => Math.round(amount * 100);
export function compareRepayments(cards, budget, method) {
  const monthlyBudget = pence(budget);
  const debts = cards.map((card) => ({
    balance: pence(card.balance.value),
    minimum: pence(card.minimum.value),
    rate: monthlyInterestRate(card.rate.value, card.rate.basis),
    label: card.label,
    cleared: 0,
    firstPayment: 0,
  }));
  const minimum = debts.reduce((sum, debt) => sum + debt.minimum, 0);
  if (monthlyBudget < minimum) return { shortfall: (minimum - monthlyBudget) / 100 };
  let interest = 0;
  for (let month = 1; month <= projectionLimit; month++) {
    let available = monthlyBudget;
    const active = debts.filter((debt) => debt.balance > 0);
    for (const debt of active) {
      const charge = Math.round(debt.balance * debt.rate);
      debt.balance += charge;
      interest += charge;
    }
    active.sort(
      method === 'avalanche'
        ? (a, b) => b.rate - a.rate || a.balance - b.balance
        : (a, b) => a.balance - b.balance || b.rate - a.rate,
    );
    for (const debt of active) {
      const payment = Math.min(debt.balance, debt.minimum);
      debt.balance -= payment;
      available -= payment;
      if (month === 1) debt.firstPayment = payment;
    }
    for (const debt of active) {
      const extra = Math.min(debt.balance, available);
      debt.balance -= extra;
      available -= extra;
      if (month === 1) debt.firstPayment += extra;
      if (debt.balance === 0) debt.cleared = month;
    }
    if (debts.every((debt) => debt.cleared)) return { months: month, interest: interest / 100, debts };
  }
  return { months: null };
}
