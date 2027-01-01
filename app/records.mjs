import { futureRow, todayUK, validLead } from './reminders.mjs';
import { combine } from './history.mjs';

export function cleanRows(input, today = todayUK()) {
  if (!Array.isArray(input) || input.length === 0 || input.length > 600)
    throw Error('Choose between one and 600 statement months.');
  const rows = combine([], input);
  if (rows.some((row) => futureRow(row, today)))
    throw Error('Choose a statement dated today or earlier. This statement is dated in the future.');
  return rows;
}
export function cardNumber(value) {
  if (!Number.isInteger(value) || value < 1 || value > 20) throw Error('Choose a card from 1 to 20.');
  return value;
}
export function nickname(name) {
  if (typeof name !== 'string' || name.length > 22 || (name && !/^[\p{L}][\p{L} '’.-]*$/u.test(name)))
    throw Error('Choose a nickname with up to 22 letters and no numbers.');
  return name.trim();
}
export function historyChange(cards, op, today = todayUK()) {
  if (op.action === 'import' && op.groups !== undefined) {
    const groups = op.groups;
    if (
      !Array.isArray(groups) ||
      groups.length < 1 ||
      groups.length > 20 ||
      new Set(groups.map((g) => cardNumber(g.card))).size !== groups.length
    )
      throw Error('Check the selected cards.');
    // Validate the entire change before the single versioned save. Do not
    // allow nested operations or arbitrary fields on an imported group.
    return groups.reduce(
      (state, { card, rows, name }) => historyChange(state, { action: 'import', card, rows, name }, today),
      cards,
    );
  }
  if (op.action === 'plan' || op.action === 'names') {
    const entries = op.entries;
    if (
      !Array.isArray(entries) ||
      entries.length !== cards.length ||
      new Set(entries.map((e) => cardNumber(e.id))).size !== cards.length
    )
      throw Error('Check your saved cards.');
    const updated = cards.map((c) => {
      const entry = entries.find((e) => e.id === c.id);
      if (!entry) throw Error('Check your saved cards.');
      if (op.action === 'names') return { ...c, name: nickname(entry.name) };
      const payment = entry.payment;
      if (payment !== null && (!Number.isSafeInteger(payment) || payment <= 0 || payment > 1e12))
        throw Error('Check your monthly amount.');
      return { ...c, payment };
    });
    const names = updated.map((c) => c.name?.toLowerCase()).filter(Boolean);
    if (new Set(names).size !== names.length) throw Error('Choose a different nickname for each card.');
    return updated;
  }
  const id = cardNumber(op.card);
  const current = cards.find((c) => c.id === id);
  if (op.action === 'reminder') {
    if (!current || !validLead(op.days))
      throw Error('Choose a saved card and a reminder between 1 and 30 days, or switch it off.');
    const emailAlert = op.emailAlert === undefined ? !!current.emailAlert && !!op.days : op.emailAlert;
    const dueAlert = op.dueAlert === undefined ? !!current.dueAlert && emailAlert : op.dueAlert;
    if (
      typeof emailAlert !== 'boolean' ||
      typeof dueAlert !== 'boolean' ||
      (emailAlert && !op.days) ||
      (dueAlert && !emailAlert)
    )
      throw Error('Check your email reminder settings.');
    return cards.map((c) => (c.id === id ? { ...c, alertDays: op.days, emailAlert, dueAlert } : c));
  }
  if (op.action === 'remove') {
    if (!current) throw Error('This card has already been removed.');
    return cards.filter((c) => c.id !== id);
  }
  let rows,
    payment = current?.payment ?? null;
  let name;
  if (op.action === 'import') {
    // Revalidate against the versioned vault. A batch never replaces a saved month.
    rows = combine(current?.rows ?? [], cleanRows(op.rows, today));
    if (!current && op.name) {
      name = nickname(op.name);
      if (cards.some((c) => c.name?.toLowerCase() === name.toLowerCase()))
        throw Error('Choose a different nickname for each card.');
    }
  } else if (op.action === 'add') {
    rows = combine(current?.rows ?? [], cleanRows([op.row], today), true);
  } else if (op.action === 'edit' && current) {
    rows = cleanRows(op.rows, today);
    payment = op.payment;
    if (payment !== null && (!Number.isSafeInteger(payment) || payment <= 0 || payment > 1e12))
      throw Error('Check your monthly amount.');
  } else throw Error('Choose an existing card.');
  if (rows.length > 600) throw Error('This card has reached the preview limit.');
  // No PDF content, account numbers, free text from the statement or parser metadata.
  return [
    ...cards.filter((c) => c.id !== id),
    { ...current, id, rows, payment, ...(name ? { name } : {}) },
  ].sort((a, b) => a.id - b.id);
}
export function totals(cards) {
  if (!cards.length) return [];
  return cards[0].rows.flatMap((row) => {
    const entries = cards.map((c) => c.rows.find((r) => r.month === row.month));
    if (entries.some((r) => !r)) return [];
    const sum = { month: row.month };
    for (const k of ['balance', 'previousBalance', 'spending', 'fees', 'interest', 'paymentsReceived']) {
      sum[k] = entries.some((r) => r[k] == null) ? null : entries.reduce((v, r) => v + r[k], 0);
    }
    if (entries.every((r) => r.creditLimit > 0)) {
      sum.creditLimit = entries.reduce((total, r) => total + r.creditLimit, 0);
      // A credit balance on one card does not reduce the usage of another.
      sum.usedBalance = entries.reduce((total, r) => total + Math.max(0, r.balance), 0);
    }
    return [sum];
  });
}
