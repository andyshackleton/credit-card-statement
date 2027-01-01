import { statementDay } from '../public/payoff.mjs';

const msPerDay = 86400000;
const ukDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const shortDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
export const defaultLead = 3;
export const validLead = (days) => Number.isInteger(days) && days >= 0 && days <= 30;

// Day numbers represent civil dates, independent of the browser's time zone and clock changes.
export const dayNumber = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / msPerDay;
export function todayUK(now = new Date()) {
  const [d, m, y] = ukDate.format(now).split('/').map(Number);
  return Date.UTC(y, m - 1, d) / msPerDay;
}
// Only the issue date is constrained. The payment deadline is normally in the future.
export function futureRow(row, today = todayUK()) {
  const issued = Date.UTC(Math.floor(row.month / 12), row.month % 12, row.issued ?? 1) / msPerDay;
  return issued > today;
}

export const dayLabel = (day) => shortDate.format(day * msPerDay);

export function validDue(day, month) {
  const start = Date.UTC(Math.floor(month / 12), month % 12, 1) / msPerDay;
  return Number.isInteger(day) && day >= start && day < start + 94;
}

export function paymentDay(report, date) {
  const { metrics, conflicts } = report;
  if (
    conflicts.includes('due') ||
    conflicts.includes('minimum') ||
    metrics.minimum?.value <= 0 ||
    !(metrics.balance?.value > 0)
  )
    return null;
  const due = statementDay(metrics.due?.value);
  if (!due) return null;
  const gap = dayNumber(due) - dayNumber(date);
  return gap >= 0 && gap <= 62 ? dayNumber(due) : null;
}

function priority(alert) {
  if (alert.active) return alert.due;
  return alert.remaining >= 0 && alert.start != null ? alert.start : Infinity;
}

export function paymentAlerts(cards, today) {
  return cards
    .map((card) => {
      const row = card.rows.at(-1);
      const due =
        row?.balance > 0 && Number.isInteger(row.dueDay) && !futureRow(row, today) ? row.dueDay : null;
      const days = card.alertDays ?? defaultLead;
      const remaining = due === null ? null : due - today;
      const start = due !== null && days > 0 ? due - days : null;
      const active = start !== null && today >= start && today <= due;
      return {
        emailAlert: card.emailAlert === true,
        dueAlert: card.dueAlert === true,
        id: card.id,
        name: card.name || 'Card ' + card.id,
        days,
        due,
        remaining,
        start,
        active,
      };
    })
    .sort((a, b) => Number(b.active) - Number(a.active) || priority(a) - priority(b) || a.id - b.id);
}

const ukHour = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  hour: '2-digit',
  hourCycle: 'h23',
});
// Compute the two instants separately in case the clocks change between them.
function nineUK(day) {
  const utc = day * msPerDay + 9 * 3600000;
  return utc + (9 - Number(ukHour.format(utc))) * 3600000;
}
const stamp = (ms) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
export function calendarReminder({ id, due, days }, demo, now = Date.now()) {
  if (!Number.isInteger(id) || !Number.isInteger(due) || !validLead(days) || !days) return null;
  const alarm = nineUK(due - days);
  if (alarm <= now) return null;
  const title = demo ? 'Sample payment due' : 'Payment due';
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Statement Check//Payment reminder//EN',
    'BEGIN:VEVENT',
    'UID:' + (demo ? 'sample-' : '') + id + '-' + due + '@statement-check.invalid',
    'DTSTAMP:' + stamp(now),
    'DTSTART:' + stamp(nineUK(due)),
    'DURATION:PT15M',
    'SUMMARY:' + title,
    'CLASS:PRIVATE',
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER;VALUE=DATE-TIME:' + stamp(alarm),
    'DESCRIPTION:' + title + ' in ' + days + (days === 1 ? ' day' : ' days'),
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
