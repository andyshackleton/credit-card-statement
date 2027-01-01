import { test } from 'node:test';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { fixture } from './preview-http-fixture.mjs';
import { gateway } from '../server/gateway.mjs';
import { accounts } from '../server/account.mjs';
import { ticket, secrets } from '../server/security.mjs';
import { summarise } from '../app/history.mjs';
import { example } from '../app/sample.mjs';
import { todayUK } from '../app/reminders.mjs';
import { historyChange } from '../app/records.mjs';
import {
  mailJobs,
  reminderMessage,
  deliverPayment,
  processPayments,
  enableSchedule,
} from '../server/payment-mail.mjs';

const keys = secrets(ticket(), ticket());
const email = 'fixture-' + ticket().slice(0, 16) + '@example.org';
const today = todayUK();
const now = new Date(today * 86400000);
const row = {
  ...summarise(example),
  // Both today’s month and the next fixture month must have this day.
  issued: 1,
  month: now.getUTCFullYear() * 12 + now.getUTCMonth(),
  dueDay: today + 3,
};
const card = { id: 1, rows: [row], emailAlert: true, dueAlert: true, alertDays: 3 };
test('only opted-in cards generate mail, with a stable key and no catch-up from old statements', () => {
  const jobs = (cards, day = today) => mailJobs(keys, 'owner', cards, email, day).jobs;
  const ready = jobs([card, { ...card, id: 2, emailAlert: false }]);
  assert.deepEqual(
    ready.map((j) => j.day),
    [today, today + 3],
  );
  assert.equal(jobs([card], today + 1).length, 1);
  assert.equal(jobs([card], today + 4).length, 0);
  assert.equal(jobs([{ ...card, rows: [row, { ...row, dueDay: null }] }]).length, 0);
  assert.equal(jobs([{ ...card, dueAlert: false }]).length, 1);
  assert.equal(jobs([{ ...card, alertDays: 1 }])[0].key, ready[0].key);
  assert.notEqual(ready[0].key, ready[1].key);
  const nextMonth = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1) / 86400000;
  const updated = historyChange([card], {
    action: 'add',
    card: 1,
    row: { ...row, previousBalance: row.balance, month: row.month + 1, dueDay: today + 35 },
  }, nextMonth);
  assert.deepEqual(
    jobs(updated, nextMonth).map((j) => j.day),
    [today + 32, today + 35],
  );
  assert.throws(() => historyChange([card], { action: 'reminder', card: 1, days: 2, emailAlert: 'true' }));
  assert.throws(() =>
    historyChange([card], { action: 'reminder', card: 1, days: 2, emailAlert: false, dueAlert: true }),
  );
});
test('preview schedule and reminder request use fixed endpoints, authenticated delivery and minimal content', async () => {
  process.env.RESEND_API_KEY = 'local-fixture';
  const key = ticket();
  const message = reminderMessage({ card: 3, due: today, days: 0, email });
  assert.match(message.subject, /due today/);
  assert.match(message.text, /Card 3/);
  assert.doesNotMatch(message.text + message.html, /£|balance|APR|@example.org|#verify/);
  await deliverPayment(message, key, async (url, opts) => {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(opts.headers['Idempotency-Key'], 'payment/' + key);
    assert.deepEqual(JSON.parse(opts.body).to, [email]);
    return Response.json({ id: 'mocked' });
  });
  await enableSchedule('test', async (url, opts) => {
    assert.equal(url, 'https://vercel-schedules.com/v1/schedules/plus-payments/enable');
    assert.equal(opts.headers.Authorization, 'Bearer test');
    return Response.json({ state: 'active', target: { path: '/api/payment-reminders' } });
  });
  await assert.rejects(enableSchedule('test', async () => new Response(null, { status: 403 })));
  await assert.rejects(deliverPayment(message, key, async () => new Response(null, { status: 429 })));
  process.env.VERCEL_ENV = 'production';
  await assert.rejects(deliverPayment(message, key, async () => Response.json({ id: 'no' })));
});
test(
  'payment outbox checks owner and consent, retries, deduplicates, cancels and removes contact data',
  { skip: !process.env.SC_TEST_URL },
  async (t) => {
    const url = process.env.SC_TEST_URL;
    assert.equal(new URL(url).hostname, '127.0.0.1');
    const server = await fixture();
    t.after(server.stop);
    const db = postgres(url, { max: 4, prepare: false });
    t.after(async () => {
      try {
        await db`delete from statement_preview.members where address=${keys.tag('email', email)}`;
      } finally {
        await db.end();
      }
    });
    const { rpc } = gateway({
      url: server.url,
      publishable: process.env.SC_PUBLISHABLE_KEY,
      key: process.env.SC_GATEWAY_KEY,
      local: true,
    });
    await assert.rejects(rpc({ op: 'claimMail' }, ticket()), { status: 403 });
    let pin;
    const api = accounts({
      rpc,
      keys,
      allowPlus: true,
      send: async (_, proof) => (pin = proof),
      prepareMail: async () => {},
    });
    const { nonce } = await api.start(email, 'fixture');
    const old = await api.verify(email, pin, nonce);
    const token = ticket();
    const settings = {
      action: 'reminder',
      card: 1,
      days: 3,
      emailAlert: true,
      dueAlert: true,
      email,
      emailConsent: true,
    };
    const free = await api.run(old, { action: 'status' });
    await assert.rejects(api.run(old, { ...settings, guard: free.guard }), { status: 403 });
    const { guard } = await api.run(old, { action: 'enable', guard: free.guard, consent: true }, token);
    const run = (version, action) => api.run(token, { version, guard, ...action });
    await run(0, { action: 'add', card: 1, row });
    await assert.rejects(run(1, { ...settings, emailConsent: false }), { status: 400 });
    await assert.rejects(run(1, { ...settings, email: 'someoneelse@example.org' }), { status: 403 });
    const result = await run(1, settings);
    assert.equal(result.version, 2);
    assert.ok(!JSON.stringify(result).includes(email));
    const [{ id }] =
      await db`select id from statement_preview.members where address=${keys.tag('email', email)}`;
    const queue = () => db`select * from statement_preview.payment_mail where owner_id=${id}`;
    const vault = async () => {
      const [v] = await db`select * from statement_preview.vault where owner_id=${id}`;
      return keys.open(id, v.version, v.sealed);
    };
    assert.equal((await vault()).email, email);
    assert.equal((await queue()).length, 2);
    assert.ok(!JSON.stringify(await queue()).includes(email));
    const mail = [];
    const runWorker = () => processPayments({ rpc, keys, deliver: async (m, key) => mail.push({ m, key }) });
    const failed = await processPayments({
      rpc,
      keys,
      deliver: async () => {
        throw Error('Temporary');
      },
    });
    assert.equal(failed.failed, 1);
    assert.equal((await runWorker()).accepted, 0);
    await db`update statement_preview.payment_mail set retry_at=null where owner_id=${id}`;
    await Promise.all([runWorker(), runWorker()]);
    assert.equal(mail.length, 1);
    assert.deepEqual(mail[0].m.to, [email]);
    assert.match(mail[0].m.subject, /in 3 days/);
    assert.equal((await queue()).find((m) => m.sent_at).sealed, null);
    const plan = await run(2, { action: 'plan', entries: [{ id: 1, payment: 2500 }], target: null });
    assert.equal((await vault()).email, email);
    assert.equal(plan.cards[0].emailAlert, true);
    assert.ok(!JSON.stringify(plan).includes(email));
    assert.equal((await runWorker()).accepted, 0);
    await run(3, { action: 'add', card: 2, row: { ...row, dueDay: today } });
    await run(4, { ...settings, card: 2 });
    const claim = await rpc({ op: 'claimMail' });
    await run(5, { action: 'remove', card: 2 });
    assert.equal((await rpc({ ...claim, op: 'confirmMail' })).skipped, true);
    await run(6, { action: 'reminder', card: 1, days: 0 });
    assert.equal((await vault()).email, undefined);
    assert.equal((await queue()).filter((j) => j.sealed).length, 0);
    await run(7, { action: 'add', card: 2, row: { ...row, dueDay: today } });
    await run(8, { ...settings, card: 2 });
    await api.run(token, { action: 'logout' });
    assert.equal((await runWorker()).accepted, 1);
    assert.match(mail[1].m.subject, /today/);
  },
);
