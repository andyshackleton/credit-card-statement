import { test } from 'node:test';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { accounts } from '../server/account.mjs';
import { secrets, ticket } from '../server/security.mjs';
import { summarise } from '../app/history.mjs';
import { example } from '../app/sample.mjs';

// Disposable, local Postgres only. Never run these fixtures against the hosted preview.
test(
  'email challenges, free checks, consent and isolated history on Postgres',
  { skip: !process.env.SC_TEST_URL },
  async (t) => {
    const url = process.env.SC_TEST_URL;
    assert.equal(new URL(url).hostname, '127.0.0.1');
    const db = postgres(url, { max: 5, prepare: false });
    t.after(() => db.end());
    const keys = secrets(ticket(), ticket()),
      mail = new Map();
    const opts = { db, keys, send: async (email, code) => mail.set(email, code) };
    const api = accounts({ ...opts, allowPlus: true });
    const email = ticket().slice(0, 20) + '@example.org',
      other = 'other' + email;
    const nonce = await api.start(email, 'local'),
      pin = mail.get(email);
    assert.match(pin, /^\d{8}$/);
    await assert.rejects(api.start(email, 'local'), { status: 429 });
    await assert.rejects(api.verify(email, pin, ticket()), { status: 401 });
    await assert.rejects(api.verify(email, pin === '00000000' ? '11111111' : '00000000', nonce), {
      status: 401,
    });
    const results = await Promise.allSettled([api.verify(email, pin, nonce), api.verify(email, pin, nonce)]);
    assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1);
    const token = results.find((x) => x.status === 'fulfilled').value;
    const run = (action, fields = {}) => api.run(token, { action, guard, ...fields });
    const { guard } = await api.run(token, { action: 'status' });
    await assert.rejects(run('add'), { status: 403 });
    await assert.rejects(run('enable'), { status: 403 });
    await assert.rejects(accounts(opts).run(token, { action: 'enable', guard, consent: true }), {
      status: 403,
    });
    const fingerprint = ticket();
    assert.equal((await run('check', { fingerprint })).left, 2);
    assert.equal((await run('check', { fingerprint })).left, 2);
    const checks = await Promise.allSettled([1, 2, 3].map(() => run('check', { fingerprint: ticket() })));
    assert.equal(checks.filter((c) => c.status === 'fulfilled').length, 2);
    assert.equal((await run('check', { fingerprint })).left, 0);
    await run('enable', { consent: true });
    const row = summarise(example);
    const a = await run('add', { card: 1, row, version: 0 });
    assert.equal(a.version, 1);
    await assert.rejects(run('add', { card: 2, row, version: 0 }), { status: 409 });
    assert.equal(
      (await run('edit', { version: 1, card: 1, rows: [row], payment: 25000 })).cards[0].payment,
      25000,
    );
    assert.equal((await db`select * from statement_preview.vault`).length, 0);
    const bnonce = await api.start(other, 'ip2'),
      b = await api.verify(other, mail.get(other), bnonce);
    await assert.rejects(api.run(b, { action: 'enable', guard, consent: true }), { status: 409 });
    const otherSession = await api.run(b, { action: 'status' });
    assert.equal(otherSession.left, 3);
    assert.deepEqual(
      (await api.run(b, { action: 'enable', guard: otherSession.guard, consent: true })).cards,
      [],
    );
    assert.equal((await run('status')).cards[0].rows[0].balance, row.balance);
    assert.deepEqual((await run('remove', { card: 1, version: 2 })).cards, []);
    await run('logout');
    await assert.rejects(run('status'), { status: 401 });
  },
);
