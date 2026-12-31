import { dayLabel, paymentAlerts, todayUK } from '../app/reminders.mjs';
import { normalise, same } from './security.mjs';
import { previewSender, senderAddress } from '../app/sender.mjs';

const preview = 'https://credit-card-statement-git-prev-200c81-andy-shackletons-projects.vercel.app/';
const eventKey = (keys, owner, card, due, days) =>
  keys.tag('payment-reminder-v1', owner, card, due, days ? 'advance' : 'due');

export function mailJobs(keys, owner, cards, email, today = todayUK()) {
  if (!email) return {};
  const jobs = [];
  for (const alert of paymentAlerts(cards, today)) {
    if (!alert.emailAlert || !alert.days || alert.due == null) continue;
    for (const days of alert.dueAlert ? [alert.days, 0] : [alert.days]) {
      const { id: card, due } = alert;
      const day = due - days;
      if (day < today) continue;
      const key = eventKey(keys, owner, card, due, days);
      const sealed = keys.seal('mail:' + owner, key, { email, card, due, days });
      jobs.push({ key, day, sealed });
    }
  }
  return { recipient: keys.tag('email', email), jobs };
}

export function reminderMessage({ email, card, due, days }) {
  const subject =
    'Your card payment is due ' + (!days ? 'today' : days === 1 ? 'tomorrow' : 'in ' + days + ' days');
  const message = 'Your latest statement for Card ' + card + ' shows a payment due on ' + dayLabel(due) + '.';
  const note =
    'If you’ve already paid, you can ignore this email. Statement Check can’t see payments made after your statement.';
  const manage = 'Sign in and open Payment alerts in My Progress to change or stop these emails.';
  const footer = previewSender ? 'Statement Check uses Yotion for preview email delivery.' : '';
  return {
    from: 'Statement Check <' + senderAddress + '>',
    to: [email],
    subject,
    text: [subject, message, note, 'Open My Progress at ' + preview, manage, footer]
      .filter(Boolean)
      .join('\n\n'),
    html:
      '<div style="max-width:480px;margin:auto;padding:24px;font:16px/1.6 Arial;color:#29223e"><b>Statement <span style="color:#753b93">Check</span></b><h1 style="font-size:25px;line-height:1.25">' +
      subject +
      '</h1><p>' +
      message +
      '</p><p>' +
      note +
      '</p><a style="display:inline-block;background:#743692;color:white;padding:12px 20px;border-radius:24px;text-decoration:none" href="' +
      preview +
      '">Open Statement Check</a><p style="font-size:14px;color:#625774">' +
      manage +
      ' ' +
      footer +
      '</p></div>',
  };
}

export async function deliverPayment(message, key, transport = fetch) {
  if (!process.env.RESEND_API_KEY || process.env.VERCEL_ENV === 'production')
    throw Error('Delivery unavailable');
  const res = await transport('https://api.resend.com/emails', {
    method: 'POST',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
      'Idempotency-Key': 'payment/' + key,
    },
    body: JSON.stringify(message),
  });
  if (!res.ok || !(await res.json()).id) throw Error('Reminder not accepted');
}

// Claim one item at a time. A short lease allows retries if the process stops.
// Confirm the current subscription and recipient immediately before handing off to Resend.
export async function processPayments({
  rpc,
  keys,
  deliver = deliverPayment,
  now = () => new Date(),
  limit = 25,
}) {
  const started = Date.now();
  let accepted = 0,
    failed = 0;
  for (let i = 0; i < limit && Date.now() - started < 32000; i++) {
    const claim = await rpc({ op: 'claimMail' });
    if (claim.empty) break;
    const { key, lease } = claim;
    if (!same(key, key) || !lease) throw Error('Claim unavailable');
    try {
      const item = await rpc({ op: 'confirmMail', key, lease });
      if (item.skipped) continue;
      const payload = keys.open('mail:' + item.owner, key, item.sealed);
      const { email, card, due, days } = payload;
      if (
        !email ||
        normalise(email) !== email ||
        !same(item.address, keys.tag('email', email)) ||
        !Number.isInteger(card) ||
        card < 1 ||
        card > 20 ||
        !Number.isInteger(days) ||
        days < 0 ||
        days > 30 ||
        !Number.isInteger(due) ||
        due - days !== item.day ||
        item.day !== todayUK(now()) ||
        !same(key, eventKey(keys, item.owner, card, due, days))
      )
        throw Error('Invalid reminder');
      await deliver(reminderMessage(payload), key);
      const done = await rpc({ op: 'finishMail', key, lease });
      if (!done.ok && !done.skipped) throw Error('Receipt unavailable');
      accepted++;
    } catch {
      // Never include addresses, payloads, gateway or mail service exceptions in logs.
      failed++;
    }
  }
  return { accepted, failed };
}

// Static preview schedules start inactive. Use the deployment's own branch-scoped
// identity when the first verified member requests delivery, never a personal token.
export async function enableSchedule(token, transport = fetch) {
  if (!token) throw Error('Missing schedule identity');
  const res = await transport('https://vercel-schedules.com/v1/schedules/plus-payments/enable', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token },
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw Error('Schedule unavailable');
  const schedule = await res.json();
  if (schedule.state !== 'active' || schedule.target?.path !== '/api/payment-reminders')
    throw Error('Schedule unavailable');
}
