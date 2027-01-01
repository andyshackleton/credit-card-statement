import { test } from 'node:test';
import assert from 'node:assert/strict';
import { example } from '../app/sample.mjs';
import { summarise, combine } from '../app/history.mjs';
import { historyChange } from '../app/records.mjs';
import { calendarReminder, paymentAlerts, todayUK, dayLabel } from '../app/reminders.mjs';

const row = summarise(example);
const cards = [{ id: 1, rows: [row], payment: null }];
const set = (days) => historyChange(cards, { action: 'reminder', card: 1, days });
test('lead times start on the selected UK calendar day, including today, and stop afterwards', () => {
  const due = row.dueDay;
  // A 30-day lead needs a statement already issued on 26 December.
  const show = (days, delta) =>
    paymentAlerts([{ ...set(days)[0], rows: [{ ...row, issued: 20 }] }], due - delta)[0].active;
  assert.equal(paymentAlerts(set(30), due - 30)[0].due, null);
  assert.equal(paymentAlerts(set(30), due - 25)[0].active, true);
  assert.equal(dayLabel(due), '25 Jan 2027');
  assert.equal(paymentAlerts(cards, due - 3)[0].active, true);
  for (const lead of [1, 3, 8, 30]) {
    assert.equal(show(lead, lead + 1), false);
    assert.equal(show(lead, lead), true);
    assert.equal(show(lead, 0), true);
    assert.equal(show(lead, -1), false);
  }
  assert.equal(show(0, 0), false);
  assert.equal(todayUK(new Date('2027-03-28T23:01:00Z')), Date.UTC(2027, 2, 29) / 86400000);
  assert.equal(todayUK(new Date('2027-10-31T23:01:00Z')), Date.UTC(2027, 9, 31) / 86400000);
});
test('old history, ambiguous dates, impossible dates and non-payable statements never create a guessed reminder', () => {
  const { dueDay, ...old } = row;
  assert.equal(paymentAlerts([{ id: 1, rows: [old] }], dueDay - 1)[0].active, false);
  assert.deepEqual(combine([old], [row], true), [row]);
  assert.throws(() => combine([], [{ ...row, dueDay: 'Friday' }]));
  const date = (due, patch = {}) =>
    summarise({ ...example, metrics: { ...example.metrics, due, ...patch } }).dueDay;
  for (const value of ['32 January 2027', '30 December 2026', '9 September 2027'])
    assert.equal(date({ value }), undefined);
  assert.equal(date(null), undefined);
  assert.equal(date(example.metrics.due, { balance: { value: 0 } }), undefined);
  assert.equal(date(example.metrics.due, { minimum: { value: 0 } }), undefined);
  assert.equal(summarise({ ...example, conflicts: ['due'] }).dueDay, undefined);
});
test('per-card timing survives uploads and edits, rejects malformed values and never carries to a deleted card', () => {
  for (const days of [-1, 31, 2.5, null, '4', true]) assert.throws(() => set(days));
  const a = historyChange(set(8), { action: 'add', card: 1, row });
  assert.equal(a[0].alertDays, 8);
  const b = historyChange(set(0), { action: 'edit', card: 1, rows: [row], payment: 400 });
  assert.equal(b[0].alertDays, 0);
  assert.deepEqual(historyChange(a, { action: 'remove', card: 1 }), []);
  const other = { id: 2, rows: [{ ...row, dueDay: row.dueDay - 1 }] };
  const alerts = paymentAlerts([...set(0), other], row.dueDay - 2);
  assert.deepEqual(
    alerts.map((a) => [a.id, a.active]),
    [
      [2, true],
      [1, false],
    ],
  );
});

test('the next enabled alert opens first even when another payment is due sooner', () => {
  const other = { id: 2, alertDays: 12, rows: [{ ...row, dueDay: row.dueDay + 2 }] };
  assert.equal(paymentAlerts([...cards, other], row.dueDay - 15)[0].id, 2);
  assert.equal(paymentAlerts([...cards, other], row.dueDay - 1)[0].id, 1);
});
test('calendar export stays at 9 am UK across clock changes, with no personal data or expired alarms', () => {
  const due = Date.UTC(2027, 2, 29) / 86400000;
  const card = { id: 1, name: 'Sensitive name', due, days: 3, balance: 123456 };
  const now = Date.UTC(2027, 2, 24);
  const file = calendarReminder(card, false, now);
  assert.ok(file.includes('DTSTART:20270329T080000Z\r\n'));
  assert.ok(file.includes('TRIGGER;VALUE=DATE-TIME:20270326T090000Z\r\n'));
  assert.ok(file.endsWith('END:VCALENDAR\r\n'));
  assert.doesNotMatch(file, /Sensitive name|123456/);
  assert.match(calendarReminder(card, true, now), /SUMMARY:Sample payment due/);
  assert.equal(calendarReminder({ ...card, days: 0 }, false, now), null);
  assert.equal(calendarReminder({ ...card, due: null }, false, now), null);
  assert.equal(calendarReminder(card, false, Date.UTC(2027, 2, 26, 9)), null);
  const autumn = calendarReminder({ ...card, due: Date.UTC(2027, 10, 1) / 86400000 }, false, now);
  assert.match(autumn, /TRIGGER;VALUE=DATE-TIME:20271029T080000Z/);
  assert.match(autumn, /DTSTART:20271101T090000Z/);
});
