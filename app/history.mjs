import { mixedRates } from './saved-plan.mjs';
import { statementDay } from '../public/payoff.mjs';

import { paymentDay, validDue } from './reminders.mjs';
import { purchaseRate } from './card-facts.mjs';

// Monetary figures are integer pence. Store a rate to four decimal places
// as an integer and only an enumerated basis. Older summaries omit these.
const optional = ['creditLimit', 'purchaseRate', 'rateBasis', 'dueDay', 'minimum', 'planType', 'issued'];
const fields = ['previousBalance', 'balance', 'interest', 'fees', 'paymentsReceived', 'spending'];
const validAmount = (value) => Number.isSafeInteger(value) && Math.abs(value) <= 1e12;
export const monthLabel = (key) =>
  new Date(Math.floor(key / 12), key % 12, 1).toLocaleDateString('en-GB', {
    month: 'short',
    year: 'numeric',
  });
export function summarise(report) {
  const date = statementDay(report.metrics.statementDate?.value);
  if (
    !date ||
    !report.metrics.balance ||
    report.conflicts.some((k) => ['balance', 'statementDate'].includes(k))
  )
    return null;
  const row = { month: date.getFullYear() * 12 + date.getMonth() };
  for (const key of fields) {
    const raw = report.metrics[key]?.value;
    row[key] = raw == null ? null : Math.round(raw * 100);
    if (row[key] !== null && !validAmount(row[key])) return null;
  }
  const spend = report.balanceBreakdown?.find((line) => line.label === 'New spending');
  const refund = report.balanceBreakdown?.find((line) => line.label === 'Refunds');
  if (spend) row.spending = Math.round(spend.value * 100) + Math.round((refund?.value ?? 0) * 100);
  row.issued = date.getDate();
  // Older summaries don't include the additional rate checks. PDFs are never stored.
  row.rateCheck = 1;
  row.planType = mixedRates(report) ? 2 : 1;
  const minimum = Math.round(report.metrics.minimum?.value * 100);
  if (!report.conflicts.includes('minimum') && validAmount(minimum) && minimum > 0) row.minimum = minimum;
  const dueDay = paymentDay(report, date);
  if (dueDay != null) row.dueDay = dueDay;
  const limit = Math.round(report.metrics.creditLimit?.value * 100);
  if (validAmount(limit) && limit > 0) row.creditLimit = limit;
  const rate = purchaseRate(report.rates);
  if (rate) {
    row.purchaseRate = Math.round(rate.value * 10000);
    if (rate.basis === 'simple') row.rateBasis = 1;
    if (rate.basis === 'effective') row.rateBasis = 2;
  }
  return row;
}
function clean(row) {
  if (!Number.isInteger(row.month) || row.month < 24000 || row.month >= 25200 || !validAmount(row.balance))
    throw Error('Invalid statement month or balance.');
  const item = { month: row.month };
  for (const k of fields) {
    if (row[k] !== null && !validAmount(row[k])) throw Error('Invalid monthly figure.');
    item[k] = row[k];
  }
  if (row.issued != null) {
    if (
      !Number.isInteger(row.issued) ||
      row.issued < 1 ||
      row.issued > new Date(Math.floor(row.month / 12), (row.month % 12) + 1, 0).getDate()
    )
      throw Error('Invalid statement date.');
    item.issued = row.issued;
  }
  if (row.planType != null) {
    if (![1, 2].includes(row.planType)) throw Error('Invalid rate information.');
    item.planType = row.planType;
  }
  if (row.rateCheck != null) {
    if (row.rateCheck !== 1 || !item.planType) throw Error('Invalid rate check.');
    item.rateCheck = 1;
  }
  if (row.minimum != null) {
    if (!validAmount(row.minimum) || row.minimum <= 0) throw Error('Invalid minimum.');
    item.minimum = row.minimum;
  }
  if (row.dueDay != null) {
    if (!validDue(row.dueDay, row.month) || row.balance <= 0) throw Error('Invalid payment date.');
    item.dueDay = row.dueDay;
  }
  if (row.creditLimit != null) {
    if (!validAmount(row.creditLimit) || row.creditLimit <= 0) throw Error('Invalid credit limit.');
    item.creditLimit = row.creditLimit;
  }
  if (row.purchaseRate != null) {
    if (!Number.isInteger(row.purchaseRate) || row.purchaseRate < 0 || row.purchaseRate >= 1000000)
      throw Error('Invalid purchase rate.');
    item.purchaseRate = row.purchaseRate;
  }
  if (row.rateBasis != null) {
    if (item.purchaseRate == null || ![1, 2].includes(row.rateBasis)) throw Error('Invalid rate basis.');
    item.rateBasis = row.rateBasis;
  }
  return item;
}
export function combine(rows, incoming, restore = false) {
  const byMonth = new Map(rows.map((r) => [r.month, clean(r)]));
  for (const item of incoming) {
    const row = clean(item),
      prior = byMonth.get(row.month);
    if (prior) {
      if (
        restore &&
        fields.every((k) => row[k] === prior[k]) &&
        optional.every(
          (k) =>
            row[k] == null ||
            prior[k] == null ||
            row[k] === prior[k] ||
            (k === 'planType' && row.planType === 2 && row.rateCheck === 1),
        )
      ) {
        // Reopening a matching older statement can fill previously missing details.
        byMonth.set(row.month, { ...prior, ...row });
        continue;
      }
      throw Error(monthLabel(row.month) + ' is already in this history. Each month can appear only once.');
    }
    byMonth.set(row.month, row);
  }
  const result = [...byMonth.values()].sort((a, b) => a.month - b.month);
  for (let i = 1; i < result.length; i++) {
    const a = result[i - 1],
      b = result[i];
    if (b.month === a.month + 1 && b.previousBalance != null && b.previousBalance !== a.balance)
      throw Error(
        'The closing balance for ' +
          monthLabel(a.month) +
          ' doesn’t match the next opening balance. Check both PDFs are for the same card.',
      );
  }
  return result;
}
export function totalFor(rows, key) {
  return rows.every((r) => r[key] != null) ? rows.reduce((sum, r) => sum + r[key], 0) / 100 : null;
}
export const maxFileBytes = 512 * 1024;
const encoder = new TextEncoder();
const header = encoder.encode('SCPLUS01');
async function fileKey(password, salt) {
  if (password.trim().length < 12) throw Error('Use at least 12 characters.');
  const base = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
function payload(rows, payment) {
  if (
    !Array.isArray(rows) ||
    rows.length === 0 ||
    rows.length > 1200 ||
    !(payment === null || (validAmount(payment) && payment > 0))
  )
    throw Error('Invalid history.');
  return { rows: combine([], rows), payment };
}
export async function protect(rows, payment, password) {
  const bytes = encoder.encode(JSON.stringify(payload(rows, payment)));
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: header },
    await fileKey(password, salt),
    bytes,
  );
  return new Uint8Array([...header, ...salt, ...iv, ...new Uint8Array(encrypted)]);
}
export async function unlock(bytes, password) {
  if (bytes.length < 52 || bytes.length > maxFileBytes || !header.every((v, i) => bytes[i] === v))
    throw Error('Choose a Statement Check .scplus history file.');
  try {
    const key = await fileKey(password, bytes.slice(8, 24));
    const raw = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(24, 36), additionalData: header },
      key,
      bytes.slice(36),
    );
    const data = JSON.parse(new TextDecoder().decode(raw));
    return payload(data.rows, data.payment);
  } catch {
    throw Error('Unable to open this history. Check the password and file.');
  }
}
