import { fixture } from './preview-http-fixture.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { gateway } from '../server/gateway.mjs';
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
    const server = await fixture();
    t.after(server.stop);
    const db = postgres(url, { max: 5, prepare: false });
    t.after(() => db.end());
    const keys = secrets(ticket(), ticket()),
      mail = new Map();
    const { rpc, ready } = gateway({
      url: server.url,
      publishable: process.env.SC_PUBLISHABLE_KEY,
      key: process.env.SC_GATEWAY_KEY,
      local: true,
    });
    assert.equal(await ready(), true);
    await assert.rejects(rpc({ op: 'ready' }, ticket()), { status: 403 });
    const opts = { rpc, keys, send: async (email, code) => mail.set(email, code) };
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
    let token = results.find((x) => x.status === 'fulfilled').value;
    const run = (action, fields = {}) => api.run(token, { action, guard, ...fields });
    let { guard } = await api.run(token, { action: 'status' });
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
    const replacement = ticket();
    const upgraded = await api.run(token, { action: 'enable', guard, consent: true }, replacement);
    await assert.rejects(run('status'), { status: 401 });
    token = replacement;
    guard = upgraded.guard;
    const row = summarise(example);
    const a = await run('add', { card: 1, row, version: 0 });
    assert.equal(a.version, 1);
    await assert.rejects(run('add', { card: 2, row, version: 0 }), { status: 409 });
    assert.equal(
      (await run('edit', { version: 1, card: 1, rows: [row], payment: 25000 })).cards[0].payment,
      25000,
    );
    await db.begin(async (tx) => {
      await tx`set local role anon`;
      const [grants] = await tx`select has_schema_privilege('statement_preview','USAGE') as schema_access,
      has_table_privilege((select oid from pg_class where relname='vault' and relnamespace=(select oid from pg_namespace where nspname='statement_preview')),'select') as direct_read,
      has_function_privilege('authenticated','public.statement_check_preview_v1(jsonb)','execute') as authenticated_exec,
      has_function_privilege('service_role','public.statement_check_preview_v1(jsonb)','execute') as service_exec`;
      assert.deepEqual(Object.values(grants), [false, false, false, false]);
    });
    const [{ sealed, id }] =
      await db`select sealed,id from statement_preview.members m join statement_preview.vault v on v.owner_id=m.id where m.address=${keys.tag('email', email)}`;
    assert.ok(!sealed.includes('payment'));
    assert.equal(keys.open(id, 2, sealed)[0].payment, 25000);
    const bnonce = await api.start(other, 'ip2'),
      b = await api.verify(other, mail.get(other), bnonce);
    await assert.rejects(api.run(b, { action: 'enable', guard, consent: true }), { status: 409 });
    const otherSession = await api.run(b, { action: 'status' });
    assert.equal(otherSession.left, 3);
    const nextB = ticket();
    assert.deepEqual(
      (await api.run(b, { action: 'enable', guard: otherSession.guard, consent: true }, nextB)).cards,
      [],
    );
    // Neither the calling client nor an account argument can select someone else's owner ID.
    const isolated = await rpc({
      op: 'status',
      session: keys.tag('ticket', nextB),
      id,
      owner_id: id,
      address: keys.tag('email', email),
    });
    assert.notEqual(isolated.id, id);
    assert.equal(isolated.version, 0);
    assert.equal(isolated.sealed, null);
    const saves = await Promise.allSettled(
      [1, 2].map(() => run('edit', { version: 2, card: 1, rows: [row], payment: 22000 })),
    );
    assert.equal(saves.filter((x) => x.status === 'fulfilled').length, 1);
    assert.equal(saves.find((x) => x.status === 'rejected').reason.status, 409);
    assert.equal((await run('status')).cards[0].rows[0].balance, row.balance);
    assert.deepEqual((await run('remove', { card: 1, version: 3 })).cards, []);
    await run('logout');
    await assert.rejects(run('status'), { status: 401 });
  },
);

test(
  'Free remembers only by choice, resets by month and requires fresh proof for Plus',
  { skip: !process.env.SC_TEST_URL },
  async (t) => {
    const server = await fixture();
    t.after(server.stop);
    const db = postgres(process.env.SC_TEST_URL);
    t.after(() => db.end());
    const keys = secrets(ticket(), ticket());
    const { rpc } = gateway({
      url: server.url,
      publishable: process.env.SC_PUBLISHABLE_KEY,
      key: process.env.SC_GATEWAY_KEY,
      local: true,
    });
    const email = ticket().slice(0, 20) + '@example.org';
    let code;
    const api = accounts({
      rpc,
      keys,
      allowPlus: true,
      send: async (_, pin) => {
        code = pin;
      },
    });
    async function login(remember = false, prior = null, who = email) {
      const n = await api.start(who, 'test');
      const current = code;
      await db`delete from statement_preview.throttle where bucket=${keys.tag('minute', keys.tag('email', who))}`;
      return api.verify(who, current, n, remember, prior);
    }
    const status = (token) => api.run(token, { action: 'status' });
    const short = await login();
    assert.equal((await status(short)).remembered, false);
    const marked = await login(true);
    const other = await login(true);
    const account = await status(marked);
    assert.equal(account.remembered, true);
    assert.equal(account.needsCode, false);
    const info = async (token) =>
      (
        await db`select round(extract(epoch from expires-now())/3600)::int as hours from statement_preview.sessions where ticket=${keys.tag('ticket', token)}`
      )[0].hours;
    assert.equal(await info(short), 12);
    assert.equal(await info(marked), 2160);
    assert.equal(
      (await api.run(marked, { action: 'check', guard: account.guard, fingerprint: ticket() })).left,
      2,
    );
    await db`update statement_preview.limits set period=period-interval '1 month' where owner_id=(select id from statement_preview.members where address=${keys.tag('email', email)})`;
    await db`update statement_preview.sessions set verified_until=now()-interval '31 days',expires=now()+interval '59 days' where ticket=${keys.tag('ticket', marked)}`;
    const back = await status(marked);
    assert.equal(back.left, 3);
    assert.equal(back.needsCode, true);
    const upgrade = (token, guard, next) => api.run(token, { action: 'enable', guard, consent: true }, next);
    await assert.rejects(upgrade(marked, back.guard, ticket()), { status: 428 });
    await assert.rejects(login(true, marked, 'wrong' + email), { status: 409 });
    const fresh = await login(true, marked);
    await assert.rejects(status(marked), { status: 401 });
    const next = ticket();
    assert.equal((await upgrade(fresh, (await status(fresh)).guard, next)).plus, true);
    assert.equal(await info(next), 12);
    await assert.rejects(status(fresh), { status: 401 });
    await assert.rejects(status(other), { status: 401 });
    const paid = await login(true);
    assert.equal(await info(paid), 12);
    const expired = await login(true, null, 'expired' + email);
    await db`update statement_preview.sessions set expires=now()-interval '1 second' where ticket=${keys.tag('ticket', expired)}`;
    await assert.rejects(status(expired), { status: 401 });
    const out = await login(true, null, 'logout' + email);
    await api.run(out, { action: 'logout' });
    await assert.rejects(status(out), { status: 401 });
  },
);
